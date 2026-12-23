// An app whose SDK has no Sentry Local support
const dsn = process.env.SENTRY_DSN;

if (dsn) {
  const { host, pathname } = new URL(dsn);
  const lines = [{}, { type: 'event' }, { message: 'test-error' }, { type: 'transaction' }, { spans: [] }];
  await fetch(`http://${host}/api${pathname}/envelope/`, {
    method: 'POST',
    body: lines.map(line => JSON.stringify(line)).join('\n'),
  });
  await fetch(process.env.TEST_REQUEST_URL, { headers: { 'sentry-trace': 'trace-span-1' } });
}
