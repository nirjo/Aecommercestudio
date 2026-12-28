'use strict';
const { handleApiRequest } = require('../server/app');

module.exports = async function handler(req, res) {
  return handleApiRequest(req, res);
};
