'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const corpus = path.join(root, 'components', 'project-corpus');
const organism = path.join(root, 'components', 'organism');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

assert(fs.existsSync(path.join(corpus, 'MANIFEST_SHA256.json')), 'CORPUS_MANIFEST_MISSING');
assert(fs.existsSync(path.join(organism, 'src', 'index.js')), 'ORGANISM_ENTRY_MISSING');
assert(!fs.existsSync(path.join(corpus, '.git')), 'NESTED_CORPUS_GIT');
assert(!fs.existsSync(path.join(organism, '.git')), 'NESTED_ORGANISM_GIT');

const manifest = JSON.parse(fs.readFileSync(path.join(corpus, 'MANIFEST_SHA256.json'), 'utf8'));
const missing = [];
const mismatched = [];
for (const [rel, expected] of Object.entries(manifest.files)) {
  const file = path.join(corpus, ...rel.split('/'));
  if (!fs.existsSync(file)) missing.push(rel);
  else if (hash(file) !== expected) mismatched.push(rel);
}
assert.deepEqual(missing, [], 'CORPUS_IMPORT_MISSING');
assert.deepEqual(mismatched, [], 'CORPUS_IMPORT_HASH_MISMATCH');

const corpusPackage = fs.readFileSync(path.join(corpus, 'pyproject.toml'), 'utf8');
assert(corpusPackage.includes('name = "project-corpus"'), 'CORPUS_PACKAGE_IDENTITY');
assert(corpusPackage.includes('version = "2.2.0"'), 'CORPUS_RUNTIME_VERSION');

const rootPackage = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.equal(rootPackage.license, 'MIT');
assert.equal(rootPackage.private, true);
assert(fs.existsSync(path.join(root, 'LICENSE')), 'ROOT_MIT_LICENSE_MISSING');
assert.equal(rootPackage.scripts.test, 'node tools/verify.js');
assert.equal(rootPackage.scripts.check, 'node tools/check.js');
assert(rootPackage.scripts.demo && rootPackage.scripts['test:source']);

const organismPackage = JSON.parse(fs.readFileSync(path.join(organism, 'package.json'), 'utf8'));
assert.equal(organismPackage.name, 'living-software-organism');
assert.equal(organismPackage.version, '0.1.0-rc.10');
assert.equal(organismPackage.private, true);
assert.equal(organismPackage.bin.lso, 'cli.js');
assert.equal(organismPackage.license, 'MIT');
assert(fs.existsSync(path.join(organism, 'LICENSE')), 'ORGANISM_MIT_LICENSE_MISSING');
for (const [label, pkg] of [['root', rootPackage], ['organism', organismPackage]]) {
  assert.equal(pkg.private, true, 'PACKAGE_MUST_BE_PRIVATE:' + label);
  assert(!pkg.publishConfig, 'PUBLISH_CONFIG_PRESENT:' + label);
  assert(!Object.keys(pkg.scripts || {}).some(name => /^publish/i.test(name)), 'PUBLISH_SCRIPT_PRESENT:' + label);
}

// The public setup guides should work directly from a source download.
const packageManagerReference = /\b(?:npm|npx|npmjs)(?:\b|\.)/i;
for (const suffix of ['.md', '.ru.md']) {
  for (const page of ['README', 'components/organism/README', 'docs/getting-started', 'docs/productization']) {
    const guide = fs.readFileSync(path.join(root, page + suffix), 'utf8');
    assert(guide.includes('node components/organism/cli.js init YOUR_PROJECT_PATH --dry-run'), page + suffix);
  }
}
assert(!packageManagerReference.test(fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8')), 'PACKAGE_MANAGER_IN_CI');

const { run: checkPrivacy } = require('./privacy');
assert(checkPrivacy(root), 'PRIVATE_LEAK_FINDINGS');

const linkPattern = /\[[^\]]+\]\(([^)]+)\)/g;
const broken = [];
const markdownFiles = [];
(function walkMarkdown(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (['.git', '.project-corpus', '.lso-runtime', 'Backups', 'node_modules', 'coverage', 'HANDOFF.md', 'CHECKPOINT.md'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(full);
    else if (entry.name.endsWith('.md')) markdownFiles.push(full);
  }
})(root);
const packageManagerReferences = [];
for (const file of markdownFiles.sort()) {
  const rel = path.relative(root, file).replaceAll('\\', '/');
  const content = fs.readFileSync(file, 'utf8');
  if (packageManagerReference.test(content)) packageManagerReferences.push(rel);
  let match;
  linkPattern.lastIndex = 0;
  while ((match = linkPattern.exec(content))) {
    const target = match[1].split('#', 1)[0].replace(/^<|>$/g, '');
    if (!target || /^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target)) continue;
    if (!fs.existsSync(path.resolve(path.dirname(file), target))) broken.push(rel + ' -> ' + match[1]);
  }
}
assert.deepEqual(broken, [], 'BROKEN_PUBLIC_LINKS');
assert.deepEqual(packageManagerReferences, [], 'UNSUPPORTED_PACKAGE_MANAGER_REFERENCE');

console.log(JSON.stringify({
  result: 'PASS',
  corpus_manifest_files: Object.keys(manifest.files).length,
  corpus_manifest_sha256: hash(path.join(corpus, 'MANIFEST_SHA256.json')),
  private_leak_findings: 0,
  broken_root_links: broken.length,
  markdown_files_checked: markdownFiles.length,
  package_manager_references: packageManagerReferences.length,
  nested_git: false
}));
