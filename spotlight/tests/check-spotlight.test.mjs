import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const SCRIPT = join(import.meta.dirname, '..', 'check-spotlight.mjs');
const APP = `node "${join(import.meta.dirname, 'dsn-only-app.mjs')}"`;
const GAPS = [
  'env-url',
  'env-values',
  'option-true',
  'option-beats-env',
  'no-dsn',
  'with-dsn',
  'same-envelopes',
  'sampling',
  'no-sample-rate',
  'spotlight-down',
  'failure-log',
  'spotlight-errors',
  'spotlight-hangs',
  'dsn-errors',
  'self-instrumentation',
];

const dir = mkdtempSync(join(tmpdir(), 'spotlight-'));
after(() => rmSync(dir, { recursive: true }));

function run(command, gaps) {
  const path = join(dir, 'known-gaps.json');
  writeFileSync(path, JSON.stringify(Object.fromEntries(gaps.map(name => [name, 'No support yet']))));
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, command, path], { encoding: 'utf8' });
  return { status, output: stdout + stderr };
}

test('passes when every failing case is a known gap', () => {
  const { status, output } = run(APP, GAPS);
  assert.equal(status, 0, output);
});

test('fails when a case fails that is not a known gap', () => {
  const { status, output } = run(APP, GAPS.slice(1));
  assert.equal(status, 1, output);
  assert.match(output, /^FAIL +env-url$/m);
});

test('fails when a known gap passes', () => {
  const { status, output } = run(APP, [...GAPS, 'off-by-default']);
  assert.equal(status, 1, output);
  assert.match(output, /^FIXED +off-by-default$/m);
});

test('fails when a known gap is not a case', () => {
  const { status, output } = run(APP, ['typo']);
  assert.equal(status, 1, output);
  assert.match(output, /Unknown cases/);
});

test('fails when the app sends nothing to Sentry', () => {
  const { status, output } = run('exit 0', []);
  assert.equal(status, 1, output);
  assert.match(output, /It sent: nothing/);
});
