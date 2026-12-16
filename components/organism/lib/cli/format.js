'use strict';

const {VERSION} = require('./constants');

function json(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function versions() {
  return {
    productVersion: VERSION,
    architecture: 'v0.1-v0.7',
    experimental: 'unversioned',
    projectCorpusProtocol: '2.0',
    projectCorpusRuntime: '2.2.0'
  };
}

function renderVersionPlain() {
  return [
    'living-software-organism ' + VERSION,
    'Architecture: v0.1-v0.7',
    'Experimental organs: unversioned',
    'Project Corpus Protocol: 2.0; optional Runtime: 2.2.0',
    ''
  ].join('\n');
}

function renderInit(plan) {
  const out = [
    'Detected:',
    '  Git repository          ' + (plan.detected.git ? 'yes' : 'no'),
    '  Project Corpus V2       ' + (plan.detected.projectCorpusV2 ? 'yes' : 'no'),
    '  package.json            ' + (plan.detected.packageJson ? 'yes' : 'no'),
    '  test command            ' + (plan.detected.testCommand ? 'detected (informational)' : 'not detected'),
    '',
    'Will create:'
  ];
  if (plan.create.length) for (const item of plan.create) out.push('  ' + item);
  else out.push('  (nothing)');
  out.push('', 'Will not modify:');
  for (const item of plan.willNotModify) out.push('  ' + item);
  return out.join('\n') + '\n';
}

function help() {
  return [
    'Living Software Organism ' + VERSION,
    'Keep project identity, current state, health and recovery evidence with the project.',
    '',
    'Quick start:',
    '  lso init --dry-run',
    '  lso init --yes',
    '  lso doctor',
    '',
    'Usage: lso <command> [path] [options]',
    '',
    'Everyday commands:',
    '  init [path] [--dry-run|--yes] [--json]   Add project-owned continuity',
    '  doctor [path] [--json]                   Check identity, continuity, health and recovery evidence',
    '  status [path] [--json]                   Compact current snapshot',
    '  findings [path] [--json]                 Current proposal-only findings',
    '',
    'Workspace preview (read-only):',
    '  workspace check|list [root] [--json]     Inspect declared nodes, links and scope conflicts',
    '  workspace impact|uses ID [root] [--json] Trace affected consumers or dependencies',
    '  workspace map [root]                     Print a standalone HTML map to stdout',
    '',
    'Agent and recovery evidence:',
    '  decisions ROOT PATH=SHA256 ...          Read-only structured decision projection',
    '  context [path] --json                    Bounded agent handoff pointers and evidence',
    '  recover plan [path] [--json]             Deterministic recovery evidence plan',
    '  recover deps [path] [--json]             Declared recovery dependencies',
    '  recover rehearse [path] [--json]         Isolated recovery rehearsal',
    '  origin verify [path] [--json]             Explicit bounded Git source verifier',
    '  version | --version                      Product and architecture version',
    '',
    'Options:',
    '  --json  Machine-readable output   --dry-run  Plan only   --yes  Approve shown deterministic init plan',
    '',
    'Architecture vocabulary remains available in the API; you do not need it for everyday use.',
    'No automatic repair, live restore, deletion, shell execution or publication.',
    ''
  ].join('\n');
}

function renderDoctor(d) {
  const out = [
    'Living Software Organism',
    '',
    'Project:              ' + (d.project.id || 'unconfigured'),
    'Project identity:     ' + d.identity,
    'Current continuity:   ' + d.continuity,
    'Health:               ' + d.homeostasis,
    'Recovery evidence:    ' + d.recovery,
    'Source reacquisition: ' + d.reacquisition,
    'Reproducibility:      ' + d.phenotype,
    '',
    'Findings: ' + d.findings.length
  ];
  for (const finding of d.findings) out.push('  ' + finding.severity.padEnd(4) + ' ' + finding.id + ': ' + finding.summary);
  out.push('', 'Scope: declared project consistency and recovery evidence; application behavior was not tested.', 'Nothing was changed.');
  return out.join('\n') + '\n';
}

function renderStatus(s) {
  return [
    'Project: ' + (s.projectId || 'unconfigured'),
    'Project records agree: ' + (s.protocolAgreement ? 'yes' : 'no'),
    'Lifecycle: ' + s.lifecycle,
    'Health: ' + s.homeostasis,
    'Recovery evidence: ' + s.recovery,
    'Recent history: ' + (s.latestHistory || 'not recorded'),
    'Scope: declared project consistency and recovery evidence; application behavior was not tested.',
    'No canonical files were changed.',
    ''
  ].join('\n');
}

function renderFindings(items) {
  if (!items.length) return 'No findings.\n';
  const out = [];
  for (const finding of items) {
    out.push(finding.severity + ' ' + finding.id + ': ' + finding.summary);
    out.push('  Next: ' + finding.nextAction);
    out.push('  Repair: ' + finding.repair);
  }
  return out.join('\n') + '\n';
}

function renderWorkspace(action, key, result) {
  const lines = ['Declared workspace · runtime unverified'];
  if (action === 'list') {
    for (const node of result.nodes) lines.push(node.id + '  ' + node.kind + ' @ ' + node.host);
    for (const edge of result.links) lines.push(edge.from + ' -> ' + edge.to + '  ' + edge.type);
  } else if (action === 'check') {
    lines.push(result.result + ' · ' + result.nodes + ' nodes · ' + result.links + ' links · ' + result.hosts + ' hosts');
    for (const node of result.unlinked) lines.push('No declared links: ' + node);
    for (const conflict of result.conflicts) lines.push('Overlapping claims: ' + conflict.node + ' / ' + conflict.owners.join(', '));
  } else {
    lines.push(action === 'impact' ? 'Affected consumers of ' + key : 'Dependencies of ' + key);
    if (!result.paths.length) lines.push('No declared paths. Verify before making changes.');
    for (const item of result.paths) {
      lines.push((item.conditional ? 'conditional' : 'required') + '  ' + item.route.join(' -> ') + '  [' + item.types.join(', ') + ']');
    }
  }
  return lines.join('\n') + '\n';
}

module.exports = {json, versions, renderVersionPlain, renderInit, help, renderDoctor, renderStatus, renderFindings, renderWorkspace};
