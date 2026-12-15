'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const {fail} = require('../errors');
const {sha} = require('../digest');
const {assertNoLinks, cleanupOwned} = require('../files');
const {loadConfig, validRemote, safeRepoPath} = require('../config');
const {argValue, argValues} = require('../arguments');
const {json} = require('../format');

let gitSpawnSync = spawnSync;

function runGit(cwd, args, timeout = 30000) {
  const r = gitSpawnSync('git', args, {cwd, encoding: null, shell: false, timeout, maxBuffer: 8 * 1024 * 1024, windowsHide: true});
  if (r.error) fail(r.error.code === 'ETIMEDOUT' ? 'GIT_TIMEOUT' : r.error.code === 'ENOENT' ? 'GIT_UNAVAILABLE' : 'GIT_ERROR', 'Git verifier failed (' + (r.error.code || 'error') + ').');
  if (r.status !== 0) fail('GIT_REMOTE_FAILURE', 'Git origin could not be verified (exit ' + r.status + ').');
  return r;
}

function git(cwd, args) {
  return runGit(cwd, args).stdout.toString('utf8').trim();
}

function originVerify(root, args) {
  const cfg = loadConfig(root);
  const origin = cfg.recovery?.origin;
  const remote = argValue(args, '--remote') || origin?.remote;
  const commit = argValue(args, '--commit') || origin?.commit;
  if (!validRemote(remote) || !/^[a-f0-9]{40}$/.test(commit || '')) fail('ORIGIN_DECLARATION_REQUIRED', 'Declare an explicit credential-free Git URL and exact 40-hex commit.');
  const declared = origin?.files || [];
  const paths = argValues(args, '--file');
  const covered = [...new Set([...declared, ...paths])].sort();
  if (!covered.length) fail('ORIGIN_FILES_REQUIRED', 'Declare at least one tracked file using config or --file.');
  covered.forEach(safeRepoPath);
  for (const ref of covered) {
    const full = path.join(root, ...ref.split('/'));
    assertNoLinks(root, full);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) fail('LOCAL_FILE_MISSING', 'Required tracked file is absent: ' + ref);
  }
  const head = git(root, ['rev-parse', 'HEAD']);
  if (head !== commit) fail('UNPROVEN_LOCAL_HEAD', 'Local HEAD does not equal declared commit.');
  const dirty = git(root, ['status', '--porcelain', '--untracked-files=all']);
  if (dirty) fail('UNPROVEN_DIRTY_TREE', 'Worktree/index is not clean; required bytes may be uncommitted.');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lso-origin-'));
  let result;
  try {
    fs.mkdirSync(path.join(work, 'verify'));
    runGit(work, ['-C', path.join(work, 'verify'), 'init', '--quiet']);
    const gitRemote = process.platform === 'win32' && remote.startsWith('file:///') ? remote.slice('file:///'.length) : remote;
    runGit(work, ['-C', path.join(work, 'verify'), 'remote', 'add', 'origin', gitRemote]);
    runGit(work, ['-C', path.join(work, 'verify'), 'fetch', '--no-tags', '--depth=1', 'origin', commit], 120000);
    const fetched = git(path.join(work, 'verify'), ['rev-parse', 'FETCH_HEAD']);
    if (fetched !== commit) fail('ORIGIN_COMMIT_MISMATCH', 'Fetched object did not resolve to exact commit.');
    const listing = runGit(work, ['-C', path.join(work, 'verify'), 'ls-tree', '-r', '-z', '--full-tree', commit], 30000).stdout.toString('utf8');
    const entries = listing.split('\0').filter(Boolean).map(x => {
      const tab = x.indexOf('\t');
      const meta = x.slice(0, tab).split(' ');
      return {mode: meta[0], type: meta[1], oid: meta[2], path: x.slice(tab + 1)};
    }).sort((a, b) => a.path.localeCompare(b.path));
    const map = new Map(entries.filter(x => x.type === 'blob').map(x => [x.path, x]));
    const coveredEvidence = [];
    for (const ref of covered) {
      const entry = map.get(ref);
      if (!entry) fail('ORIGIN_COVERAGE_MISSING', 'Declared file is not tracked at exact commit: ' + ref);
      const blob = runGit(path.join(work, 'verify'), ['-C', path.join(work, 'verify'), 'cat-file', 'blob', entry.oid], 30000).stdout;
      const local = fs.readFileSync(path.join(root, ...ref.split('/')));
      if (!blob.equals(local)) fail('ORIGIN_BYTES_DIFFER', 'Local tracked bytes differ from fetched commit: ' + ref);
      coveredEvidence.push({path: ref, sha256: sha(local)});
    }
    const normalized = remote.replace(/\.git$/, '');
    result = {
      schemaVersion: 1,
      kind: 'lso_git_origin_verification',
      result: remote.startsWith('file://') ? 'LOCAL_GIT_FIXTURE_VERIFIED' : 'REACQUISITION_VERIFIED_FOR_SOURCE',
      verifiedAt: new Date().toISOString(),
      originType: 'git',
      remoteFingerprint: sha(normalized),
      remote: normalized,
      commit,
      coveredFiles: coveredEvidence,
      inventoryDigest: sha(entries.map(x => ({path: x.path, mode: x.mode, oid: x.oid}))),
      restore_authorized: false,
      fullReconstruction: 'UNPROVEN'
    };
    result.receiptDigest = sha(result);
    const receiptDir = path.join(root, cfg.runtime, 'reacquisition');
    assertNoLinks(root, receiptDir);
    fs.mkdirSync(receiptDir, {recursive: true});
    const target = path.join(receiptDir, commit + '.json');
    if (fs.existsSync(target)) fail('RECEIPT_EXISTS', 'Refusing to overwrite an existing receipt.');
    fs.writeFileSync(target, json(result), {flag: 'wx'});
  } finally {
    cleanupOwned(work);
    if (fs.existsSync(work)) fail('TEMP_CLEANUP_FAILED', 'Could not remove owned temporary Git directory.');
  }
  return result;
}

function setGitSpawnSyncForTests(fn) {
  gitSpawnSync = fn || spawnSync;
}

module.exports = {originVerify, setGitSpawnSyncForTests};
