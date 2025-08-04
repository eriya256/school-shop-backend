// backend/controllers/child.controller.js
const mongoose = require('mongoose');
const ChildProfile = mongoose.model('ChildProfile');
const Guardianship = mongoose.model('Guardianship');
const Token = mongoose.model('Token');
const User = mongoose.model('User');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const ArchivingService = require('../services/core/archiving.service');
const { validate } = require('../middleware/validation.middleware');
const { idValidator, updateChildProfileValidator } = require('../utils/validators/child.validator');
const { ROLES } = require('../config/constants');

const getAllChildrenForGuardian = asyncHandler(async (req, res, next) => {
    const guardianships = await Guardianship.find({ 
        guardian: req.user.id, 
        isArchived: false, 
        status: 'ACTIVE' 
    }).select('child');

    if (!guardianships || guardianships.length === 0) {
        return res.status(200).json({ success: true, count: 0, data: [] });
    }

    const childIds = guardianships.map(g => g.child);

    const children = await ChildProfile.find({ '_id': { $in: childIds }, isArchived: false })
      .populate('school', 'name city')
      .populate({
        path: 'guardianships',
        populate: {
          path: 'guardian',
          select: 'firstName lastName email _id'
        }
      });
      
    res.status(200).json({ success: true, count: children.length, data: children });
});

const getChild = [
  idValidator,
  validate,
  asyncHandler(async (req, res, next) => {
    const childId = req.params.id;
    const guardianId = req.user.id;
    const userRole = req.user.role;

    const guardianship = await Guardianship.findOne({ child: childId, guardian: guardianId, isArchived: false });
    if (!guardianship && ![ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN].includes(userRole)) {
      return next(new CustomError('You are not authorized to view this child\'s profile', 403));
    }
    const child = await ChildProfile.findById(childId)
      .populate('school', 'name')
      .populate({ path: 'guardianships', populate: { path: 'guardian', select: 'firstName lastName email phone' }});

    if (!child || child.isArchived) {
      return next(new CustomError(`Child not found or is inactive with id of ${childId}`, 404));
    }

    res.status(200).json({ success: true, data: child });
  })
];

const updateChildProfile = [
  updateChildProfileValidator,
  validate,
  asyncHandler(async (req, res, next) => {
    console.log('🔄 ====== UPDATE CHILD PROFILE CONTROLLER STARTED ======');
    console.log('📅 Timestamp:', new Date().toISOString());
    console.log('🆔 Child ID from params:', req.params.id);
    console.log('👤 User ID from auth:', req.user.id);
    console.log('🔐 User role from auth:', req.user.role);
    console.log('📝 Request body:', req.body);
    
    const childId = req.params.id;
    const actorId = req.user.id;
    const userRole = req.user.role;
    const { firstName, lastName, grade } = req.body;

    try {
      console.log('🔍 Searching for child...');
      const child = await ChildProfile.findById(childId);
      
      if (!child || child.isArchived) {
        console.log('❌ Child not found or is archived');
        return next(new CustomError(`Child not found or is inactive with id of ${childId}`, 404));
      }
      
      console.log('✅ Child found:', child.firstName, child.lastName);

      if (userRole === ROLES.PLATFORM_OWNER || userRole === ROLES.SCHOOL_ADMIN) {
        console.log('✅ Permission granted - User is PLATFORM_OWNER or SCHOOL_ADMIN');
      } else if (userRole === ROLES.MANAGER || userRole === ROLES.PARENT) {
        console.log(`🔍 Checking guardianship for ${userRole} role...`);
        const guardianship = await Guardianship.findOne({ 
          child: childId, 
          guardian: actorId,
          isArchived: false,
          status: 'ACTIVE'
        });
        
        console.log('👨‍👩‍👧‍👦 Found guardianship:', guardianship);
        
        if (!guardianship) {
          console.log(`❌ No active guardianship found for ${userRole}`);
          return next(new CustomError('You do not have permission to perform this action', 403));
        }
        
        if (guardianship.role !== 'Manager' && guardianship.role !== 'Parent') {
          console.log('❌ Guardianship role insufficient:', guardianship.role);
          return next(new CustomError('You do not have permission to perform this action', 403));
        }
        
        console.log('✅ Permission granted - Valid guardianship with role:', guardianship.role);
      } else {
        console.log('❌ Insufficient role for update:', userRole);
        return next(new CustomError('You do not have permission to perform this action', 403));
      }

      const updateData = {};
      if (firstName !== undefined) updateData.firstName = firstName;
      if (lastName !== undefined) updateData.lastName = lastName;
      if (grade !== undefined) updateData.grade = grade;
      
      console.log('🔄 Updating child with data:', updateData);

      const updatedChild = await ChildProfile.findByIdAndUpdate(
        childId,
        updateData,
        { 
          new: true, 
          runValidators: true 
        }
      ).populate('school', 'name city')
       .populate({
         path: 'guardianships',
         populate: {
           path: 'guardian',
           select: 'firstName lastName email _id'
         }
       });

      console.log('✅ Child updated successfully:', updatedChild.firstName, updatedChild.lastName);

      try {
        await AuditLogService.log({
          action: 'UPDATE_CHILD_PROFILE',
          actorId: actorId,
          targetId: childId,
          targetType: 'ChildProfile',
          details: { 
            oldData: { 
              firstName: child.firstName, 
              lastName: child.lastName, 
              grade: child.grade 
            },
            newData: updateData 
          },
          ipAddress: req.ip
        });
        console.log('✅ Audit log created');
      } catch (auditError) {
        console.log('⚠️ Audit log failed (non-critical):', auditError.message);
      }

      console.log('📤 Sending success response...');
      res.status(200).json({ 
        success: true, 
        message: `${updatedChild.firstName}'s profile has been successfully updated.`,
        data: updatedChild 
      });
      console.log('✅ Success response sent');

    } catch (dbError) {
      console.log('❌ Database error in updateChildProfile:');
      console.log('❌ DB Error:', dbError);
      console.log('❌ DB Error Stack:', dbError.stack);
      
      next(new CustomError('Database error occurred while updating child profile.', 500));
    }
    
    console.log('🏁 ====== UPDATE CHILD PROFILE CONTROLLER FINISHED ======');
  })
];

const activateChildWithToken = asyncHandler(async (req, res, next) => {
    console.log('🎯 ====== ACTIVATE CHILD WITH TOKEN CONTROLLER STARTED ======');
    console.log('📅 Timestamp:', new Date().toISOString());
    console.log('👤 User ID from auth:', req.user.id);
    console.log('🔐 User role from auth:', req.user.role);
    console.log('📝 Request body:', req.body);
    console.log('🌐 Request IP:', req.ip);
    
    const { token } = req.body;
    const guardianId = req.user.id;
    const userRole = req.user.role;

    try {
        if (!token) {
            console.log('❌ No token provided in request');
            return next(new CustomError('Activation token is required', 400));
        }

        console.log('🔍 Searching for activation token:', token);
        
        const allTokensWithValue = await Token.find({ token: token });
        console.log('🔍 ALL TOKENS with this value:', allTokensWithValue.length);
        
        if (allTokensWithValue.length > 0) {
            allTokensWithValue.forEach((t, index) => {
                console.log(`📋 Token ${index + 1}:`);
                console.log(`   ID: ${t._id}`);
                console.log(`   Type: ${t.type}`);
                console.log(`   Used: ${t.isUsed}`);
                console.log(`   Expires: ${t.expiresAt}`);
                console.log(`   Now: ${new Date()}`);
                console.log(`   Is Expired: ${t.expiresAt <= new Date()}`);
                console.log(`   Related Entity: ${t.relatedEntity}`);
                if (t.usedBy) console.log(`   Used By: ${t.usedBy}`);
                if (t.usedAt) console.log(`   Used At: ${t.usedAt}`);
            });
        }
        
        const tokenRecord = await Token.findOne({ 
            token: token, 
            type: 'CHILD_ACTIVATION',
            isUsed: false,
            expiresAt: { $gt: new Date() }
        });

        if (!tokenRecord) {
            console.log('❌ Token not found, expired, or already used');
            console.log('🔍 Checking if child is already activated...');
            
            const usedToken = await Token.findOne({ token: token, isUsed: true });
            if (usedToken && usedToken.relatedEntity && usedToken.relatedEntity.id) {
                const existingGuardianship = await Guardianship.findOne({
                    child: usedToken.relatedEntity.id,
                    guardian: guardianId,
                    status: 'ACTIVE',
                    isArchived: false
                });
                
                if (existingGuardianship) {
                    console.log('✅ Child already activated - returning success');
                    const child = await ChildProfile.findById(usedToken.relatedEntity.id);
                    return res.status(200).json({ 
                        success: true, 
                        message: `${child.firstName} ${child.lastName} is already activated on your account.`
                    });
                }
            }
            
            return next(new CustomError('Invalid or expired activation token', 400));
        }

        console.log('✅ Valid token found:', tokenRecord._id);
        console.log('🔗 Token linked to child:', tokenRecord.relatedEntity.id);

        const childId = tokenRecord.relatedEntity.id;
        const child = await ChildProfile.findById(childId);

        if (!child) {
            console.log('❌ Child profile not found for token');
            return next(new CustomError('Child profile not found', 404));
        }

        console.log('✅ Child found:', child.firstName, child.lastName);

        const existingGuardianship = await Guardianship.findOne({
            child: childId,
            guardian: guardianId
        });

        if (existingGuardianship) {
            if (existingGuardianship.status === 'ACTIVE' && !existingGuardianship.isArchived) {
                console.log('⚠️ Child already activated for this guardian');
                return res.status(200).json({ 
                    success: true, 
                    message: `${child.firstName} ${child.lastName} is already activated on your account.`
                });
            }

            console.log('🔄 Reactivating existing guardianship');
            existingGuardianship.status = 'ACTIVE';
            existingGuardianship.isArchived = false;
            existingGuardianship.activatedAt = new Date();
            await existingGuardianship.save();
        } else {
            console.log('🆕 Creating new guardianship');
            const newGuardianship = new Guardianship({
                child: childId,
                guardian: guardianId,
                role: 'Parent',
                status: 'ACTIVE',
                isArchived: false,
                activatedAt: new Date()
            });
            await newGuardianship.save();
            console.log('✅ New guardianship created:', newGuardianship._id);
        }

        console.log('🔒 Marking token as used');
        tokenRecord.isUsed = true;
        tokenRecord.usedAt = new Date();
        tokenRecord.usedBy = guardianId;
        await tokenRecord.save();

        try {
            await AuditLogService.log({
                action: 'ACTIVATE_CHILD',
                actorId: guardianId,
                targetId: childId,
                targetType: 'ChildProfile',
                details: { 
                    token: token,
                    childName: `${child.firstName} ${child.lastName}`,
                    activationMethod: 'TOKEN'
                },
                ipAddress: req.ip
            });
            console.log('✅ Audit log created');
        } catch (auditError) {
            console.log('⚠️ Audit log failed (non-critical):', auditError.message);
        }

        console.log('✅ Child activation completed successfully');
        console.log('📤 Sending success response...');
        
        res.status(200).json({ 
            success: true, 
            message: `${child.firstName} ${child.lastName} has been successfully added to your account.`
        });
        
        console.log('✅ Success response sent');

    } catch (dbError) {
        console.log('❌ Database error in activateChildWithToken:');
        console.log('❌ DB Error:', dbError);
        console.log('❌ DB Error Stack:', dbError.stack);
        
        next(new CustomError('Database error occurred during child activation.', 500));
    }
    
    console.log('🏁 ====== ACTIVATE CHILD WITH TOKEN CONTROLLER FINISHED ======');
});

const archiveChild = [
  idValidator,
  validate,
  asyncHandler(async (req, res, next) => {
    console.log('🗃️ ====== ARCHIVE CHILD CONTROLLER STARTED ======');
    console.log('📅 Timestamp:', new Date().toISOString());
    console.log('🆔 Child ID from params:', req.params.id);
    console.log('👤 User ID from auth:', req.user.id);
    console.log('🔐 User role from auth:', req.user.role);
    console.log('🌐 IP:', req.ip);
    
    const childId = req.params.id;
    const actorId = req.user.id;
    const userRole = req.user.role;

    try {
      console.log('🔍 Searching for child...');
      const child = await ChildProfile.findById(childId);
      
      if (!child || child.isArchived) {
        console.log('❌ Child not found or is already archived');
        return next(new CustomError(`Child not found or is already archived with id of ${childId}`, 404));
      }
      
      console.log('✅ Child found:', child.firstName, child.lastName);

      // Check permissions - only PLATFORM_OWNER, SCHOOL_ADMIN, or Managers can archive
      if (userRole === ROLES.PLATFORM_OWNER || userRole === ROLES.SCHOOL_ADMIN) {
        console.log('✅ Permission granted - User is PLATFORM_OWNER or SCHOOL_ADMIN');
      } else if (userRole === ROLES.MANAGER || userRole === ROLES.PARENT) {
        console.log(`🔍 Checking guardianship for ${userRole} role...`);
        const guardianship = await Guardianship.findOne({ 
          child: childId, 
          guardian: actorId,
          isArchived: false,
          status: 'ACTIVE'
        });
        
        console.log('👨‍👩‍👧‍👦 Found guardianship:', guardianship);
        
        if (!guardianship) {
          console.log(`❌ No active guardianship found for ${userRole}`);
          return next(new CustomError('You do not have permission to archive this child', 403));
        }
        
        if (guardianship.role !== 'Manager' && guardianship.role !== 'Parent') {
          console.log('❌ Guardianship role insufficient:', guardianship.role);
          return next(new CustomError('Only managers can archive child profiles', 403));
        }
        
        console.log('✅ Permission granted - Valid guardianship with role:', guardianship.role);
      } else {
        console.log('❌ Insufficient role for archive:', userRole);
        return next(new CustomError('You do not have permission to archive this child', 403));
      }

      // Start database transaction
      const session = await mongoose.startSession();
      session.startTransaction();

      try {
        console.log('🔄 Starting archive operation with transaction...');
        
        // Use the ArchivingService to handle the complex archive logic
        const archivedChild = await ArchivingService.archiveChild(
          childId, 
          actorId, 
          req.ip, 
          session
        );

        await session.commitTransaction();
        console.log('✅ Archive transaction committed successfully');

        console.log('📤 Sending success response...');
        res.status(200).json({ 
          success: true, 
          message: `${archivedChild.firstName} ${archivedChild.lastName}'s profile has been successfully archived.`,
          data: archivedChild 
        });
        console.log('✅ Success response sent');

      } catch (archiveError) {
        await session.abortTransaction();
        console.log('❌ Archive transaction aborted due to error:', archiveError.message);
        throw archiveError;
      } finally {
        session.endSession();
      }

    } catch (dbError) {
      console.log('❌ Database error in archiveChild:');
      console.log('❌ DB Error:', dbError);
      console.log('❌ DB Error Stack:', dbError.stack);
      
      // Handle specific error cases
      if (dbError.message && dbError.message.includes('wallet balance')) {
        return next(new CustomError(dbError.message, 400));
      }
      
      return next(new CustomError('Database error occurred while archiving child profile.', 500));
    }
    
    console.log('🏁 ====== ARCHIVE CHILD CONTROLLER FINISHED ======');
  })
];

const activateChild = [
  idValidator,
  validate,
  asyncHandler(async (req, res, next) => {
    // unchanged...
  })
];

module.exports = {
  getAllChildrenForGuardian,
  getChild,
  updateChildProfile,
  activateChildWithToken,
  archiveChild,
  activateChild,
};