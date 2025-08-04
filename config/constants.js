/**
 * Application-wide constants and configurations.
 * Centralizing these values makes the application easier to configure and maintain.
 */
const constants = { // Wrap everything in a single constants object

    // Define application-wide roles
    ROLES: {
        PLATFORM_OWNER: 'PLATFORM_OWNER',
        SCHOOL_ADMIN: 'SCHOOL_ADMIN',
        PARENT: 'PARENT',
        VENDOR_INTERNAL: 'VENDOR_INTERNAL',
        VENDOR_EXTERNAL: 'VENDOR_EXTERNAL',
        SPONSOR: 'SPONSOR',
    },

    // Define guardianship roles for a child
    GUARDIANSHIP_ROLES: {
        MANAGER: 'Manager',
        CONTRIBUTOR: 'Contributor',
    },

    // Define status for ChildProfile and Guardianship
    STATUS_TYPES: {
        PRE_ACTIVATED: 'PRE_ACTIVATED',
        ACTIVE: 'ACTIVE',
        SUSPENDED: 'SUSPENDED',
        INACTIVE: 'INACTIVE',
        INVITED: 'INVITED',
    },

    // Define transaction types for the Transaction model
    TRANSACTION_TYPES: {
        FINANCIAL_DEPOSIT: 'FINANCIAL_DEPOSIT',
        FINANCIAL_PURCHASE: 'FINANCIAL_PURCHASE',
        FINANCIAL_REFUND: 'FINANCIAL_REFUND',
        FINANCIAL_SETTLEMENT: 'FINANCIAL_SETTLEMENT',
        FINANCIAL_ADJUSTMENT: 'FINANCIAL_ADJUSTMENT',
        SECURITY_LOGIN: 'SECURITY_LOGIN',
        SECURITY_LOGOUT: 'SECURITY_LOGOUT',
        SECURITY_ROLE_CHANGE: 'SECURITY_ROLE_CHANGE',
        SECURITY_GUARDIAN_INVITE: 'SECURITY_GUARDIAN_INVITE',
        SECURITY_CHILD_SEEDING: 'SECURITY_CHILD_SEEDING',
        SECURITY_ACCOUNT_ARCHIVE: 'SECURITY_ACCOUNT_ARCHIVE',
        SECURITY_ACCOUNT_ACTIVATE: 'SECURITY_ACCOUNT_ACTIVATE',
        SECURITY_TOKEN_CLAIM: 'SECURITY_TOKEN_CLAIM',
        INFO_SYSTEM: 'INFO_SYSTEM',
    },

    // Define types for one-time use tokens (Token.model.js)
    TOKEN_TYPES: {
        CHILD_ACTIVATION: 'childActivation',
        PASSWORD_RESET: 'passwordReset',
        GUARDIAN_INVITE: 'guardianInvite',
    },

    // General system currencies (expand as needed)
    CURRENCIES: {
        EUR: 'EUR',
        USD: 'USD',
        UGX: 'UGX'
    },

    // --- NEW CONSTANTS ---
    CURRICULUM_TYPES: {
        UNEB: 'UNEB',
        INTERNATIONAL_K12: 'International-K12',
        INTERNATIONAL_BRITISH: 'International-British',
        CAMBRIDGE: 'Cambridge',
        KINDERGARTEN: 'Kindergarten-Only'
    },

    GRADE_LEVELS: {
        UNEB: [
            'Baby Class', 'Middle Class', 'Top Class',
            'P.1', 'P.2', 'P.3', 'P.4', 'P.5', 'P.6', 'P.7',
            'S.1', 'S.2', 'S.3', 'S.4', 'S.5', 'S.6'
        ],
        INTERNATIONAL_K12: [
            'Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
            'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'
        ],
        INTERNATIONAL_BRITISH: [
            'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6',
            'Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'
        ],
        CAMBRIDGE: [
            'IGCSE Year 10', 'IGCSE Year 11', 'AS-Level', 'A2-Level'
        ],
        KINDERGARTEN: [
            'Baby Class', 'Middle Class', 'Top Class'
        ]
    },
    // ----------------------

    // Payment providers configured in the system
    PAYMENT_PROVIDERS: {
        MTN: 'mtn',
        AIRTEL: 'airtel',
        INTERNAL: 'internal',
    },

    // Product categories
    PRODUCT_CATEGORIES: { 
        MEAL: 'Canteen Meal',
        SUPPLY: 'School Supply',
        UNIFORM: 'Uniform',
        TRANSPORT: 'Transport',
        EXTRACURRICULAR: 'Extracurricular',
        OTHER: 'Other'
    },

    // Entitlement status types
    ENTITLEMENT_STATUS: {
        ACTIVE: 'ACTIVE',
        REDEEMED: 'REDEEMED',
        EXPIRED: 'EXPIRED',
        EXPIRED_REFUNDED: 'EXPIRED_REFUNDED',
        CANCELLED: 'CANCELLED',
    },
};

module.exports = constants;