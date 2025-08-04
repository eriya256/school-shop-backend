const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const BasePaymentAdapter = require('./base.adapter');
const CustomError = require('../../utils/CustomError');
const logger = require('../../utils/logger');

class MtnAdapter extends BasePaymentAdapter {
  constructor(credentials) {
    super();

    if (!credentials.apiUserId || !credentials.apiKey || !credentials.subscriptionKey) {
      throw new CustomError('MTN adapter requires apiUserId, apiKey, and subscriptionKey.', 500);
    }

    this.apiUserId = credentials.apiUserId;
    this.apiKey = credentials.apiKey;
    this.subscriptionKey = credentials.subscriptionKey;
    this.callbackUrl = credentials.callbackUrl;
    this.environment = credentials.environment || 'sandbox';

    this.baseUrl = this.environment === 'sandbox'
      ? 'https://sandbox.momodeveloper.mtn.com'
      : 'https://momodeveloper.mtn.com';

    this.token = null;
    this.tokenExpiresAt = 0;

    this.basicAuthToken = Buffer.from(`${this.apiUserId}:${this.apiKey}`).toString('base64');
  }

  async _getAuthToken() {
    if (this.token && Date.now() < this.tokenExpiresAt) {
      return this.token;
    }

    const url = `${this.baseUrl}/disbursement/token/`;

    const requestOptions = {
      headers: {
        Authorization: `Basic ${this.basicAuthToken}`,
        'Ocp-Apim-Subscription-Key': this.subscriptionKey,
      },
    };

    logger.info('Requesting new MTN auth token from /disbursement/token...');
    try {
      const response = await axios.post(url, null, requestOptions);
      this.token = response.data.access_token;
      this.tokenExpiresAt = Date.now() + ((response.data.expires_in || 3600) - 300) * 1000;
      logger.info('Successfully obtained MTN auth token for disbursement.');
      return this.token;
    } catch (error) {
      logger.error('Failed to get MTN disbursement auth token', {
        status: error.response?.status,
        data: error.response?.data,
        errorMsg: error.message,
      });
      throw new CustomError('Could not authenticate with payment provider (MTN Disbursement).', 500);
    }
  }

  async initiatePayment(paymentData) {
    const accessToken = await this._getAuthToken();
    const transactionId = uuidv4();

    const url = `${this.baseUrl}/collection/v1_0/requesttopay`;
    const requestBody = {
      amount: String(paymentData.amount),
      currency: this.environment === 'sandbox' ? 'EUR' : paymentData.currency,
      externalId: paymentData.externalId,
      payer: {
        partyIdType: 'MSISDN',
        partyId: paymentData.customerMsisdn,
      },
      payerMessage: paymentData.payerMessage,
      payeeNote: paymentData.payeeNote,
    };

    const requestOptions = {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Reference-Id': transactionId,
        'X-Target-Environment': this.environment,
        'Ocp-Apim-Subscription-Key': this.subscriptionKey,
        'Content-Type': 'application/json',
      },
    };

    if (this.callbackUrl) {
      requestOptions.headers['X-Callback-Url'] = this.callbackUrl;
    }

    logger.info(`Initiating MTN payment (X-Ref-Id: ${transactionId}) for externalId: ${paymentData.externalId}`);
    try {
      await axios.post(url, requestBody, requestOptions);

      return {
        status: 'PENDING',
        provider_reference: transactionId,
        message: 'Payment request sent to customer. Awaiting confirmation.',
      };
    } catch (error) {
      logger.error('MTN initiatePayment Error:', {
        status: error.response?.status,
        data: error.response?.data,
        requestUrl: url,
        requestBody: requestBody,
        requestHeaders: requestOptions.headers,
        errorMsg: error.message,
      });
      const errorMessage = error.response?.data?.message || 'Failed to initiate payment with provider.';
      throw new CustomError(errorMessage, error.response?.status || 500);
    }
  }

  async initiatePayout(payoutData) {
    const accessToken = await this._getAuthToken();
    const transactionId = uuidv4();

    const url = `${this.baseUrl}/disbursement/v1_0/transfer`;
    const requestBody = {
      amount: String(payoutData.amount),
      currency: this.environment === 'sandbox' ? 'EUR' : payoutData.currency,
      externalId: payoutData.externalId,
      payee: {
        partyIdType: 'MSISDN',
        partyId: payoutData.recipientMsisdn,
      },
      payerMessage: payoutData.payerMessage,
      payeeNote: payoutData.payeeNote,
    };

    if (this.callbackUrl) {
      requestBody.callbackUrl = this.callbackUrl;
    }

    const requestOptions = {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Reference-Id': transactionId,
        'X-Target-Environment': this.environment,
        'Ocp-Apim-Subscription-Key': this.subscriptionKey,
        'Content-Type': 'application/json',
      },
    };

    logger.info(`Initiating MTN payout (X-Ref-Id: ${transactionId}) for externalId: ${payoutData.externalId}`);
    try {
      await axios.post(url, requestBody, requestOptions);

      return {
        status: 'PENDING',
        provider_reference: transactionId,
        message: 'Payout request sent to the provider. Awaiting confirmation.',
      };
    } catch (error) {
      logger.error('MTN initiatePayout Error:', {
        status: error.response?.status,
        data: error.response?.data,
        requestBody,
        errorMsg: error.message,
      });
      const errorMessage = error.response?.data?.message || 'Failed to initiate payout with provider.';
      throw new CustomError(errorMessage, error.response?.status || 500);
    }
  }

  async checkTransactionStatus(referenceId) {
    const accessToken = await this._getAuthToken();
    const url = `${this.baseUrl}/collection/v1_0/requesttopay/${referenceId}`;

    const requestOptions = {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Ocp-Apim-Subscription-Key': this.subscriptionKey,
        'X-Target-Environment': this.environment,
      },
    };

    logger.info(`Checking MTN transaction status for referenceId: ${referenceId}`);
    try {
      const response = await axios.get(url, requestOptions);

      const { status, financialTransactionId, amount, payer } = response.data;
      const normalizedStatus = status.toUpperCase();

      return {
        status: normalizedStatus,
        provider_reference: referenceId,
        financialTransactionId,
        amount: parseFloat(amount),
        payer: payer,
        full_response: response.data,
      };
    } catch (error) {
      logger.error('MTN checkTransactionStatus Error:', {
        status: error.response?.status,
        data: error.response?.data,
        errorMsg: error.message,
      });
      const errorMessage = error.response?.data?.message || 'Failed to get transaction status from provider.';
      throw new CustomError(errorMessage, error.response?.status || 500);
    }
  }

  handleCallback(callbackData) {
    const { status, financialTransactionId, externalId, amount, payer } = callbackData;

    return {
      status: status.toUpperCase(),
      provider_reference: externalId,
      financialTransactionId: financialTransactionId,
      amount: parseFloat(amount),
      payer: payer,
      full_response: callbackData,
    };
  }
}

module.exports = MtnAdapter;