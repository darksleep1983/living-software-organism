'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const anywhere = new Set(['.git', 'node_modules', '__pycache__', '.pytest_cache', 'site', 'build', 'dist']);
const local = new Set(['.project-corpus', '.lso-runtime', 'HANDOFF.md', 'CHECKPOINT.md', 'lso.workspace.json', 'workspace-map.html', '.project-continuity.lock']);

const rules = [
  ['local_windows_root', /(?<![\w\\])[A-Za-z]:[\\/](?!path[\\/]to[\\/]|users[\\/]example[\\/]|Windows[\\/]system32\b)[A-Za-z0-9_.-]+[\\/]/i],
  ['local_home', /\/(?:home|Users)\/(?!example(?:\/|\b))[^/\s<>]+\//i],
  ['private_lan', /\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/],
  ['github_token', /(?:ghp_|github_pat_)[A-Za-z0-9_]{12,}/],
  ['npm_token', /\bnpm_[A-Za-z0-9]{12,}/],
  ['api_key', /\bsk-[A-Za-z0-9_-]{12,}/],
  ['private_key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/]
];
const emailPattern = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
function safeExampleEmail(value) {
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:example\.(?:com|org|net|invalid)|[a-z0-9.-]+\.invalid)$/i.test(value);
}
function hasPrivateEmail(content) {
  return (content.match(emailPattern) || []).some(email => !allowedEmail(email));
}

function git(root, args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', shell: false, maxBuffer: 32 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error('GIT_SCOPE_UNAVAILABLE');
  return result.stdout;
}
function hasGit(root) {
  return fs.existsSync(path.join(root, '.git'));
}
function scan(root, terms = []) {
  if (!Array.isArray(terms) || !terms.every(t => typeof t === 'string' && t.length)) throw new Error('INVALID_PRIVATE_TERMS');
  const counts = {};
  const hit = id => { counts[id] = (counts[id] || 0) + 1; };
  const inspect = (rel, tracked = false) => {
    const parts = rel.split('/');
    if (tracked && local.has(parts[0])) { hit('tracked_local_continuity'); return; }
    if (!tracked && (parts.some(p => anywhere.has(p)) || local.has(parts[0]))) return;
    if (/^\.env(?:$|\.)/.test(parts.at(-1)) && !rel.endsWith('.example')) hit('environment_file');
    const file = path.join(root, ...parts);
    let stat;
    try { stat = fs.lstatSync(file); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
    if (stat.isSymbolicLink()) { hit('public_link'); return; }
    if (!stat.isFile()) return;
    const bytes = fs.readFileSync(file);
    if (bytes.includes(0)) return;
    const content = bytes.toString('utf8');
    if (hasPrivateEmail(content)) hit('email');
    if (terms.some(t => content.toLowerCase().includes(t.toLowerCase()))) hit('local_term');
    for (const [id, re] of rules) if (re.test(content)) hit(id);
  };
  if (hasGit(root)) {
    const tracked = git(root, ['ls-files', '-z', '--cached']).split('\0').filter(Boolean);
    const untracked = git(root, ['ls-files', '-z', '--others', '--exclude-standard']).split('\0').filter(Boolean);
    for (const rel of new Set(tracked)) inspect(rel, true);
    for (const rel of new Set(untracked)) inspect(rel);
  } else {
    function walk(dir, rel = '') {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const name = rel ? rel + '/' + entry.name : entry.name;
        if (anywhere.has(entry.name) || (!rel && local.has(entry.name))) continue;
        if (entry.isDirectory()) walk(path.join(dir, entry.name), name);
        else inspect(name);
      }
    }
    walk(root);
  }
  return counts;
}

function allowedEmail(value) {
  return /^(?:[0-9]+\+)?[a-z0-9-]+\[bot\]@users\.noreply\.github\.com$/i.test(value) ||
    /^(?:[0-9]+\+)?[a-z0-9-]+@users\.noreply\.github\.com$/i.test(value) ||
    /^noreply@github\.com$/i.test(value) ||
    safeExampleEmail(value);
}
function checkCommits(root, env = process.env) {
  if (env.GITHUB_ACTIONS !== 'true') return { skipped: true };
  if (!hasGit(root)) throw new Error('CI_GIT_REQUIRED');
  let head;
  if (env.GITHUB_EVENT_NAME === 'push' || env.GITHUB_EVENT_NAME === 'pull_request') {
    const event = JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    if (env.GITHUB_EVENT_NAME === 'push') head = event.after;
    else head = event.pull_request.head.sha;
  } else if (env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
    // Manual runs do not provide a push/PR checkout payload; GITHUB_SHA is the selected commit.
    head = env.GITHUB_SHA;
  } else throw new Error('CI_EVENT_UNSUPPORTED');
  if (typeof head !== 'string' || !/^[a-f0-9]{40}$/i.test(head) || /^0+$/.test(head)) throw new Error('CI_HEAD_UNAVAILABLE');
  if (git(root, ['rev-parse', '--is-shallow-repository']).trim() !== 'false') throw new Error('CI_SHALLOW_REPOSITORY');
  const log = git(root, ['log', '--format=%ae%n%ce%n%B%x00', head]);
  const commits = log.split('\0').map(x => x.trim()).filter(Boolean);
  let failures = 0;
  for (const commit of commits) {
    const [author, committer, ...message] = commit.split('\n');
    if (!allowedEmail(author || '') || !allowedEmail(committer || '') || hasPrivateEmail(message.join('\n')) || rules.some(([, re]) => re.test(message.join('\n')))) failures++;
  }
  return { checked: commits.length, failures };
}
function run(root = path.resolve(__dirname, '..'), env = process.env) {
  const counts = scan(root, JSON.parse(env.LSO_PRIVATE_TERMS_JSON || '[]'));
  const commits = checkCommits(root, env);
  if (Object.keys(counts).length || commits.failures) {
    console.error(JSON.stringify({ result: 'FAIL', findings: counts, commit_failures: commits.failures || 0 }));
    return false;
  }
  console.log(JSON.stringify({ result: 'PASS', findings: 0, commits }));
  return true;
}
if (require.main === module) {
  try { if (!run()) process.exitCode = 1; }
  catch { console.error('PRIVACY_CHECK_UNAVAILABLE'); process.exitCode = 1; }
}
module.exports = { scan, allowedEmail, checkCommits, run };
