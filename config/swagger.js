const swaggerJsdoc = require('swagger-jsdoc');
require('dotenv').config();

const serverUrl = process.env.NODE_ENV === 'production'
  ? 'https://your-production-url.com' // Replace with your actual production URL
  : `http://10.0.0.152:${process.env.PORT || 5050}`;

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'School Hub Platform API Documentation',
      version: '1.0.0',
      description: 'API documentation for the School Hub Platform backend. This platform manages schools, students, guardians, orders, and payments.',
      contact: {
        name: 'Eriya Kyomuhendo',
        url: 'http://yourcompanywebsite.com', // Replace with your website
        email: 'your_email@example.com', // Replace with your email
      },
    },
    servers: [
      {
        url: serverUrl,
        description: `${process.env.NODE_ENV || 'development'} server`,
      },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'token',
          description: 'Login with user credentials to get an HttpOnly cookie. Include this cookie in subsequent requests.',
        },
      },
    },
    security: [
      {
        cookieAuth: [],
      },
    ],
  },
  apis: [
    './routes/*.js',
    './controllers/*.js',
  ],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;