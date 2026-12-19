# N5 execution ledger

## Development reset

The specified C:/Personal/japanese-learning directory was absent. D:/japanese-learning is the active checkout. Its .env and resolved Compose configuration select jp_learning_dev. Docker Engine 29.9.3 used desktop-linux. Compose validation passed.

Before cleanup there were no development containers, orphans or networks. Docker labels, container references and image tags confirmed the following unused development resources. Compose down removed all of them.

* Volumes with prefix `jp_learning_dev_` — dashboards_data, fluent_bit_state, grafana_data, jwks_api_logs, mysql_data, opensearch_data, prometheus_data, sqlserver_data, tempo_data, user_api_logs, vocabulary_api_logs.
* Images with prefix `jp_learning_dev-` and tag `latest` — fluent-bit, frontend, jwks-api, opensearch, opensearch-dashboards, user-api, vocabulary-api.

MySQL uses mysql_data at /var/lib/mysql and SQL Server uses sqlserver_data at /var/opt/mssql. Neither uses a database bind mount. No directories were cleared. Nine detached anonymous volumes lacked project attribution and were preserved. Neither database references them. Production and recovery resources were excluded.

Before recreation the four Docker label inventories had zero development containers, volumes, networks and images. Production still had seven running containers and three exited jobs.

## Rebuild and verification

All seven images built after resuming an interrupted build and retrying a Maven Central TLS failure. The documented P07 bootstrap succeeded using a temporary portable Python runtime. OpenSearch accounts are separate from application users.

All newly created container names follow jp_learning_dev-<service>-1.

* Healthy (13) — frontend, gateway, grafana, jwks-api, logs-ui, mysql, opensearch, opensearch-dashboards, prometheus, sqlserver, storage-monitor, user-api, vocabulary-api.
* Running without a Docker health check (3) — fluent-bit, otel-collector, tempo.
* Exited successfully (5) — flyway-user, flyway-vocabulary, sqlserver-init, logging-init, logging-ui-init.

Production remained at 7 running and 3 exited. No production commands were issued.

Gateway http://127.0.0.1:8080/health, frontend http://127.0.0.1:8088/, auth /health/ready on 8081 and learning /q/health/ready on 8082 returned 200. Unauthenticated gateway GET requests for /api/auth/admin-test, /api/v1/jlpt-levels and /api/v1/lessons?level=N5 returned 401.

Flyway logs and history confirmed SQL Server V1–V4 and MySQL V1–V13 succeeded. MySQL had 5 JLPT levels (N5 ID 1), 12 parts of speech including EXPRESSION, and zero rows in all remaining non-history tables including lessons, lesson_contents, vocabulary, examples, quiz questions, options and associations.

## Blocked at Phase 0

SQL Server dbo.Users returned 0 accounts and 0 with Role 2 after service startup. README.md lines 213 and 673 document ordinary User registration and no supported first-Admin provisioning. RegisterCommandHandler.cs assigns UserRole.User. No token obtained. An authorized first Admin must be provisioned through an approved process before proceeding. Do not repeat the reset.

No curriculum files generated, imports attempted or questions published in this run. Lessons 1–25 remain unstarted. Resume with Admin verification, then coverage planning and catalogue. Resolve catalogue levelId via GET /api/v1/jlpt-levels and quiz content.lessonIds via GET /api/v1/lessons?level=N5 after catalogue import in each deployment.

