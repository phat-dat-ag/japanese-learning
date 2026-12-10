# Japanese Learning App repository survey

## Snapshot and reading order

The root revision surveyed was `6eaaa855624a1e1120c5fc8540c5772c8047114b`. At the start, Git showed no modified tracked files and seven untracked JSON evidence files under `observability/roadmap/p08-validation/evidence/` (six `local-backup-*` and one `p08_local_*`). The four submodules reported clean worktrees. The evidence files were left in place.

| Submodule | Revision |
| --- | --- |
| `angular/` | `661bf95bc75e43eaa56ba235536d2393946a1ef9` |
| `dotnet/` | `de796fb33421f6098f12b4c9e90fb50da6cd66e0` |
| `quarkus/` | `fc90a5f66d88f3aeaadbd451d933ef2b496cb1c2` |
| `springboot-jwks-api/` | `ce012c84f1a1acc8f9b3a0a3039906b37be3332c` |

Start at the [vocabulary contract](vocabulary-import.md), [grammar content contract](lesson-content-import.md), or [question import contract](question-import.md), then read the [generation handoff](content-generation-handoff.md). The question survey extension checked the same root and submodule revisions. For implementation changes, load the relevant submodule `AGENTS.md`; each application has one. Root docs use Markdown in `docs/`; backend feature documentation and data examples also live in `quarkus/docs/`.

## Service map

| Component and entry point | Responsibilities and interfaces | State, dependencies and local workflow |
| --- | --- | --- |
| Angular UI, `angular/src/main.ts`, `src/app/app.config.ts` and `app.routes.ts` under `angular/` | Auth pages, learner grammar catalogue/reader, flashcards with review and bookmarks, context quiz, Admin vocabulary/lessons/quiz workflows. Browser talks same-origin `/api` | No persistent application datastore. Angular/TypeScript/RxJS/Tailwind, Node 24 and npm via `package.json` and lockfile. From `angular/`, `npm ci`, `npm start` (4200, proxy to Gateway), `npm run build`, `npm test -- --watch=false` (Vitest/jsdom). Docker builds static assets for frontend NGINX |
| Gateway, `gateway/nginx.conf` and root `docker-compose.yml` | NGINX upstream routing, correlation, rate/connection/body limits, security headers, access logs, `/health` | Stateless. Base local host 8080. Starts with Compose and healthy upstreams. `docker compose exec gateway nginx -t` is the running-container config check |
| Quarkus learning API, `quarkus/pom.xml`, `quarkus/src/main/java/com/japaneselearning/` | JAX-RS resource classes in `vocabulary`, `flashcard` and `quiz`; vocabulary and lesson catalogue/content, quiz moderation/play/snapshots/progress, flashcard sessions/reviews/statistics. Shared envelopes, tracing and error handlers in `common` | Java 17, Quarkus 3.38.2, REST/Jackson/OIDC, Hibernate Reactive Panache/Mutiny and MySQL. Owns learning schema in `quarkus/src/main/resources/db/migration/` V1–V12. External Flyway, schema management disabled. From `quarkus/`, `./mvnw.cmd quarkus:dev` with local DB and JWKS, `./mvnw.cmd package`, `./mvnw.cmd verify "-Dquarkus.http.test-port=0"`. Separate local MySQL integration workflow below |
| ASP.NET User API, `dotnet/src/JapaneseLearning.User.Api/Program.cs` and `Controllers/AuthController.cs` under the same API project | `POST /api/auth/{register,login,refresh,logout}`, `GET /api/auth/{me,admin-test}`. Handles password checks, account identity, role, RS256 access-token issue and refresh-token rotation/revocation | .NET 9, layered API/Application/Domain/Infrastructure, Dapper/SQL Server, RSA signing PEMs and remote verification JWKS. SQL Server stores accounts/password hashes/role and hashed refresh tokens; `dotnet/db/migration/` V1–V4 includes procedures. From `dotnet/`, `dotnet restore JapaneseLearning.User.sln`, `dotnet run --project src/JapaneseLearning.User.Api --launch-profile https`, `dotnet test JapaneseLearning.User.sln -c Release`. Native profile defaults HTTPS 7066 and HTTP 5116 |
| Spring JWKS, `springboot-jwks-api/src/main/java/com/japaneselearning/jwks/JwksApplication.java`, `controller/JwksController.java`, `security/RsaKeyProvider.java` within the same Java package | `GET /api/v1/jwks/{owner}`, configured lowercase `user` and `learning`, serves unwrapped standard RSA public JWK sets with key IDs. Health/metrics and API docs are operational interfaces. Scoped key publication. Token issuance belongs to the signer service | No DB or migrations. Reads configured public PEM mounts. Spring Boot 4.1.2, Java 17, Web MVC/Security/Actuator/Micrometer, Maven. Locally use the Compose `jwks-api` service with public-key configuration, default host 8083. From the submodule run `mvnw.cmd -B -ntp test`; native Maven Boot startup would need the same configured public-key paths and a free port |
| Database and migration jobs, `docker-compose.yml` | `mysql`, `sqlserver`, `sqlserver-init`, `flyway-vocabulary`, `flyway-user`. SQL init ensures configured database exists; migration jobs mount SQL from the owning submodule | Named volumes in base; readiness/init and successful Flyway jobs precede dependent APIs. Both engines use host loopback in base, default ports 3306/1433. Compose settings choose migration paths. The standalone .NET README's migration gap applies within that submodule; root provides the external Flyway job |
| Observability, `observability/` and root Compose | Fluent Bit reads JSON API log volumes → OpenSearch → Dashboards behind `logs-ui`; init jobs prepare storage/UI. OTel Collector and Tempo receive/store traces. Prometheus scrapes services and Grafana queries/provisions monitoring; storage-monitor checks operational storage | Separate log/trace/metrics stores and volumes, provisioned via Compose. `observability/logging/README.md` and `observability/roadmap/` cover local configuration and validation; shared provider/consumer overlays reuse observability infrastructure |
| Operations, `scripts/`, `deployment/`, `secrets/` | Key generation/preflight, deployment runbook, release/host HTTPS templates, environment setup and verification | Root-owned Compose, external host reverse proxy in production, local secret files and mounted PEMs. No app datastore owned by these scripts |

The gateway routes `/api/auth` to User and `/api/v1/{flashcards,jlpt-levels,lessons,kanji-quiz}`, `/api/v1/admin/{vocabularies,kanji-quiz/questions}` and `/api/vocabularies` to Quarkus. Quarkus interfaces include the public-to-authenticated-user catalogue, lesson and flashcard detail, flashcard sessions/reviews/bookmarks, quiz config, session/answer/history/progress, and Admin lesson/content, vocabulary and quiz question editing/publishing. Source entry points are JAX-RS `*Resource.java`; OpenAPI lives in `quarkus/src/main/resources/META-INF/openapi.yaml`. Backend diagnostics and JWKS use their service bindings. Gateway does not route those surfaces.

## Auth, data ownership and main flows

1. Browser registration/login uses Angular `core/auth` and direct `AuthApi` HTTP to the User API. User returns tokens and Angular calls `/me` for identity/role. Angular holds session state in memory. Its scoped auth interceptor attaches Bearer on application requests and shares one refresh on eligible 401s. Auth uses the .NET response shape while Angular `core/api/ApiClient` validates the Quarkus envelope, applies the 15-second default timeout and adapts API errors.
2. User signs RS256 with a locally configured active private signing key and a `kid`. Spring independently publishes matching public key(s) from owner-indexed PEM configuration. User validates access tokens through `AuthenticationExtensions` and `JwksConfigurationRetriever`. Quarkus calls the User owner JWKS via OIDC with discovery and token introspection disabled. It requires RS256, issuer, audience and subject, and reads case-sensitive roles from `role`. Learning accounts/progress are keyed by token subject, with no per-learning-request User API call and no cross-database FK. The Spring README also describes a Learning signing/internal User decoder design. The surveyed Quarkus configuration implements User-token verification, and the surveyed .NET authentication extensions expose the User-token verifier. The Spring `learning` JWKS owner does not establish an implemented application-to-application route.
3. Learner `User` browses N5–N1 lessons, opens grammar content or flashcard work, and takes quizzes as permitted by the route guards. Angular uses development proxy `angular/proxy.conf.json` or container `angular/nginx.conf` → gateway. Quarkus unannotated REST endpoints use default User/Admin roles from `application.properties` and mutations declare roles explicitly. Admin browser routes use role guards plus server authorization; the admin path for vocabulary uses multipart upload, while grammar content has its own upload and metadata-only alternate. Quiz import is a third, independent admin workflow.
4. Quarkus persists metadata, content, lexical data and learning activity in MySQL. Vocabulary import references existing catalogue records. Grammar import can create catalogue metadata and document together. Flashcard catalogue reads vocabulary assignments and grammar reader reads content by numeric lesson ID.
5. The Admin question screen previews JSON locally and sends the original file bytes via `POST /api/v1/admin/kanji-quiz/questions/import`. Quarkus creates independent DRAFT questions, including standalone CUSTOM readings and EXAMPLE questions linked to an existing example sentence. Optional classifications reference existing numeric level/lesson IDs. Publishing is a separate Admin action. New learner sessions snapshot eligible questions and shuffled option flags for server grading.

| File import | Reference before import | Write behavior |
| --- | --- | --- |
| `POST /api/vocabularies/import` | Existing JLPT codes and lesson numbers, plus applicable POS codes | One atomic batch. Existing vocabulary keeps lexical data and can gain examples |
| `POST /api/v1/lessons/content/import` | Existing JLPT code, free or intended lesson number/order, and current version/ETag for replacement of existing content | Creates or updates metadata and document atomically per lesson after whole-file preflight |
| `POST /api/v1/admin/kanji-quiz/questions/import` | Numeric `exampleId` for EXAMPLE, optional existing numeric vocabulary/classification IDs. Standalone CUSTOM needs no content IDs | Creates four-choice drafts per row. Duplicate identities fail and other valid rows can commit |

Import order depends on references. Create a missing lesson before uploading vocabulary assigned to it or questions classified to it. Create the vocabulary-owned example before importing an EXAMPLE question that uses it. Standalone CUSTOM and already-resolved references can be imported independently. Grammar document content is not a quiz prerequisite. See the [handoff dependency table](content-generation-handoff.md#import-dependencies).

## Environment and local workflow

Base Compose loads root `.env` for substitution and selects per-service files with `JWKS_API_ENV_FILE`, `USER_API_SIGNING_ENV_FILE` and `VOCABULARY_API_ENV_FILE`. The local files and examples were inspected for names only. Relevant groups include `Database__*`, `MYSQL_*`, `MSSQL_*`, Quarkus `DB_REACTIVE_URL/DB_USERNAME/DB_PASSWORD`, `AUTH_SERVER_URL/AUTH_JWKS_URL/AUTH_JWT_ISSUER/AUTH_JWT_AUDIENCE/AUTH_JWKS_CACHE_TTL`, .NET `Jwt__*` and `APP_SECURITY_SIGNING_KEYS_*_{KID,ACTIVE,PRIVATE_KEY_PATH}`, Spring `APP_SECURITY_JWKS_KEYS_*_{OWNER,KID,PUBLICKEYPATH}`, and `APP_OTEL_*` or `JP_TRACE_*` observability settings. `docs/environment-file-audit.md` and service `application.properties` / `appsettings*.json` describe boundaries and defaults. Angular has no runtime env-file reader. Its development proxy uses port 8080 by default independently of `GATEWAY_HOST_PORT`.

- **Base local**. Follow the key/bootstrap steps in root `README.md`. `docker compose -p jp_learning_dev config --quiet` checks configuration without printing credentials. `docker compose -p jp_learning_dev up -d --build` starts the stack. Default loopback endpoints are frontend 8088, Gateway 8080, User 8081, Quarkus 8082 and JWKS 8083. The Spring README's 8783 example reflects a different host binding; compose controls the actual port. Gateway and frontend NGINX set 10 MiB request limits, and Gateway configures a 60-second upstream inactivity window.
- **Native development**. Keep DBs and Flyway in local containers and point each native service at the local ports. Root README documents `docker compose up -d mysql sqlserver` and migration jobs. Quarkus OIDC native default uses localhost 8083; containers use the internal JWKS URL. Native .NET HTTPS redirection and metadata policies are configurable through `Http__RedirectToHttps` and JWT settings. Use the route through the frontend/Gateway when exercising the same-origin contract.
- **Production-like local**. Root `.env` then `.env.db.production` plus `compose.local-production.yml` select different project/bindings and a database configuration override; observability can use standalone profiles or shared-provider/consumer overlays. It remains a local operator environment whose data must be distinguished from disposable tests.
- **Production**. `compose.production.yml` selects release-tagged images, narrows network membership and removes backend/database host port publication. An external host HTTPS proxy fronts the frontend. Ops config can adjust logging/tracing, service file selection, token issuer/audience and limits. Check the overlay plus selected env and mounted config for transport limits; no production service was queried.

For isolated DB verification, both import test classes use the opt-in `vocabulary.mysql.tests=true` system property. From `quarkus/` use `./mvnw.cmd test "-Dtest=VocabularyMysqlImportTest,LessonContentImportMysqlTest" "-Dquarkus.http.test-port=0" "-Dvocabulary.mysql.tests=true" "-Dvocabulary.mysql.url=mysql://127.0.0.1:3306/vocabulary_import_test" "-Dvocabulary.mysql.password=<test-root-password>"`. Before running, provision a disposable MySQL database named exactly `vocabulary_import_test` and apply migrations through V12. The Angular README's quiz live workflow targets quiz-specific isolated Quarkus/MySQL checks. Compose gives Quarkus a startup dependency on healthy User API even though learning requests do not call it.

## Verification

| Command and directory | Outcome |
| --- | --- |
| Root `git rev-parse HEAD`, `git submodule status`, `git status --short`, and `git -C <submodule> status --short` for the four directories above | Revisions and pre-existing files recorded above |
| In `angular/`, `npm.cmd test -- --watch=false --include=src/app/features/grammar/components/grammar-content.spec.ts --include=src/app/features/admin/lessons/models/lesson-import.model.spec.ts --include=src/app/features/admin/imports/file-import.spec.ts` | 3 files and 43 tests passed. Verified fixture DOM and component-level behavior through jsdom; no live server or visual browser inspection |
| In `quarkus/`, `./mvnw.cmd -o "-Dtest=LessonContentImportReaderTest,VocabularyImportValidatorTest,VocabularyImportOrchestrationTest,VocabularyCoreImporterTest" test` | Wrapper failed to locate/start Maven (PowerShell null array) |
| In `quarkus/`, invoke cached Maven 3.9.16 `mvn.cmd -o "-Dtest=LessonContentImportReaderTest,VocabularyImportValidatorTest,VocabularyImportOrchestrationTest,VocabularyCoreImporterTest" test`, then retry with `"-Dmaven.repo.local=$env:USERPROFILE/.m2/repository"` | First invocation attempted inaccessible `C:\.m2\repository`. Explicit local cache reached javac but failed on cached `netty-resolver-4.1.137.Final.jar`. The backend tests did not run |

From the root, pipe the following script into `node -`. The check passed for two vocabulary and two grammar samples. Both grammar samples passed Angular file-content preview parsing.

```javascript
const fs = require('node:fs');
const ts = require('./angular/node_modules/typescript');
require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText, filename);
};
const { parseGrammarImport } = require('./angular/src/app/features/admin/lessons/models/lesson-import.model.ts');
for (const name of ['vocabulary-import', 'lesson-content-import']) {
  const file = fs.readFileSync('docs/project-survey/' + name + '.md');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(file);
  let count = 0;
  for (const [, json] of text.matchAll(/\x60\x60\x60json\r?\n([\s\S]*?)\r?\n\x60\x60\x60/g)) {
    const data = JSON.parse(json);
    if (!Array.isArray(data) || data.length !== 1) throw Error(name);
    if (name === 'lesson-content-import' && parseGrammarImport(json).status !== 'ready') throw Error('Grammar preview rejected sample');
    count += 1;
  }
  if (count !== 2) throw Error(name + ' sample count: ' + count);
  process.stdout.write(name + ': ' + count + ' examples passed\n');
}
```

Contracts are inferred from executable code, migrations, configuration and fixture assertions where runtime verification was unavailable. The new examples were not imported into a database. No app services were started for this survey.
