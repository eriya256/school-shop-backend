const { v4: uuidv4 } = require('uuid');
const Transaction = require('../../models/Transaction.model');
const logger = require('../../utils/logger');
const mongoose = require('mongoose');

class AuditLogService {
  static async logEvent({ type, description, userId, childId, schoolId, ipAddress, userAgent, details = {} }) {
    try {
      const transactionRecord = {
        transactionId: uuidv4(),
        type,
        description,
        user: userId ? new mongoose.Types.ObjectId(userId) : undefined,
        child: childId ? new mongoose.Types.ObjectId(childId) : undefined,
        school: schoolId ? new mongoose.Types.ObjectId(schoolId) : undefined,
        ipAddress,
        userAgent,
        details,
      };

      await Transaction.create(transactionRecord);
      logger.debug(`Audit event logged: ${type} - ${description} (User: ${userId || 'N/A'})`);
    } catch (error) {
      logger.error('Failed to write audit log event to Transaction model:', {
        type,
        description,
        error: error.message,
        stack: error.stack,
        originalError: error.errors,
      });
    }
  }

  static async logLogin({ userId, ipAddress, userAgent, success }) {
    const description = success ? 'User successfully logged in.' : 'User failed to log in.';
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_LOGIN',
      description,
      userId,
      ipAddress,
      userAgent,
      details: { success },
    });
  }

  static async logLogout({ userId, ipAddress, userAgent }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_LOGOUT',
      description: 'User logged out.',
      userId,
      ipAddress,
      userAgent,
    });
  }

  static async logGuardianInvite({ inviterId, inviteeId, childId, role, ipAddress }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_GUARDIAN_INVITE',
      description: `Guardian invited: User ${inviterId} invited user ${inviteeId} as ${role} for child ${childId}.`,
      userId: inviterId,
      childId,
      details: { inviteeId, role },
      ipAddress,
    });
  }

  static async logGuardianRoleChange({ actorId, targetGuardianId, childId, oldRole, newRole, ipAddress }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_ROLE_CHANGE',
      description: `Guardian role changed: User ${actorId} changed role of user ${targetGuardianId} from ${oldRole} to ${newRole} for child ${childId}.`,
      userId: actorId,
      childId,
      details: { targetGuardianId, oldRole, newRole },
      ipAddress,
    });
  }

  static async logGuardianRemoved({ actorId, targetGuardianId, childId, ipAddress }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_ACCOUNT_ARCHIVE',
      description: `Guardian removed: User ${actorId} removed ${targetGuardianId} from child ${childId}.`,
      userId: actorId,
      childId,
      details: { removedGuardianId: targetGuardianId },
      ipAddress,
    });
  }

  static async logChildSeeding({ adminId, childId, schoolId, ipAddress, userAgent, details }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_CHILD_SEEDING',
      description: `Admin ${adminId} seeded child ${childId}.`,
      userId: adminId,
      childId,
      schoolId,
      ipAddress,
      userAgent,
      details,
    });
  }

  static async logChildSeedingFailed({ adminId, schoolId, ipAddress, userAgent, details }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_CHILD_SEEDING_FAILED',
      description: `Admin ${adminId} failed to seed child.`,
      userId: adminId,
      schoolId,
      ipAddress,
      userAgent,
      details,
    });
  }

  static async logPinFailure({ userId, childId, ipAddress, details }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_PIN_FAILURE',
      description: `Failed PIN attempt for child ${childId}.`,
      userId,
      childId,
      ipAddress,
      details,
    });
  }

  static async logAccountArchive({ userId, actorId, ipAddress, userAgent, details }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_ACCOUNT_ARCHIVE',
      description: `User account archived: ${userId}.`,
      userId: actorId,
      details: { ...details, targetUserId: userId },
      ipAddress,
      userAgent,
    });
  }

  static async logAccountActivate({ userId, actorId, ipAddress, userAgent, details }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_ACCOUNT_ACTIVATE',
      description: `User account activated: ${userId}.`,
      userId: actorId,
      details: { ...details, targetUserId: userId },
      ipAddress,
      userAgent,
    });
  }

  static async logHardDelete({ userId, actorId, ipAddress, userAgent, details }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'SECURITY_ACCOUNT_HARD_DELETE',
      description: `User account permanently deleted: ${userId}.`,
      userId: actorId,
      details: { ...details, targetUserId: userId },
      ipAddress,
      userAgent,
    });
  }

  static async logOrderCreation({ userId, childId, orderId, totalAmount, currency, ipAddress, details }) {
    // --- THIS IS THE FIX: Added await ---
    await AuditLogService.logEvent({
      type: 'FINANCIAL_PURCHASE',
      description: `Order ${orderId} created for child ${childId}.`,
      userId,
      childId,
      details: { ...details, orderId, totalAmount, currency },
      ipAddress,
    });
  }
}

module.exports = AuditLogService;