#!/usr/bin/env node
'use strict';

// Public CLI entrypoint. Argument parsing, command handlers, formatting and
// filesystem operations live in small modules under ./lib/cli/.
const {execute, runMain} = require('./lib/cli/dispatch');
const {init} = require('./lib/cli/commands/init');
const views = require('./lib/cli/commands/views');
const {originVerify, setGitSpawnSyncForTests} = require('./lib/cli/commands/origin');
const {validateConfig, validRemote} = require('./lib/cli/config');

if (require.main === module) runMain(process.argv.slice(2));

module.exports = {
  execute,
  init,
  doctor: views.doctor,
  status: views.status,
  contextView: views.contextView,
  findings: views.findings,
  originVerify,
  validateConfig,
  validRemote,
  __setGitSpawnSyncForTests: setGitSpawnSyncForTests
};
