'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const organism = path.resolve(__dirname, '..');
const cli = path.join(organism, 'cli.js');
const exampleWorkspace = path.join(organism, 'examples', 'workspace');

function temp(t, prefix = 'lso workflow ') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => {
    if (!fs.existsSync(dir)) return;
    fs.rmSync(dir, {recursive: true, force: true, maxRetries: 8, retryDelay: 150});
    assert.equal(fs.existsSync(dir), false, 'workflow fixture cleanup');
  });
  return dir;
}
function run(args, cwd, env) {
  const result = spawnSync(process.execPath, [cli, ...args], {cwd, encoding: 'utf8', shell: false, windowsHide: true, timeout: 30000, env});
  if (result.error) throw result.error;
  return result;
}
function json(result) { return JSON.parse(result.stdout); }
function git(cwd, args) {
  const result = spawnSync('git', args, {cwd, encoding: 'utf8', shell: false, windowsHide: true});
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
function write(file, text) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, text, 'utf8');
}

test('existing Git repository under a path with spaces and Cyrillic survives init, re-init and rehearsal', t => {
  const base = temp(t);
  const project = path.join(base, 'Мой проект с пробелами');
  const originalReadme = '# Existing project\r\nKeep my bytes.\r\n';
  const originalSource = 'function привет() { return \"мир\"; }\r\n';
  write(path.join(project, 'README.md'), originalReadme);
  write(path.join(project, 'src', 'привет мир.js'), originalSource);
  write(path.join(project, 'package.json'), JSON.stringify({name: 'moy-proekt', scripts: {test: 'node test.js'}}));
  git(project, ['init', '--quiet']);
  git(project, ['config', 'user.email', 'test@example.invalid']);
  git(project, ['config', 'user.name', 'LSO workflow test']);
  git(project, ['add', 'README.md', 'src', 'package.json']);
  git(project, ['commit', '-m', 'existing history', '--quiet']);
  const headBefore = git(project, ['rev-parse', 'HEAD']);

  const dry = run(['init', project, '--dry-run', '--json'], base);
  assert.equal(dry.status, 0, dry.stderr);
  const plan = json(dry);
  assert.equal(plan.result, 'NOT_APPLIED');
  assert.equal(plan.projectId, 'moy-proekt-s-probelami');
  assert.equal(plan.detected.git, true);
  assert.equal(plan.detected.packageJson, true);
  assert.equal(fs.existsSync(path.join(project, 'lso.config.json')), false, 'dry-run must not write');
  assert.equal(fs.existsSync(path.join(project, '.project-corpus')), false, 'dry-run must not write');

  const applied = run(['init', project, '--yes', '--json'], base);
  assert.equal(applied.status, 0, applied.stderr);
  const init = json(applied);
  assert.equal(init.result, 'INITIALIZED');
  assert.equal(init.detected.git, true);
  assert.ok(init.created.includes('AGENTS.md'));
  assert.equal(fs.readFileSync(path.join(project, 'README.md'), 'utf8'), originalReadme);
  assert.equal(fs.readFileSync(path.join(project, 'src', 'привет мир.js'), 'utf8'), originalSource);
  assert.equal(git(project, ['rev-parse', 'HEAD']), headBefore, 'init must not create commits');
  assert.equal(git(project, ['diff', '--name-only']), '', 'tracked files must remain unchanged');
  assert.equal(fs.existsSync(path.join(project, '.git')), true);

  const healthy = run(['doctor', project, '--json'], base);
  assert.equal(healthy.status, 0, healthy.stdout + healthy.stderr);
  assert.equal(json(healthy).homeostasis, 'STABLE');
  assert.equal(json(healthy).project.id, 'moy-proekt-s-probelami');
  const statusPath = path.join(project, '.project-corpus', 'state', 'STATUS.md');
  const note = '# Status\n\nProtocol-Version: 2.0\nProject-ID: moy-proekt-s-probelami\nLifecycle-Status: PAUSED\nActive-Task-ID: NONE\nLast-Verified-At: UNVERIFIED\nEvidence-Class: UNVERIFIED\n\n## Current Verified Baseline\n\nMY HANDOFF NOTE\n\n## Blockers\n\nNONE\n\n## Evidence References\n\nNONE\n\n## Exact Next Action\n\nNONE\n';
  fs.writeFileSync(statusPath, note, 'utf8');
  const again = run(['init', project, '--yes', '--json'], base);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(json(again).create, []);
  assert.equal(fs.readFileSync(statusPath, 'utf8'), note, 're-init must preserve project-owned edits');

  const fingerprintBefore = fs.statSync(statusPath).mtimeMs;
  const rehearsal = run(['recover', 'rehearse', project, '--json'], base);
  assert.equal(rehearsal.status, 0, rehearsal.stdout + rehearsal.stderr);
  assert.equal(json(rehearsal).result, 'PASS');
  assert.equal(json(rehearsal).restore_authorized, false);
  assert.equal(fs.readFileSync(statusPath, 'utf8'), note);
  assert.equal(fs.statSync(statusPath).mtimeMs, fingerprintBefore, 'rehearsal must not touch canonical files');
});

test('two fresh processes hand off through project files and an interrupted session is detected and resumed', t => {
  const base = temp(t);
  const project = path.join(base, 'Проект передачи');
  fs.mkdirSync(project);
  const init = run(['init', project, '--yes', '--json'], base);
  assert.equal(init.status, 0, init.stderr);
  const id = json(init).projectId;
  assert.equal(id, 'proekt-peredachi');
  const statusPath = path.join(project, '.project-corpus', 'state', 'STATUS.md');
  const taskPath = path.join(project, '.project-corpus', 'tasks', 'offline-search.md');
  const status = '# Status\n\nProtocol-Version: 2.0\nProject-ID: ' + id + '\nLifecycle-Status: ACTIVE\nActive-Task-ID: offline-search\nLast-Verified-At: 2026-12-15T12:00:00Z\nEvidence-Class: OBSERVED\n\n## Current Verified Baseline\n\nSearch works with a populated local index while offline.\n\n## Blockers\n\nNONE\n\n## Evidence References\n\nNONE\n\n## Exact Next Action\n\nCheck first launch with an empty index.\n';
  fs.writeFileSync(statusPath, status, 'utf8');
  write(taskPath, '# Active task: offline-search\n\nVerify first launch with an empty index.\n');

  const contextA = run(['context', project, '--json'], base);
  assert.equal(contextA.status, 0, contextA.stderr);
  const first = json(contextA);
  assert.equal(first.authorityPointers.activeTask, 'offline-search');
  const taskEvidence = first.evidenceSources.find(item => item.path === '.project-corpus/tasks/offline-search.md');
  assert.equal(taskEvidence.present, true);
  assert.match(taskEvidence.sha256, /^[a-f0-9]{64}$/);
  assert.equal(run(['doctor', project, '--json'], base).status, 0);

  // Agent B is a fresh process. It receives only the public CLI path and the project path,
  // asks the documented context command where to look, then reads project-owned authority.
  const reader = [
    "const {spawnSync}=require('node:child_process');",
    "const fs=require('node:fs'); const path=require('node:path');",
    "const [cli,root]=process.argv.slice(1);",
    "const out=spawnSync(process.execPath,[cli,'context',root,'--json'],{encoding:'utf8',windowsHide:true});",
    "if(out.status!==0) throw new Error(out.stdout+out.stderr);",
    "const ctx=JSON.parse(out.stdout);",
    "const read=ref=>fs.readFileSync(path.join(root,ref),'utf8');",
    "const status=read(ctx.authorityPointers.status);",
    "const task=read('.project-corpus/tasks/'+ctx.authorityPointers.activeTask+'.md');",
    "console.log(JSON.stringify({kind:ctx.kind,id:ctx.project.id,task:ctx.authorityPointers.activeTask,next:status.split('## Exact Next Action')[1].trim(),taskLine:task.split('\\n')[2].trim()}));"
  ].join('\n');
  const agentB = spawnSync(process.execPath, ['-e', reader, cli, project], {cwd: os.tmpdir(), encoding: 'utf8', windowsHide: true});
  assert.equal(agentB.status, 0, agentB.stderr);
  assert.deepEqual(JSON.parse(agentB.stdout), {kind: 'lso_agent_context', id, task: 'offline-search', next: 'Check first launch with an empty index.', taskLine: 'Verify first launch with an empty index.'});

  // Interrupted session: the declared task is missing. Read-only checks report it and resume once restored.
  fs.renameSync(taskPath, taskPath + '.away');
  const missing = run(['doctor', project, '--json'], base);
  assert.equal(missing.status, 1, missing.stdout);
  const degraded = json(missing);
  assert.equal(degraded.homeostasis, 'UNHEALTHY');
  assert.equal(degraded.findings.find(item => item.id === 'ACTIVE_TASK').severity, 'FAIL');
  const contextBroken = json(run(['context', project, '--json'], base));
  assert.equal(contextBroken.evidenceSources.find(item => item.path === '.project-corpus/tasks/offline-search.md').present, false);
  fs.renameSync(taskPath + '.away', taskPath);
  assert.equal(run(['doctor', project, '--json'], base).status, 0, 'restored task resumes the session');

  // Contradictory identity is reported without changing project-owned bytes.
  const beforeConflict = fs.readFileSync(statusPath);
  fs.writeFileSync(statusPath, status.replace('Project-ID: ' + id, 'Project-ID: another-project'), 'utf8');
  const conflict = run(['doctor', project, '--json'], base);
  assert.equal(conflict.status, 1);
  const conflictBody = json(conflict);
  assert.equal(conflictBody.homeostasis, 'UNHEALTHY');
  assert.equal(conflictBody.findings.find(item => item.id === 'IDENTITY_CONTINUITY').severity, 'FAIL');
  assert.equal(conflictBody.changed, false);
  assert.equal(fs.readFileSync(statusPath, 'utf8').includes('Project-ID: another-project'), true, 'diagnostic must not rewrite authority');
  fs.writeFileSync(statusPath, beforeConflict);

  // Missing, corrupted and malformed inputs fail closed with actionable errors.
  const projectFile = path.join(project, '.project-corpus', 'state', 'PROJECT.md');
  const originalProject = fs.readFileSync(projectFile);
  fs.writeFileSync(projectFile, '# broken projectile file\n', 'utf8');
  const malformed = run(['doctor', project, '--json'], base);
  assert.equal(malformed.status, 1);
  assert.equal(json(malformed).findings.find(item => item.id === 'PROTOCOL_METADATA').severity, 'FAIL');
  assert.equal(run(['recover', 'rehearse', project, '--json'], base).status, 1);
  assert.equal(json(run(['recover', 'rehearse', project, '--json'], base)).error.code, 'SUBSTRATE_NOT_READY');
  fs.writeFileSync(projectFile, originalProject);

  const agentsFile = path.join(project, 'AGENTS.md');
  const originalAgents = fs.readFileSync(agentsFile);
  fs.rmSync(agentsFile);
  const missingAgents = run(['doctor', project, '--json'], base);
  assert.equal(missingAgents.status, 1);
  assert.equal(json(missingAgents).findings.find(item => item.id === 'REQUIRED_SOURCES').severity, 'FAIL');
  assert.equal(json(run(['recover', 'rehearse', project, '--json'], base)).error.code, 'SUBSTRATE_NOT_READY');
  fs.writeFileSync(agentsFile, originalAgents);
  assert.equal(run(['doctor', project, '--json'], base).status, 0);

  const configFile = path.join(project, 'lso.config.json');
  const originalConfig = fs.readFileSync(configFile, 'utf8');
  fs.writeFileSync(configFile, '{ definitely not json', 'utf8');
  const corrupt = run(['doctor', project, '--json'], base);
  assert.equal(corrupt.status, 1);
  assert.equal(json(corrupt).error.code, 'CONFIG_INVALID');
  assert.equal(fs.readFileSync(configFile, 'utf8'), '{ definitely not json', 'config must not be overwritten by diagnostics');
  fs.writeFileSync(configFile, originalConfig);
  assert.equal(run(['doctor', project, '--json'], base).status, 0);
});

test('Workspace queries work from a directory whose path contains spaces and Cyrillic', t => {
  const base = temp(t);
  const workspace = path.join(base, 'Рабочая область проекта');
  fs.cpSync(exampleWorkspace, workspace, {recursive: true});
  const check = run(['workspace', 'check', workspace, '--json'], base);
  assert.equal(check.status, 0, check.stdout + check.stderr);
  assert.equal(json(check).result, 'OK');
  const impact = run(['workspace', 'impact', 'catalog', workspace, '--json'], base);
  assert.equal(impact.status, 0, impact.stderr);
  assert.ok(json(impact).paths.some(item => item.id === 'reader' && item.conditional));
  const map = run(['workspace', 'map', workspace], base);
  assert.equal(map.status, 0, map.stderr);
  assert.match(map.stdout, /href="#n-reader"/);
});
