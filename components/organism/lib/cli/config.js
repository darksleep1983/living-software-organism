'use strict';

const fs = require('node:fs');
const path = require('node:path');
const safePaths = require('../../src/paths');
const {SCHEMA, CONFIG} = require('./constants');
const {fail} = require('./errors');
const {assertNoLinks} = require('./files');

function safeId(s) {
  return typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(s);
}

function configPath(root) {
  return path.join(root, CONFIG);
}

function loadConfig(root, optional = false) {
  const file = configPath(root);
  assertNoLinks(root, file);
  if (!fs.existsSync(file)) {
    if (optional) return null;
    fail('CONFIG_MISSING', 'lso.config.json is missing; run lso init.');
  }
  let config;
  try {
    config = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    fail('CONFIG_INVALID', 'lso.config.json is not valid JSON.');
  }
  validateConfig(config);
  return config;
}

function validateConfig(c) {
  const allowed = ['schemaVersion', 'projectId', 'adapter', 'runtime', 'recovery'];
  if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).some(k => !allowed.includes(k))) fail('CONFIG_INVALID', 'Unknown or invalid configuration fields.');
  if (c.schemaVersion !== SCHEMA || !safeId(c.projectId) || c.adapter !== 'project-corpus-v2' || typeof c.runtime !== 'string' || c.runtime !== '.lso-runtime') fail('CONFIG_INVALID', 'Configuration schema, project ID, adapter, or runtime is unsupported.');
  if (c.recovery !== undefined) {
    if (!c.recovery || typeof c.recovery !== 'object' || Array.isArray(c.recovery) || Object.keys(c.recovery).some(k => !['dependencies', 'origin'].includes(k))) fail('CONFIG_INVALID', 'Unknown recovery configuration field.');
    if (c.recovery.dependencies !== undefined && (!Array.isArray(c.recovery.dependencies) || c.recovery.dependencies.length > 128 || c.recovery.dependencies.some(d => !d || typeof d !== 'object' || Object.keys(d).some(k => !['id', 'class', 'required', 'note', 'path', 'constraint'].includes(k)) || !safeId(d.id) || !['source/git', 'runtime/toolchain', 'package-lockfile', 'environment-presence', 'external-service', 'durable-data'].includes(d.class) || typeof d.required !== 'boolean' || Object.values(d).some(v => typeof v === 'string' && /(?:password|secret|token|api[_-]?key)\s*[:=]\s*\S+|-----BEGIN .*PRIVATE KEY-----/i.test(v))))) fail('CONFIG_INVALID', 'Recovery dependencies contain unsupported fields or secret-like values.');
    if (c.recovery.origin !== undefined) {
      const o = c.recovery.origin;
      if (!o || Object.keys(o).some(k => !['type', 'remote', 'commit', 'files'].includes(k)) || o.type !== 'git' || !validRemote(o.remote) || !/^[a-f0-9]{40}$/.test(o.commit) || !Array.isArray(o.files) || o.files.length < 1 || o.files.length > 256 || new Set(o.files).size !== o.files.length || o.files.some(x => typeof x !== 'string')) fail('CONFIG_INVALID', 'Git origin requires explicit credential-free URL, exact commit and file list.');
      for (const f of o.files) safeRepoPath(f);
    }
  }
  return c;
}

function validRemote(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\r\n\0]/.test(value) || /(?:^|\/\/)[^/@]+:[^/@]+@/.test(value)) return false;
  return /^file:\/\/\/(?:[A-Za-z]:\/)?[A-Za-z0-9._~/-]+(?:\.git)?$/.test(value) || /^https:\/\/[A-Za-z0-9.-]+(?::[0-9]+)?\/[A-Za-z0-9._/-]+(?:\.git)?$/.test(value) || /^ssh:\/\/[A-Za-z0-9._-]+@[A-Za-z0-9.-]+(?::[0-9]+)?\/[A-Za-z0-9._/-]+(?:\.git)?$/.test(value) || /^git@[A-Za-z0-9.-]+:[A-Za-z0-9._/-]+(?:\.git)?$/.test(value);
}

function safeRepoPath(ref) {
  try {
    safePaths.relative(ref);
  } catch {
    fail('UNSAFE_PATH', 'Unsafe repository-relative path.');
  }
}

module.exports = {safeId, configPath, loadConfig, validateConfig, validRemote, safeRepoPath};
