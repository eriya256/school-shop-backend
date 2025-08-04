// controllers/adminNotification.controller.js

const mongoose = require('mongoose');
const { param, body } = require('express-validator');
const User = mongoose.model('User');
const School = mongoose.model('School');
const ChildProfile = mongoose.model('ChildProfile');
const Guardianship = mongoose.model('Guardianship');
const NotificationService = require('../services/external/notification.service');
const asyncHandler = require('../utils/asyncHandler');
const CustomError = require('../utils/CustomError');
const { validate } = require('../middleware/validation.middleware');
const { ROLES } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * @desc    Send a notification to all parents of a specific school
 * @route   POST /api/v1/admin/schools/:schoolId/notifications
 * @access  Private (Platform Owner, School Admin)
 */
exports.sendSchoolWideNotification = [
  param('schoolId').isMongoId().withMessage('A valid School ID is required.'),
  body('title').notEmpty().withMessage('A notification title is required.').trim(),
  body('message').notEmpty().withMessage('A notification message is required.').trim(),
  validate,
  asyncHandler(async (req, res, next) => {
    const { schoolId } = req.params;
    const { title, message } = req.body;
    const adminId = req.user.id;

    const school = await School.findById(schoolId);
    if (!school) {
        return next(new CustomError('School not found.', 404));
    }

    // Security Check
    if (req.user.role === ROLES.SCHOOL_ADMIN && req.user.school?.toString() !== schoolId) {
        return next(new CustomError('You are not authorized to send notifications for this school.', 403));
    }

    const childrenInSchool = await ChildProfile.find({ school: schoolId, isArchived: false }).select('_id');
    const childIds = childrenInSchool.map(c => c._id);
    
    const uniqueParentIds = await Guardianship.distinct('guardian', { 
        child: { $in: childIds },
        isArchived: false
    });

    if (uniqueParentIds.length === 0) {
        return res.status(200).json({ success: true, message: 'Notification sent to 0 parents (no active parents found for this school).' });
    }

    const notificationPromises = uniqueParentIds.map(parentId => {
        return NotificationService.createNotification({
            recipientId: parentId,
            type: 'SCHOOL_ANNOUNCEMENT',
            data: {
                schoolName: school.name,
                title: title,
                message: message
            },
            relatedEntity: { id: school._id, model: 'School' }
        });
    });

    await Promise.all(notificationPromises);
    
    logger.info(`Admin ${adminId} sent a notification to ${uniqueParentIds.length} parents of ${school.name}.`);

    res.status(200).json({
        success: true,
        message: `Notification successfully sent to ${uniqueParentIds.length} parents.`
    });
  })
];