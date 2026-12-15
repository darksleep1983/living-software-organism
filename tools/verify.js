'use strict';

const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const {selectPython} = require('./python-runtime');

const root = path.resolve(__dirname, '..');
const corpus = path.join(root, 'components', 'project-corpus');
const organism = path.join(root, 'components', 'organism');

let python;
try {
  python = selectPython({spawn: spawnSync});
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
console.log('\n== Python runtime ==\nUsing ' + python.label + ' (Python ' + python.version + ').');

function run(label, command, args, cwd, env = {}) {
  process.stdout.write('\n== ' + label + ' ==\n');
  const result = spawnSync(command, args, {
    cwd,
    env: {...process.env, ...env},
    stdio: 'inherit',
    shell: false
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(label + ' failed with exit ' + result.status);
    process.exit(result.status || 1);
  }
}

function testsIn(dir) {
  return fs.readdirSync(dir).filter(name => name.endsWith('.test.js')).sort();
}

run('Project Corpus tests', python.command, [...python.args, '-m','unittest','discover','-s','tests','-v'], corpus, {
  PYTHONPATH: path.join(corpus, 'src')
});

for (const file of testsIn(path.join(organism, 'test'))) {
  run('Organism ' + file, process.execPath, [path.join('test', file)], organism);
}

run('Organism smoke', process.execPath, [path.join('examples','smoke.js')], organism);
run('Productization demo', process.execPath, [path.join('examples','productization-demo.js')], organism);
run('Standalone source smoke', process.execPath, [path.join('scripts','source-smoke.js')], organism);
run('Organism static checks', process.execPath, [path.join('scripts','check.js')], organism);
run('Full-stack integration', process.execPath, [path.join('examples','full-stack','smoke.js')], root);

for (const file of testsIn(path.join(root, 'test'))) {
  run('Repository ' + file, process.execPath, ['--test', path.join('test', file)], root);
}

run('Unified repository checks', process.execPath, [path.join('tools','check.js')], root);

console.log('\nUNIFIED_VERIFY_PASS');
