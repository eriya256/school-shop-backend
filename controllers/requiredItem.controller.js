const mongoose = require('mongoose');
const RequiredItem = mongoose.model('RequiredItem');
const School = mongoose.model('School');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const NotificationService = require('../services/external/notification.service');

const checkAdminAuthorizationForSchool = async (req, schoolId, next) => {
    if (req.user.role === 'PLATFORM_OWNER') {
        return true;
    }

    if (req.user.role === 'SCHOOL_ADMIN') {
        return true;
    }

    AuditLogService.logEvent({
        type: 'SECURITY_ACCESS_VIOLATION',
        description: `User ${req.user.id} (role: ${req.user.role}) attempted unauthorized access to required item management for school ${schoolId}.`,
        userId: req.user.id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        details: { action: req.method, resource: 'RequiredItem', schoolId: schoolId }
    });
    return next(new CustomError('You are not authorized to manage required items for this school.', 403));
};

const createRequiredItem = asyncHandler(async (req, res, next) => {
  const { school, name, description, category, academicYear, isCurrentlyRequired, grade, quantity } = req.body;
  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!school || !name || !category || !grade || !academicYear || quantity == null) {
    return next(new CustomError('Missing required fields: school, name, category, grade, academicYear, quantity.', 400));
  }

  await checkAdminAuthorizationForSchool(req, school, next);

  const targetSchool = await School.findById(school);
  if (!targetSchool || !targetSchool.isActive) {
      return next(new CustomError(`School with ID ${school} not found or is inactive.`, 404));
  }

  try {
      const requiredItem = await RequiredItem.create(req.body);

      AuditLogService.logEvent({
          type: 'INFO_REQUIRED_ITEM',
          description: `User ${actorId} created new required item: ${name} (ID: ${requiredItem._id}).`,
          userId: actorId,
          schoolId: school,
          ipAddress,
          details: { itemId: requiredItem._id, itemName: name, category, academicYear }
      });

      await NotificationService.sendNewRequiredItemNotification(
          actorId,
          targetSchool.name,
          requiredItem.name,
          requiredItem.grade,
          requiredItem.description
      );

      res.status(201).json({
          success: true,
          data: requiredItem,
      });
  } catch (error) {
      if (error.code === 11000) {
          return next(new CustomError(`A required item with the same name and category already exists for this school.`, 400));
      }
      AuditLogService.logEvent({
          type: 'ERROR_SYSTEM',
          description: `Failed to create required item for user ${actorId}: ${error.message}.`,
          userId: actorId,
          schoolId: school,
          ipAddress,
          details: { error: error.message, stack: error.stack, reqBody: req.body }
      });
      next(error);
  }
});

const getAllRequiredItems = asyncHandler(async (req, res, next) => {
  const query = { isArchived: false };

  if (req.query.schoolId) { query.school = req.query.schoolId; }
  if (req.query.category) { query.category = req.query.category; }
  if (req.query.academicYear) { query.academicYear = req.query.academicYear; }
  if (req.query.isCurrentlyRequired) { query.isCurrentlyRequired = req.query.isCurrentlyRequired === 'true'; }
  if (req.query.search) { query.name = { $regex: req.query.search, $options: 'i' }; }

  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const startIndex = (page - 1) * limit;

  const total = await RequiredItem.countDocuments(query);
  const requiredItems = await RequiredItem.find(query)
    .populate('school', 'name city')
    .skip(startIndex)
    .limit(limit);

  res.status(200).json({
    success: true,
    count: requiredItems.length,
    total: total,
    pagination: {
        next: (page * limit < total) ? { page: page + 1, limit: limit } : undefined,
        prev: (startIndex > 0) ? { page: page - 1, limit: limit } : undefined,
    },
    data: requiredItems,
  });
});

// NEW FUNCTION: Get required items for a specific child
const getRequiredItemsForChild = asyncHandler(async (req, res, next) => {
  const { schoolId, grade } = req.query;

  if (!schoolId) {
    return next(new CustomError('School ID is required', 400));
  }

  // Build query
  const query = {
    school: schoolId,
    isCurrentlyRequired: true,
    isArchived: false
  };

  // Add grade filter if provided
  if (grade) {
    query.$or = [
      { grade: grade },
      { grade: { $exists: false } }, // Include items without specific grade
      { grade: null }
    ];
  }

  try {
    const requiredItems = await RequiredItem.find(query)
      .populate('school', 'name city')
      .sort({ category: 1, name: 1 });

    console.log(`📋 Found ${requiredItems.length} required items for school ${schoolId}, grade ${grade || 'any'}`);

    return res.status(200).json({
      success: true,
      count: requiredItems.length,
      data: requiredItems
    });

  } catch (error) {
    console.error('Error fetching required items:', error);
    return next(new CustomError('Failed to fetch required items', 500));
  }
});

const getRequiredItem = asyncHandler(async (req, res, next) => {
  const requiredItem = await RequiredItem.findById(req.params.id)
    .populate('school', 'name');

  if (!requiredItem || requiredItem.isArchived) {
    return next(new CustomError(`Required item not found or is archived with id of ${req.params.id}`, 404));
  }

  res.status(200).json({
    success: true,
    data: requiredItem,
  });
});

const updateRequiredItem = asyncHandler(async (req, res, next) => {
  let requiredItem = await RequiredItem.findById(req.params.id).populate('school', 'name');
  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!requiredItem || requiredItem.isArchived) {
    return next(new CustomError(`Required item not found or is archived with id of ${req.params.id}`, 404));
  }

  await checkAdminAuthorizationForSchool(req, requiredItem.school.toString(), next);

  if (req.body.school && req.body.school !== requiredItem.school.toString()) {
      return next(new CustomError('Cannot change the associated school of a required item.', 400));
  }

  requiredItem = await RequiredItem.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  AuditLogService.logEvent({
      type: 'INFO_REQUIRED_ITEM',
      description: `User ${actorId} updated required item: ${requiredItem.name} (ID: ${requiredItem._id}).`,
      userId: actorId,
      schoolId: requiredItem.school,
      ipAddress,
      details: { itemId: requiredItem._id, updates: req.body }
  });

  res.status(200).json({
    success: true,
    data: requiredItem,
  });
});

const deleteRequiredItemSoft = asyncHandler(async (req, res, next) => {
  const requiredItem = await RequiredItem.findById(req.params.id).populate('school', 'name');
  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!requiredItem || requiredItem.isArchived) {
    return next(new CustomError(`Required item not found or already archived with id of ${req.params.id}`, 404));
  }

  await checkAdminAuthorizationForSchool(req, requiredItem.school.toString(), next);

  requiredItem.isArchived = true;
  requiredItem.isCurrentlyRequired = false;
  await requiredItem.save({ validateBeforeSave: false });

  AuditLogService.logEvent({
      type: 'INFO_REQUIRED_ITEM_ARCHIVE',
      description: `User ${actorId} archived required item: ${requiredItem.name} (ID: ${requiredItem._id}).`,
      userId: actorId,
      schoolId: requiredItem.school,
      ipAddress,
      details: { itemId: requiredItem._id }
  });

  res.status(200).json({
    success: true,
    message: 'Required item archived successfully.',
    data: {},
  });
});

const activateRequiredItem = asyncHandler(async (req, res, next) => {
  const requiredItem = await RequiredItem.findById(req.params.id).populate('school', 'name');
  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!requiredItem) {
    return next(new CustomError(`Required item not found with id of ${req.params.id}`, 404));
  }

  await checkAdminAuthorizationForSchool(req, requiredItem.school.toString(), next);

  if (!requiredItem.isArchived) {
      return next(new CustomError('Required item is not archived.', 400));
  }

  requiredItem.isArchived = false;
  requiredItem.isCurrentlyRequired = true;
  await requiredItem.save({ validateBeforeSave: false });

  AuditLogService.logEvent({
      type: 'INFO_REQUIRED_ITEM_ACTIVATE',
      description: `User ${actorId} activated required item: ${requiredItem.name} (ID: ${requiredItem._id}).`,
      userId: actorId,
      schoolId: requiredItem.school,
      ipAddress,
      details: { itemId: requiredItem._id }
  });

  res.status(200).json({
    success: true,
    message: 'Required item activated successfully.',
    data: requiredItem,
  });
});

module.exports = {
  createRequiredItem,
  getAllRequiredItems,
  getRequiredItem,
  updateRequiredItem,
  deleteRequiredItemSoft,
  activateRequiredItem,
  getRequiredItemsForChild, // ADD THIS NEW EXPORT
};