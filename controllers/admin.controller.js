// Filename: controllers/admin.controller.js
const mongoose = require('mongoose');
const Papa = require('papaparse');
const crypto = require('crypto');

const User = mongoose.model('User');
const ChildProfile = mongoose.model('ChildProfile');
const Guardianship = mongoose.model('Guardianship');
const School = mongoose.model('School');
const Token = mongoose.model('Token');

const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const NotificationService = require('../services/external/notification.service');
const ArchivingService = require('../services/core/archiving.service');
const SettlementService = require('../services/core/settlement.service');
const logger = require('../utils/logger');

const { validate } = require('../middleware/validation.middleware');
const { body, param } = require('express-validator');
const { schoolValidationRules, validateObject } = require('../services/core/validation.service');
const { ROLES } = require('../config/constants');

const createSchool = [
  ...schoolValidationRules(),
  validate,
  asyncHandler(async (req, res) => {
    const school = await School.create(req.body);
    res.status(201).json({ success: true, message: 'School created successfully.', data: school });
  })
];

const updateSchool = [
  param('id').isMongoId().withMessage('Invalid School ID.'),
  validate,
  asyncHandler(async (req, res, next) => {
    const school = await School.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!school) return next(new CustomError(`School not found with id of ${req.params.id}`, 404));
    res.status(200).json({ success: true, data: school });
  })
];

const getAllSchools = asyncHandler(async (req, res) => {
  const schools = await School.find();
  res.status(200).json({ success: true, count: schools.length, data: schools });
});

const getPlatformStats = asyncHandler(async (req, res) => {
  const [usersCount, childrenCount, schoolsCount, activeGuardianships] = await Promise.all([
    User.countDocuments({ isArchived: false }),
    ChildProfile.countDocuments({ isArchived: false }),
    School.countDocuments({ isActive: true }),
    Guardianship.countDocuments({ status: 'ACTIVE', isArchived: false }),
  ]);
  res.status(200).json({ success: true, data: { users: usersCount, children: childrenCount, schools: schoolsCount, activeGuardianships } });
});

const archiveSchool = [
  param('id').isMongoId(),
  validate,
  asyncHandler(async (req, res, next) => {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const school = await ArchivingService.archiveSchool(req.params.id, req.user.id, req.ip, session);
      await session.commitTransaction();
      res.status(200).json({ success: true, message: 'School archived.', data: school });
    } catch (error) {
      await session.abortTransaction();
      next(error);
    } finally {
      session.endSession();
    }
  })
];

const activateSchool = [
  param('id').isMongoId(),
  validate,
  asyncHandler(async (req, res, next) => {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const school = await ArchivingService.activateSchool(req.params.id, req.user.id, req.ip, session);
      await session.commitTransaction();
      res.status(200).json({ success: true, message: 'School activated.', data: school });
    } catch (error) {
      await session.abortTransaction();
      next(error);
    } finally {
      session.endSession();
    }
  })
];

const createChildAndPrimaryGuardian = asyncHandler(async (req, res, next) => {
  const {
    schoolId, childFirstName, childLastName, dateOfBirth, gender,
    schoolIdNumber, grade, walletPin, primaryGuardianEmail, initialWalletBalance
  } = req.body;

  const adminId = req.user.id;
  const ipAddress = req.ip;
  const userAgent = req.headers['user-agent'];

  if (!schoolId || !childFirstName || !childLastName || !dateOfBirth || !gender || !schoolIdNumber || !grade || !walletPin || !primaryGuardianEmail) {
    return next(new CustomError('Please provide all required child and guardian details.', 400));
  }

  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const school = await School.findById(schoolId).session(session);
    if (!school) throw new CustomError(`School with ID ${schoolId} not found.`, 404);

    let primaryGuardianUser = await User.findOne({ email: primaryGuardianEmail.toLowerCase() }).session(session);
    let parentWasCreated = false;

    if (!primaryGuardianUser) {
      logger.info(`Primary guardian ${primaryGuardianEmail} not found. Creating new user account.`);
      const tempPassword = crypto.randomBytes(12).toString('hex');
      const nameParts = primaryGuardianEmail.split('@')[0].split(/[._-]/);
      const firstName = nameParts[0] ? (nameParts[0].charAt(0).toUpperCase() + nameParts[0].slice(1)) : 'Parent';
      const lastName = nameParts[1] ? (nameParts[1].charAt(0).toUpperCase() + nameParts[1].slice(1)) : 'User';

      [primaryGuardianUser] = await User.create([{
        email: primaryGuardianEmail.toLowerCase(),
        password: tempPassword,
        firstName: firstName,
        lastName: lastName,
        phone: '0000000000',
        role: ROLES.PARENT,
      }], { session });
      parentWasCreated = true;
      logger.info(`Created new parent user: ${primaryGuardianUser.email} with ID: ${primaryGuardianUser._id}`);
    }

    const [newChild] = await ChildProfile.create([{
      school: schoolId,
      firstName: childFirstName,
      lastName: childLastName,
      dateOfBirth,
      gender,
      schoolIdNumber,
      grade,
      walletPin,
      walletBalance: initialWalletBalance || 0,
      walletCurrency: school.currency || 'UGX',
    }], { session });

    const [newGuardianship] = await Guardianship.create([{
      guardian: primaryGuardianUser._id,
      child: newChild._id,
      role: 'Manager',
      isPrimary: true,
      status: 'ACTIVE'
    }], { session });

    logger.info(`Created guardianship ${newGuardianship._id} linking parent ${primaryGuardianUser._id} to child ${newChild._id}`);

    const [activationToken] = await Token.create([{
      token: Math.random().toString(36).substring(2, 10).toUpperCase(),
      child: newChild._id,
      type: 'childActivation',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }], { session });

    await session.commitTransaction();

    AuditLogService.logChildSeeding({
      adminId, 
      childId: newChild._id, 
      schoolId, 
      ipAddress, 
      userAgent,
      details: { activationToken: activationToken.token, primaryGuardianId: primaryGuardianUser._id }
    });
    
    await NotificationService.createNotification({
      recipientId: primaryGuardianUser._id,
      type: 'CHILD_ACTIVATED',
      data: { childName: `${newChild.firstName} ${newChild.lastName}`, schoolName: school.name, activationToken: activationToken.token },
      relatedEntity: { id: newChild._id, model: 'ChildProfile' }
    });

    res.status(201).json({
      success: true,
      message: 'Child profile and primary guardianship created successfully.',
      data: {
        childId: newChild._id,
        activationToken: activationToken.token,
        parentCreated: parentWasCreated
      }
    });

  } catch (error) {
    await session.abortTransaction();
    logger.error(`Failed to create child and guardian: ${error.message}`, error);
    if (error.code === 11000) {
      return next(new CustomError(`A duplicate record already exists. Please check the child's details.`, 400));
    }
    return next(new CustomError(`Failed to seed child: ${error.message}`, 500));
  } finally {
    session.endSession();
  }
});

const getAllChildrenAdmin = asyncHandler(async (req, res, next) => {
  try {
    const query = {};
    if (req.query.schoolId && mongoose.Types.ObjectId.isValid(req.query.schoolId)) {
      query.school = req.query.schoolId;
    }

    const children = await ChildProfile.find(query)
      .populate('school', 'name city')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: children.length,
      data: children,
    });
  } catch (error) {
    console.error('[Admin] Error in getAllChildrenAdmin:', error);
    next(new CustomError('Failed to retrieve student directory.', 500));
  }
});

const validateBulkSchoolImport = asyncHandler(async (req, res, next) => {
  if (!req.file) return next(new CustomError('No CSV file uploaded.', 400));

  const csv = req.file.buffer.toString('utf8');
  const parsed = Papa.parse(csv, { header: true, skipEmptyLines: true });

  const validRows = [], invalidRows = [];
  let rowIndex = 1;

  for (const row of parsed.data) {
    rowIndex++;
    const result = await validateObject(row, schoolValidationRules);
    if (result.isValid) {
      validRows.push(row);
    } else {
      invalidRows.push({ rowNumber: rowIndex, data: row, errors: result.errors.map(e => e.msg).join(', ') });
    }
  }

  res.status(200).json({ success: true, data: { validRows, invalidRows } });
});

const commitBulkSchoolImport = asyncHandler(async (req, res, next) => {
  const { validRows } = req.body;
  if (!Array.isArray(validRows) || validRows.length === 0) {
    return next(new CustomError('No valid school data provided to commit.', 400));
  }

  const nameSet = new Set(validRows.map(row => row.name));
  const existing = await School.find({ name: { $in: Array.from(nameSet) } }).select('name');

  if (existing.length > 0) {
    return next(new CustomError(`Already exists: ${existing.map(s => s.name).join(', ')}`, 400));
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await School.insertMany(validRows, { session });
    await session.commitTransaction();
    res.status(201).json({ success: true, message: `${validRows.length} schools imported successfully.` });
  } catch (err) {
    await session.abortTransaction();
    next(new CustomError(`Failed to commit bulk import: ${err.message}`, 500));
  } finally {
    session.endSession();
  }
});

const runVendorSettlement = [
  asyncHandler(async (req, res, next) => {
    // ...
  })
];

const getSettlementReport = [
  param('batchId').notEmpty().withMessage('A Batch ID is required.'),
  validate,
  asyncHandler(async (req, res, next) => {
    // ...
  })
];

const sendSchoolNotification = [
  param('schoolId').isMongoId().withMessage('Invalid School ID.'),
  validate,
  asyncHandler(async (req, res, next) => {
    const { schoolId } = req.params;
    const { message, title } = req.body;
    const actorId = req.user.id;

    if (!message || !title) {
      return next(new CustomError('Title and message are required.', 400));
    }

    const school = await School.findById(schoolId);
    if (!school) {
      return next(new CustomError(`School not found with id of ${schoolId}`, 404));
    }

    if (req.user.role !== ROLES.PLATFORM_OWNER && req.user.role !== ROLES.SCHOOL_ADMIN) {
      return next(new CustomError('Not authorized to send school notifications.', 403));
    }

    try {
      const childProfiles = await ChildProfile.find({ school: schoolId, isArchived: false })
        .populate({
          path: 'guardianships',
          match: { status: 'ACTIVE', isArchived: false },
          populate: {
            path: 'guardian',
            select: '_id email firstName lastName notificationPreferences'
          }
        });

      const guardianIds = new Set();
      childProfiles.forEach(child => {
        child.guardianships?.forEach(guardianship => {
          if (guardianship.guardian?._id) {
            guardianIds.add(guardianship.guardian._id.toString());
          }
        });
      });

      const uniqueGuardianIds = Array.from(guardianIds);

      if (uniqueGuardianIds.length === 0) {
        return next(new CustomError('No active guardians found for this school.', 404));
      }

      const notificationPromises = uniqueGuardianIds.map(guardianId => 
        NotificationService.createNotification({
          recipientId: guardianId,
          type: 'SCHOOL_ANNOUNCEMENT',
          data: {
            schoolName: school.name,
            message: message,
            title: title
          },
          relatedEntity: { id: schoolId, model: 'School' }
        })
      );

      await Promise.all(notificationPromises);

      await AuditLogService.logAction({
        actorId,
        action: 'SEND_SCHOOL_NOTIFICATION',
        resourceType: 'School',
        resourceId: schoolId,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        details: {
          title,
          message,
          recipientCount: uniqueGuardianIds.length,
          schoolName: school.name
        }
      });

      res.status(200).json({
        success: true,
        message: `Notification sent to ${uniqueGuardianIds.length} guardians.`,
        data: {
          schoolId,
          schoolName: school.name,
          recipientCount: uniqueGuardianIds.length,
          title,
          message
        }
      });

    } catch (error) {
      logger.error(`Failed to send school notification: ${error.message}`, error);
      return next(new CustomError('Failed to send school notification.', 500));
    }
  })
];

// --- ADD THIS NEW FUNCTION ---
const getSchoolGrades = asyncHandler(async (req, res, next) => {
  const school = await School.findById(req.params.schoolId).select('availableGrades name');
  if (!school) {
    return next(new CustomError('School not found', 404));
  }
  res.status(200).json({
    success: true,
    data: school.availableGrades,
  });
});

module.exports = {
  createSchool,
  updateSchool,
  getAllSchools,
  getPlatformStats,
  archiveSchool,
  activateSchool,
  createChildAndPrimaryGuardian,
  getAllChildrenAdmin,
  validateBulkSchoolImport,
  commitBulkSchoolImport,
  runVendorSettlement,
  getSettlementReport,
  sendSchoolNotification,
  getSchoolGrades, // <-- NEW EXPORT
};