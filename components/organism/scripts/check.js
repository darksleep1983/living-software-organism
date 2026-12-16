'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const files = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    if (['.git', '.project-corpus', '.lso-runtime', 'node_modules', 'coverage'].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    assert(!e.isSymbolicLink(), 'PUBLIC_TREE_LINK');
    if (e.isDirectory()) walk(full);
    else files.push(full);
  }
}
walk(root);
const relOf = full => path.relative(root, full).split(path.sep).join('/');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json')));
assert.equal(packageJson.name, 'living-software-organism');
assert(packageJson.private === true && packageJson.version === '0.1.0-rc.10' && packageJson.license === 'MIT');
assert(packageJson.bin && packageJson.bin.lso === 'cli.js');
assert(!packageJson.dependencies && !packageJson.devDependencies);
for (const area of ['cli.js', 'experimental', 'lib', 'schemas', 'src', 'templates']) {
  assert(packageJson.files && packageJson.files.includes(area), 'PACKAGE_FILES_MISSING:' + area);
}
assert(fs.existsSync(path.join(root, 'cli.js')) && fs.existsSync(path.join(root, 'schemas', 'lso.config.schema.json')) && fs.existsSync(path.join(root, 'templates', 'v2', 'minimal', '.project-corpus', 'state', 'PROJECT.md')));
assert(fs.existsSync(path.join(root, 'LICENSE')), 'MIT_LICENSE_MISSING');
const forbidden = [/\b[A-Za-z]:[\\/](?!path[\\/]to[\\/])[A-Za-z0-9_.-]+[\\/]/i, /(?:sk|ghp|github_pat)-[A-Za-z0-9_]{20,}/, /-----BEGIN (?:RSA |OPENSSH )?PRIVATE KEY-----/];
const coreSurface = [/child_process/, /require\(['"](?:node:)?(?:net|http|https|tls|dgram)['"]\)/, /\b(?:setInterval|setTimeout|fetch)\s*\(/, /\b(?:rmSync|unlinkSync|rmdirSync)\s*\(/, /control_plane/, /graphRoot/];
const coreBuiltins = ['fs', 'path', 'crypto', 'node:fs', 'node:path', 'node:crypto'];
const cliBuiltins = [...coreBuiltins, 'os', 'child_process', 'node:os', 'node:child_process'];
const under = (target, dir) => target === dir || target.startsWith(dir + path.sep);
for (const full of files) {
  const rel = relOf(full);
  const area = rel.split('/')[0];
  const text = fs.readFileSync(full, 'utf8');
  for (const pattern of forbidden) assert(!pattern.test(text), 'PRIVATE_CONTENT:' + rel);
  assert(!text.includes('*** Add ' + 'File:'), 'PATCH_DEBRIS');
  if (full.endsWith('.json')) JSON.parse(text);
  if (full.endsWith('.md')) {
    for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const ref = match[1].split('#')[0];
      if (ref && !/^[a-z]+:/i.test(ref)) assert(fs.existsSync(path.resolve(path.dirname(full), ref)), 'BROKEN_LINK:' + ref);
    }
  }
  if (area === 'src' || area === 'experimental') {
    let coreText = text;
    if (rel === 'src/history.js') {
      // Only the same-directory, confined history replacement temp may be removed.
      assert(text.includes('const checkedTemp = confined(ctx.root, tempRef);') && text.includes('fs.unlinkSync(checkedTemp);'), 'HISTORY_TEMP_CLEANUP_GUARD');
      coreText = text.replace('fs.unlinkSync(checkedTemp);', '');
    }
    for (const pattern of coreSurface) assert(!pattern.test(coreText), 'FORBIDDEN_CORE_SURFACE:' + rel);
    for (const match of text.matchAll(/require\(['"]([^'"]+)['"]\)/g)) {
      const ref = match[1];
      if (ref.startsWith('.')) {
        const target = path.resolve(path.dirname(full), ref);
        if (area === 'src') {
          const indexExportsExperimental = rel === 'src/index.js' && under(target, path.join(root, 'experimental'));
          assert(under(target, path.join(root, 'src')) || indexExportsExperimental, 'CORE_DEPENDENCY_ESCAPE:' + rel);
        } else {
          assert(under(target, path.join(root, 'experimental')) || under(target, path.join(root, 'src')), 'EXPERIMENTAL_DEPENDENCY_ESCAPE:' + rel);
        }
      } else assert(coreBuiltins.includes(ref), 'UNDECLARED_DEPENDENCY:' + rel);
    }
  } else if (area === 'lib') {
    for (const match of text.matchAll(/require\(['"]([^'"]+)['"]\)/g)) {
      const ref = match[1];
      if (ref.startsWith('.')) {
        const target = path.resolve(path.dirname(full), ref);
        assert(under(target, path.join(root, 'lib')) || under(target, path.join(root, 'src')) || under(target, path.join(root, 'experimental')) || target === path.join(root, 'package.json'), 'CLI_DEPENDENCY_ESCAPE:' + rel);
      } else assert(cliBuiltins.includes(ref), 'UNDECLARED_CLI_DEPENDENCY:' + rel);
    }
  }
}
for (const label of ['README.md', 'README.ru.md']) {
  const text = fs.readFileSync(path.join(root, label), 'utf8');
  assert(text.includes('v0.7') && text.includes('MIT License'));
}
console.log(JSON.stringify({result: 'PASS', public_files: files.length, checks: ['links', 'json', 'metadata', 'leak_patterns', 'component_boundaries', 'no_execution_network_polling_delete_in_core', 'maturity_license']}));
