'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {CONFIG, TEMPLATE} = require('../constants');
const {fail} = require('../errors');
const {assertNoLinks, projectMetadata} = require('../files');
const {configPath, safeId, validateConfig} = require('../config');
const {json, renderInit} = require('../format');
const {parseMetadata} = require('../../../src/corpus-metadata');

const CORPUS_FILES = ['AGENTS.md', '.project-corpus/state/PROJECT.md', '.project-corpus/state/STATUS.md', '.project-corpus/policy.toml'];
const CONTINUITY_DIRS = ['.project-corpus/tasks', '.project-corpus/reports', '.project-corpus/history'];

const CYRILLIC_MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  і: 'i', ї: 'yi', є: 'ye', ґ: 'g'
};

function slug(s) {
  const transliterated = s.toLowerCase().replace(/[а-яёіїєґ]/g, ch => CYRILLIC_MAP[ch] || '');
  const id = transliterated.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 64);
  return id.length >= 3 ? id : (id ? id + '-project' : 'project');
}

function confirm(plan) {
  process.stdout.write(renderInit(plan));
  if (!process.stdin.isTTY) return false;
  process.stderr.write('Create exactly these files/directories? [y/N] ');
  const bytes = Buffer.alloc(16);
  const n = fs.readSync(0, bytes, 0, bytes.length, null);
  return /^y(?:es)?$/i.test(bytes.subarray(0, n).toString('utf8').trim());
}

function init(root, opt, confirmFn = confirm) {
  const meta = projectMetadata(root);
  const existingConfig = configPath(root);
  assertNoLinks(root, existingConfig);

  const corpus = CORPUS_FILES.some(f => fs.existsSync(path.join(root, f))) || fs.existsSync(path.join(root, '.project-corpus'));
  const allCorpus = CORPUS_FILES.every(f => fs.existsSync(path.join(root, f)));
  if (corpus && !allCorpus) fail('CORPUS_INCOMPATIBLE', 'Existing partial/incompatible Corpus state; refusing to overwrite.');
  const projectMeta = allCorpus ? parseMetadata(fs.readFileSync(path.join(root, '.project-corpus/state/PROJECT.md'), 'utf8'), 'PROJECT') : null;
  const statusMeta = allCorpus ? parseMetadata(fs.readFileSync(path.join(root, '.project-corpus/state/STATUS.md'), 'utf8'), 'STATUS') : null;
  if (allCorpus && (!projectMeta.valid || !statusMeta.valid)) fail('CORPUS_INCOMPATIBLE', 'Existing Corpus V2 metadata or sections are invalid.');
  const projectId = allCorpus ? projectMeta.values['Project-ID'] : slug(path.basename(root));
  if (!safeId(projectId)) fail('PROJECT_ID_INVALID', 'Existing project ID is invalid.');
  if (allCorpus) {
    const pc = fs.readFileSync(path.join(root, '.project-corpus/policy.toml'), 'utf8');
    if (statusMeta.values['Project-ID'] !== projectId || !pc.includes('project_id = "' + projectId + '"') || !pc.includes('policy_version = "2.0"')) fail('CORPUS_INCOMPATIBLE', 'Existing Corpus identity/policy does not agree with supported V2.');
  }

  const planned = [];
  if (!allCorpus) for (const rel of CORPUS_FILES) planned.push(rel);
  for (const rel of CONTINUITY_DIRS) if (!fs.existsSync(path.join(root, rel))) planned.push(rel);
  const config = {schemaVersion: 1, projectId, adapter: 'project-corpus-v2', runtime: '.lso-runtime', recovery: {dependencies: []}};
  if (!fs.existsSync(existingConfig)) planned.push(CONFIG);
  else {
    let existing;
    try {
      existing = JSON.parse(fs.readFileSync(existingConfig, 'utf8'));
    } catch {
      fail('CONFIG_INVALID', 'Existing lso.config.json is not valid JSON.');
    }
    validateConfig(existing);
    if (existing.projectId !== projectId) fail('CONFIG_BINDING_MISMATCH', 'Existing config is bound to another project.');
  }

  const plan = {
    schemaVersion: 1,
    projectId,
    root,
    detected: {git: meta.git, projectCorpusV2: allCorpus, packageJson: meta.packageJson, testCommand: meta.testCommand},
    create: planned.sort(),
    willNotModify: ['source files', 'Git history', 'dependencies', 'external services'],
    dryRun: opt.dry
  };
  let approved = opt.yes;
  if (!approved && !opt.dry && !opt.json) approved = confirmFn(plan);
  if (opt.dry || (!opt.yes && opt.json) || !approved) return {...plan, result: 'NOT_APPLIED'};
  if (opt.yes) process.stderr.write(renderInit(plan));

  const writes = [];
  if (!allCorpus) {
    for (const rel of CORPUS_FILES) {
      const dst = path.join(root, rel);
      if (fs.existsSync(dst)) fail('CANONICAL_EXISTS', 'Refusing to overwrite ' + rel);
      const src = path.join(TEMPLATE, rel);
      let body = fs.readFileSync(src, 'utf8');
      body = body.replaceAll('example-project', projectId).replaceAll('Example Project', path.basename(root));
      writes.push([dst, body]);
    }
  }
  if (!fs.existsSync(existingConfig)) writes.push([existingConfig, json(config)]);
  for (const [dst, body] of writes) {
    assertNoLinks(root, dst);
    fs.mkdirSync(path.dirname(dst), {recursive: true});
    fs.writeFileSync(dst, body, {flag: 'wx'});
  }
  for (const rel of CONTINUITY_DIRS) {
    const dir = path.join(root, rel);
    assertNoLinks(root, dir);
    fs.mkdirSync(dir, {recursive: true});
  }
  return {...plan, result: 'INITIALIZED', created: writes.map(([p]) => path.relative(root, p).replaceAll('\\', '/')).sort()};
}

module.exports = {init, slug};
