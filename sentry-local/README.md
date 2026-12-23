# Sentry Local Test

Checks an SDK against the [Sentry Local SDK spec](https://develop.sentry.dev/sdk/foundations/client/integrations/spotlight/). Sentry Local, which used to be called Spotlight, gets a copy of everything an SDK collects during development. SDK options and `SENTRY_SPOTLIGHT` still have the old name.

The action starts a fake Sentry server and a fake Sentry Local server, then runs a small app with your SDK against them, once or more per case. It needs no Sentry account and doesn't use `sentry local`, because that can't fail or hang on demand.

## Usage

```yaml
jobs:
  sentry-local:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@<sha>
      # Install your SDK and the test app here
      - uses: getsentry/github-workflows/sentry-local@<sha>
        with:
          working-directory: tests/sentry-local
          command: node app.mjs
          known-gaps: known-gaps.json
```

Pin to a specific commit SHA. The runner needs Linux or macOS, Node.js 20 or later, and a free port 8969, the default port of Sentry Local.

To run it locally, stop `sentry local` first, then run this in the directory of the test app:

```sh
node <path to github-workflows>/sentry-local/check-sentry-local.mjs "node app.mjs" known-gaps.json
```

## Inputs

| Input | Required | Description |
|-------|----------|-------------|
| `command` | Yes | Command that starts the test app. |
| `working-directory` | No | Directory to run the command in. Default: `.`. |
| `known-gaps` | No | Path to the known gaps file, relative to `working-directory`. |

## The test app

[`tests/node-app/app.mjs`](tests/node-app/app.mjs) is an example. The app has to:

1. Start the SDK with debug mode off. The SDK reads `SENTRY_DSN` and `SENTRY_SPOTLIGHT` itself, so the app doesn't pass them on.
2. Use `TEST_SAMPLE_RATE` as the sample rate for errors and traces. If the SDK rejects `0`, use the smallest rate that it accepts. If the variable isn't set, don't set the rates.
3. If `TEST_SPOTLIGHT` is set, set the `spotlight` option to it. It's `true`, `false`, or a URL. If your SDK has two options, a URL sets both.
4. Repeat this `TEST_ROUNDS` times, with a pause of 1 second in between: start a span or transaction. In it, send an error with a new message, a log and a metric if the SDK supports them, and a `GET` request to `TEST_REQUEST_URL` with the trace headers that the SDK creates. Then flush.
5. Exit with code 0.

The action first runs the app without Sentry Local. What Sentry gets then is what the other cases expect.

## Cases

| Case | What it checks |
|------|----------------|
| `off-by-default` | Nothing goes to Sentry Local unless it's turned on. |
| `env-url` | A URL in `SENTRY_SPOTLIGHT` turns Sentry Local on. The SDK keeps its path and sends the right headers. |
| `env-values` | Every way to say yes and no in `SENTRY_SPOTLIGHT` works. Empty and invalid values are ignored. |
| `option-true` | `true` uses the URL in `SENTRY_SPOTLIGHT`, or the default URL. |
| `option-beats-env` | A URL or `false` in the option wins over `SENTRY_SPOTLIGHT`. |
| `no-dsn` | Sentry Local gets everything without a DSN. |
| `with-dsn` | Sentry and Sentry Local both get everything. |
| `same-envelopes` | Both get the same items, grouped into envelopes the same way, so that one server can match the copies. |
| `sampling` | With a sample rate of 0, Sentry Local still gets the error and the span, and Sentry doesn't. The trace headers of the app's own request say the same about sampling as without Sentry Local. Also checked without a DSN, unless `no-dsn` is a known gap. |
| `no-sample-rate` | The same without a sample rate, where Sentry gets the error but not the span. |
| `local-down` | Sentry isn't affected when Sentry Local is down, and Sentry Local gets data again within about 3 seconds after it's up. |
| `failure-log` | The SDK logs that Sentry Local is down, but not for every envelope. |
| `local-errors` | When Sentry Local returns 500 or 429, Sentry isn't affected and gets no client reports about it. |
| `local-hangs` | When Sentry Local never answers, Sentry still gets everything within 5 seconds. |
| `dsn-errors` | When Sentry returns 500 or 429, Sentry Local still gets everything and the app exits. |
| `self-instrumentation` | The SDK creates no breadcrumbs, spans, or trace headers for its Sentry Local requests. |

## Known gaps

List the cases that your SDK doesn't pass yet, each with the reason, such as an issue link:

```json
{
  "sampling": "https://github.com/getsentry/sentry-example/issues/1"
}
```

A listed case can fail without failing the job. When it passes, the job fails until you remove it from the file, so the list stays correct.
