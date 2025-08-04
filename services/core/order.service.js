// --- START OF FILE services/core/order.service.js ---
const mongoose = require('mongoose');
const MasterOrder = require('../../models/MasterOrder.model');
const SubOrder = require('../../models/SubOrder.model');
const Product = require('../../models/Product.model');
const ChildProfile = require('../../models/ChildProfile.model');
const WalletService = require('./wallet.service');
const EntitlementService = require('./entitlement.service');
const CustomError = require('../../utils/CustomError');
const logger = require('../../utils/logger');
const NotificationService = require('../external/notification.service'); // <-- ADDED
const { ENTITLEMENT_STATUS, TRANSACTION_TYPES, PAYMENT_PROVIDERS } = require('../../config/constants');

class OrderService {
  static async createOrder(parentUserId, childId, orderItemsData) {
    if (!childId || !orderItemsData || !Array.isArray(orderItemsData) || orderItemsData.length === 0) {
      throw new CustomError('childId and a non-empty array of items are required.', 400);
    }

    const child = await ChildProfile.findById(childId).select('walletBalance school status isArchived walletCurrency firstName lastName');
    if (!child || child.isArchived || child.status !== 'ACTIVE') {
      throw new CustomError('Child profile not found or is not active for ordering.', 404);
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      let totalMasterOrderAmount = 0;
      const vendorSubOrdersMap = new Map();
      const processedMasterOrderItems = [];

      for (const item of orderItemsData) {
        if (!item.productId || !item.quantity || item.quantity <= 0 || !item.validForDate) {
          throw new CustomError('Each order item must have a valid productId, positive quantity, and validForDate.', 400);
        }

        const product = await Product.findById(item.productId).session(session);
        if (!product || !product.isActive || product.isArchived) {
          throw new CustomError(`Product "${item.productId}" not found or is unavailable.`, 404);
        }

        if (product.stock !== undefined && product.stock > 0 && product.stock < item.quantity) {
          throw new CustomError(`Insufficient stock for product ${product.name}. Available: ${product.stock}.`, 400);
        }

        if (product.school.toString() !== child.school.toString()) {
          throw new CustomError(`Product "${product.name}" is not available for child's school.`, 400);
        }

        const itemTotal = product.price * item.quantity;
        totalMasterOrderAmount += itemTotal;

        const processedItem = { product: product._id, quantity: item.quantity, price: product.price, itemTotal: itemTotal };
        processedMasterOrderItems.push(processedItem);

        const vendorId = product.vendor.toString();
        if (!vendorSubOrdersMap.has(vendorId)) {
          vendorSubOrdersMap.set(vendorId, { vendor: product.vendor, items: [], subTotalAmount: 0 });
        }
        const vendorData = vendorSubOrdersMap.get(vendorId);
        vendorData.items.push({ ...processedItem, validForDate: item.validForDate });
        vendorData.subTotalAmount += itemTotal;
      }

      if (child.walletBalance < totalMasterOrderAmount) {
        throw new CustomError('Insufficient funds in child\'s wallet to complete this order.', 400);
      }

      const [masterOrder] = await MasterOrder.create([{
        buyer: parentUserId,
        child: childId,
        school: child.school,
        orderItems: processedMasterOrderItems,
        totalAmount: totalMasterOrderAmount,
        currency: child.walletCurrency,
        orderStatus: 'PAID'
      }], { session });

      const deductionDescription = `Purchase of ${processedMasterOrderItems.length} item(s) for child ${childId} (Order: ${masterOrder._id})`;
      await WalletService.deductFunds(
        childId,
        totalMasterOrderAmount,
        child.walletCurrency,
        deductionDescription,
        { buyerId: parentUserId, masterOrderId: masterOrder._id },
        session
      );

      for (const [vendorId, subOrderData] of vendorSubOrdersMap.entries()) {
        const subOrder = await SubOrder.create([{
          masterOrder: masterOrder._id,
          vendor: subOrderData.vendor,
          school: child.school,
          child: childId,
          items: subOrderData.items,
          subTotalAmount: subOrderData.subTotalAmount,
          currency: child.walletCurrency,
          orderStatus: 'PENDING'
        }], { session });

        for (const itemDetail of subOrderData.items) {
          await EntitlementService.createEntitlements(
            childId,
            itemDetail.product,
            itemDetail.quantity,
            itemDetail.validForDate,
            masterOrder._id,
            session
          );
        }
      }

      masterOrder.orderStatus = 'COMPLETED';
      await masterOrder.save({ session });

      await session.commitTransaction();
      logger.info(`Master Order ${masterOrder._id} created for child ${childId} by user ${parentUserId}.`);

      // --- NEW: Send ORDER_CONFIRMATION notification ---
      await NotificationService.createNotification({
        recipientId: parentUserId,
        type: 'ORDER_CONFIRMATION',
        data: {
          orderId: masterOrder._id.toString(),
          childName: `${child.firstName} ${child.lastName}`,
          totalAmount: masterOrder.totalAmount,
          currency: masterOrder.currency,
        },
        relatedEntity: { id: masterOrder._id, model: 'MasterOrder' }
      });
      // --- END NEW CODE ---

      return await MasterOrder.findById(masterOrder._id)
        .populate('child', 'firstName lastName')
        .populate('orderItems.product', 'name price category imageUrl');

    } catch (error) {
      await session.abortTransaction();
      logger.error("Order creation failed and transaction was rolled back.", { error });
      throw error;
    } finally {
      session.endSession();
    }
  }
}

module.exports = OrderService;