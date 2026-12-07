# Staging rehearsal receiver

Run this image as a separate Frankfurt web service with the `ops/staging-receiver` Docker context and Dockerfile `ops/staging-receiver/Dockerfile`. Use `/health/ready`
as the health check. Set `DEPLOYMENT_TARGET=staging` and provision distinct
random values through the secret store for `EMAIL_PROVIDER_API_KEY`,
`OTLP_TOKEN`, and `OBSERVABILITY_ALERT_SIGNING_SECRET`.

Configure the candidate API with the receiver's HTTPS URL:

| API setting | Value |
| --- | --- |
| `EMAIL_PROVIDER` | `http` |
| `EMAIL_PROVIDER_URL` | Receiver URL plus `/email` |
| `EMAIL_PROVIDER_API_KEY` | Receiver email credential |
| `OTEL_ENABLED` | `true` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Receiver base URL |
| `OTEL_EXPORTER_OTLP_HEADERS` | Bearer authorization header with its space encoded as `%20`, using the receiver OTLP token |
| `OBSERVABILITY_ALERT_WEBHOOK_HIGH_URL` | Receiver URL plus `/alerts/high` |
| `OBSERVABILITY_ALERT_WEBHOOK_CRITICAL_URL` | Receiver URL plus `/alerts/critical` |
| `OBSERVABILITY_ALERT_SIGNING_SECRET` | Receiver alert signing credential |

Use synthetic accounts under the reserved example domains or `.test`.
The receiver emits a receipt with the route and payload size. It does not
forward email or store payloads. Receipts show transport and routing during
rehearsal. Long-term retention and human on-call delivery require their own
acceptance evidence.
