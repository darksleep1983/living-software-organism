'use strict';

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

module.exports = {fail};
