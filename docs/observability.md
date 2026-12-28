# Local observability

Run commands from `C:\Personal\japanese-learning` in PowerShell. This guide covers the base development Compose project. All browser listeners below are loopback only. Use a private editor to read the ignored files. Never paste credentials into URLs, tickets, terminal history or screenshots.

| Tool | Purpose | Local URL | Username source | Password source | Login verified |
|---|---|---|---|---|---|
| Grafana | Metrics and Tempo Explore | http://127.0.0.1:8904 | `C:\Personal\japanese-learning\.env` → GRAFANA_ADMIN_USER | `C:\Personal\japanese-learning\.env` → GRAFANA_ADMIN_PASSWORD | Yes |
| Prometheus | Queries, targets and alerts | http://127.0.0.1:8905/targets | None | None | Ready, no login |
| Logs UI | First browser prompt, NGINX Basic | http://127.0.0.1:8906/ | `C:\Personal\japanese-learning\.env.logging` → LOGS_UI_USERNAME | `C:\Personal\japanese-learning\.env.logging` → LOGS_UI_PASSWORD | Yes |
| OpenSearch Dashboards | Second login, then Discover | Same tab on 8906 | Account named by the `dashboard_reader` key | `C:\Personal\japanese-learning\secrets\p07\credentials.json` → dashboard_reader | Yes |
| OpenSearch, Fluent Bit, Tempo, Collector, storage-monitor | Internal services only | No host UI | No browser accounts | Service files under `secrets/p07` where required | Use Discover, Explore and Prometheus |

## Start and inspect

For an already provisioned checkout, use the commands below. For a fresh installation follow the root README prerequisites first. Never rerun security initialization as a login fix.

```powershell
docker compose -p jp_learning_dev config --quiet
docker compose -p jp_learning_dev up -d
docker compose -p jp_learning_dev ps -a
docker compose -p jp_learning_dev logs --tail 30 fluent-bit otel-collector
Invoke-RestMethod http://127.0.0.1:8904/api/health
Invoke-RestMethod http://127.0.0.1:8905/-/ready
Invoke-RestMethod http://127.0.0.1:8906/health
```

Health paths do not test logins. Keep container output private. Successful one-shot init jobs exit with code 0. To suspend only monitoring, expect collection gaps and possible buffer pressure. Resume the existing containers with `start` in place of `stop`.

```powershell
docker compose -p jp_learning_dev stop grafana prometheus storage-monitor logs-ui opensearch-dashboards fluent-bit opensearch otel-collector tempo
```

## Follow a request

1. In Grafana open **JP Dev P05 → Scrape health**. A zero means the scrape failed. Check readiness separately. Open **API operations**, select a service and time range, then compare throughput, 5xx share, p95 seconds and heap. CPU and pool panels are service-specific. Idle histograms may have gaps. In **Telemetry and capacity**, check measurement errors before trusting disk totals. The notification sink is local.
2. In Discover choose `application-logs-*`, expand the time range and use DQL. Try `environment:"development" AND service_name:"vocabulary-api"`, `level:("WARN" OR "ERROR")`, `http_route:"/api/v1/flashcards/search"`, `correlation_id:"<id>"` or `trace_id:"<32 hex digits>"`. Show @timestamp, level, event_name, http_status and duration_ms. Completion events generally have better routes than start events. Dashboard links include predefined one-hour searches.
3. In Grafana Explore choose **JP Dev Tempo**. Search by service and duration or paste a trace ID. Copy that ID into Discover for the reverse lookup. A correlation ID or legacy X-Trace-Id is separate. Sampling means some logged trace IDs have no stored trace. Use the Gateway correlation ID for local NGINX logs.
4. For missing data, check container health, time range and Prometheus targets. Verify the provisioned URLs `http://prometheus:9090` and `http://tempo:3200` inside Docker. Inspect Fluent Bit offsets and TLS errors for missing logs, Collector errors and API export settings for missing traces. Never clear the state volumes.

## Configuration ownership

Shell overrides take precedence over root `.env` interpolation. Compose service environment entries override service env files. Check port conflicts with `docker compose ps` and `Get-NetTCPConnection -State Listen`. Avoid printing rendered config. Base ports use MONITORING_GRAFANA_HOST_PORT, MONITORING_PROMETHEUS_HOST_PORT and LOGS_UI_PORT. Template fallbacks are 8904, 8905 and 8906. GRAFANA_HOST_PORT and PROMETHEUS_HOST_PORT belong to the legacy overlay.

After changing browser ports run `node observability/roadmap/p09-validation/build.cjs` with Node 24 from the root to refresh local links. Review generated changes before committing. Grafana polls `observability/p05-candidate/grafana/dashboards` every minute. Providers and datasource UIDs live in `observability/p07/grafana/provisioning`. Preserve UIDs and save custom dashboards separately.

For a changed service recreate only that service, for example `docker compose -p jp_learning_dev up -d --no-deps --force-recreate grafana`. Restart mounted configuration consumers after editing their files. Fluent Bit packages its config and requires `docker compose -p jp_learning_dev up -d --no-deps --build fluent-bit`.

- The three APIs write application logs. Fluent Bit tails their volumes, allowlists fields and routes and sends events over TLS to OpenSearch. LOG_ENVIRONMENT, FLUENT_BIT_STORAGE_LIMIT, OPENSEARCH_HEAP_SIZE and LOG_RETENTION_DAYS control the pipeline. Index policy setup is an init operation. Verify existing policies before any change.
- Prometheus uses `observability/p07/prometheus`, PROMETHEUS_RETENTION_TIME and PROMETHEUS_RETENTION_SIZE. DOCKER_DATA_HOST_PATH selects a filesystem for disk monitoring. Grafana verbosity uses GRAFANA_LOG_LEVEL.
- User and vocabulary APIs send OTLP gRPC to otel-collector on 4317. JP_TRACE_EXPORT_ENABLED, JP_TRACE_SAMPLE_RATIO and JP_TRACE_MAX_ROOTS_PER_SECOND control export and sampling. Check `observability/p07/collector.yml` for privacy filtering and `tempo.yml` for retention. Reducing retention can expire existing data.

## Access recovery

- Grafana persists users in grafana_data. The environment pair bootstraps the database. Changing it or recreating the container alone cannot change a persisted password. Prefer the signed-in password settings and synchronize the ignored file. For lockout only, verify the local admin ID first, save a strong replacement privately in .env and enter that same value at the masked prompt below. Use a single-line ASCII password. This changes only the selected Grafana account.

```powershell
$adminId = [int](Read-Host 'Verified local Grafana admin ID')
if ($adminId -le 0) { throw 'Invalid ID' }
$secret = Read-Host 'Grafana replacement' -AsSecureString
try {
  [Net.NetworkCredential]::new('', $secret).Password | docker compose -p jp_learning_dev exec -T grafana grafana cli --homepath /usr/share/grafana admin reset-admin-password --user-id $adminId --password-from-stdin
} finally { $secret.Dispose() }
```

- Logs UI compares the first prompt against LOGS_AUTH_FILE (`secrets/logging/htpasswd`). The ignored receipt is separate. Try a private window and wait for the login assets. Restore a known matching receipt/hash pair from secure backup if necessary and recreate logs-ui. The [initial setup](../observability/logging/README.md) refuses to overwrite existing credentials.
- Dashboards requires the second login even after Basic succeeds. A 401 from /api/status without a session is expected. OpenSearch stores the reader in its security index. Editing the JSON receipt alone has no effect. If lost, have the local security administrator change only dashboard_reader through internal user management and synchronize its receipt. Never grant extra roles or use the Dashboards service account as a viewer.
