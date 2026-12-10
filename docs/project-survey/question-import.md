# Kanji Context Quiz question import

This survey extension uses the root and submodule revisions listed in [the project overview](overview.md). Paths use Q = `quarkus/src/main/java/com/japaneselearning/quiz/`, A = `angular/src/app/features/admin/kanji-quiz/`, L = `angular/src/app/features/kanji-quiz/`, and M = `quarkus/src/main/resources/db/migration/`.

## HTTP contract and caller

| Operation | Route and binding | Effect |
| --- | --- | --- |
| File import | **`POST /api/v1/admin/kanji-quiz/questions/import`**. `multipart/form-data` with a boundary and one required file part named **`file`** | Creates zero or more independent drafts and returns indexed outcomes |
| Manual create | `POST /api/v1/admin/kanji-quiz/questions`, `application/json`, one `QuizQuestionCreateRequest` object | Same draft writer and same source types, with ordinary HTTP errors for a single question |
| Edit and lifecycle | `PUT /api/v1/admin/kanji-quiz/questions/{id}`, option-edit and correct-option subroutes, `POST …/{id}/{publish,unpublish,archive}` | Updates/classifies an existing question or changes status. These calls address existing IDs and use revision tokens |
| Create a learner session | `POST /api/v1/kanji-quiz/sessions` | Selects existing eligible published questions and snapshots them into a session |

The file import requires `Authorization: Bearer <ADMIN_ACCESS_TOKEN>` with case-sensitive `Admin`. It has no path or query arguments and no revision/idempotency header. Both the development proxy and frontend NGINX forward Angular's same-origin `/api` through the Gateway. `gateway/nginx.conf` preserves the path to Quarkus. The file part may use `application/json` or `application/octet-stream`. Q `admin/service/QuizImportFileReader#read` strips media type parameters, strips surrounding spaces, lowercases the media type, and treats a Java null media type as octet-stream. The filename and extension do not determine server acceptance. No separate bulk JSON-body create or attach-only question import was found in the quiz resources.

The browser route `/admin/kanji-quiz/questions/import` is registered in `angular/src/app/features/admin/admin.routes.ts`. A `pages/question-import.ts#selectFile` previews with `services/question-import.service.ts#preview`, reading text as UTF-8. `models/question-import.model.ts#parseQuizImport` parses JSON, detects duplicate decoded property names, validates the structure and invokes shared question form rules. The page pages through 20 rows, displays fields and option flags, and blocks upload if any local row has an error. Preview does not resolve DB references, check existing-question identity or match an EXAMPLE target against a live reading. There is a 1 MiB client cap and no separate client item-count cap.

On submit, A `services/quiz-question.service.ts#importQuestions` sends the **original file bytes** through `ApiClient`, appending `file` to FormData and setting media type to JSON if a browser supplied an incompatible nonempty type. The parsed preview is never serialized as the request body. Q `admin/resource/AdminKanjiQuizResource.java#importQuizQuestions` binds `@NotNull @RestForm("file") FileUpload`, calls the reader, and chains `QuizImportService#importQuestions`. Manual create calls `QuizAdminWriteService#create` directly through its own JSON binding.

```powershell
curl.exe -H "Authorization: Bearer <ADMIN_ACCESS_TOKEN>" -F "file=@questions.json;type=application/json" http://localhost:8080/api/v1/admin/kanji-quiz/questions/import
```

Use the default local Gateway port above or the selected local binding. Let curl or the browser generate the multipart boundary.

### Response and failure boundaries

An accepted file returns HTTP 200 and the normal Quarkus envelope `{success:true,data:{total,imported,failed,results},meta:…}`, including when every row fails. `total = imported + failed = results.length`. Each result contains zero-based original `index` and `status`. `IMPORTED` includes committed numeric `questionId` and opaque numeric `version`. `FAILED` includes `errors:[{field,code,message}]`. Null fields are omitted. Example fields are `[1].content.targetReading` and `[0].options[2].text`. Q `admin/dto/QuizImport{Response,Result,Error}.java` and `admin/service/QuizImportErrors.java` define the shapes and paths. Bean Validation errors accumulate and sort by field then message. Mapping/domain validation may stop at the first error for a row.

| HTTP | Meaning for this endpoint |
| --- | --- |
| 200 | Structurally readable batch processed. Row failures include `QUIZ_ITEM_INVALID` (shape/Bean validation), `QUIZ_ITEM_JSON_INVALID` (binding), `QUIZ_QUESTION_INVALID` (domain), `QUIZ_REFERENCE_NOT_FOUND` and `QUIZ_QUESTION_CONFLICT` |
| 400 | `BAD_REQUEST` for missing required upload, or `QUIZ_IMPORT_INVALID` for empty bytes, bad part media type, malformed JSON, duplicate properties, trailing data, invalid root, empty array or excessive item count. No rows processed |
| 401 / 403 | Missing or invalid authentication / authenticated caller lacks Admin role |
| 413 / 415 | File or transport limit exceeded / outer media type is incompatible with multipart |
| 500 | Sanitized unexpected failure. Earlier row commits can remain |

Angular validates counts, ordering and result shapes in A `models/quiz-import.model.ts` and verifies returned total against preview count. `pages/question-import.html` shows a request-level message and trace metadata where available, or per-index status, error details and links to the draft editor. After an inconclusive response it asks the user to check the Question Bank before retrying. The source contract and checked-in API definitions are in `quarkus/docs/kanji-context-quiz-import.md` and `quarkus/src/main/resources/META-INF/openapi.yaml` under the path above. The older import guide mentions migration V7 for the feature; the current complete disposable schema runs through V12.

## File contract

Use a nonempty JSON array of `{content,options}` objects, UTF-8 without BOM. The browser explicitly reads UTF-8; the backend Jackson parser consumes raw bytes with no separate application charset enforcement. No outer envelope, schema version, quiz ID, item ID, status or publish flag. `content.sourceType` is the source discriminator. It accepts `CUSTOM` and `EXAMPLE` in one batch. Both render the same single-answer kanji-choice question. These are also the two sources in the manual form. There is no separate true/false, free-response, multi-select or manually creatable third question type in this flow.

The reader parses the entire array before any writes. It uses strict duplicate key detection, explicit trailing-token checking, strict per-item mapping with unknown fields rejected, and disables scalar coercion, float-to-int and single-value-to-array conversions. A file-wide syntax failure takes precedence over row writes even after a valid first record. A null/non-object array item is a row shape failure. Use exact names and JSON types. Java long IDs must also be safe JS integers for the browser workflow.

| JSON field | Required shape and rules | Validation and persistence |
| --- | --- | --- |
| `content` | Required object | `admin/dto/QuizQuestionCreateRequest` cascades Bean Validation. `QuizAdminWriteService#apply` maps to `quiz_questions` |
| `content.sourceType` | Required exact `CUSTOM` or `EXAMPLE` | `domain/QuestionSource`; written to `source_type` |
| `content.exampleId` | Existing positive integer ID, required for EXAMPLE, omitted/null for CUSTOM | `QuizAdminWriteService#validateContent` resolves `example_sentences.id` with a lock. Stored as `example_sentence_id`. Uses the example's `japanese_reading` |
| `content.vocabularyId` | Optional/null positive integer referencing existing vocabulary. With EXAMPLE, that vocabulary must already link to the example | `validateContent`, Q `repository/QuizQuestionRepository#hasExampleVocabularyLink`. Stored as `vocabulary_id`. Does not create a lexical link |
| `content.sentenceReading` | CUSTOM requires nonblank string ≤1000 Unicode code points. EXAMPLE requires omission/null, including when the source is already known | `QuizQuestionRules#validatePublication/validateSentence`. Stored as `sentence_reading` for CUSTOM. EXAMPLE resolves current reading from vocabulary-owned data |
| `content.targetStart` | Required nonnegative int, zero-based **Unicode code-point** offset into the sentence reading | `QuizQuestionContentRequest`, `domain/QuestionTarget#validateAgainst`. Stored as `target_start` |
| `content.targetLength` | Required positive int, exactly the target's code-point length and at most 200 by the reading limit. Range must fit | `QuestionTarget` and `QuizQuestionRules#validateTarget`. Stored as `target_length` |
| `content.targetReading` | Required nonblank string ≤200 code points. Must exactly equal the selected sentence segment. First code point must be a Hiragana or Katakana letter. Remaining points may also include U+3099, U+309A, U+30FC, U+FF70, U+FF9E, U+FF9F | `QuizQuestionRules#validateTarget`, `QuestionTarget#validateAgainst`. Stored as `target_reading` |
| `content.explanationVi`, `content.explanationEn` | Optional/null strings, each ≤2000 code points. Empty string also allowed | `QuizQuestionRules#validatePublication`. Stored in corresponding explanation columns and shown after answering if nonempty |
| `content.levelIds` | Required array of ≤100 distinct existing positive numeric `jlpt_levels.id` values. Use `[]` for none | `QuizQuestionContentRequest`, `QuizAdminWriteService#validateIds/validateReferences`; `quiz_question_levels` join rows |
| `content.lessonIds` | Required array of ≤100 distinct existing positive numeric `lessons.id` values. Use `[]` for none | Same validation; `quiz_question_lessons` join rows. A lesson implies its level for learner filters, so the same level need not be repeated here or in `levelIds` |
| `options` | Required array of exactly four non-null objects | `QuizQuestionCreateRequest`; each becomes a `quiz_question_options` row |
| `options[].text` | Required nonblank string ≤200 code points, no surrounding Java `String.strip` whitespace. Texts must be distinct under NFKC | `QuizOptionRequest`, `QuizQuestionRules#validateOptions`; stored unchanged as `option_text` |
| `options[].correct` | Required JSON boolean on every option, exactly one `true` | `QuizOptionRequest`, `validateOptions`; stored as `is_correct` on the same row, with a DB unique correct marker per question |

Omitted or null required fields fail. Nullable values have no generated content default. There is no import `correctIndex`, answer ID, alternate answer string, prompt override, media field or display order field. The manual form's internal zero-based `correctIndex` is converted to booleans before sending the DTO. Changing array order keeps the answer attached to its option object. Admin reads order option rows by ID; the learner sees a shuffled session order.

String lengths use Unicode code points and reject unpaired surrogates in domain-validated text. A small kana, combining mark or supplementary character takes one position. Target equality performs no trimming, NFKC, case fold, kana conversion or grapheme matching. Option NFKC is for duplicate detection only. There is no dictionary rule that verifies the flagged option is correct Japanese for the context or that distractors are plausible. The file author must check that.

## Target state, transactions and repeats

Questions belong to the Admin question bank. Import creates the DRAFT question, its four options and its explicit classification joins in MySQL (M `V6__create_kanji_context_quiz.sql` and `V7__add_quiz_admin_identity.sql`). It does not create levels, lessons, vocabulary, examples or learner sessions. Classification is independent of reading source and does not inherit vocabulary assignments. A lesson and an explicit level need only exist; their assignments are additive. A standalone CUSTOM question with both lists empty and no vocabulary ID needs no pre-existing content row.

Resolve the numeric level and lesson IDs from the target catalogue (`GET /api/v1/jlpt-levels`, `GET /api/v1/lessons?level=N5`), rather than using a JLPT code, lesson number or order in the question file. A vocabulary detail read (`GET /api/v1/flashcards/{id}`) exposes `exampleId` and `japaneseReading` via `quarkus/src/main/java/com/japaneselearning/flashcard/dto/FlashcardExampleResponse.java`. The manual question form can load examples for a vocabulary and shows that ID and reading. The intended example ID is that of `example_sentences`, not of a vocabulary-example join. Check the actual reading even after a vocabulary import retry because an existing example row may be reused.

Q `admin/service/QuizImportService#importBatch` invokes the CDI-intercepted `QuizAdminWriteService#create` sequentially. Each valid attempt has its own reactive transaction, with no outer batch transaction. The writer validates the domain and references, checks identity, persists the question/options/joins, and flushes before returning detail. Import recovery is outside the transaction. A known validation, missing-reference or conflict fault rolls back the row and allows subsequent rows to continue. An unexpected infrastructure failure aborts the remaining batch and can leave earlier rows committed. File syntax, size and count are checked ahead of every write.

Identity is `(sourceType, source, targetStart, targetLength)`. Source is numeric `exampleId` for EXAMPLE or the stored CUSTOM sentence reading. `admin/repository/QuizAdminRepository#hasDuplicate` queries across statuses, including legacy rows with no content key. SQL CUSTOM comparison follows the binary collation in V6. `QuizAdminWriteService#identity` also hashes the source type, length-prefixed exact source and offsets as UTF-8 SHA-256 into V7's unique `content_key` for concurrency. A different source or target span can create a different question. Changes to options, explanations, classifications, vocabulary ID or status alone do not create a new identity. Repeating a successful file produces FAILED duplicate conflicts at those rows, without update, overwrite or silent skip. A duplicate in the same file is handled the same way after the earlier row commits.

| Limit | Value and enforcement |
| --- | --- |
| `quiz.import.max-file-bytes` / `QUIZ_IMPORT_MAX_FILE_BYTES` | Default 1,048,576 bytes. Positive and at most Java int max. Exact limit allowed. Reader checks file properties and actual read size |
| `quiz.import.max-items` / `QUIZ_IMPORT_MAX_ITEMS` | Default 100. Positive. Exact limit allowed. Excess rejects the entire file |
| Transport and UI | Browser preview caps at 1 MiB even if backend raised. The base frontend and Gateway body cap is 10 MiB including multipart overhead. Other server/proxy and Jackson parser limits may apply |

## Readback, publishing and grading

1. A `pages/question-bank.ts/html` calls `QuizQuestionService#listQuestions` → `GET /api/v1/admin/kanji-quiz/questions` with optional status, source, numeric IDs and keyword filters. `pages/question-editor.ts/html` calls `getQuestion` → `GET …/questions/{id}`. Q `admin/service/QuizAdminQueryService#detail` shows source reading, fields, option IDs and flags, and the version. Admin drafts appear immediately. Use Admin `POST …/{id}/publish` with current `{version}` to make a valid draft eligible. Q `service/QuizPublicationService` revalidates and records the example fingerprint for EXAMPLE. Changed or missing source invalidates playability for new sessions until corrected and republished.
2. A quiz session for authenticated User/Admin is separate from the import. L `pages/game-setup.ts` and `services/quiz-player.service.ts` call learner config and start endpoints. Q `repository/QuizQuestionRepository#findEligibleIds` uses published questions, optional explicit/implied level and lesson filters, and example fingerprint freshness. Q `player/service/QuizGameService` and `service/QuizSessionSnapshotService` freeze the prompt, target, explanations and shuffled options with their correct flags in `quiz_session_questions` and `quiz_session_options`. Once created, session snapshots survive later edits to the bank. Ensure the session request has enough eligible questions for its requested count.
3. At `/kanji-quiz/sessions/:sessionId`, L `pages/gameplay.ts/html` fetches `GET /api/v1/kanji-quiz/sessions/{id}/next` through the player service. The next response returns snapshot IDs, ordered option texts, target offsets and sentence reading. It does not disclose the flag or explanation before submission. Angular slices the sentence with `Array.from`, highlights the target in `<mark>` and renders Japanese and options by escaped text interpolation. Prompt and options use normal HTML whitespace collapsing. Explanation elements use `whitespace-pre-wrap` for explicit line breaks. No authored rich text, media, ruby or Markdown renderer is implemented. EXAMPLE uses the kana reading field, with no automatic display of the original kanji sentence or source translations.
4. `Gameplay#submitAnswer` posts `{sessionQuestionId,selectedOptionId}` to `POST /api/v1/kanji-quiz/sessions/{id}/answers`. These are the IDs received for the current snapshot, distinct from bank question/option IDs and array positions. Q `player/service/QuizAnswerService` locks the owned session, checks active state and the current unanswered question, and looks up the submitted option within it. It saves the selection, grades by the frozen correct flag and returns `sessionQuestionId,correct,correctOptionId,explanationVi,explanationEn,score,answeredCount,remainingCount`. A valid wrong selection is recorded, increases answered count, leaves score unchanged, and reveals both the selected and correct answers with explanations where present. An unrelated ID is a validation error without a grade. Results and history render snapshot data in L `pages/quiz-results.ts/html`, `pages/quiz-history.ts/html` and `components/quiz-question-review.ts`.

## Examples

Existing fixtures include A `testing/question-import.fixture.ts#quizImportFixture` (supplementary-character offset), the request examples on the import path in OpenAPI, and `quarkus/src/test/java/com/japaneselearning/security/QuizImportMysqlTest.java#importsMixedSourcesAsOrderedDraftsAtTheConfiguredLimit`. The live Angular test in L `testing/quiz-live.integration.spec.ts` also contains an original-File upload with backend partial success.

**Minimal CUSTOM**, source-derived, locally passed the Angular preview check below. No seeded content IDs required.

```json
[
  {
    "content": {
      "sourceType": "CUSTOM",
      "sentenceReading": "ねこがいます。",
      "targetStart": 0,
      "targetLength": 2,
      "targetReading": "ねこ",
      "levelIds": [],
      "lessonIds": []
    },
    "options": [
      {"text": "犬", "correct": false},
      {"text": "猫", "correct": true},
      {"text": "鳥", "correct": false},
      {"text": "魚", "correct": false}
    ]
  }
]
```

**Representative mixed file**, source-derived, locally passed Angular preview with a placeholder fixture ID. In a disposable catalogue, replace `101` with the ID of the example whose stored reading is `やまがみえます。`. This could be the example attached to 山 in the [vocabulary sample](vocabulary-import.md#examples-and-failures). Both rows are unclassified for portability. To restrict selection, fill classification lists with actual numeric IDs before submitting.

```json
[
  {
    "content": {
      "sourceType": "CUSTOM",
      "sentenceReading": "きょうははしをわたります。",
      "targetStart": 4,
      "targetLength": 2,
      "targetReading": "はし",
      "explanationVi": "Ở đây, はし là 橋 (cây cầu).\nCụm 橋を渡る nghĩa là đi qua cầu.",
      "explanationEn": "Here, はし means 橋 (bridge). The sentence means “Today I'll cross the bridge.”",
      "levelIds": [],
      "lessonIds": []
    },
    "options": [
      {"text": "箸", "correct": false},
      {"text": "端", "correct": false},
      {"text": "橋", "correct": true},
      {"text": "柱", "correct": false}
    ]
  },
  {
    "content": {
      "sourceType": "EXAMPLE",
      "exampleId": 101,
      "targetStart": 0,
      "targetLength": 2,
      "targetReading": "やま",
      "explanationVi": "山 (やま) nghĩa là núi. Câu này có nghĩa là “Tôi nhìn thấy ngọn núi.”",
      "explanationEn": "山 (やま) means mountain. The sentence means “I can see a mountain.”",
      "levelIds": [],
      "lessonIds": []
    },
    "options": [
      {"text": "山", "correct": true},
      {"text": "川", "correct": false},
      {"text": "海", "correct": false},
      {"text": "森", "correct": false}
    ]
  }
]
```

With unused identities, the expected result is one or two `IMPORTED` drafts respectively, `failed:0`, with IDs and versions. After publication, the fixed prompt is “Choose the kanji for the highlighted reading.” The rendered readings are **ねこ**がいます。, きょうは**はし**をわたります。, and **やま**がみえます。. Their correct choices are 猫, 橋 and 山 in whatever order the session displays. Choosing 犬, 箸 or 川 respectively gives incorrect feedback and reveals the correct choice. The two mixed-file questions also show the authored Vietnamese and English explanations.

| Source-derived negative case | Expected API behavior and persistence |
| --- | --- |
| File root object, empty array, duplicate JSON property, malformed tail, excess item count | 400 `QUIZ_IMPORT_INVALID`. No writes, even if earlier records are valid |
| Null row or omitted `content`, `targetStart`, `levelIds`, or `options[].correct` | 200 FAILED `QUIZ_ITEM_INVALID`; no row writes. Locally detected by the UI where preview supports the check |
| Unknown source enum, invented `correctIndex` or `prompt`, quoted integer start | 200 FAILED `QUIZ_ITEM_JSON_INVALID`; no row writes |
| Unknown example, vocabulary, level or lesson ID | 200 FAILED `QUIZ_REFERENCE_NOT_FOUND`; field anchored at `[i].content`; no row writes |
| EXAMPLE plus non-null `sentenceReading`, CUSTOM plus non-null `exampleId`, vocabulary not linked to the example, target out of range or substring mismatch | 200 FAILED `QUIZ_QUESTION_INVALID`; no row writes |
| Three options, duplicate NFKC option text, or zero/two correct flags | Three options fail Bean Validation, the other cases fail domain validation. 200 FAILED and no row writes |
| Repeat a committed identity or repeat one within the same file, even with altered options/explanations | 200 FAILED `QUIZ_QUESTION_CONFLICT` for the duplicate. Existing row stays as it was. Unrelated valid rows can commit |

## Verification in this survey

| Directory and command | Result |
| --- | --- |
| `angular/`: `npm.cmd test -- --watch=false --include=src/app/features/admin/kanji-quiz/models/question-import.model.spec.ts --include=src/app/features/admin/kanji-quiz/pages/question-import-submit.spec.ts --include=src/app/features/admin/kanji-quiz/services/quiz-question-import.service.spec.ts --include=src/app/features/kanji-quiz/pages/gameplay.spec.ts` | 4 files, 118 tests passed. Covers preview, HTTP multipart wire shape with test backend, indexed outcomes and gameplay state/answer integration with mocked HTTP |
| `quarkus/`: cached Maven 3.9.16 `mvn.cmd -o "-Dmaven.repo.local=$env:USERPROFILE/.m2/repository" "-Dtest=QuizImportServiceTest,QuizQuestionRulesTest,QuizAdminOpenApiTest" test` | Main classes were up to date. Test compilation failed against cached `netty-resolver-4.1.137.Final.jar`, reproducing the earlier dependency issue. No Maven tests ran |
| Root: `docker info --format '{{.ServerVersion}}'` | Docker client was present but access to the daemon pipe was denied. The isolated live harness was not started |

Existing database assertions are in `QuizImportMysqlTest`, `QuizAdminMysqlTest`, `QuizGameMysqlTest` and `QuizAnswerMysqlTest` under `quarkus/src/test/java/com/japaneselearning/security/`. They cover mixed imports, identity races, rollback, publication, snapshots and real grading. The Angular `npm run test:quiz:live` workflow provisions an isolated Quarkus/MySQL stack; alternatively use the Quarkus disposable `vocabulary_import_test` workflow in [the overview](overview.md#environment-and-local-workflow). No import, database readback or live grading was executed here.

The sample check passed for both files and all three questions. It exercises the real Angular preview parser and checks the expected code-point slices and option flags, using a substitute example reading for ID 101. Earlier invocations needed the Angular JIT compiler import and ASCII Unicode escapes to preserve expected literals through the PowerShell stdin pipe. From the root, pipe the following JavaScript into `node -`:

```javascript
const fs = require('node:fs');
require('./angular/node_modules/@angular/compiler/fesm2022/compiler.mjs');
const ts = require('./angular/node_modules/typescript');
require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText, filename);
};
const { parseQuizImport } = require('./angular/src/app/features/admin/kanji-quiz/models/question-import.model.ts');
const text = new TextDecoder('utf-8', { fatal: true }).decode(
  fs.readFileSync('docs/project-survey/question-import.md')
);
const files = [...text.matchAll(/\x60\x60\x60json\r?\n([\s\S]*?)\r?\n\x60\x60\x60/g)];
const expected = [['\u732b'], ['\u6a4b', '\u5c71']];
if (files.length !== expected.length) throw Error('Sample count');
for (const [index, [, json]] of files.entries()) {
  const preview = parseQuizImport(json);
  const records = JSON.parse(json);
  if (preview.status !== 'ready' || preview.questions.length !== expected[index].length ||
      preview.questions.some(row => row.errors.length)) throw Error(JSON.stringify(preview));
  if (records.some((row, i) => {
    const content = row.content;
    const reading = content.sentenceReading ?? '\u3084\u307e\u304c\u307f\u3048\u307e\u3059\u3002';
    const slice = Array.from(reading).slice(content.targetStart, content.targetStart + content.targetLength).join('');
    return slice !== content.targetReading ||
      row.options.filter(option => option.correct).map(option => option.text).join('|') !== expected[index][i];
  })) throw Error('Target or answer key mismatch');
}
process.stdout.write('2 files, 3 questions: UTF-8, preview, spans and answer flags passed\n');
```
