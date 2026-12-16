'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const {confined} = require('./paths');
const {demand} = require('./shared');
const MAX_OUTPUT = 32768;

function decisions(root, specs) {
  demand(Array.isArray(specs) && specs.length > 0 && specs.length <= 32, 'DECISION_SOURCES_INVALID');
  const records = [], issues = [], seenPaths = new Set();
  for (const spec of specs) {
    demand(spec && typeof spec.path === 'string' && /^[a-f0-9]{64}$/.test(spec.sha256) && !seenPaths.has(spec.path), 'DECISION_SOURCE_INVALID');
    demand(!/^\.project-corpus\/(?:history|handoff-archive)(?:\/|$)/i.test(spec.path), 'DECISION_HISTORICAL_SOURCE');
    seenPaths.add(spec.path);
    const file = confined(root, spec.path);
    const before = fs.lstatSync(file);
    demand(before.isFile() && before.size <= 65536, 'DECISION_SOURCE_INVALID');
    const bytes = fs.readFileSync(file);
    const after = fs.lstatSync(file);
    const hash = crypto.createHash('sha256').update(bytes).digest('hex');
    demand(bytes.length <= 65536 && before.ino === after.ino && before.size === after.size && before.mtimeMs === after.mtimeMs && hash === spec.sha256, 'STALE_SOURCE');
    let text;
    try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
    catch { issues.push({source: spec.path, sha256: hash, reason: 'INVALID_OR_UNCERTAIN_RECORD'}); continue; }
    const fields = {}; let invalid = /\r(?!\n)|[\u0085\u2028\u2029]/.test(text);
    for (const line of text.split(/\r?\n/)) {
      if (!/^-\s*(ID|Key|Scope|Value|Status|Rationale|Supersedes)\s*:/i.test(line)) continue;
      const match = /^- (ID|Key|Scope|Value|Status|Rationale|Supersedes): (.*)$/.exec(line);
      if (!match || Object.hasOwn(fields, match[1])) { invalid = true; continue; }
      fields[match[1]] = match[2].trim();
    }
    const required = ['ID', 'Key', 'Scope', 'Value', 'Status', 'Rationale'];
    if (invalid || Object.values(fields).some(v => Buffer.byteLength(v) > 1024) ||
        required.some(k => !fields[k]) || !/^[A-Za-z0-9._-]+$/.test(fields.ID || '') ||
        !['approved', 'proposal'].includes(fields.Status) ||
        (Object.hasOwn(fields, 'Supersedes') && !fields.Supersedes)) {
      issues.push({source: spec.path, sha256: hash, reason: 'INVALID_OR_UNCERTAIN_RECORD'}); continue;
    }
    records.push({id: fields.ID, key: fields.Key, scope: fields.Scope, value: fields.Value,
      status: fields.Status, rationale: fields.Rationale, supersedes: fields.Supersedes || null,
      source: spec.path, sha256: hash});
  }
  const byId = new Map(), replaced = new Set();
  for (const r of records) {
    if (byId.has(r.id)) issues.push({source: r.source, sha256: r.sha256, reason: 'DUPLICATE_ID'});
    else byId.set(r.id, r);
  }
  for (const r of records.filter(x => x.status === 'approved' && x.supersedes)) {
    const old = byId.get(r.supersedes);
    if (!old || old === r || old.status !== 'approved' || old.key !== r.key || old.scope !== r.scope || replaced.has(old.id))
      issues.push({source: r.source, sha256: r.sha256, reason: 'INVALID_SUPERSEDES'});
    else replaced.add(old.id);
  }
  for (const r of records) {
    const seen = new Set(); let node = r;
    while (node && node.status === 'approved' && node.supersedes) {
      if (seen.has(node.id)) { issues.push({source: r.source, sha256: r.sha256, reason: 'SUPERSEDES_CYCLE'}); break; }
      seen.add(node.id); node = byId.get(node.supersedes);
    }
  }
  const proposals = [];
  for (const r of records.filter(x => x.status === 'proposal')) {
    let target = null;
    if (r.supersedes) {
      const old = byId.get(r.supersedes);
      if (!old || old === r || old.status !== 'approved' || old.key !== r.key || old.scope !== r.scope || replaced.has(old.id)) {
        issues.push({source: r.source, sha256: r.sha256, reason: 'INVALID_PROPOSAL_TARGET'});
        continue;
      }
      target = {id: old.id, source: old.source, sha256: old.sha256};
    }
    proposals.push({...r, target});
  }
  const history = records.filter(r => r.status === 'approved' && replaced.has(r.id))
    .map(r => ({id: r.id, source: r.source, sha256: r.sha256, supersedes: r.supersedes}));
  const candidates = records.filter(r => r.status === 'approved' && !replaced.has(r.id));
  const groups = new Map();
  for (const r of candidates) {
    const key = JSON.stringify([r.key, r.scope]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const conflicts = [];
  for (const group of groups.values()) if (new Set(group.map(x => x.value)).size > 1)
    conflicts.push({key: group[0].key, scope: group[0].scope, decisions: group,
      recommendation: 'Stop dependent work until the owner resolves this conflict.'});
  const result = {authority: 'NON_AUTHORITATIVE', scope: 'SELECTED_SOURCES_ONLY',
    current: issues.length || conflicts.length ? [] : candidates, proposals, history, conflicts, issues};
  demand(Buffer.byteLength(JSON.stringify(result) + '\n') <= MAX_OUTPUT, 'DECISION_BUDGET_EXCEEDED');
  return result;
}
module.exports = {decisions};
