'use strict';

const FLAG_OPTIONS = ['--json', '--yes', '--dry-run'];

function options(args) {
  return {json: args.includes('--json'), yes: args.includes('--yes'), dry: args.includes('--dry-run')};
}

function withoutOptions(args) {
  return args.filter(arg => !FLAG_OPTIONS.includes(arg));
}

function argValue(args, key) {
  const index = args.indexOf(key);
  return index >= 0 ? args[index + 1] : null;
}

function argValues(args, key) {
  const values = [];
  for (let index = 0; index < args.length; index++) {
    if (args[index] === key && args[index + 1]) values.push(args[index + 1]);
  }
  return values;
}

module.exports = {FLAG_OPTIONS, options, withoutOptions, argValue, argValues};
