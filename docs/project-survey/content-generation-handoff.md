# Content generation handoff

This is a proposed layout and verification plan. The survey adds documentation only. Use [the overview](overview.md), [vocabulary import contract](vocabulary-import.md), [lesson content import contract](lesson-content-import.md) and [question import contract](question-import.md) as entry points.

## Proposed layout

Use a dedicated root `content-generation/` directory because the workflow spans Angular and Quarkus submodules. Keep contract evidence and survey history in `docs/project-survey/`, near the root environment and JWKS documentation. Keep feature tests in their owning submodules. If the generation materials stay entirely documentary, `docs/content-generation/` would also fit.

```text
content-generation/
  README.md
  prompts/
    codex-entry.md
    vocabulary.md
    grammar.md
    questions.md
  schemas/
    vocabulary-import.schema.json
    lesson-content-import-v1.schema.json
    question-import.schema.json
  examples/
    vocabulary-minimal.json
    vocabulary-bilingual.json
    grammar-minimal.json
    grammar-table-and-example.json
    questions-custom-minimal.json
    questions-mixed-sources.json
    invalid/
  checks/
    README.md
    validate-files.*
```

The Codex entry prompt should name the repository root, survey and implementation authorities, request import kind and target data, and specify UTF-8 JSON output kept separate from operating credentials. Include target level, lesson key, vocabulary language preferences, whether the grammar target is existing or new, and expected write mode. Have it surface unresolved target-state questions before producing a file described as import-ready. The vocabulary prompt should cover the canonical identity policy chosen by the maintainer, the two example translation fields, existing assignment set requirements, and shared kanji metadata effects. The grammar prompt should cover lesson metadata/order, write preconditions, structured v1 blocks, bilingual example text, and preview expectations including table cells and marks.

The proposed question prompt should ask for the intended source and sentence context, target kana span, correct kanji, three plausible distinct distractors, optional Vietnamese and English explanations, and desired quiz classifications. For EXAMPLE supply the actual saved reading and numeric example ID. Omit its `sentenceReading` in the generated file. Require exact code-point slicing, four options, a single boolean correct flag, and no answer index. The canonical examples should include an unclassified CUSTOM, a mixed file with a seeded EXAMPLE, and invalid span/duplicate/missing-reference fixtures. Treat DRAFT creation and intentional publication as separate actions.

Schemas should document a conservative generation subset and link to parser and validator symbols. Vocabulary and question imports have no on-wire schema version, so version local references independently if needed. Include examples for create, vocabulary example append, grammar replacement with an ETag placeholder, and invalid cases. Use placeholders only in explicitly templated examples. Keep runnable fixtures free of unresolved placeholders and supply explicit disposable seed assumptions.

## Import dependencies

| Needed content or reference | Required order and identifier |
| --- | --- |
| A new lesson for vocabulary assignment | Create metadata first via grammar import or metadata CRUD/import. Vocabulary resolves the exact JLPT code plus positive `lessonNumber`. Vocabulary assignment `displayOrder` orders the cards within the lesson |
| A lesson or level classification for a question | Catalogue rows must exist before the quiz upload. Resolve numeric `lessonIds` / `levelIds` from the target environment. Grammar metadata import may provide those lesson rows. A rendered grammar document is optional |
| An EXAMPLE question dependent on a new vocabulary example | Import or create the vocabulary-owned example first. Read back `exampleId` and `japaneseReading`. If also tagging a `vocabularyId`, verify it owns a link to that example. Use the stored reading to generate the target span |
| Standalone CUSTOM, or references already available | No cross-import order is required. Use empty required classification lists for unclassified questions |

Where all three depend on new data, a workable sequence is lesson metadata/content → vocabulary and examples → questions. The import routes share catalogue entities, but their file identifiers are different. In particular the grammar import `displayOrder` orders lessons in a level and is not an identifier for question classification.

## Proposed pre-import checks

| Stage | Checks and potential reuse |
| --- | --- |
| UTF-8 and JSON | Save UTF-8 without BOM and preserve Japanese and Vietnamese characters. Decode strictly, verify the decoded content and byte length, reject duplicate properties before building a JSON object for grammar, and test write/read round trips. Use `Set-Content -Encoding utf8NoBOM` with PowerShell 7 or a writer that explicitly requests UTF-8 without BOM. Avoid legacy Windows PowerShell default output encoding. File length must fit application, transport and UI bounds |
| Vocabulary offline | Apply DTO and `VocabularyImportValidator` constraints, plus migration-derived column bounds and relation uniqueness where determinable. Check distinct word strings and proposed canonical values, at least one primary reading, exact level/language casing, positive lesson order, valid pitch reference, and exact example key duplicates. Reuse `VocabularyImportValidatorTest`, `VocabularyImportOrchestrationTest`, and `VocabularyMysqlImportTest` fixtures. A schema alone cannot compare values across arrays or reproduce MySQL collation |
| Vocabulary target state | Read the catalogue and actual vocabulary assignments, check POS/level master data and lesson keys, compare existing canonical identity under target collation, and confirm any shared-kanji writes are intended. Determine whether an entry will create or append examples. Re-import cannot change an existing vocabulary's assignment sets or replace lexical fields |
| Grammar offline | Reuse `LessonContentImportReaderTest`, the documented grammar JSON fixture, and Angular `parseGrammarImport` tests. Count nested content, measure serialized document bytes, check document block IDs/table shape/marks, and reject plain-text violations. Use Java as authority for accepted file shapes and browser validation to catch UI-specific checks |
| Grammar target state | Resolve level and unique number/order against the selected catalogue. For update mode read current content version and quoted ETag, or establish that content is absent. Check revisions immediately before submit to reduce stale writes. Preflight can reject an occupied order even if existing records would otherwise be skipped |
| Question offline | Reuse Angular `parseQuizImport` and `validateQuestion` / `validateAnswerOptions`, plus Quarkus `QuizQuestionRulesTest` and `QuizImportServiceTest`. Reject duplicate JSON keys, unknown fields, invalid scalar types, duplicate option strings under NFKC and IDs repeated within a classification list. Count Unicode code points, verify exact target slice and a single correct flag. Check item count separately from the browser preview |
| Question target state | Resolve identifiers and reading as above. Compare identities using source kind, saved example ID or exact CUSTOM reading, and target span. Treat existing identities across statuses as conflicts. Check active limits in both browser and server. Confirm a draft can be published and that the intended learner filters yield enough eligible questions |
| Editorial quality | Confirm Japanese spelling, kana readings, en/vi glosses, intended target substring, example register, and faithful Vietnamese diacritics. Review display order, sensible length for table cells, and heading hierarchy. These checks exceed the structural validators |
| Readable output | In a local harness, feed the parsed grammar document into the shared Angular grammar renderer or the single-lesson editor preview. Check headings, marks, line breaks, headerless and headed tables, horizontal scrolling and focus, and ja/vi/en lines. The bulk import file preview checks structure without visual rendering. For full verification, write a disposable local fixture lesson and load the actual learner URL. Check vocabulary similarly via flashcard detail |
| Disposable integration | Use the repository's isolated local MySQL fixture workflow to verify auth/routing, atomic vocabulary rollback, row-level grammar rollback, retries, and JSON readback. Keep actual imports an explicit action scoped to the chosen disposable environment |
| Quiz preview and grading | Use Question Import preview for indexed structure and flags. Use Question Bank detail to inspect actual saved reading/classifications. In a disposable stack, publish and start a fresh session. Assert snapshot text and highlight, correct flag surviving option shuffle, no answer disclosure before submission, and right/wrong feedback. Reuse `QuizImportMysqlTest`, `QuizGameMysqlTest`, `QuizAnswerMysqlTest` and Angular `quiz-live.integration.spec.ts` |

## Drift detection

Tie any proposed schema and examples to pinned revisions and source symbols. Compare changes in `VocabularyResource`, `LessonResource`, importer DTOs, parsers, validators, transactional writers, OpenAPI, relevant migrations, Angular form validators/response guards, and shared grammar templates. Run canonical positive and negative fixtures through the current Java contracts and Angular tests when any of those surfaces changes. Include duplicate-key, stale-ETag, order collision, mixed-invalid, unexpected-field and table rendering cases. Use the renderer's DOM assertions for semantics and a local browser for responsive layout. Capture exact commands, revisions and fixture assumptions. A successful JSON schema run alone is insufficient for target-state and renderer drift.

For questions also track `AdminKanjiQuizResource`, `QuizImportFileReader`, `QuizAdminWriteService`, `QuestionTarget`, `QuizSessionSnapshotService`, `QuizAnswerService` and Angular preview/gameplay models. Check identity races, EXAMPLE freshness, one correct flag across shuffled options and indexed partial failure under reruns.

## Open questions

- Which local/disposable catalogue and seed data will the generator target? Actual available level/lesson/order keys, canonical collisions, and existing grammar ETags affect output.
- Which spelling policy should the generator use for `normalizedWord` across variants and homographs? The importer accepts the supplied string and MySQL equality determines existing identity. Confirm target collation and operating SQL mode before relying on edge-case equivalence or length behavior.
- What existing vocabulary changes are expected from generated updates? The file route can append examples to matching assignments. Other edits require the dedicated admin APIs.
- Should generated grammar default to create-or-skip, or prepare intentional replacements by capturing fresh revisions? Which limits are active in the intended environment and browser entry point?
- Which question bank identities and example readings are already present, which numeric classifications should the new questions receive, and who will publish them? These determine whether generated rows can create and whether learners can select them.
- The current JVM compile blocked the focused backend checks. Confirm vocabulary mapper edge behavior, transport binding errors including invalid grammar mode, and deployment-specific upload ceilings with the application when disposable verification becomes available. The source-derived examples still need API/DB round-trip and a local visual check of the rich grammar example.
