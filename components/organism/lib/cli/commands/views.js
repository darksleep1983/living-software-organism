'use strict';

const fs = require('node:fs');
const path = require('node:path');
const lso = require('../../../src');
const {MESSAGE, VERSION} = require('../constants');
const {fail} = require('../errors');
const {sha} = require('../digest');
const {loadConfig, safeId} = require('../config');

function context(root, c) {
  return lso.createContext({root, projectId: c.projectId, runtime: c.runtime, adapter: lso.projectCorpusAdapter()});
}

function assess(root) {
  const c = loadConfig(root, true);
  if (!c) return {config: null, health: {state: 'UNHEALTHY', findings: [{id: 'CORPUS_ABSENT', severity: 'FAIL'}]}, manifest: null, ctx: null};
  const ctx = context(root, c);
  return {config: c, ctx, health: lso.homeostasis.inspect(ctx), manifest: lso.recovery.buildManifest(ctx)};
}

function doctor(root) {
  const a = assess(root);
  const health = a.health;
  const manifest = a.manifest;
  const findings = health.findings.map(f => ({
    id: f.id,
    code: f.id,
    severity: f.severity,
    state: f.severity === 'PASS' ? 'CURRENT' : 'OBSERVED',
    summary: f.severity === 'PASS' ? f.summary : MESSAGE[f.id] || f.summary,
    evidence: f.detail || null,
    nextAction: f.severity === 'PASS' ? 'None.' : 'Review ' + f.id + ' in project-owned authority; no change is made.',
    repair: 'PROPOSAL_ONLY'
  }));
  const status = health.state === 'STABLE' ? 'HEALTHY' : health.state;
  const readiness = manifest ? manifest.readiness.canonical_substrate : 'NOT_READY';
  const identityCheck = health.state === 'STABLE' ? 'HEALTHY' : health.findings.find(x => x.id === 'IDENTITY_CONTINUITY')?.severity === 'PASS' && health.findings.find(x => x.id === 'PROTOCOL_METADATA')?.severity === 'PASS' ? 'HEALTHY' : 'DEGRADED';
  return {
    schemaVersion: 1,
    productVersion: VERSION,
    architecture: 'v0.1-v0.7',
    project: {id: a.config?.projectId || null, root},
    identity: identityCheck,
    continuity: health.findings.find(x => x.id === 'CONTINUITY')?.severity === 'PASS' ? 'HEALTHY' : 'DEGRADED',
    homeostasis: health.state,
    recovery: readiness,
    readiness,
    reacquisition: 'UNPROVEN',
    phenotype: 'UNVERIFIED',
    findings,
    summary: {health: status, readiness},
    authority: health.authority,
    changed: false,
    raw: {health, manifest}
  };
}

function status(root) {
  const a = assess(root);
  return {
    schemaVersion: 1,
    projectId: a.config?.projectId || null,
    protocolAgreement: a.manifest?.identity.corpus_agreement === true && a.manifest?.identity.policy_agreement === true,
    lifecycle: a.manifest?.identity.lifecycle || 'UNKNOWN',
    homeostasis: a.health.state,
    recovery: a.manifest?.readiness.canonical_substrate || 'NOT_READY',
    latestHistory: null,
    mutation: false
  };
}

function contextView(root) {
  if (!loadConfig(root, true)) fail('CONFIG_MISSING', 'lso.config.json is missing; run lso init.');
  const d = doctor(root);
  const c = d.project.id;
  const files = ['AGENTS.md', '.project-corpus/state/PROJECT.md', '.project-corpus/state/STATUS.md', '.project-corpus/policy.toml'];
  const active = d.raw.manifest?.identity.activeTaskId;
  if (active && active !== 'NONE' && safeId(active)) files.push('.project-corpus/tasks/' + active + '.md');
  const inventory = files.map(ref => {
    const p = path.join(root, ref);
    return {path: ref, present: fs.existsSync(p), sha256: fs.existsSync(p) ? sha(fs.readFileSync(p)) : null};
  });
  return {
    schemaVersion: 1,
    kind: 'lso_agent_context',
    project: {id: c, root},
    authorityPointers: {agents: 'AGENTS.md', project: '.project-corpus/state/PROJECT.md', status: '.project-corpus/state/STATUS.md', policy: '.project-corpus/policy.toml', activeTask: d.raw.manifest?.identity.activeTaskId || null},
    fingerprints: {genome: d.raw.health.fingerprints.genomeSha256, status: d.raw.health.fingerprints.statusSha256},
    health: {homeostasis: d.homeostasis, recovery: d.recovery, readiness: d.readiness},
    findings: d.findings,
    evidenceSources: inventory,
    warnings: ['Evidence only; not project authority.', 'Read project-owned mandatory authority before acting.', 'No repair, restore, write, or execution authority is granted.']
  };
}

function findings(root) {
  return doctor(root).findings;
}

function deps(root) {
  return loadConfig(root, true)?.recovery?.dependencies || [];
}

module.exports = {context, assess, doctor, status, contextView, findings, deps};
