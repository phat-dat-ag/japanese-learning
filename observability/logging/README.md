# Application log search

Fluent Bit reads the three existing application log volumes, normalizes JSON, and
sends it to OpenSearch. OpenSearch Dashboards provides Discover and visualization.
These services are included in `docker-compose.yml` and start with the application.
The base file also includes the existing P07 Prometheus/Grafana and collector/Tempo services.

## Start locally

From the repository root, with Docker running:

First run `python scripts/initialize-environment.py` and complete the P07
credential/TLS requirements in the root
[environment guide](../../README.md#environment-configuration). The command below
creates only the separate viewer receipt and matching htpasswd; it does not
provision P07 accounts, service passwords or certificates.

```sh
python -B scripts/setup-log-access.py
docker compose up --build -d
```

Use the **same Compose project name as your application containers** so their log
volumes are shared. The current local stack uses `jp_learning_dev`; replace that name if
your deployment uses another project. A different project creates empty log volumes.

The setup script refuses to replace credentials. It generates a random password
and bcrypt hash with an isolated, pinned helper image. Read `.env.logging` locally
in your editor for `LOGS_UI_USERNAME` and `LOGS_UI_PASSWORD`; neither is printed or
committed. The file contains viewer credentials, not Compose interpolation inputs.
NGINX reads only `secrets/logging/htpasswd` (a hash, not the password).

Visit **http://127.0.0.1:8906**. The local P07 setup has two separate logins:

| Login | Credentials |
| --- | --- |
| Browser authentication popup (NGINX) | `LOGS_UI_USERNAME` and `LOGS_UI_PASSWORD` from `.env.logging` |
| OpenSearch Dashboards login page | Username `dashboard_reader`; password under the `dashboard_reader` key in `secrets/p07/credentials.json` |

The local P07 provisioning helper creates the Dashboards account credentials;
the security bootstrap installs the account. Read passwords locally in your
editor; never print, commit or share them. The `.env.logging` credentials do not
authenticate the Dashboards login page. `kibanaserver` is an internal service
account, not the viewer login. Other deployments must use their separately
provisioned Dashboards user account.

If the browser popup repeats, open a private window and complete both logins.
An upstream Dashboards `401` can reach the browser even after NGINX accepts its
credentials; repeated prompts alone do not prove the `.env.logging` password is
wrong.

After signing in, open **Discover**. The
Combined `application-logs-*` and three per-service index patterns, using the
`@timestamp` time field, are provisioned by
`logging-ui-init`. The command above starts the complete application and logging
stack. A new installation can show no
results until applications write logs. Adjust Discover's time range for old logs.

The `p07_reader` role enforces read-only access through backend permissions.
It must not be listed in `opensearch_security.readonly_mode.roles`: that UI mode
hides Discover and can cause "Application Not Found" when opening it. The supplied
Dashboards configuration uses an empty list so the reader can access Discover.
Visible UI actions still require the corresponding backend permissions.

After changing this bind-mounted configuration in an existing local stack, run:

```sh
docker compose -p jp_learning_dev restart opensearch-dashboards
```

Use your actual Compose project name. Wait for Dashboards to become healthy,
then sign out and back in and open **http://127.0.0.1:8906/app/discover**.

Linux hosts require `vm.max_map_count >= 262144`; configure it in host sysctl, not
by granting containers extra privileges. Budget an additional 4 GiB RAM plus disk
headroom for this single-node stack. Heap defaults to 512 MiB inside a 2 GiB
OpenSearch container. Match heap/resource settings to measured load; this is not HA.

## Production

Provision credentials on the production host, configure the logging
section in `.env.production`, then use the existing production commands:

```sh
python3 -B scripts/production.py validate
python3 -B scripts/production.py build
python3 -B scripts/production.py deploy
python3 -B scripts/production.py verify
ssh -N -L 5601:127.0.0.1:5601 administrator@server
```

Add `--monitoring` to enable Grafana/Prometheus as well. The build action's release
tag must be fresh, as with existing application releases. To add logging without
redeploying applications, use:

```sh
docker compose --env-file .env.production -p japanese-learning-production -f docker-compose.yml -f compose.production.yml up -d --build opensearch logging-init fluent-bit opensearch-dashboards logs-ui logging-ui-init
```

The current base stack enables OpenSearch Security and internal TLS through P07.
Its API is unpublished on internal `log-storage`; clients need matching CA
material and separately provisioned accounts. Dashboards uses `kibanaserver` with
`P07_DASHBOARDS_PASSWORD` from `secrets/p07/dashboards.env`. The separate internal
`log-ui` network connects Dashboards and NGINX. NGINX also requires its matching
htpasswd and publishes **127.0.0.1 only**. Use an SSH tunnel or authenticated HTTPS
host proxy; do not expose the HTTP listener publicly.

P07 certificate/account provisioning and security roles must match the deployment.
Copying blank dotenv examples does not provision accounts or TLS. Docker
administrators remain trusted. Templates contain no demo credentials.

All long-running logging containers use non-root users, read-only root
filesystems, dropped capabilities, resource limits and bounded Docker logs.
Fluent Bit UID 185 has supplementary groups 0/1654/10001 to read the three mounted
volumes; it has no Docker socket, no application secrets and no root capability.
Custom application volume ownership/filenames need corresponding collector changes.

## Fields and searches

The index has explicit common mappings. Examples in Discover's DQL search bar:

```text
service_name: "user-api"
level: "ERROR"
http_status >= 500
correlation_id: "request-123"
trace_id: "0123456789abcdef0123456789abcdef"
caller_service: "vocabulary-api"
is_slow: true
```

Common fields include `@timestamp`, `service_name`, `environment`, `level`,
`event_name`, `message`, `correlation_id`, `trace_id`, `span_id`, `parent_span_id`,
`http_method`, `http_route`, `http_status`, `duration_ms`, `caller_service`,
`peer_address`, `handler_class`, `handler_method`, `operation`, `operation_class`,
`operation_method`, `outcome`, `error_code`, `error_type`, `is_slow`, and
`authenticated`. Missing source fields remain absent. Numeric fields are numbers;
Quarkus string flags and .NET booleans normalize to JSON booleans.

`original` preserves the complete application event in `_source`, including safe
stack diagnostics and business-specific fields. It is deliberately **not indexed**
to avoid incompatible schemas and unbounded field mappings. Inspect it by expanding
a record in Discover. Add explicit common mappings before indexing additional
business fields. Normalization is not a secret scrubber; retain application-level
redaction and restrict log access.

## Retention and reliability

| Root env variable | Default | Meaning |
| --- | --- | --- |
| `LOGS_UI_PORT` | `8906` | Loopback viewer port |
| `LOGS_AUTH_FILE` | `./secrets/logging/htpasswd` | Generated bcrypt file |
| `OPENSEARCH_HEAP_SIZE` | `512m` | Equal JVM minimum/maximum heap |
| `LOG_RETENTION_DAYS` | `30` | Daily index retention, 1–3650 days |
| `FLUENT_BIT_STORAGE_LIMIT` | `1G` | Collector output disk-queue limit |
| `LOG_ENVIRONMENT` | `development` | Fallback label; production example uses `production` |

Each service writes its own daily index, partitioned by **collection date**:

| Service | Index name |
| --- | --- |
| JWKS | `application-logs-jwks-api-YYYY.MM.DD` |
| .NET | `application-logs-user-api-YYYY.MM.DD` |
| Quarkus | `application-logs-vocabulary-api-YYYY.MM.DD` |

Thus a day with logs from all services has three application indexes. Internal
OpenSearch/Dashboards indexes are separate. Discover offers a per-service pattern
and the combined `application-logs-*` view. Previously collected shared
`application-logs-YYYY.MM.DD` indexes remain searchable in the combined view and
expire under their existing retention policy; they are not deleted or migrated.

Each application index has one primary shard and zero replicas. ISM deletes whole indexes after the configured
age, on its background schedule. Local application file retention is independent.
Re-run `logging-init` after changing retention. Existing managed indexes pick up
policy updates at ISM's safe transition points; deletion is not immediate. Retention
is not a disk quota. Monitor disk usage and snapshot OpenSearch data separately.

Fluent Bit stores offsets and checksummed filesystem chunks in `fluent_bit_state`.
It reads existing matching plaintext files from the beginning on first discovery,
then resumes offsets. Delivery retries indefinitely within the bounded disk queue;
oldest buffered chunks can be lost if the queue fills. Generated document IDs
reduce retry duplicates; exactly-once delivery is not promised. Lines larger than
1 MiB are skipped so one oversized line cannot stop an entire input.

Inputs: JWKS root `*.log`, .NET `user-api-*.json`, Quarkus active
`application.json.log`. Gzip archives and legacy text files are not backfilled.
If the collector is stopped long enough for unread files to be compressed/deleted,
those events can be lost; buffering protects against OpenSearch outages while the
collector remains running. Existing app async logging can also discard under load.
Collect this file pipeline only; do not also ingest the same stdout events.

Stopping/recreating containers preserves all three logging volumes. Do not use
`down --volumes` on your real project unless intentionally destroying log history.

## Checks and troubleshooting

```sh
python -B scripts/verify-logging.py
docker compose -p jp_learning_dev ps
docker compose -p jp_learning_dev logs --tail=100 fluent-bit logging-init logging-ui-init
```

The verifier uses fresh `jp-logging-check-*` resources and synthetic records only;
it tests all three schemas, permissions, UI authentication, bootstrap idempotency,
collector restart, OpenSearch outage recovery and rotation, then removes only that
test project's volumes. It builds current logging images and requires generated credentials.
Failures retain diagnostics under ignored `.local/`.

If Discover is empty, check the time range, application log mounts, Fluent Bit
errors, index disk watermarks and both init-job exit codes. Fluent Bit's health and
metrics endpoints are private on port 2020. Use an OpenSearch-container `curl` to
check `http://fluent-bit:2020/api/v1/health`. Docker logs contain the collector's
own diagnostics, not the collected application records.

References: [Fluent Bit OpenSearch output](https://docs.fluentbit.io/manual/4.2/data-pipeline/outputs/opensearch),
[Tail input](https://docs.fluentbit.io/manual/4.2/data-pipeline/inputs/tail),
[OpenSearch ISM policies](https://docs.opensearch.org/latest/im-plugin/ism/policies/).

## Local production-like telemetry

Follow the root [environment guide](../../README.md#optional-shared-observability)
for provider/consumer overlay commands. Production-like normally persists separate
log volumes without a second OpenSearch stack. The optional lightweight Fluent Bit
consumer shares the existing TLS writer boundary and per-service indices, with
separate offsets and source log volumes. Filter Discover by
`environment: development` or `environment: production`; retention is shared.
No index/security migration or active observability restart was performed.
INFO is the API default; service templates expose log-level and rotation settings.
Live dual collection remains unverified. Historical P00–P11 evidence is unchanged.
