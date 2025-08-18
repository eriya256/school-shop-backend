const mongoose = require('mongoose');
const User = mongoose.model('User');
const ChildProfile = mongoose.model('ChildProfile'); // NEW
const Guardianship = mongoose.model('Guardianship');
const MasterOrder = mongoose.model('MasterOrder'); // NEW
const Transaction = mongoose.model('Transaction'); // NEW
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const ArchivingService = require('../services/core/archiving.service');
const { pick } = require('lodash');

/**
 * @desc    Export all data for the currently authenticated user.
 * @route   GET /api/v1/users/me/export-data
 * @access  Private
 */
const exportMyData = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const [
    profile,
    guardianships,
    orders,
    transactions
  ] = await Promise.all([
    User.findById(userId).select('-password -__v').lean(),
    Guardianship.find({ guardian: userId }).select('child role isPrimary').lean(),
    MasterOrder.find({ buyer: userId }).select('-buyer -__v').lean(),
    Transaction.find({ user: userId }).select('-user -__v').sort({ createdAt: -1 }).lean()
  ]);

  const childIds = guardianships.map(g => g.child);
  const children = await ChildProfile.find({ _id: { $in: childIds } }).select('-__v').lean();

  const exportData = {
    exportedAt: new Date().toISOString(),
    profile,
    children,
    guardianships,
    orders,
    transactions,
  };
  
  // Log data export with userAgent
  await AuditLogService.logDataExport(
    userId,
    'USER_PERSONAL_DATA',
    orders.length + transactions.length + guardianships.length,
    userAgent,
    ipAddress
  );
  
  const fileName = `schoolhub-data-export-${userId}-${Date.now()}.json`;

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.status(200).send(JSON.stringify(exportData, null, 2));
});

const updateMe = asyncHandler(async (req, res, next) => {
  const allowedUpdates = ['firstName', 'lastName', 'phone'];
  const updates = pick(req.body, allowedUpdates);

  const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true, runValidators: true });
  res.status(200).json({ success: true, data: user });
});

const updateMyPreferences = asyncHandler(async (req, res, next) => {
  const allowedUpdates = ['notificationPreferences', 'privacySettings'];
  const updates = pick(req.body, allowedUpdates);
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true, runValidators: true });

  // Log preference changes with userAgent
  await AuditLogService.logSystemConfigChange(
    req.user.id,
    'USER_PREFERENCES',
    null, // oldValue not available
    updates,
    userAgent,
    ipAddress
  );

  res.status(200).json({ success: true, data: user });
});

const deleteMe = asyncHandler(async (req, res, next) => {
    const { password } = req.body;
    const userId = req.user.id;
    const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

    if (!password) {
        return next(new CustomError('Password is required to confirm account deletion.', 400));
    }
    
    const user = await User.findById(userId).select('+password');

    if (!user || !(await user.matchPassword(password))) {
        // Log failed self-deletion attempt
        await AuditLogService.logSensitiveOperation(
            userId,
            'SELF_ACCOUNT_DELETION_FAILED',
            { reason: 'Invalid password' },
            userAgent,
            ipAddress
        );
        return next(new CustomError('Incorrect password.', 401));
    }
    
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
        await ArchivingService.archiveUser(userId, userId, req.ip, session);
        
        // Log successful self-deletion
        await AuditLogService.logSensitiveOperation(
            userId,
            'SELF_ACCOUNT_DELETION_SUCCESS',
            { method: 'password_confirmed_archival' },
            userAgent,
            ipAddress,
            session
        );
        
        await session.commitTransaction();

        res.cookie('token', 'none', { expires: new Date(Date.now() + 10 * 1000), httpOnly: true });
        res.status(200).json({ success: true, message: 'Your account has been successfully archived.' });
    } catch (error) {
        await session.abortTransaction();
        next(error);
    } finally {
        session.endSession();
    }
});

const PROTECTED_ROLES = ['PLATFORM_OWNER', 'SCHOOL_ADMIN'];
const hasProtectedRole = (user) => PROTECTED_ROLES.includes(user.role);

const getAllUsers = asyncHandler(async (req, res, next) => {
  let query = {};

  if (req.query.status === 'active') {
    query = { isArchived: false };
  } else if (req.query.status === 'archived') {
    query = { isArchived: true };
  }

  const users = await User.find(query).select('-password');

  res.status(200).json({
    success: true,
    count: users.length,
    data: users.map(user => ({
      _id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      isArchived: user.isArchived,
    })),
  });
});

const getUser = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.params.id).select('-password');
  if (!user || user.isArchived) {
    return next(new CustomError(`User not found with ID of ${req.params.id}`, 404));
  }

  const responseData = {
    _id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    isArchived: user.isArchived,
  };

  res.status(200).json({ success: true, data: responseData });
});

const updateUserRole = asyncHandler(async (req, res, next) => {
  const { id: targetUserId } = req.params;
  const { role: newRole } = req.body;
  const adminId = req.user.id;
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const [targetUser, requestingAdmin] = await Promise.all([
    User.findById(targetUserId),
    User.findById(adminId),
  ]);

  if (!targetUser) {
    return next(new CustomError(`User not found with ID of ${targetUserId}`, 404));
  }

  const allowedRoles = User.schema.path('role').enumValues;
  if (!allowedRoles.includes(newRole)) {
    return next(new CustomError(`Invalid role specified. Allowed roles are: ${allowedRoles.join(', ')}`, 400));
  }

  if (ArchivingService.isProtectedRole(targetUser) && targetUser.role === 'PLATFORM_OWNER') {
    // Log failed attempt with userAgent
    await AuditLogService.logPermissionEscalation(
      adminId,
      targetUserId,
      targetUser.role,
      newRole,
      userAgent,
      ipAddress
    );
    return next(new CustomError('PLATFORM_OWNER role cannot be changed.', 403));
  }

  if (requestingAdmin.role === 'SCHOOL_ADMIN' &&
    (ArchivingService.isProtectedRole(targetUser) || newRole === 'PLATFORM_OWNER')) {
    // Log unauthorized escalation attempt
    await AuditLogService.logPermissionEscalation(
      adminId,
      targetUserId,
      targetUser.role,
      newRole,
      userAgent,
      ipAddress
    );
    return next(new CustomError('SCHOOL_ADMINs cannot change other privileged roles or create PLATFORM_OWNERs.', 403));
  }

  const oldRole = targetUser.role;
  targetUser.role = newRole;
  await targetUser.save({ validateBeforeSave: false });

  // Log successful role change with userAgent
  await AuditLogService.logPermissionEscalation(
    adminId,
    targetUserId,
    oldRole,
    newRole,
    userAgent,
    ipAddress
  );

  res.status(200).json({
    success: true,
    data: {
      _id: targetUser._id,
      firstName: targetUser.firstName,
      lastName: targetUser.lastName,
      email: targetUser.email,
      phone: targetUser.phone,
      role: targetUser.role,
      isActive: targetUser.isActive,
      isArchived: targetUser.isArchived,
    }
  });
});

const archiveUser = asyncHandler(async (req, res, next) => {
  const { id: targetUserId } = req.params;
  const adminId = req.user.id;
  const actorRole = req.user.role;
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const user = await ArchivingService.archiveUser(targetUserId, adminId, actorRole, ipAddress, session);
    
    // Log user archival with userAgent
    await AuditLogService.logSensitiveOperation(
      adminId,
      'ADMIN_USER_ARCHIVAL',
      {
        targetUserId,
        targetUserRole: user.role,
        adminRole: actorRole
      },
      userAgent,
      ipAddress,
      session
    );
    
    await session.commitTransaction();
    res.status(200).json({
      success: true,
      message: 'User account and related records archived successfully.',
      data: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        isArchived: user.isArchived,
      }
    });
  } catch (error) {
    await session.abortTransaction();
    next(error);
  } finally {
    session.endSession();
  }
});

const activateUser = asyncHandler(async (req, res, next) => {
  const { id: targetUserId } = req.params;
  const adminId = req.user.id;
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const user = await ArchivingService.activateUser(targetUserId, adminId, ipAddress, session);
    
    // Log user activation with userAgent
    await AuditLogService.logSensitiveOperation(
      adminId,
      'ADMIN_USER_ACTIVATION',
      {
        targetUserId,
        targetUserRole: user.role
      },
      userAgent,
      ipAddress,
      session
    );
    
    await session.commitTransaction();
    res.status(200).json({
      success: true,
      message: 'User account and related records activated successfully.',
      data: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        isArchived: user.isArchived,
      }
    });
  } catch (error) {
    await session.abortTransaction();
    next(error);
  } finally {
    session.endSession();
  }
});

const deleteUser = asyncHandler(async (req, res, next) => {
  const { id: targetUserId } = req.params;
  const adminId = req.user.id;
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const user = await User.findById(targetUserId);
  if (!user) {
    return next(new CustomError(`User not found with ID of ${targetUserId}`, 404));
  }

  if (ArchivingService.isProtectedRole(user)) {
    // Log failed hard delete attempt
    await AuditLogService.logSensitiveOperation(
      adminId,
      'ATTEMPTED_PROTECTED_USER_HARD_DELETE',
      {
        targetUserId,
        targetUserRole: user.role,
        reason: 'Attempted to hard delete protected role'
      },
      userAgent,
      ipAddress
    );
    return next(new CustomError('Protected user accounts cannot be permanently deleted.', 403));
  }

  const activeManagedChildren = await Guardianship.countDocuments({
    guardian: targetUserId,
    isPrimary: true,
    status: 'ACTIVE',
    isArchived: false,
  });

  if (activeManagedChildren > 0) {
    // Log failed hard delete attempt
    await AuditLogService.logSensitiveOperation(
      adminId,
      'ATTEMPTED_PRIMARY_GUARDIAN_HARD_DELETE',
      {
        targetUserId,
        activeManagedChildren,
        reason: 'Is primary manager of active children'
      },
      userAgent,
      ipAddress
    );
    return next(new CustomError('Cannot permanently delete a user who is a primary manager of active children. Archive first.', 400));
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    await Guardianship.deleteMany({ guardian: targetUserId }).session(session);
    await user.deleteOne({ session });

    // Log successful hard delete with userAgent
    await AuditLogService.logSensitiveOperation(
      adminId,
      'USER_HARD_DELETE_SUCCESS',
      {
        targetUserId,
        targetUserRole: user.role,
        deletedGuardianships: await Guardianship.countDocuments({ guardian: targetUserId })
      },
      userAgent,
      ipAddress,
      session
    );

    await session.commitTransaction();
  } catch (error) {
    await session.abortTransaction();
    // Log failed hard delete
    await AuditLogService.logSensitiveOperation(
      adminId,
      'USER_HARD_DELETE_FAILED',
      {
        targetUserId,
        errorMessage: error.message
      },
      userAgent,
      ipAddress
    );
    return next(new CustomError(`Failed to permanently delete user: ${error.message}`, 500));
  } finally {
    session.endSession();
  }

  res.status(200).json({
    success: true,
    message: 'User account permanently deleted.',
    data: {}
  });
});

module.exports = {
  exportMyData, // NEW EXPORT
  updateMe,
  updateMyPreferences,
  deleteMe,
  getAllUsers,
  getUser,
  updateUserRole,
  archiveUser,
  activateUser,
  deleteUser,
};