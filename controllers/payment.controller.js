// controllers/payment.controller.js
const mongoose = require('mongoose');
const asyncHandler = require('../utils/asyncHandler');
const CustomError = require('../utils/CustomError');
const AuditLogService = require('../services/external/auditLog.service');
const NotificationService = require('../services/external/notification.service');
const logger = require('../utils/logger');

// Models
const Transaction = mongoose.model('Transaction');
const ChildProfile = mongoose.model('ChildProfile');
const Guardianship = mongoose.model('Guardianship');

const initiatePaymentRequest = asyncHandler(async (req, res, next) => {
  const { amount, phone, childId, paymentMethod } = req.body;
  const userId = req.user.id;

  // Validate required fields
  if (!amount || !phone || !childId || !paymentMethod) {
    return next(new CustomError('Amount, phone, childId, and paymentMethod are required.', 400));
  }

  // Validate amount
  if (amount <= 0 || amount > 1000000) {
    return next(new CustomError('Amount must be between 1 and 1,000,000.', 400));
  }

  // Validate payment method
  const validMethods = ['MTN', 'AIRTEL'];
  if (!validMethods.includes(paymentMethod)) {
    return next(new CustomError('Invalid payment method. Use MTN or AIRTEL.', 400));
  }

  // Validate phone number format
  const phoneRegex = /^(\+256|0)?[7][0-9]{8}$/;
  if (!phoneRegex.test(phone)) {
    return next(new CustomError('Invalid phone number format.', 400));
  }

  try {
    // Check if child exists and user has access
    const child = await ChildProfile.findById(childId);
    if (!child) {
      return next(new CustomError('Child profile not found.', 404));
    }

    // Check if user is a guardian of this child
    const guardianship = await Guardianship.findOne({
      guardian: userId,
      child: childId,
      status: 'ACTIVE',
      isArchived: false
    });

    if (!guardianship) {
      return next(new CustomError('You are not authorized to make payments for this child.', 403));
    }

    // Generate unique transaction reference
    const transactionRef = `TXN_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    // Create transaction record
    const transactionData = {
      user: userId,
      child: childId,
      amount: parseFloat(amount),
      currency: child.walletCurrency || 'UGX',
      transactionId: transactionRef,
      status: 'PENDING',
      type: 'WALLET_TOPUP',
      description: `Wallet top-up for ${child.firstName} ${child.lastName} via ${paymentMethod}`,
      details: {
        phone: phone,
        paymentMethod: paymentMethod,
        initialStatus: 'INITIATED'
      }
    };

    const transaction = await Transaction.create(transactionData);

    // Here you would integrate with actual payment providers
    // For now, we'll simulate the payment initiation
    logger.info(`Payment initiated: ${transactionRef} for ${amount} ${child.walletCurrency} to ${phone}`);

    // Simulate payment provider response
    const providerResponse = {
      success: true,
      transactionId: `${paymentMethod}_${Date.now()}`,
      message: 'Payment request sent to user phone',
      statusCode: '200'
    };

    // Update transaction with provider details
    transaction.details.providerTransactionId = providerResponse.transactionId;
    transaction.details.providerResponse = providerResponse;
    await transaction.save();

    // Log audit trail
    await AuditLogService.logAction({
      actorId: userId,
      action: 'INITIATE_PAYMENT',
      resourceType: 'Transaction',
      resourceId: transaction._id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: {
        amount,
        currency: child.walletCurrency,
        phone,
        paymentMethod,
        transactionRef,
        childId
      }
    });

    res.status(201).json({
      success: true,
      message: 'Payment request initiated successfully. Please check your phone for payment prompt.',
      data: {
        transactionRef: transaction.transactionId,
        amount: transaction.amount,
        currency: transaction.currency,
        status: transaction.status,
        paymentMethod: paymentMethod,
        childName: `${child.firstName} ${child.lastName}`
      }
    });

  } catch (error) {
    logger.error(`Payment initiation failed: ${error.message}`, error);
    return next(new CustomError('Failed to initiate payment request.', 500));
  }
});

const handleMtnCallback = asyncHandler(async (req, res, next) => {
  const mtnCallbackData = req.body;
  const provider = 'mtn';

  if (!mtnCallbackData || !mtnCallbackData.externalId) {
    logger.error('Invalid or missing data in MTN webhook callback.', { body: mtnCallbackData, ip: req.ip });
    return next(new CustomError('Invalid callback data.', 400));
  }

  logger.info(`MTN webhook received for externalId: ${mtnCallbackData.externalId}. Status: ${mtnCallbackData.status}`);

  try {
    // Normalize the MTN callback data directly
    const normalizedCallback = {
      provider_reference: mtnCallbackData.externalId,
      status: mtnCallbackData.status,
      amount: parseFloat(mtnCallbackData.amount) || 0,
      financialTransactionId: mtnCallbackData.financialTransactionId
    };

    const localTransaction = await Transaction.findOne({ transactionId: normalizedCallback.provider_reference });

    if (!localTransaction) {
      logger.warn(`MTN webhook received for unknown/non-existent transaction ID: ${normalizedCallback.provider_reference}`);
      return res.status(200).json({ success: true, message: 'Acknowledged, but transaction not found in local system.' });
    }

    let transactionStatusMessage = `MTN callback status for ${localTransaction.transactionId}: ${normalizedCallback.status}`;
    localTransaction.details.finalStatus = normalizedCallback.status;
    localTransaction.details.financialTransactionId = normalizedCallback.financialTransactionId;
    localTransaction.details.providerCallbackData = mtnCallbackData;

    if (normalizedCallback.status === 'SUCCESSFUL') {
      if (localTransaction.status === 'COMPLETED') {
        logger.warn(`MTN webhook received for already COMPLETED transaction: ${localTransaction.transactionId}`);
        return res.status(200).json({ success: true, message: 'Transaction already processed.' });
      }

      localTransaction.status = 'COMPLETED';
      localTransaction.description = `Payment COMPLETED: Child wallet top-up via MTN. Amount: ${normalizedCallback.amount} ${localTransaction.currency}`;
      
      const child = await ChildProfile.findById(localTransaction.child);
      if (child) {
        child.walletBalance += normalizedCallback.amount;
        await child.save();
        logger.info(`Child ${child._id} wallet updated. New balance: ${child.walletBalance}. Amount: ${normalizedCallback.amount}`);

        // Create notification for successful wallet top-up
        await NotificationService.createNotification({
          recipientId: localTransaction.user,
          type: 'WALLET_TOPUP_SUCCESS',
          data: {
            amount: normalizedCallback.amount,
            currency: child.walletCurrency,
            childName: `${child.firstName} ${child.lastName}`,
            newBalance: child.walletBalance
          },
          relatedEntity: { id: child._id, model: 'ChildProfile' }
        });
        
      } else {
        logger.error(`Child not found for transaction ${localTransaction.transactionId}. Wallet update failed.`);
      }

      transactionStatusMessage += `. Wallet updated for child ${localTransaction.child}.`;
    } else if (normalizedCallback.status === 'FAILED') {
      localTransaction.status = 'FAILED';
      localTransaction.description = `Payment FAILED: Child wallet top-up via MTN. Reason: ${mtnCallbackData.reason || 'Unknown'}`;
      transactionStatusMessage += `. Reason: ${mtnCallbackData.reason || 'Unknown'}`;
    } else {
      localTransaction.status = 'PENDING_CONFIRMATION';
      localTransaction.description = `Payment status update: ${normalizedCallback.status}`;
      transactionStatusMessage += `. Still pending.`;
    }

    await localTransaction.save();
    logger.info(transactionStatusMessage);

    res.status(200).json({
      success: true,
      message: 'Webhook processed successfully.',
      data: normalizedCallback,
    });
  } catch (error) {
    logger.error('Error processing MTN webhook callback:', { error: error.message, stack: error.stack, data: mtnCallbackData, ip: req.ip });
    return next(new CustomError('Error processing webhook.', 500));
  }
});

module.exports = {
  initiatePaymentRequest,
  handleMtnCallback,
};