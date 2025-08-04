const mongoose = require('mongoose');
const Product = mongoose.model('Product');
const User = mongoose.model('User');
const School = mongoose.model('School');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const NotificationService = require('../services/external/notification.service');

const checkProductOwnershipOrAdmin = async (req, product, next) => {
  if (
    req.user.role === 'PLATFORM_OWNER' ||
    req.user.role === 'SCHOOL_ADMIN'
  ) {
    return true;
  }

  if (product.vendor.toString() !== req.user.id) {
    AuditLogService.logEvent({
      type: 'SECURITY_ACCESS_VIOLATION',
      description: `User ${req.user.id} (role: ${req.user.role}) attempted unauthorized modification/deletion of product ${product._id}.`,
      userId: req.user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { action: req.method, resource: 'Product', productId: product._id }
    });
    next(new CustomError(`User ${req.user.id} is not authorized to modify this product.`, 403));
    return false;
  }

  return true;
};

const createProduct = asyncHandler(async (req, res, next) => {
  const { school, name, price, category } = req.body;

  req.body.vendor = req.body.vendor || req.user.id;
  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!school || !name || !price || !category) {
    return next(new CustomError('Missing required product fields: school, name, price, category.', 400));
  }

  if (price < 0 || (req.body.stock !== undefined && req.body.stock < 0)) {
    return next(new CustomError('Price and stock cannot be negative.', 400));
  }

  const vendorUser = await User.findById(req.body.vendor);
  if (!vendorUser || !['VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(vendorUser.role)) {
    return next(new CustomError('Invalid user role for product vendor.', 403));
  }

  const associatedSchool = await School.findById(school);
  if (!associatedSchool || !associatedSchool.isActive) {
    return next(new CustomError(`School with ID ${school} not found or is inactive.`, 404));
  }

  try {
    const product = await Product.create(req.body);

    AuditLogService.logEvent({
      type: 'INFO_PRODUCT',
      description: `User ${actorId} created new product: ${name} (ID: ${product._id}).`,
      userId: actorId,
      schoolId: school,
      ipAddress,
      details: { productId: product._id, productName: name, category, price }
    });

    await NotificationService.sendNewProductNotification(
      actorId,
      associatedSchool.name,
      product.name,
      vendorUser.email,
      product.price,
      product.currency
    );

    return res.status(201).json({ success: true, data: product });
  } catch (error) {
    if (error.code === 11000) {
      return next(new CustomError(`Product with name '${name}' already exists for this school.`, 400));
    }

    AuditLogService.logEvent({
      type: 'ERROR_SYSTEM',
      description: `Failed to create product for user ${actorId}: ${error.message}.`,
      userId: actorId,
      schoolId: school,
      ipAddress,
      details: { error: error.message, stack: error.stack, reqBody: req.body }
    });

    return next(error);
  }
});

const getAllProducts = asyncHandler(async (req, res, next) => {
  const query = {};
  if (req.query.showArchived !== 'true') {
    query.isArchived = false;
    query.isActive = true;
  }

  if (req.query.vendorId) query.vendor = req.query.vendorId;
  if (req.query.schoolId) query.school = req.query.schoolId;
  if (req.query.category) query.category = req.query.category;
  if (req.query.search) {
    query.$or = [
      { name: { $regex: req.query.search, $options: 'i' } },
      { description: { $regex: req.query.search, $options: 'i' } }
    ];
  }

  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 100;
  const startIndex = (page - 1) * limit;
  const total = await Product.countDocuments(query);

  const products = await Product.find(query)
    .populate('vendor', 'firstName lastName email')
    .populate('school', 'name city')
    .skip(startIndex)
    .limit(limit);

  return res.status(200).json({
    success: true,
    count: products.length,
    total: total,
    data: products,
  });
});

const getProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate('vendor', 'firstName lastName email')
    .populate('school', 'name');

  if (!product || product.isArchived || !product.isActive) {
    return next(new CustomError(`Product not found or is inactive with id of ${req.params.id}`, 404));
  }

  return res.status(200).json({
    success: true,
    data: product,
  });
});

const updateProduct = asyncHandler(async (req, res, next) => {
  let product = await Product.findById(req.params.id)
    .populate('vendor', 'email')
    .populate('school', 'name');

  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!product || product.isArchived) {
    return next(new CustomError(`Product not found with id of ${req.params.id}`, 404));
  }

  const authorized = await checkProductOwnershipOrAdmin(req, product, next);
  if (!authorized) return;

  if (!['PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(req.user.role)) {
    if (req.body.vendor || req.body.school) {
      return next(new CustomError('Only administrators can change product vendor or school association.', 403));
    }
  }

  product = await Product.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  AuditLogService.logEvent({
    type: 'INFO_PRODUCT',
    description: `User ${actorId} updated product: ${product.name} (ID: ${product._id}).`,
    userId: actorId,
    schoolId: product.school,
    ipAddress,
    details: { productId: product._id, updates: req.body }
  });

  return res.status(200).json({
    success: true,
    data: product,
  });
});

const deleteProductSoft = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate('vendor', 'email')
    .populate('school', 'name');

  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!product || product.isArchived) {
    return next(new CustomError(`Product not found or already archived with id of ${req.params.id}`, 404));
  }

  const authorized = await checkProductOwnershipOrAdmin(req, product, next);
  if (!authorized) return;

  product.isArchived = true;
  product.isActive = false;
  await product.save({ validateBeforeSave: false });

  AuditLogService.logEvent({
    type: 'INFO_PRODUCT_ARCHIVE',
    description: `User ${actorId} archived product: ${product.name} (ID: ${product._id}).`,
    userId: actorId,
    schoolId: product.school,
    ipAddress,
    details: { productId: product._id }
  });

  return res.status(200).json({
    success: true,
    message: 'Product archived successfully.',
    data: {},
  });
});

const activateProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate('vendor', 'email')
    .populate('school', 'name');

  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!product) {
    return next(new CustomError(`Product not found with id of ${req.params.id}`, 404));
  }

  const authorized = await checkProductOwnershipOrAdmin(req, product, next);
  if (!authorized) return;

  if (!product.isArchived) {
    return next(new CustomError('Product is not archived.', 400));
  }

  product.isArchived = false;
  product.isActive = true;
  await product.save({ validateBeforeSave: false });

  AuditLogService.logEvent({
    type: 'INFO_PRODUCT_ACTIVATE',
    description: `User ${actorId} activated product: ${product.name} (ID: ${product._id}).`,
    userId: actorId,
    schoolId: product.school,
    ipAddress,
    details: { productId: product._id }
  });

  await NotificationService.sendNewProductNotification(
    actorId,
    product.school.name,
    product.name,
    product.vendor.email,
    product.price,
    product.currency
  );

  return res.status(200).json({
    success: true,
    message: 'Product activated successfully.',
    data: product,
  });
});

module.exports = {
  createProduct,
  getAllProducts,
  getProduct,
  updateProduct,
  deleteProductSoft,
  activateProduct,
};