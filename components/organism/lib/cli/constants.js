'use strict';

const path = require('node:path');
const VERSION = require('../../package.json').version;

const SCHEMA = 1;
const CONFIG = 'lso.config.json';
const TEMPLATE = path.join(__dirname, '..', '..', 'templates', 'v2', 'minimal');
const EXIT = {OK: 0, DEGRADED: 1, USAGE: 2, ERROR: 3};
const MESSAGE = {
  REQUIRED_SOURCES: 'Required project files are missing.',
  IDENTITY_CONTINUITY: 'Project identity or protocol fields do not agree.',
  ACTIVE_TASK: 'The active Task declared in STATUS.md is missing.',
  CONTINUITY: 'Optional continuity directories are missing.',
  PROTOCOL_METADATA: 'Required Project Corpus V2 metadata or sections are invalid.',
  CORPUS_ABSENT: 'Project Corpus V2 has not been initialized.',
  CONFIG_INVALID: 'LSO configuration is invalid.'
};

module.exports = {VERSION, SCHEMA, CONFIG, TEMPLATE, EXIT, MESSAGE};
