'use strict';

const {EXIT} = require('../constants');
const {fail} = require('../errors');
const {resolveRoot} = require('../files');
const {json, renderWorkspace} = require('../format');
const workspace = require('../../../experimental/workspace');

function workspaceCommand(args, opt) {
  const action = args.shift();
  const lookup = action === 'impact' || action === 'uses';
  const key = lookup ? args.shift() : undefined;
  if (!['list', 'check', 'map', 'impact', 'uses'].includes(action) || opt.yes || opt.dry ||
      (lookup && (!key || key.startsWith('-'))) || args.length > 1 ||
      args.some(a => a.startsWith('-')) || (action === 'map' && opt.json)) {
    fail('USAGE', 'Usage: lso workspace check|list|map|impact ID|uses ID [root] [--json except map]');
  }
  const data = workspace.read(resolveRoot(args[0]));
  if (action === 'map') {
    process.stdout.write(workspace.html(data));
    return EXIT.OK;
  }
  const result = workspace.query(data, action, key);
  if (opt.json) process.stdout.write(json(result));
  else process.stdout.write(renderWorkspace(action, key, result));
  return result.result === 'REVIEW' ? EXIT.DEGRADED : EXIT.OK;
}

module.exports = {workspaceCommand};
