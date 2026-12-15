'use strict';

const crypto = require('node:crypto');

function sha(value) {
  return crypto.createHash('sha256').update(Buffer.isBuffer(value) || typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
}

module.exports = {sha};
