# Error monitoring and catalogue alerts

This runbook covers the private Sentry relay and two independent, read-only external checks. The repository does not create monitors, send notifications, provision a Sentry project or change production settings.

## Before enabling

1. Assign a deployment owner for availability, a catalogue owner for empty results and a privacy lead for unexpected data collection. Record approved alert recipients, coverage hours, escalation, retention and access controls. Use a restricted test destination for rehearsal.
2. Review the [Sentry JavaScript SDK](https://github.com/getsentry/sentry-javascript), [scrubbing controls](https://docs.sentry.io/platforms/javascript/data-management/sensitive-data/) and the [envelope format](https://develop.sentry.dev/sdk/envelopes/). Configure the Sentry project to discard IP addresses and enable server-side scrubbing as a second safeguard. Keep preview and production separate. Validate those settings before sending a test event.
3. Set only the server runtime variable `SENTRY_DSN` through the approved secret manager. Use an HTTPS project DSN with a public key, host and numeric project ID. Do not use a password, query, fragment or browser-prefixed variable. Never copy the value into a ticket, build log or client bundle.
4. Run the server with `NODE_ENV=production`. On Vercel the integration accepts only `VERCEL_ENV=preview` or `production`. Outside Vercel a production Node server defaults to production unless an explicit environment is supplied. Leave the DSN unset for local development, automated tests and unsupported environments. Restart or redeploy after changing runtime settings.
5. No CSP changes are required. The browser contacts only its own origin. If outbound access is restricted, the server needs HTTPS access to the configured Sentry ingestion host. Do not permit browser traffic to that host.

## What reaches Sentry

| Category | Trigger |
| --- | --- |
| `script` | An uncaught browser error |
| `rejection` | An unhandled browser promise rejection |
| `render` | The application error boundary catches a render failure |
| `procedure` | An internal tRPC error, including an individual failed call within a batch |
| `http` | An Express or Nitro 5xx response outside tRPC and the monitoring endpoint |

The server advertises reporting through `X-E18-Reporting: 1` on existing tRPC responses. The browser starts listening only after receiving that header. Early startup failures, sessions without a successful handshake and crashes before a server response may be missed. Missing or unsupported configuration leaves reporting off. A subsequent tRPC response without the header disables the browser listeners.

The browser sends an empty same-origin POST to `/api/monitoring` with a fixed `X-E18-Error` category. It omits credentials and referrers. The server checks same-origin browser metadata, accepts only the three browser categories, and constructs an entirely new error event with the official `@sentry/core` envelope serializer. The event contains a generated ID, timestamps, fixed category, fixed description, error level, platform, environment and grouping fingerprint.

No student IP address, user identifier, email, URL, request or response body, cookie, authorization header, raw exception, stack, breadcrumb, attachment, analytics, trace or replay is forwarded. The service sees the server connection. The application uses the browser connection address locally for rate limiting. Hosting and application logs are separate systems and require their own review.

Limits are five browser submissions per minute per page and per source per server instance. Delivery is capped at ten events per category per minute per instance. Shared networks may hit limits earlier. Ingestion uses a two-second timeout and no redirects or retries. A 204 response acknowledges handling, not delivery. A fixed warning indicates failed delivery. Counts are sampled by these caps and cannot measure affected students.

## External checks

Run an external monitor such as [Uptime Kuma](https://github.com/louislam/uptime-kuma) from outside the deployment. Use the approved HTTPS application origin. Do not attach a user session or API key, follow redirects, persist response bodies, or include raw responses in alerts. Use an HTTP JSON check or equivalent numeric evaluator. Suggested initial settings follow.

| Check | Request and success condition | Failure and routing |
| --- | --- | --- |
| Liveness | Every 60 seconds, GET `/api/health`. Require HTTP 200, JSON and `status` equal to `ok` within 10 seconds. | Alert the deployment owner after three consecutive failures. This checks the server only. |
| Catalogue availability | Every five minutes, GET `/api/trpc/opportunities.summary` without batching. Require HTTP 200 and a non-negative integer at `result.data.json.total`. | After two consecutive transport, status or shape failures, alert the deployment owner. A missing or malformed value is unknown, never zero. |
| Zero published listings | Reuse the valid summary result. Check whether `result.data.json.total` equals the number `0`. | After two consecutive valid zero counts, notify the catalogue owner. Reset the zero streak on unknown or positive results. Only a confirmed positive count clears an empty-catalogue incident. |

The summary counts currently publishable opportunities from active sources. Ignore its sample records. Do not infer availability from a landing-page response, an administrative row count or a filtered search. Suppress zero-count paging during an explicitly recorded pre-launch empty period, with an owner and expiry. Keep monitoring the endpoint itself.

For a simple external executor, classify each completed catalogue request with this logic. Transport and JSON parsing errors must produce `unknown`.

```js
function classifyCatalogue(status, body) {
  const count = body?.result?.data?.json?.total;
  if (status !== 200 || !Number.isSafeInteger(count) || count < 0) {
    return "unknown";
  }
  return count === 0 ? "empty" : "available";
}
```

## Rehearsal and response

- Run `pnpm verify` against the [disposable database](testing-and-scheduling.md). The suite disables real delivery, inspects serialized events through a mock transport and checks the browser request. Rehearse valid positive, zero, malformed and timeout outcomes with isolated fixtures. Confirm alert grouping, delivery and recovery with approved recipients.
- In an approved isolated preview, inspect a tRPC response for the enablement header. Trigger a synthetic browser error using a disposable account and verify that the relay receives a category with no body or cookies. Confirm the Sentry event contains only the allowed fields. Check expected validation and sign-in failures do not generate server error reports. Never generate a production failure for testing.
- On an outage, record UTC time, environment, category, deployment ID and response status. Check hosting health and the last deployment. Use the [deployment runbook](DEPLOYMENT.md) for rollback. Require two successful checks before closing an availability incident.
- On zero listings, check source permissions, pauses, expiry, verification and publication gates with the catalogue owner. Do not activate sources, start syncs, publish examples or weaken gates to clear an alert.
- If sensitive data appears, disable reporting immediately by removing the server DSN and restarting affected instances. Restrict access, notify the privacy lead and follow the organisation's incident procedure. Do not copy event payloads into reports. Confirm a fresh browser receives no enablement header and sends no monitoring requests. External checks remain independent.
