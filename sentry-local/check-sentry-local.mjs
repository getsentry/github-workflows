// Checks an SDK against https://develop.sentry.dev/sdk/foundations/client/integrations/spotlight/
// Usage: node check-sentry-local.mjs <command> [known-gaps.json]
import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import zlib from 'node:zlib';

const DEFAULT_PORT = 8969;
const LOCAL_PATH = '/stream/session-id/app-id';
const RUN_TIMEOUT_MS = 30_000;
const HANG_LIMIT_MS = 5_000;
const MAX_FAILURE_LOG_LINES = 5;
// Sentry Local starts after some rounds, so that SDKs that give up after a few failures do so, and backoff still ends in time
const LATE_START = { rounds: 6, localStartsAfter: 2 };
const DELIVERY_FAILURES = ['send_error', 'network_error', 'ratelimit_backoff', 'queue_overflow'];

// Item types that carry the same kind of data. Other types don't matter here.
const KINDS = {
  event: 'error',
  transaction: 'span',
  span: 'span',
  log: 'log',
  trace_metric: 'metric',
  client_report: 'client_report',
};

const DECODERS = {
  gzip: zlib.gunzipSync,
  deflate: zlib.inflateSync,
  br: zlib.brotliDecompressSync,
  zstd: zlib.zstdDecompressSync,
};

function parseEnvelope(body) {
  const items = [];
  let offset = 0;
  const readLine = () => {
    const newline = body.indexOf('\n', offset);
    const end = newline === -1 ? body.length : newline;
    const line = body.subarray(offset, end);
    offset = end + 1;
    return line;
  };

  readLine(); // Envelope header
  while (offset < body.length) {
    const line = readLine();
    if (!line.length) continue;
    const { type, length } = JSON.parse(line);
    let payload;
    if (length === undefined) {
      payload = readLine();
    } else {
      payload = body.subarray(offset, offset + length);
      offset += length + 1;
    }
    const kind = KINDS[type];
    items.push({ kind, payload: kind && JSON.parse(payload), raw: `${line}\n${payload.toString('latin1')}` });
  }
  return items;
}

/** A server that records the envelopes and other requests it gets. */
class Receiver {
  requests = [];

  constructor({ status = 200, hangs = false } = {}) {
    this.server = createServer(async (req, res) => {
      const request = { path: req.url.split('?')[0], headers: req.headers, items: [], at: Date.now() };
      this.requests.push(request);
      const chunks = await req.toArray().catch(() => []);
      const encoding = req.headers['content-encoding'];
      try {
        const body = Buffer.concat(chunks);
        request.items = parseEnvelope(encoding ? DECODERS[encoding](body) : body);
      } catch (error) {
        request.error = `can't read envelope: ${error.message}`;
      }
      if (hangs) return;
      res.writeHead(status, status === 429 ? { 'Retry-After': '60' } : {}).end('{}');
    });
  }

  async listen(port = 0) {
    await new Promise((resolve, reject) => this.server.once('error', reject).listen(port, resolve));
    this.port = this.server.address().port;
    return this;
  }

  async close() {
    const closed = new Promise(resolve => this.server.close(resolve));
    this.server.closeAllConnections();
    await closed;
  }

  get items() {
    return this.requests.flatMap(request => request.items).filter(item => item.kind);
  }

  count(kind) {
    return this.items.filter(item => item.kind === kind).length;
  }

  /** What each envelope contains, without its header and client reports, which can differ between Sentry and Sentry Local. */
  get contents() {
    return this.requests
      .map(({ items }) => items.filter(item => item.kind !== 'client_report').map(item => item.raw))
      .filter(items => items.length)
      .map(items => items.join('\n'))
      .sort();
  }

  /** The kinds of telemetry that arrived, without client reports. */
  get kinds() {
    return [...new Set(this.items.map(item => item.kind))].filter(kind => kind !== 'client_report').sort();
  }
}

/** Problems for lost data that Sentry was told about, though only Sentry Local failed. */
function expectNoLosses(who, receiver) {
  const reasons = receiver.items
    .filter(({ kind }) => kind === 'client_report')
    .flatMap(({ payload }) => payload.discarded_events.map(({ reason }) => reason))
    .filter(reason => DELIVERY_FAILURES.includes(reason));
  return reasons.length ? [`${who} got client reports with: ${[...new Set(reasons)].join(', ')}`] : [];
}

async function freePort() {
  const receiver = await new Receiver().listen();
  await receiver.close();
  return receiver.port;
}

/** Runs the app once and returns what each server got. `service` is what the app calls itself. */
async function runApp(
  command,
  { dsn = {}, server = {}, env, option, sampleRate = 1, rounds = 1, localStartsAfter = 0, killWhen } = {},
) {
  const sentry = await new Receiver(dsn ?? {}).listen();
  const local = new Receiver(server);
  const fallback = await new Receiver().listen(DEFAULT_PORT);
  const service = await new Receiver().listen();
  const port = localStartsAfter ? await freePort() : (await local.listen()).port;
  const url = `http://localhost:${port}${LOCAL_PATH}`;

  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith('SENTRY_'));
  const child = spawn(command, {
    shell: true,
    detached: true, // So that kill() below also reaches the processes the shell starts
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...Object.fromEntries(inherited),
      ...(sampleRate !== null && { TEST_SAMPLE_RATE: String(sampleRate) }),
      TEST_ROUNDS: String(rounds),
      TEST_REQUEST_URL: `http://localhost:${service.port}/`,
      // Not the host that Sentry Local has, because SDKs ignore requests to the DSN's host
      ...(dsn && { SENTRY_DSN: `http://key@127.0.0.1:${sentry.port}/1` }),
      ...(env !== undefined && { SENTRY_SPOTLIGHT: env === 'url' ? url : env }),
      ...(option !== undefined && { TEST_SPOTLIGHT: option === 'url' ? url : option }),
    },
  });
  let output = '';
  child.stdout.on('data', data => (output += data));
  child.stderr.on('data', data => (output += data));

  const result = { sentry, local, fallback, service, port, problems: [] };
  let exited = false;
  const exit = new Promise(resolve => child.once('close', resolve)).then(code => {
    exited = true;
    return code;
  });
  const deadline = Date.now() + RUN_TIMEOUT_MS;
  while (!exited && Date.now() < deadline && !killWhen?.(result)) {
    if (localStartsAfter && !local.port && sentry.count('error') >= localStartsAfter) {
      await sleep(500); // Let the rest of that round fail too
      await local.listen(port);
    }
    await Promise.race([exit, sleep(50)]);
  }

  if (exited) {
    const code = await exit;
    if (code !== 0) result.problems.push(`the app exited with code ${code}`);
  } else {
    if (!killWhen?.(result)) result.problems.push(`the app didn't exit within ${RUN_TIMEOUT_MS / 1000}s`);
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch (error) {
      if (error.code !== 'ESRCH') throw error; // It exited just now
    }
    await exit;
  }
  await Promise.all([sentry, local, fallback, service].map(receiver => receiver.server.listening && receiver.close()));

  for (const request of [...sentry.requests, ...local.requests, ...fallback.requests]) {
    if (request.error && !killWhen) result.problems.push(request.error);
  }
  return { ...result, output };
}

/** Guards cases that would also pass if the SDK never used Sentry Local. */
function expectRequests(receiver) {
  return receiver.requests.length ? [] : ['Sentry Local got no requests'];
}

/** What the app's own request tells the service about sampling. */
function samplingHeaders({ service }) {
  const { 'sentry-trace': trace = '', baggage = '' } = service.requests[0]?.headers ?? {};
  const values = baggage.split(',').map(item => item.trim());
  return [
    `the sentry-trace flag ${JSON.stringify(trace.split('-')[2]) ?? 'unset'}`,
    ...['sentry-sampled=', 'sentry-sample_rate='].map(key => values.find(item => item.startsWith(key)) ?? `no ${key}`),
  ].join(', ');
}

/** Checks that only Sentry Local gets the `dropped` kinds, and that nothing else changes. */
async function checkSampling({ run, all, knownGaps }, sampleRate, dropped) {
  const off = await run({ sampleRate });
  const on = await run({ sampleRate, option: 'url' });
  const problems = [
    ...expectKinds('with a DSN, Sentry Local', on.local, all),
    ...expectKinds(
      'with a DSN, Sentry',
      on.sentry,
      all.filter(kind => !dropped.includes(kind)),
    ),
  ];
  const [before, after] = [samplingHeaders(off), samplingHeaders(on)];
  if (before !== after) problems.push(`the app's own request has ${after}. Without Sentry Local, it has ${before}`);

  // An SDK that doesn't start without a DSN can still pass this case
  if (!knownGaps['no-dsn']) {
    const { local } = await run({ option: 'url', sampleRate, dsn: null });
    problems.push(...expectKinds('without a DSN, Sentry Local', local, all));
  }
  return problems;
}

/** Lines that are about Sentry Local, by its name, its old name, or its port. */
function localLines({ output, port }) {
  return output.split('\n').filter(line => /spotlight|sentry.local/i.test(line) || line.includes(`:${port}`));
}

/**
 * Each case returns a list of problems. `run` starts the app, and `all` is every kind of telemetry the app sends.
 */
const CASES = {
  'off-by-default': async ({ run }) => {
    const { fallback } = await run();
    return fallback.requests.length ? [`sent to the default URL without being enabled`] : [];
  },

  'env-url': async ({ run, all }) => {
    const { local } = await run({ env: 'url' });
    const problems = expectKinds('Sentry Local', local, all);
    for (const { path, headers } of local.requests) {
      if (path !== LOCAL_PATH) problems.push(`sent to ${path}, not ${LOCAL_PATH}`);
      if (!headers['content-type']?.startsWith('application/x-sentry-envelope')) {
        problems.push(`Content-Type is ${headers['content-type']}`);
      }
      if (headers['content-encoding'] === 'zstd') problems.push(`sentry local doesn't accept zstd`);
    }
    return problems;
  },

  'env-values': async ({ run, all }) => {
    const problems = [];
    for (const env of ['true', 't', 'y', 'yes', 'on', '1', ' TRUE ']) {
      const { fallback } = await run({ env });
      problems.push(...expectKinds(`with "${env}", the default URL`, fallback, all));
    }
    for (const env of ['false', 'f', 'n', 'no', 'off', '0', '', 'not a url']) {
      const { fallback, sentry } = await run({ env });
      problems.push(...expectKinds(`with "${env}", the default URL`, fallback, []));
      problems.push(...expectKinds(`with "${env}", Sentry`, sentry, all));
    }
    return problems;
  },

  'option-true': async ({ run, all }) => {
    const alone = await run({ option: 'true' });
    const withUrl = await run({ option: 'true', env: 'url' });
    return [
      ...expectKinds('without the env var, the default URL', alone.fallback, all),
      ...expectKinds('with a URL in the env var, that URL', withUrl.local, all),
      ...expectKinds('with a URL in the env var, the default URL', withUrl.fallback, []),
    ];
  },

  'option-beats-env': async ({ run, all }) => {
    const url = await run({ option: 'url', env: `http://localhost:${DEFAULT_PORT}/stream` });
    const off = await run({ option: 'false', env: 'url' });
    return [
      ...expectKinds('with a URL in both, the URL in the option', url.local, all),
      ...expectKinds('with a URL in both, the URL in the env var', url.fallback, []),
      ...expectKinds('with the option off, Sentry Local', off.local, []),
    ];
  },

  'no-dsn': async ({ run, all }) => {
    const { local } = await run({ dsn: null, option: 'url' });
    return expectKinds('Sentry Local', local, all);
  },

  'with-dsn': async ({ run, all }) => {
    const { local, sentry } = await run({ option: 'url' });
    return [...expectKinds('Sentry Local', local, all), ...expectKinds('Sentry', sentry, all)];
  },

  'same-envelopes': async ({ run }) => {
    const { local, sentry } = await run({ option: 'url', rounds: 2 });
    const [toLocal, toSentry] = [local.contents, sentry.contents];
    const same = toLocal.length === toSentry.length && toLocal.every((items, i) => items === toSentry[i]);
    return same ? [] : [`Sentry Local and Sentry didn't get the same items in the same envelopes`];
  },

  sampling: context => checkSampling(context, 0, ['error', 'span']),

  'no-sample-rate': context => checkSampling(context, null, ['span']),

  'local-down': async ({ run, all }) => {
    const { local, sentry } = await run({ option: 'url', ...LATE_START });
    const problems = [...expectKinds('Sentry', sentry, all), ...expectNoLosses('Sentry', sentry)];
    if (!local.count('error')) problems.push('Sentry Local got no errors after it came up');
    return problems;
  },

  'failure-log': async ({ run }) => {
    const up = await run({ option: 'url', rounds: LATE_START.rounds });
    const down = await run({ option: 'url', ...LATE_START });
    const lines = localLines(down).length - localLines(up).length;
    if (lines < 1) return ['logged nothing when Sentry Local was down'];
    return lines > MAX_FAILURE_LOG_LINES ? [`logged ${lines} lines when Sentry Local was down`] : [];
  },

  'local-errors': async ({ run, all }) => {
    const problems = [];
    for (const status of [500, 429]) {
      const { local, sentry } = await run({ option: 'url', rounds: 2, server: { status } });
      problems.push(...expectRequests(local));
      const who = `when Sentry Local returns ${status}, Sentry`;
      problems.push(...expectKinds(who, sentry, all), ...expectNoLosses(who, sentry));
    }
    return problems;
  },

  'local-hangs': async ({ run, all }) => {
    const hasAll = ({ sentry }) => all.every(kind => sentry.kinds.includes(kind));
    const { local, sentry } = await run({
      option: 'url',
      server: { hangs: true },
      killWhen: result => {
        const first = result.local.requests[0] ?? result.sentry.requests[0];
        return first && ((hasAll(result) && result.local.requests.length) || Date.now() - first.at > HANG_LIMIT_MS);
      },
    });
    return [...expectRequests(local), ...expectKinds(`within ${HANG_LIMIT_MS / 1000}s, Sentry`, sentry, all)];
  },

  'dsn-errors': async ({ run, all }) => {
    const problems = [];
    const rounds = 2;
    for (const status of [500, 429]) {
      const { local } = await run({ option: 'url', rounds, dsn: { status } });
      problems.push(...expectKinds(`when Sentry returns ${status}, Sentry Local`, local, all));
      if (local.count('error') !== rounds) {
        problems.push(`when Sentry returns ${status}, Sentry Local got ${local.count('error')} of ${rounds} errors`);
      }
    }
    return problems;
  },

  'self-instrumentation': async ({ run }) => {
    const { local, sentry, port } = await run({ option: 'url', rounds: 2 });
    const problems = expectRequests(local);
    for (const [name, receiver] of Object.entries({ 'Sentry Local': local, Sentry: sentry })) {
      const recorded = receiver.items.flatMap(({ payload }) => [payload.breadcrumbs, payload.spans, payload.items]);
      if (JSON.stringify(recorded).includes(`:${port}/stream`)) {
        problems.push(`${name} got breadcrumbs or spans for the Sentry Local requests`);
      }
    }
    if (local.requests.some(({ headers }) => headers['sentry-trace'])) {
      problems.push('the Sentry Local requests have trace headers');
    }
    return problems;
  },
};

/** Compares what a server got with what it should get. */
function expectKinds(who, receiver, expected) {
  const missing = expected.filter(kind => !receiver.kinds.includes(kind));
  const extra = receiver.kinds.filter(kind => !expected.includes(kind));
  return [
    ...(missing.length ? [`${who} didn't get: ${missing.join(', ')}`] : []),
    ...(extra.length ? [`${who} shouldn't get: ${extra.join(', ')}`] : []),
  ];
}

async function main() {
  const [command, knownGapsPath] = process.argv.slice(2);
  if (!command) throw new Error('Usage: node check-sentry-local.mjs <command> [known-gaps.json]');
  const knownGaps = knownGapsPath ? JSON.parse(readFileSync(knownGapsPath, 'utf8')) : {};
  const unknown = Object.keys(knownGaps).filter(name => !CASES[name]);
  if (unknown.length) throw new Error(`Unknown cases in ${knownGapsPath}: ${unknown.join(', ')}`);

  // What the app sends to Sentry without Sentry Local is what every other case expects
  const baseline = await runApp(command);
  const all = baseline.sentry.kinds;
  const isTraced = baseline.service.requests[0]?.headers['sentry-trace']?.endsWith('-1');
  if (baseline.problems.length || !all.includes('error') || !all.includes('span') || !isTraced) {
    console.log(baseline.output);
    throw new Error(
      `Without Sentry Local, the app has to send an error and a span to SENTRY_DSN, ` +
        `a request with a sampled sentry-trace header to TEST_REQUEST_URL, and exit. ` +
        [
          `It sent: ${all.join(', ') || 'nothing'}`,
          ...(isTraced ? [] : ['the request or its header is missing']),
          ...baseline.problems,
        ].join('; '),
    );
  }
  console.log(`The app sends: ${all.join(', ')}\n`);

  const rows = [];
  let failed = false;
  for (const [name, check] of Object.entries(CASES)) {
    const runs = [];
    const run = async options => {
      const result = await runApp(command, options);
      runs.push(result);
      return result;
    };
    const found = await check({ run, all, knownGaps });
    const problems = [...new Set([...found, ...runs.flatMap(result => result.problems)])];

    const gap = knownGaps[name];
    let status = problems.length ? 'fail' : 'pass';
    if (gap) status = problems.length ? 'known gap' : 'fixed';
    const details = status === 'fixed' ? [`Passes now. Remove it from ${knownGapsPath}`] : problems;
    if (gap && problems.length) details.unshift(gap);
    console.log([`${status.toUpperCase().padEnd(9)} ${name}`, ...details].join('\n            '));
    if (status === 'fail') {
      const output = runs.map(result => result.output.trim()).filter(Boolean);
      if (output.length) console.log(`::group::App output for ${name}\n${output.join('\n---\n')}\n::endgroup::`);
    }
    failed ||= status === 'fail' || status === 'fixed';
    rows.push(`| \`${name}\` | ${status} | ${details.join('<br>')} |`);
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    const table = ['### Sentry Local test', '', '| Case | Result | Details |', '|------|--------|---------|', ...rows, ''];
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, table.join('\n'));
  }
  process.exitCode = failed ? 1 : 0;
}

await main();
