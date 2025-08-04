const mongoose = require('mongoose');
const Product = mongoose.model('Product');
const Entitlement = mongoose.model('Entitlement');
const User = require('../models/User.model');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const ArchivingService = require('../services/core/archiving.service');
const { ENTITLEMENT_STATUS, TRANSACTION_TYPES, PRODUCT_CATEGORIES } = require('../config/constants');
const { validate } = require('../middleware/validation.middleware');
const { body, param } = require('express-validator');

const checkProductOwnership = async (productId, vendorId, next) => {
  const product = await Product.findById(productId);
  if (!product) throw new CustomError('Product not found.', 404);
  if (product.vendor.toString() !== vendorId) throw new CustomError('You are not authorized to manage this product.', 403);
  return product;
};

const getVendorProducts = asyncHandler(async (req, res, next) => {
  const vendorId = req.user.id;
  const query = {
    vendor: vendorId,
    isArchived: req.query.showArchived === 'true' ? { $in: [true, false] } : false,
  };
  const products = await Product.find(query).populate('school', 'name');
  res.status(200).json({ success: true, count: products.length, data: products });
});

const createProduct = asyncHandler(async (req, res, next) => {
  const vendorId = req.user.id;
  const ipAddress = req.ip;
  const { name, description, price, currency, category, imageUrl, stock, school } = req.body;

  if (!name || !description || !price || !currency || !category || !school) {
    return next(new CustomError('Please provide name, description, price, currency, category, and school.', 400));
  }
  if (price < 0 || stock < 0) {
    return next(new CustomError('Price and stock cannot be negative.', 400));
  }

  try {
    const product = await Product.create({
      vendor: vendorId,
      school,
      name,
      description,
      price,
      currency,
      category,
      imageUrl,
      stock: stock || 0,
      isActive: true,
    });

    AuditLogService.logEvent({
      type: 'INFO_SYSTEM',
      description: `Vendor ${vendorId} created new product: ${name} (ID: ${product._id}).`,
      userId: vendorId,
      details: { productId: product._id, productName: name },
      ipAddress,
    });

    res.status(201).json({ success: true, message: 'Product created successfully.', data: product });
  } catch (error) {
    if (error.code === 11000) {
      return next(new CustomError('A product with this name already exists for this school.', 400));
    }
    next(error);
  }
});

const updateProduct = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const vendorId = req.user.id;
  const ipAddress = req.ip;
  const updateData = req.body;

  const product = await checkProductOwnership(id, vendorId, next);
  delete updateData.vendor;
  delete updateData.createdAt;
  delete updateData._id;

  const updatedProduct = await Product.findByIdAndUpdate(id, updateData, {
    new: true,
    runValidators: true,
  }).populate('school', 'name');

  if (!updatedProduct) {
    return next(new CustomError('Product not found or update failed.', 404));
  }

  AuditLogService.logEvent({
    type: 'INFO_SYSTEM',
    description: `Vendor ${vendorId} updated product: ${updatedProduct.name} (ID: ${updatedProduct._id}).`,
    userId: vendorId,
    details: { productId: updatedProduct._id, updates: updateData },
    ipAddress,
  });

  res.status(200).json({ success: true, message: 'Product updated successfully.', data: updatedProduct });
});

const archiveProduct = [
  param('id').isMongoId().withMessage('Invalid Product ID format.').notEmpty().withMessage('Product ID is required.'),
  validate,
  asyncHandler(async (req, res, next) => {
    const { id: productId } = req.params;
    const vendorId = req.user.id;
    const ipAddress = req.ip;

    const product = await checkProductOwnership(productId, vendorId, next);

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const archivedProduct = await ArchivingService.archiveProduct(productId, vendorId, ipAddress, session);
      await session.commitTransaction();
      session.endSession();
      res.status(200).json({ success: true, message: 'Product archived successfully.', data: archivedProduct });
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      next(error);
    }
  }),
];

const activateProduct = [
  param('id').isMongoId().withMessage('Invalid Product ID format.').notEmpty().withMessage('Product ID is required.'),
  validate,
  asyncHandler(async (req, res, next) => {
    const { id: productId } = req.params;
    const vendorId = req.user.id;
    const ipAddress = req.ip;

    const product = await checkProductOwnership(productId, vendorId, next);

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const activatedProduct = await ArchivingService.activateProduct(productId, vendorId, ipAddress, session);
      await session.commitTransaction();
      session.endSession();
      res.status(200).json({ success: true, message: 'Product activated successfully.', data: activatedProduct });
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      next(error);
    }
  }),
];

const getVendorOrders = asyncHandler(async (req, res, next) => {
  const vendorId = req.user.id;
  const vendorProducts = await Product.find({ vendor: vendorId }).select('_id');
  const productIds = vendorProducts.map((p) => p._id);

  const entitlements = await Entitlement.find({ product: { $in: productIds } })
    .populate('child', 'firstName lastName schoolIdNumber')
    .populate('product', 'name price category')
    .sort('-createdAt');

  res.status(200).json({ success: true, count: entitlements.length, data: entitlements });
});

module.exports = {
  getVendorProducts,
  createProduct,
  updateProduct,
  archiveProduct,
  activateProduct,
  getVendorOrders,
};