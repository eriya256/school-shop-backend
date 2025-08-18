const mongoose = require('mongoose');
const User = mongoose.model('User');
const Guardianship = mongoose.model('Guardianship');
const ChildProfile = require('../models/ChildProfile.model');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const NotificationService = require('../services/external/notification.service');

const inviteGuardian = asyncHandler(async (req, res, next) => {
  const { childId, inviteeEmail, role } = req.body;
  const inviterId = req.user.id;
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const inviterGuardianship = await Guardianship.findOne({ child: childId, guardian: inviterId });
  if (!inviterGuardianship || inviterGuardianship.role !== 'Manager') {
    return next(new CustomError('Only a child\'s Manager can invite other guardians.', 403));
  }

  const invitee = await User.findOne({ email: inviteeEmail });
  if (!invitee) {
    return next(new CustomError(`User with email ${inviteeEmail} not found. They must register first.`, 404));
  }
    
  const existingGuardianship = await Guardianship.findOne({ child: childId, guardian: invitee._id });
  if (existingGuardianship) {
    return next(new CustomError('This user is already a guardian for this child.', 400));
  }
  
  const newGuardianship = await Guardianship.create({
    child: childId,
    guardian: invitee._id,
    role: role || 'Contributor',
    status: 'ACTIVE'
  });

  // Log with userAgent and ipAddress
  await AuditLogService.logGuardianInvite(
    inviterId,
    inviteeEmail,
    childId,
    newGuardianship.role,
    userAgent,
    ipAddress
  );

  const child = await ChildProfile.findById(childId);
  await NotificationService.createNotification({
    recipientId: inviterId,
    type: 'GUARDIAN_ADDED',
    data: {
      inviteeName: `${invitee.firstName} ${invitee.lastName}`,
      role: newGuardianship.role,
      childName: `${child.firstName} ${child.lastName}`
    },
    relatedEntity: { id: childId, model: 'ChildProfile' }
  });

  res.status(201).json({
    success: true,
    data: newGuardianship
  });
});

const manageGuardianRole = asyncHandler(async (req, res, next) => {
  const { childId, targetGuardianId, newRole } = req.body;
  const requesterId = req.user.id;
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const requesterGuardianship = await Guardianship.findOne({ child: childId, guardian: requesterId });
  if (!requesterGuardianship || requesterGuardianship.role !== 'Manager') {
    return next(new CustomError('Only a child\'s Manager can modify roles.', 403));
  }

  const targetGuardianship = await Guardianship.findOne({ child: childId, guardian: targetGuardianId });
  if (!targetGuardianship) {
    return next(new CustomError('The specified user is not a guardian for this child.', 404));
  }

  if (targetGuardianship.isPrimary) {
    // Log failed attempt with userAgent
    await AuditLogService.logSensitiveOperation(
      requesterId,
      'ATTEMPTED_PRIMARY_GUARDIAN_ROLE_CHANGE',
      {
        targetGuardianId,
        childId,
        oldRole: targetGuardianship.role,
        attemptedNewRole: newRole,
        status: 'FAILED',
        reason: 'Attempted to change role of primary guardian'
      },
      userAgent,
      ipAddress
    );
    return next(new CustomError('Primary guardians cannot be modified or removed.', 403));
  }

  const oldRole = targetGuardianship.role;
  targetGuardianship.role = newRole;
  await targetGuardianship.save();

  // Log successful role change with userAgent
  await AuditLogService.logGuardianRoleChange(
    requesterId,
    childId,
    oldRole,
    newRole,
    userAgent,
    ipAddress
  );

  res.status(200).json({
    success: true,
    data: targetGuardianship
  });
});

const removeGuardian = asyncHandler(async (req, res, next) => {
  const { childId, targetGuardianId } = req.body;
  const requesterId = req.user.id;
  const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);

  const requesterGuardianship = await Guardianship.findOne({ child: childId, guardian: requesterId });
  if (!requesterGuardianship || requesterGuardianship.role !== 'Manager') {
    return next(new CustomError('Only a child\'s Manager can remove guardians.', 403));
  }

  const targetGuardianship = await Guardianship.findOne({ child: childId, guardian: targetGuardianId });
  if (!targetGuardianship) {
    return next(new CustomError('The specified user is not a guardian for this child.', 404));
  }

  if (targetGuardianship.isPrimary) {
    // Log failed attempt with userAgent
    await AuditLogService.logSensitiveOperation(
      requesterId,
      'ATTEMPTED_PRIMARY_GUARDIAN_REMOVAL',
      {
        targetGuardianId,
        childId,
        status: 'FAILED',
        reason: 'Attempted to remove primary guardian'
      },
      userAgent,
      ipAddress
    );
    return next(new CustomError('Primary guardians cannot be modified or removed.', 403));
  }

  targetGuardianship.isArchived = true;
  targetGuardianship.status = 'INACTIVE';
  await targetGuardianship.save();

  // Log successful guardian removal with userAgent
  await AuditLogService.logSensitiveOperation(
    requesterId,
    'GUARDIAN_REMOVAL',
    {
      targetGuardianId,
      childId,
      status: 'SUCCESS',
      previousRole: targetGuardianship.role
    },
    userAgent,
    ipAddress
  );

  res.status(200).json({
    success: true,
    message: 'Guardian relationship inactivated successfully.',
    data: {}
  });
});

module.exports = {
  inviteGuardian,
  manageGuardianRole,
  removeGuardian
};