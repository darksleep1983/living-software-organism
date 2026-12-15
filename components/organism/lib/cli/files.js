'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {inside: within} = require('../../src/paths');
const {fail} = require('./errors');

function assertNoLinks(root, target) {
  const base = path.resolve(root);
  const resolved = path.resolve(target);
  if (!within(base, resolved)) fail('UNSAFE_PATH', 'Resolved path escapes project root.');
  const rel = path.relative(base, resolved);
  if (!rel) return base;
  let current = base;
  for (const part of rel.split(path.sep).filter(Boolean)) {
    const parent = current;
    current = path.join(parent, part);
    let entry;
    try {
      entry = fs.readdirSync(parent, {withFileTypes: true}).find(e => e.name === part);
    } catch {
      fail('PATH_CLASSIFICATION_FAILED', 'Unable to classify path safely.');
    }
    if (!entry) return resolved;
    if (entry.isSymbolicLink()) fail('LINK_REJECTED', 'Symlink/reparse path is not accepted.');
    if (!entry.isDirectory() && !entry.isFile()) fail('PATH_CLASSIFICATION_FAILED', 'Unknown filesystem object type.');
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch {
      fail('PATH_CLASSIFICATION_FAILED', 'Unable to inspect path safely.');
    }
    if (stat.isSymbolicLink()) fail('LINK_REJECTED', 'Symlink/reparse path is not accepted.');
    if (entry.isDirectory() !== stat.isDirectory() || entry.isFile() !== stat.isFile()) fail('PATH_CLASSIFICATION_FAILED', 'Filesystem classification mismatch.');
    let real;
    try {
      real = fs.realpathSync(current);
    } catch {
      fail('PATH_CLASSIFICATION_FAILED', 'Unable to resolve path safely.');
    }
    if (!within(base, real)) fail('PATH_ESCAPE', 'Resolved path escapes project root.');
  }
  return resolved;
}

function resolveRoot(arg) {
  const root = path.resolve(arg || process.cwd());
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail('ROOT_REQUIRED', 'Project path must be an existing directory.');
  const real = fs.realpathSync(root);
  if (real !== root) fail('ROOT_LINK', 'Project root must not resolve through a symlink.');
  return root;
}

function projectMetadata(root) {
  const result = {git: false, packageJson: false, testCommand: null};
  try {
    result.git = fs.statSync(path.join(root, '.git')).isDirectory() || fs.statSync(path.join(root, '.git')).isFile();
  } catch {}
  try {
    const p = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    result.packageJson = true;
    result.testCommand = p.scripts && p.scripts.test || null;
  } catch {}
  return result;
}

function cleanupOwned(root) {
  if (!fs.existsSync(root)) return;
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else {
        try { fs.chmodSync(file, 0o600); } catch {}
      }
    }
    try { fs.chmodSync(dir, 0o700); } catch {}
  };
  walk(root);
  fs.rmSync(root, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
}

module.exports = {within, assertNoLinks, resolveRoot, projectMetadata, cleanupOwned};
