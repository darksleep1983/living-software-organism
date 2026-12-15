'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const rel = file => path.relative(root, file).split(path.sep).join('/');

function sources(area) {
  const dir = path.join(root, area);
  const out = [];
  (function walk(current) {
    for (const entry of fs.readdirSync(current, {withFileTypes: true})) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) out.push(full);
    }
  })(dir);
  return out.sort();
}

function resolveRelative(from, ref) {
  const base = path.resolve(path.dirname(from), ref);
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  if (fs.existsSync(base) && fs.statSync(base).isDirectory() && fs.existsSync(path.join(base, 'index.js'))) return path.join(base, 'index.js');
  if (fs.existsSync(base + '.js')) return base + '.js';
  throw new Error('UNRESOLVED_REQUIRE ' + rel(from) + ' -> ' + ref);
}

function graph() {
  const edges = new Map();
  for (const area of ['src', 'experimental', 'lib']) {
    for (const file of sources(area)) {
      const node = rel(file);
      if (!edges.has(node)) edges.set(node, []);
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(/require\(['"](\.[^'"]+)['"]\)/g)) {
        edges.get(node).push(rel(resolveRelative(file, match[1])));
      }
    }
  }
  return edges;
}

test('public API keeps stable namespaces and exposes experimental functions only through the explicit namespace', () => {
  const lso = require('../src');
  assert.deepEqual(Object.keys(lso).sort(), ['capabilities', 'context', 'corpus-adapter', 'createContext', 'experimental', 'history', 'homeostasis', 'immune', 'metabolism', 'projectCorpusAdapter', 'recovery', 'repair'].filter(k => k !== 'context' && k !== 'corpus-adapter').sort());
  for (const name of ['createContext', 'projectCorpusAdapter', 'homeostasis', 'repair', 'capabilities', 'immune', 'metabolism', 'history', 'recovery', 'experimental']) assert(name in lso, name);
  assert.deepEqual(Object.keys(lso.homeostasis), ['inspect']);
  assert.deepEqual(Object.keys(lso.repair).sort(), ['assertFresh', 'freeze', 'validContract', 'verify']);
  assert.deepEqual(Object.keys(lso.recovery).sort(), ['buildManifest', 'receiptHash', 'rehearse', 'stableSha', 'verifyRehearsal']);
  assert.deepEqual(Object.keys(lso.experimental).sort(), ['CLASSES', 'STATES', 'capsule', 'confined', 'fileHash', 'hygiene', 'persist', 'phenotype', 'readiness', 'seal', 'supervision', 'trace', 'validateContract', 'verifyCapsule', 'verifyTrace']);
  for (const internal of ['execute', 'init', 'doctor', 'originVerify']) assert.equal(internal in lso, false, 'CLI internals must not leak into the programmatic API');
  const workspace = require('../experimental/workspace');
  assert.deepEqual(Object.keys(workspace).sort(), ['html', 'inspect', 'query', 'read', 'validate']);
});

test('implementation areas are separate and have no circular dependencies', () => {
  assert(fs.existsSync(path.join(root, 'experimental', 'index.js')));
  assert(fs.existsSync(path.join(root, 'experimental', 'workspace.js')));
  assert(!fs.existsSync(path.join(root, 'src', 'experimental.js')));
  assert(!fs.existsSync(path.join(root, 'src', 'workspace.js')));
  assert(fs.existsSync(path.join(root, 'lib', 'cli', 'dispatch.js')));
  const edges = graph();
  for (const [from, targets] of edges) {
    for (const to of targets) {
      if (from.startsWith('src/') && from !== 'src/index.js') assert(!to.startsWith('experimental/'), 'stable module imports experimental: ' + from + ' -> ' + to);
      if (from === 'src/index.js') assert(to === 'experimental/index.js' || to.startsWith('src/'), 'only the index re-exports experimental');
      if (from.startsWith('experimental/')) assert(!to.startsWith('lib/') && to !== 'src/index.js', 'experimental must not depend on CLI or the aggregate index: ' + from + ' -> ' + to);
    }
  }
  const visiting = new Set(), done = new Set();
  const visit = node => {
    assert(!visiting.has(node), 'require cycle: ' + node);
    if (done.has(node)) return;
    visiting.add(node);
    for (const next of edges.get(node) || []) visit(next);
    visiting.delete(node);
    done.add(node);
  };
  for (const node of edges.keys()) visit(node);
});

test('CLI entrypoint is a thin composition root over the isolated modules', () => {
  const entry = fs.readFileSync(path.join(root, 'cli.js'), 'utf8');
  assert(entry.split('\n').length <= 40);
  assert.doesNotMatch(entry, /function\s+(doctor|status|originVerify|workspaceCommand|renderDoctor)\b/);
  assert.match(entry, /require\('\.\/lib\/cli\/dispatch'\)/);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const area of ['experimental', 'lib']) assert(pkg.files.includes(area), 'package distribution must include ' + area);
});
