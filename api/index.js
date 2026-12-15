// Vercel Function: encaminha /api/* para a API NestJS (compilada em backend/dist).
module.exports = require('../backend/dist/serverless.js').default;
