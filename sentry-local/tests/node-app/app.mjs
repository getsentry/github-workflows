import { setTimeout as sleep } from 'node:timers/promises';
import * as Sentry from '@sentry/node';

const { TEST_SPOTLIGHT, TEST_SAMPLE_RATE, TEST_ROUNDS, TEST_REQUEST_URL } = process.env;

Sentry.init({
  ...(TEST_SAMPLE_RATE && { sampleRate: Number(TEST_SAMPLE_RATE), tracesSampleRate: Number(TEST_SAMPLE_RATE) }),
  ...(TEST_SPOTLIGHT && { spotlight: { true: true, false: false }[TEST_SPOTLIGHT] ?? TEST_SPOTLIGHT }),
});

for (let round = 0; round < Number(TEST_ROUNDS); round++) {
  if (round) await sleep(1000);
  await Sentry.startSpan({ name: 'test-span' }, async () => {
    Sentry.captureException(new Error(`test-error ${round}`));
    Sentry.logger.info('test-log');
    Sentry.metrics.count('test-metric', 1);
    await fetch(TEST_REQUEST_URL);
  });
  await Sentry.flush(5000);
}
