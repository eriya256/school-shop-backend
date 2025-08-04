const mongoose = require('mongoose');
const OrderService = require('../services/core/order.service');
const MasterOrder = mongoose.model('MasterOrder');
const SubOrder = mongoose.model('SubOrder');
const Product = mongoose.model('Product');
const ChildProfile = mongoose.model('ChildProfile');
const Guardianship = mongoose.model('Guardianship');
const Transaction = mongoose.model('Transaction');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');

const checkIfUserIsChildGuardian = async (userId, childId, next) => {
  const guardianship = await Guardianship.findOne({ guardian: userId, child: childId, isArchived: false, status: 'ACTIVE' });
  if (!guardianship) return next(new CustomError('You are not authorized to place orders for this child.', 403));
  return true;
};

const checkSubOrderOwnershipOrAdmin = async (req, subOrder, next) => {
  if (['PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(req.user.role)) return true;
  if (subOrder.vendor.toString() !== req.user.id) {
    AuditLogService.logEvent({
      type: 'SECURITY_ACCESS_VIOLATION',
      description: `Unauthorized access to sub-order ${subOrder._id}`,
      userId: req.user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { action: req.method, resource: 'SubOrder', subOrderId: subOrder._id }
    });
    return next(new CustomError('You are not authorized to manage this sub-order.', 403));
  }
  return true;
};

const createOrder = asyncHandler(async (req, res, next) => {
  const parentUserId = req.user.id;
  const { childId, items } = req.body;
  const ipAddress = req.ip;

  if (!childId || !items || !Array.isArray(items) || items.length === 0) {
    return next(new CustomError('childId and a non-empty array of items are required.', 400));
  }

  const masterOrder = await OrderService.createOrder(parentUserId, childId, items);

  AuditLogService.logEvent({
    type: 'FINANCIAL_PURCHASE',
    description: `User ${parentUserId} created order ${masterOrder._id}`,
    userId: parentUserId,
    childId: childId,
    details: { orderId: masterOrder._id, itemCount: items.length, totalAmount: masterOrder.totalAmount },
    ipAddress
  });

  res.status(201).json({ success: true, message: 'Order created successfully.', data: masterOrder });
});

const createMasterOrder = asyncHandler(async (req, res, next) => {
  const { childId, orderItems } = req.body;
  const buyerId = req.user.id;
  const ipAddress = req.ip;
  const userAgent = req.headers['user-agent'];

  if (!childId || !orderItems || !Array.isArray(orderItems) || orderItems.length === 0) {
    return next(new CustomError('Provide childId and valid orderItems.', 400));
  }

  await checkIfUserIsChildGuardian(buyerId, childId, next);
  const childProfile = await ChildProfile.findById(childId);
  if (!childProfile || childProfile.isArchived) return next(new CustomError('Invalid or inactive child.', 404));

  const schoolId = childProfile.school;
  const vendorSubOrdersMap = new Map();
  let totalMasterOrderAmount = 0;
  const processedOrderItems = [];

  for (const item of orderItems) {
    if (!item.productId || !item.quantity || item.quantity <= 0) {
      return next(new CustomError('Invalid item data.', 400));
    }

    const product = await Product.findById(item.productId);
    if (!product || product.isArchived || !product.isActive || product.school.toString() !== schoolId.toString()) {
      return next(new CustomError(`Product ${item.productId} is invalid.`, 404));
    }

    if (product.stock !== undefined && product.stock < item.quantity) {
      return next(new CustomError(`Insufficient stock for ${product.name}.`, 400));
    }

    const itemPrice = product.price;
    const itemTotal = itemPrice * item.quantity;
    totalMasterOrderAmount += itemTotal;

    const orderItem = { product: product._id, quantity: item.quantity, price: itemPrice, itemTotal };
    processedOrderItems.push(orderItem);

    const vendorId = product.vendor.toString();
    if (!vendorSubOrdersMap.has(vendorId)) vendorSubOrdersMap.set(vendorId, { vendor: product.vendor, items: [], subTotalAmount: 0 });
    const currentVendor = vendorSubOrdersMap.get(vendorId);
    currentVendor.items.push(orderItem);
    currentVendor.subTotalAmount += itemTotal;
  }

  if (childProfile.walletBalance < totalMasterOrderAmount) {
    return next(new CustomError('Insufficient wallet balance.', 400));
  }

  let createdMasterOrder = null;
  let createdSubOrders = [];
  let walletDebitTransaction = null;

  try {
    createdMasterOrder = await MasterOrder.create({
      buyer: buyerId,
      child: childId,
      school: schoolId,
      orderItems: processedOrderItems,
      totalAmount: totalMasterOrderAmount,
      currency: childProfile.currency || 'UGX',
      orderStatus: 'PAID'
    });

    childProfile.walletBalance -= totalMasterOrderAmount;
    await childProfile.save();

    walletDebitTransaction = await Transaction.create({
      transactionId: `WALLET_DEBIT_${uuidv4()}`,
      type: 'FINANCIAL_PURCHASE',
      user: buyerId,
      child: childId,
      school: schoolId,
      amount: totalMasterOrderAmount,
      currency: createdMasterOrder.currency,
      provider: 'internal',
      providerTransactionId: createdMasterOrder._id.toString(),
      debitAccount: 'ChildWallet',
      creditAccount: 'SystemSales',
      description: `Debit for MasterOrder ${createdMasterOrder._id}`,
      ipAddress,
      userAgent
    });

    createdMasterOrder.paymentTransaction = walletDebitTransaction._id;
    await createdMasterOrder.save();

    for (const [vendorId, vendorData] of vendorSubOrdersMap) {
      const subOrder = await SubOrder.create({
        masterOrder: createdMasterOrder._id,
        vendor: vendorData.vendor,
        school: schoolId,
        child: childId,
        items: vendorData.items,
        subTotalAmount: vendorData.subTotalAmount,
        currency: createdMasterOrder.currency,
        orderStatus: 'PENDING'
      });
      createdSubOrders.push(subOrder);
    }

    AuditLogService.logEvent({
      type: 'FINANCIAL_PURCHASE',
      description: `MasterOrder ${createdMasterOrder._id} placed`,
      userId: buyerId,
      childId: childId,
      schoolId: schoolId,
      ipAddress,
      userAgent,
      details: { masterOrderId: createdMasterOrder._id, subOrderCount: createdSubOrders.length, totalAmount: totalMasterOrderAmount }
    });

    res.status(201).json({ success: true, message: 'Order placed successfully.', data: { masterOrder: createdMasterOrder, subOrders: createdSubOrders } });
  } catch (error) {
    logger.error('MasterOrder creation failed:', { error: error.message, masterOrder: createdMasterOrder?._id });
    return next(new CustomError('Failed to place order.', 500));
  }
});

const getParentOrders = asyncHandler(async (req, res) => {
  const orders = await MasterOrder.find({ buyer: req.user.id, isArchived: false })
    .populate('child', 'firstName lastName')
    .populate('school', 'name')
    .sort('-createdAt');
  res.status(200).json({ success: true, count: orders.length, data: orders });
});

const getVendorSubOrders = asyncHandler(async (req, res) => {
  const orders = await SubOrder.find({ vendor: req.user.id, isArchived: false })
    .populate('child', 'firstName lastName schoolIdNumber')
    .populate('masterOrder', 'buyer totalAmount')
    .populate('school', 'name')
    .populate('items.product', 'name category price')
    .sort('-createdAt');
  res.status(200).json({ success: true, count: orders.length, data: orders });
});

const getSingleSubOrder = asyncHandler(async (req, res, next) => {
  const order = await SubOrder.findById(req.params.id)
    .populate('masterOrder', 'buyer totalAmount')
    .populate('vendor', 'firstName lastName email')
    .populate('child', 'firstName lastName schoolIdNumber')
    .populate('school', 'name')
    .populate('items.product', 'name category price');

  if (!order || order.isArchived) return next(new CustomError('SubOrder not found.', 404));
  await checkSubOrderOwnershipOrAdmin(req, order, next);
  res.status(200).json({ success: true, data: order });
});

const getSingleMasterOrder = asyncHandler(async (req, res, next) => {
  const order = await MasterOrder.findById(req.params.id)
    .populate('buyer', 'firstName lastName email')
    .populate('child', 'firstName lastName schoolIdNumber')
    .populate('school', 'name')
    .populate('orderItems.product', 'name category price');

  if (!order || order.isArchived) {
    return next(new CustomError('MasterOrder not found.', 404));
  }

  if (order.buyer._id.toString() !== req.user.id && !['PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(req.user.role)) {
    return next(new CustomError('Unauthorized to view this order.', 403));
  }

  res.status(200).json({ success: true, data: order });
});

const updateSubOrderStatus = asyncHandler(async (req, res, next) => {
  const { orderStatus } = req.body;
  const order = await SubOrder.findById(req.params.id);

  if (!order || order.isArchived) return next(new CustomError('SubOrder not found.', 404));
  if (!orderStatus) return next(new CustomError('orderStatus is required.', 400));

  const allowed = SubOrder.schema.path('orderStatus').enumValues;
  if (!allowed.includes(orderStatus)) return next(new CustomError('Invalid order status.', 400));

  await checkSubOrderOwnershipOrAdmin(req, order, next);

  if (orderStatus === 'PENDING' && order.orderStatus !== 'PENDING' && !['PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(req.user.role)) {
    return next(new CustomError('Only admins can revert to pending.', 403));
  }

  const oldStatus = order.orderStatus;
  order.orderStatus = orderStatus;
  await order.save();

  AuditLogService.logEvent({
    type: 'INFO_ORDER_STATUS_UPDATE',
    description: `SubOrder ${order._id} updated from ${oldStatus} to ${orderStatus}`,
    userId: req.user.id,
    childId: order.child,
    schoolId: order.school,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    details: { subOrderId: order._id, oldStatus, newStatus: orderStatus, masterOrderId: order.masterOrder }
  });

  res.status(200).json({ success: true, message: 'SubOrder status updated.', data: order });
});

module.exports = {
  createOrder,
  createMasterOrder,
  getParentOrders,
  getVendorSubOrders,
  getSingleSubOrder,
  getSingleMasterOrder,
  updateSubOrderStatus,
};