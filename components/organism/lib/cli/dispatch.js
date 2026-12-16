'use strict';

const path = require('node:path');
const {EXIT, VERSION} = require('./constants');
const {fail} = require('./errors');
const {options, withoutOptions} = require('./arguments');
const {resolveRoot} = require('./files');
const {loadConfig} = require('./config');
const format = require('./format');
const lso = require('../../src');
const {init} = require('./commands/init');
const views = require('./commands/views');
const {originVerify} = require('./commands/origin');
const {workspaceCommand} = require('./commands/workspace');

function execute(argv) {
  let args = argv.slice();
  const opt = options(args);
  args = withoutOptions(args);
  if (!args.length || args[0] === '--help' || args[0] === '-h') {
    process.stdout.write(format.help());
    return 0;
  }
  if (args[0] === 'version' || args[0] === '--version' || args[0] === '-v') {
    const v = format.versions();
    process.stdout.write(opt.json ? format.json(v) : format.renderVersionPlain());
    return 0;
  }
  const command = args.shift();
  if (command === 'decisions') return require('./commands/decisions').run(args);
  if (command === 'workspace') return workspaceCommand(args, opt);
  if (command === 'init') {
    const result = init(resolveRoot(args[0]), opt);
    if (opt.json) process.stdout.write(format.json(result));
    else if (result.result === 'INITIALIZED') process.stdout.write('INITIALIZED\n');
    else process.stdout.write(format.renderInit(result) + 'Result: ' + result.result + '\n');
    return result.result === 'INITIALIZED' || opt.dry || opt.json ? 0 : 1;
  }
  if (command === 'origin' && args.shift() === 'verify') {
    const root = resolveRoot(args[0]);
    const value = originVerify(root, args.slice(1));
    process.stdout.write(opt.json ? format.json(value) : value.result + '\nCommit: ' + value.commit + '\nCovered files: ' + value.coveredFiles.length + '\nFull reconstruction: UNPROVEN\nReceipt: ' + path.relative(root, path.join(root, '.lso-runtime', 'reacquisition', value.commit + '.json')) + '\n');
    return 0;
  }
  if (command === 'recover') {
    const sub = args.shift();
    const root = resolveRoot(args[0]);
    let value;
    if (sub === 'deps') value = {schemaVersion: 1, dependencies: views.deps(root), authority: 'DECLARATIONS_ONLY', externalAvailability: 'UNPROVEN'};
    else if (sub === 'plan') {
      const d = views.doctor(root);
      value = {
        schemaVersion: 1,
        project: d.project,
        verified: d.raw.manifest?.sources.filter(x => x.present).map(x => x.path) || [],
        locallyBound: true,
        missing: d.raw.manifest?.sources.filter(x => !x.present).map(x => x.path) || [],
        requiredForReconstruction: ['declared runtime/toolchain', 'lockfiles', 'environment/config availability without values', 'external service/data dependencies'],
        reacquisition: 'UNPROVEN',
        readiness: d.recovery,
        commandsExecuted: false,
        restore_authorized: false
      };
    } else if (sub === 'rehearse') {
      const c = loadConfig(root);
      value = lso.recovery.rehearse(views.context(root, c));
    } else fail('USAGE', 'Usage: lso recover <plan|deps|rehearse> [path]');
    process.stdout.write(format.json(value));
    return value.result === 'PASS' || sub !== 'rehearse' ? 0 : 1;
  }
  if (!['doctor', 'status', 'context', 'findings'].includes(command)) fail('USAGE', 'Unknown command. Use lso --help.');
  const root = resolveRoot(args[0]);
  let value;
  if (command === 'doctor') value = views.doctor(root);
  else if (command === 'status') value = views.status(root);
  else if (command === 'context') value = views.contextView(root);
  else value = views.findings(root);
  if (opt.json) process.stdout.write(format.json(value));
  else if (command === 'doctor') process.stdout.write(format.renderDoctor(value));
  else if (command === 'status') process.stdout.write(format.renderStatus(value));
  else if (command === 'findings') process.stdout.write(format.renderFindings(value));
  else process.stdout.write(format.json(value));
  return command === 'doctor' && value.homeostasis !== 'STABLE' ? EXIT.DEGRADED : EXIT.OK;
}

function runMain(argv) {
  try {
    process.exitCode = execute(argv);
  } catch (e) {
    const errorCode = e.code || (typeof e.message === 'string' && /^[A-Z][A-Z0-9_]{2,}$/.test(e.message) ? e.message : null);
    const usage = ['USAGE', 'ROOT_REQUIRED', 'UNSAFE_PATH'].includes(errorCode);
    const degraded = errorCode?.startsWith('WORKSPACE_') || ['CONFIG_INVALID', 'CONFIG_MISSING', 'CORPUS_INCOMPATIBLE', 'CORPUS_ABSENT', 'IDENTITY_CONTINUITY', 'ACTIVE_TASK', 'UNSAFE_TASK_ID', 'SUBSTRATE_NOT_READY', 'ORIGIN_DECLARATION_REQUIRED', 'ORIGIN_FILES_REQUIRED', 'UNPROVEN_LOCAL_HEAD', 'UNPROVEN_DIRTY_TREE', 'GIT_REMOTE_FAILURE', 'GIT_TIMEOUT', 'GIT_UNAVAILABLE', 'LOCAL_FILE_MISSING', 'ORIGIN_COVERAGE_MISSING', 'ORIGIN_BYTES_DIFFER'].includes(errorCode);
    const exitCode = usage ? EXIT.USAGE : degraded ? EXIT.DEGRADED : EXIT.ERROR;
    const message = {schemaVersion: 1, kind: 'lso_cli_error', error: {code: errorCode || 'INTERNAL_ERROR', message: e.message}, authority: 'NON_AUTHORITATIVE_DIAGNOSTIC'};
    if (process.argv.includes('--json')) process.stdout.write(format.json(message));
    else process.stderr.write((errorCode || 'ERROR') + ': ' + e.message + '\n');
    process.exitCode = exitCode;
  }
}

module.exports = {execute, runMain, VERSION};
