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
assert(rootPackage.scripts.demo && rootPackage.scripts['pack:organism']);

const organismPackage = JSON.parse(fs.readFileSync(path.join(organism, 'package.json'), 'utf8'));
assert.equal(organismPackage.name, 'living-software-organism');
assert.equal(organismPackage.version, '0.1.0-rc.7');
assert.equal(organismPackage.private, true);
assert.equal(organismPackage.bin.lso, 'cli.js');
assert.equal(organismPackage.license, 'MIT');
assert(fs.existsSync(path.join(organism, 'LICENSE')), 'ORGANISM_MIT_LICENSE_MISSING');

// Keep user-facing setup instructions aligned with the two offline install paths.
for (const suffix of ['.md', '.ru.md']) {
  for (const page of ['README', 'components/organism/README', 'docs/getting-started', 'docs/productization']) {
    const guide = fs.readFileSync(path.join(root, page + suffix), 'utf8');
    assert(guide.includes('node components/organism/cli.js init YOUR_PROJECT_PATH --dry-run'), page + suffix);
    assert(!/\bnpm\s+(?:i|install|add)\b[^\n]*\sliving-software-organism(?:@|\s|$)/i.test(guide), 'REGISTRY_INSTALL_IN_GUIDE');
    if (page === 'docs/getting-started') {
      assert(guide.includes('SHA256SUMS') && guide.includes('npm install --offline'), 'OFFLINE_INSTALL_GUIDE');
      assert(guide.includes(organismPackage.name + '-' + organismPackage.version + '.tgz'), 'RELEASE_FILENAME');
    }
  }
}

const { run: checkPrivacy } = require('./privacy');
assert(checkPrivacy(root), 'PRIVATE_LEAK_FINDINGS');

const linkPattern = /\[[^\]]+\]\(([^)]+)\)/g;
const broken = [];
for (const rel of ['README.md','README.ru.md','LICENSING.md','docs/architecture.md','docs/getting-started.md','docs/getting-started.ru.md','docs/provenance.md']) {
  const file = path.join(root, rel);
  const content = fs.readFileSync(file, 'utf8');
  let match;
  while ((match = linkPattern.exec(content))) {
    const target = match[1].split('#', 1)[0].replace(/^<|>$/g, '');
    if (!target || /^(?:https?:|mailto:)/.test(target)) continue;
    if (!fs.existsSync(path.resolve(path.dirname(file), target))) broken.push(rel + ' -> ' + match[1]);
  }
}
assert.deepEqual(broken, [], 'BROKEN_ROOT_LINKS');

console.log(JSON.stringify({
  result: 'PASS',
  corpus_manifest_files: Object.keys(manifest.files).length,
  corpus_manifest_sha256: hash(path.join(corpus, 'MANIFEST_SHA256.json')),
  private_leak_findings: 0,
  broken_root_links: broken.length,
  nested_git: false
}));
