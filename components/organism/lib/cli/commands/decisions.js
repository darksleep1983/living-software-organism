'use strict';
const {resolveRoot} = require('../files');
const {fail} = require('../errors');
const views = require('./views');
const {EXIT} = require('../constants');
function run(args) {
  if (args.length < 2) fail('USAGE', 'Usage: lso decisions ROOT PATH=SHA256 [PATH=SHA256 ...]');
  const root = resolveRoot(args.shift());
  const specs = args.map(spec => {
    const m = /^(.*)=([0-9a-f]{64})$/.exec(spec);
    if (!m) fail('USAGE', 'Each decision requires PATH=SHA256.');
    return {path: m[1], sha256: m[2]};
  });
  const assessment = views.assess(root);
  if (!assessment.manifest || !assessment.manifest.identity.corpus_agreement ||
      !assessment.manifest.identity.policy_agreement || assessment.manifest.readiness.canonical_substrate === 'NOT_READY')
    fail('IDENTITY_CONTINUITY', 'Project identity is not verified.');
  const value = assessment.ctx.adapter.decisions(assessment.ctx, specs);
  process.stdout.write(JSON.stringify(value) + '\n');
  return value.conflicts.length || value.issues.length ? EXIT.DEGRADED : EXIT.OK;
}
module.exports = {run};
