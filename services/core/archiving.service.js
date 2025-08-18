const mongoose = require('mongoose');
const User = require('../../models/User.model');
const ChildProfile = require('../../models/ChildProfile.model');
const Guardianship = require('../../models/Guardianship.model');
const Product = require('../../models/Product.model');
const School = require('../../models/School.model');
const Entitlement = require('../../models/Entitlement.model');
const CustomError = require('../../utils/CustomError');
const AuditLogService = require('../external/auditLog.service');
const NotificationService = require('../external/notification.service');
const { ROLES, STATUS_TYPES, ENTITLEMENT_STATUS } = require('../../config/constants');

const isProtectedRole = (user) => {
  return ['PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(user.role);
};

const archiveUser = async (userIdToArchive, actorId, actorRole, ipAddress, session) => {
  const user = await User.findById(userIdToArchive).session(session).populate('profile');
  if (!user) throw new CustomError(`User not found.`, 404);
  if (user.isArchived) throw new CustomError('User is already archived.', 400);

  if (isProtectedRole(user) && (user.role === ROLES.PLATFORM_OWNER || actorRole === ROLES.SCHOOL_ADMIN)) {
    AuditLogService.logEvent({
      type: 'SECURITY_ACCOUNT_ARCHIVE_FAILED',
      description: `User ${actorId} failed to archive protected user ${userIdToArchive}.`,
      userId: actorId,
      ipAddress
    });
    throw new CustomError('Protected user accounts cannot be archived by this user.', 403);
  }

  user.isArchived = true;
  user.isActive = false;
  await user.save({ session });

  await Guardianship.updateMany({ guardian: userIdToArchive }, { $set: { isArchived: true, status: STATUS_TYPES.INACTIVE } }, { session });
  await AuditLogService.logAccountArchive({ userId: userIdToArchive, actorId, ipAddress });

  await NotificationService.sendAccountStatusChange(user._id, 'suspended');

  return user;
};

const activateUser = async (userIdToActivate, actorId, ipAddress, session) => {
  const user = await User.findById(userIdToActivate).session(session).populate('profile');
  if (!user) throw new CustomError(`User not found.`, 404);
  if (!user.isArchived) throw new CustomError('User is not archived.', 400);

  user.isArchived = false;
  user.isActive = true;
  await user.save({ session });

  await Guardianship.updateMany(
    { guardian: userIdToActivate, isPrimary: false },
    { $set: { isArchived: false, status: STATUS_TYPES.ACTIVE } },
    { session }
  );

  await AuditLogService.logAccountActivate({ userId: userIdToActivate, actorId, ipAddress });
  await NotificationService.sendAccountStatusChange(user._id, 'activated');

  return user;
};

const archiveChild = async (childIdToArchive, actorId, ipAddress, session) => {
  console.log('🔧 ArchivingService.archiveChild started');
  console.log('🆔 Child ID:', childIdToArchive);
  console.log('👤 Actor ID:', actorId);
  
  const child = await ChildProfile.findById(childIdToArchive)
    .session(session)
    .populate('school', 'name')
    .populate({ path: 'guardianships', populate: { path: 'guardian' }});

  if (!child) {
    console.log('❌ Child not found in ArchivingService');
    throw new CustomError(`Child not found.`, 404);
  }
  
  if (child.isArchived) {
    console.log('❌ Child is already archived');
    throw new CustomError('Child is already archived.', 400);
  }

  console.log('💰 Checking wallet balance:', child.walletBalance);
  
  // --- THIS IS THE FIX ---
  // Block archiving if child has a positive wallet balance.
  if (child.walletBalance > 0) {
    console.log('💰 Child has wallet balance, cannot archive');
    // This specific error message is crucial for the frontend to detect.
    throw new CustomError(
      `Cannot archive child with remaining wallet balance of ${child.walletCurrency} ${child.walletBalance.toLocaleString()}. Please spend or contact support to settle the balance first.`, 
      400 // 400 Bad Request is the correct status code for a failed business rule.
    );
  }
  // --- END OF FIX ---

  console.log('✅ Wallet balance check passed, proceeding with archive');

  child.isArchived = true;
  child.status = STATUS_TYPES.SUSPENDED;
  await child.save({ session });

  console.log('✅ Child archived successfully');

  // Update guardianships
  await Guardianship.updateMany(
    { child: childIdToArchive }, 
    { $set: { isArchived: true, status: STATUS_TYPES.INACTIVE } }, 
    { session }
  );

  // Cancel any active, future entitlements.
  await Entitlement.updateMany(
    { 
      child: childIdToArchive, 
      status: 'ACTIVE',
      validForDate: { $gte: new Date() } // Only cancel entitlements for today or future dates
    }, 
    { $set: { status: ENTITLEMENT_STATUS.CANCELLED } }, 
    { session }
  );

  console.log('✅ Related records updated');

  // Log audit event
  await AuditLogService.logEvent({
    type: 'SECURITY_ACCOUNT_ARCHIVE',
    description: `Child profile for ${child.firstName} ${child.lastName} was archived by user ${actorId}.`,
    userId: actorId,
    childId: childIdToArchive,
    ipAddress
  });

  console.log('✅ Audit log created');

  // Send notifications
  const platformOwner = await User.findOne({ role: ROLES.PLATFORM_OWNER }).session(session);
  const actor = await User.findById(actorId).session(session);

  if (platformOwner && actor) {
    await NotificationService.createNotification({
      recipientId: platformOwner._id,
      type: 'CHILD_ARCHIVED_BY_PARENT', // This type is now defined in notification.service.js
      data: {
        childName: `${child.firstName} ${child.lastName}`,
        parentEmail: actor.email,
      },
      relatedEntity: { id: child._id, model: 'ChildProfile' }
    }, session);
  }

  const activeGuardians = child.guardianships?.filter(g => g.status === STATUS_TYPES.ACTIVE && g.guardian) || [];
  for (const g of activeGuardians) {
    await NotificationService.sendChildStatusChange(
      g.guardian._id,
      `${child.firstName} ${child.lastName}`,
      'suspended'
    );
  }

  console.log('✅ Notifications sent');
  console.log('🔧 ArchivingService.archiveChild completed');

  return child;
};

const activateChild = async (childIdToActivate, actorId, ipAddress, session) => {
  const child = await ChildProfile.findById(childIdToActivate)
    .session(session)
    .populate('school', 'name')
    .populate('guardianships.guardian', 'email');

  if (!child) throw new CustomError(`Child not found.`, 404);
  if (!child.isArchived) throw new CustomError('Child is not archived.', 400);

  const school = await School.findById(child.school).session(session);
  if (!school || !school.isActive) {
    throw new CustomError(`Cannot activate child because their school, ${school?.name || 'Unknown'}, is inactive.`, 400);
  }

  const primaryGuardianship = await Guardianship.findOne({ child: childIdToActivate, isPrimary: true }).session(session);
  const newStatus = primaryGuardianship ? STATUS_TYPES.ACTIVE : STATUS_TYPES.PRE_ACTIVATED;

  child.isArchived = false;
  child.status = newStatus;
  await child.save({ session });

  await Guardianship.updateMany({ child: childIdToActivate }, { $set: { isArchived: false, status: STATUS_TYPES.ACTIVE } }, { session });

  await AuditLogService.logEvent({
    type: 'SECURITY_ACCOUNT_ACTIVATE',
    description: `Child ${childIdToActivate} activated`,
    userId: actorId,
    childId: childIdToActivate,
    ipAddress,
    details: { newStatus }
  });

  const activeGuardians = child.guardianships?.filter(g => g.status === STATUS_TYPES.ACTIVE && g.guardian) || [];
  for (const g of activeGuardians) {
    await NotificationService.sendChildStatusChange(
      g.guardian._id,
      `${child.firstName} ${child.lastName}`,
      'activated'
    );
  }

  return child;
};

const archiveSchool = async (schoolIdToArchive, actorId, ipAddress, session) => {
  const school = await School.findById(schoolIdToArchive).session(session);
  if (!school) throw new CustomError(`School not found.`, 404);
  if (!school.isActive) throw new CustomError('School is already inactive.', 400);

  school.isActive = false;
  await school.save({ session });

  const childrenInSchool = await ChildProfile.find({ school: schoolIdToArchive, isArchived: false }).session(session);
  for (const child of childrenInSchool) {
    // Note: This will now throw an error if any child has a balance, halting the school archive. This is correct behavior.
    await archiveChild(child._id, actorId, ipAddress, session);
  }

  await Product.updateMany({ school: schoolIdToArchive }, { $set: { isActive: false } }, { session });

  await AuditLogService.logEvent({
    type: 'SECURITY_ACCOUNT_ARCHIVE',
    description: `School ${schoolIdToArchive} archived`,
    userId: actorId,
    schoolId: schoolIdToArchive,
    ipAddress
  });

  return school;
};

const activateSchool = async (schoolIdToActivate, actorId, ipAddress, session) => {
  const school = await School.findById(schoolIdToActivate).session(session);
  if (!school) throw new CustomError(`School not found.`, 404);
  if (school.isActive) throw new CustomError('School is already active.', 400);

  school.isActive = true;
  await school.save({ session });

  const childrenToReactivate = await ChildProfile.find({
    school: schoolIdToActivate,
    isArchived: true,
    status: STATUS_TYPES.SUSPENDED
  }).session(session);

  for (const child of childrenToReactivate) {
    await activateChild(child._id, actorId, ipAddress, session);
  }

  await Product.updateMany({ school: schoolIdToActivate }, { $set: { isActive: true } }, { session });

  await AuditLogService.logEvent({
    type: 'SECURITY_ACCOUNT_ACTIVATE',
    description: `School ${schoolIdToActivate} activated`,
    userId: actorId,
    schoolId: schoolIdToActivate,
    ipAddress
  });

  return school;
};

const archiveProduct = async () => {
  // Placeholder for product archive logic
};

const activateProduct = async () => {
  // Placeholder for product activation logic
};

module.exports = {
  isProtectedRole,
  archiveUser,
  activateUser,
  archiveChild,
  activateChild,
  archiveSchool,
  activateSchool,
  archiveProduct,
  activateProduct
};