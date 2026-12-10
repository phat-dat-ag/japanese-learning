# Vocabulary JSON import

This contract is source-derived at the revisions in [the overview](overview.md). Paths below use these repository-relative bases:

- Q = `quarkus/src/main/java/com/japaneselearning/vocabulary/`
- A = `angular/src/app/features/`
- M = `quarkus/src/main/resources/db/migration/`

## HTTP and wiring

| Caller | Effective request | Binding and result |
| --- | --- | --- |
| Browser `/admin/vocabulary/import`, A `admin/admin.routes.ts` → `admin/imports/file-import.ts` → `file-import.service.ts#importVocabulary` | `POST /api/vocabularies/import`, multipart part **file**, Bearer access token with role `Admin` | Q `resource/VocabularyResource.java#importVocabularies` binds required `FileUpload` and forwards the temporary file path |
| Direct API caller | `POST /api/vocabularies`, `Content-Type: application/json`, same role | `VocabularyResource#createVocabularies` binds the array directly, then calls the same write pipeline |
| Admin editing | `/api/v1/admin/vocabularies/{vocabularyId}` and child routes | Dedicated operations change existing core data, assignments and children. See A `admin/vocabulary/services/vocabulary.service.ts` and Q `admin/resource/`. The surveyed browser upload uses multipart. No Angular caller of the direct JSON batch route was found |

There are no path IDs, query parameters, or application-required headers beyond authorization and the request media type. The Gateway preserves the URL. Browser FormData sets the boundary. The vocabulary upload form checks file presence and nonzero size, offers a JSON picker, and submits the original file. It does not inspect vocabulary records on selection. The page displays total, created and updated, or normalized API failure feedback. The metadata lesson upload on the same shared component and the kanji quiz importer use separate endpoints and schemas.

Both vocabulary routes return HTTP 200 with the Quarkus success envelope `{success:true,data:{total,created,updated},meta:…}`. Existing entries processed count as updated even when no new example is inserted. Missing/invalid credentials or role produce 401/403. Missing required file, malformed upload JSON, invalid records, unknown lesson, mismatched assignments and batch overflow produce 400 through binding/validation or `BusinessExceptionMapper`. A recognized concurrent canonical-word unique constraint maps to 409 `VOCABULARY_ALREADY_EXISTS`. Other persistence/lookup errors may fall through to 500. Proxies can return 413 before Quarkus. Unsupported request media type can return 415. Errors from Quarkus are adapted by Angular `core/api/api-client.service.ts`.

## File contract

Root is a nonempty JSON array of objects. Use UTF-8 and the exact camel-case field names below. No schema version, discriminator, aliases, numeric entity IDs, tags, or sense-group objects are implemented. Q `importer/VocabularyFileReader.java#read(Path)` uses the injected Quarkus Jackson mapper with a list type and no explicit charset override or strict per-file settings. Quarkus default unknown-property handling is permissive and this repository configures serialization null omission, not strict vocabulary deserialization. Do not rely on ignored keys, Jackson coercion, duplicate properties or alternate Unicode encodings. A separate `read(String)` classpath helper is present. HTTP uses the uploaded-path overload.

Q `importer/dto/` defines the Java field types. `VocabularyImportValidator#validateItem` and its named subvalidators enforce the requirements below. Unspecified reference fields bind as null. Unspecified primitive int/boolean fields default to zero/false. Generate explicit typed values rather than relying on primitive null coercion. Column lengths below are storage constraints from M `V1__create_vocabulary_schema.sql`; the import validator does not apply these string maxima itself.

| Field | Type and constraints | Validator and destination |
| --- | --- | --- |
| `word`, `normalizedWord` | Both nonblank strings, each max 100 at storage | `validateItem`; `VocabularyCoreImporter` writes `vocabulary.word/normalized_word` on create |
| `levels[]` | Required nonempty string array, exact `N1`–`N5`; use distinct codes | `validateLevels`; `VocabularyLevelImporter` resolves master IDs and creates level joins, with one-based array order |
| `lessons[]` | Required nonempty array; `level` exact code contained in `levels`; `lessonNumber` and `displayOrder` positive ints; distinct level/number per word | `validateLessons`; `VocabularyLessonImporter` resolves existing lesson by level and number and writes assignment order to `lesson_vocabulary` (not lesson catalogue order) |
| `readings[]` | Required nonempty; `reading` nonblank string ≤100; `isPrimary` boolean, at least one true per word; `displayOrder` int | `validateReadings`; `VocabularyReadingImporter` creates reading rows, unique per word and reading in DB |
| `meanings[]` | Required nonempty; `language` exact `vi` or `en`; `meaning` nonblank string ≤500; `isPrimary` boolean; `displayOrder` int | `validateMeanings`; `VocabularyMeaningImporter` maps `language` to `languageCode`. Multiple meaning rows and multiple primary flags are accepted structurally |
| `partsOfSpeech[]` | Required nonempty array of nonblank master codes (column ≤50) | `validatePartsOfSpeech`; `VocabularyPartOfSpeechImporter` resolves codes and inserts joins on create. M `V2__insert_master_data.sql` seeds `NOUN`, `VERB`, `I_ADJECTIVE`, `NA_ADJECTIVE`, `ADVERB`, `PRONOUN`, `PARTICLE`, `AUXILIARY_VERB`, `CONJUNCTION`, `INTERJECTION`, `COUNTER` |
| `kanji[]` | Optional/null/empty; each has nonblank `character` ≤10, nullable integer `strokeCount`, nullable strings `meaningVi`/`meaningEn` ≤500, and nonempty `readings` | `validateKanji`; `VocabularyKanjiImporter` resolves or creates shared `kanji` by character and writes a vocabulary join ordered from zero |
| `kanji[].readings[]` | Nonblank `reading` ≤100 and `readingType` ≤20, integer `displayOrder`. `ON` is exercised in MySQL fixture; import validation checks nonblank type | `validateKanji`; upsert by kanji ID + reading + type, updating order on match |
| `pitchAccents[]` | Optional/null/empty; `reading` nonblank string referencing a word reading, `accentPattern` nonnegative int. No mora-count validation here | `validatePitchAccents`; `VocabularyPitchAccentImporter` resolves stored reading and creates accent row, unique by reading ID and pattern |
| `examples[]` | Required nonempty. Nonblank `japaneseText`, `japaneseReading`, `meaningVi`, `meaningEn` strings ≤1000 each; nonblank `targetText` ≤200; `displayOrder` int | `validateExamples`; `VocabularyExampleImporter` creates `example_sentences` and `vocabulary_examples` link. Target presence in sentence and reading accuracy are editorial checks |

The validator rejects null nested elements and duplicate exact Java `word` strings even when their canonical words differ. There is no importer trimming, case fold, NFC/NFKC conversion, or hiragana/katakana conversion. Blank checks use Java `String.isBlank`. Supplied `normalizedWord` is the canonical lookup key as supplied, using Q `repository/VocabularyRepository#findByNormalizedWord` and database string comparison. M V3 adds a unique key on that column. V1 leaves vocabulary table collation to the database, so case, kana equivalence and padding behavior must be checked against target MySQL rather than predicted from Java equality. IDs, timestamps, join ordering noted above, and derived flashcard pitch display are calculated. Readings, canonical spelling, meanings and translations come from the file.

## Write semantics

Q `service/VocabularyService#importVocabulary` starts a single reactive transaction for the batch. `VocabularyImporter` parses the file off the Vert.x event loop, enforces `vocabulary.import.max-batch-size` (`VOCABULARY_IMPORT_MAX_BATCH_SIZE`, default 500), validates structure, checks lesson references, prevalidates existing assignments, then processes items in order. No importer-specific byte limit is implemented for vocabulary. The Angular container and Gateway each configure a 10 MiB request limit including multipart overhead, and Quarkus HTTP/form limits can apply earlier than application validation.

1. New canonical identity creates core and joins. `VocabularyRelationImporter#importRelations` writes levels, lessons, readings, meanings, parts of speech, kanji, pitch accents, then examples. Reused kanji metadata is overwritten, including nullable metadata, and imported readings can change shared reading order. This can affect other vocabulary using the same kanji.
2. Existing canonical identity must have the exact requested **sets** of level codes and lesson keys. Assignment order plays no part in equality. Core, readings, meanings, POS, kanji, pitch and assignments stay as stored. Structural validation still applies to the submitted record. Example additions alone are processed. The importer re-reads canonical identity on each iteration, so distinct words sharing a normalized identity can enter this branch in the same file.
3. Example identity is per vocabulary and exact Java string equality of `(japaneseText, japaneseReading, targetText)`. First matching input wins, and existing translations/order are preserved. Changes to the key append another example. Identical retries report updated without rewriting matching examples. No batch deduplication is performed for other relations beyond explicit structural checks and DB constraints; repeated level/POS/kanji links, readings or accent pairs can abort a create.
4. A failed record aborts the transaction, including previous creates/example additions and shared kanji edits. There is no partial success report.

## Read-side consumers

`quarkus/src/main/java/com/japaneselearning/flashcard/resource/FlashcardResource.java` exposes list and detail under `GET /api/v1/flashcards`. The `flashcard/service` assembles list/detail from `flashcard/repository/FlashcardRepository.java`; level and lesson joins order cards by their assignment order then ID. A `flashcard/services/flashcard.service.ts# getFlashcardPage` (symbol `getFlashcardPage`) supplies list query filters, and `getFlashcard` fetches detail. Learning sessions also load vocabulary IDs from these assignments and use the detail component. A `flashcard/components/flashcard/flashcard.ts` and `flashcard.html` render word, canonical spelling, readings/pitch morae, example Japanese, kana and Vietnamese example text, plus labeled meaning rows. The main card does not show every field in the detail API (for example English example gloss, target text, shared kanji metadata or assignment editing). Admin `vocabulary-list.ts/html` and `vocabulary-detail.ts/html` reuse these reads through `VocabularyService` and expose editing data. Catalogue filtering is by assignment and other list query options rather than a free-form search over arbitrary imported meanings.

## Examples and failures

Existing fixture: `quarkus/src/test/java/com/japaneselearning/security/VocabularyMysqlImportTest.java` builds a JSON array in its helper near line 197 and exercises local MySQL behavior. Unit input builders also exist in `VocabularyImportValidatorTest` and `VocabularyImportOrchestrationTest` in the corresponding test package. The following files are **derived from source**, assuming existing N5 lesson 1, seeded POS and unused canonical keys for the create result.

Minimal record with optional relations omitted:

```json
[
  {
    "word": "猫", "normalizedWord": "猫",
    "levels": ["N5"],
    "lessons": [{"level":"N5","lessonNumber":1,"displayOrder":1}],
    "readings": [{"reading":"ねこ","isPrimary":true}],
    "meanings": [{"language":"vi","meaning":"con mèo"}],
    "partsOfSpeech": ["NOUN"],
    "examples": [{"japaneseText":"猫がいます。","japaneseReading":"ねこがいます。","meaningVi":"Có một con mèo.","meaningEn":"There is a cat.","targetText":"猫"}]
  }
]
```

Representative record with bilingual meanings, a shared kanji and explicit order:

```json
[
  {
    "word":"山","normalizedWord":"山","levels":["N5"],
    "lessons":[{"level":"N5","lessonNumber":1,"displayOrder":2}],
    "readings":[{"reading":"やま","isPrimary":true,"displayOrder":1}],
    "meanings":[
      {"language":"vi","meaning":"núi","isPrimary":true,"displayOrder":1},
      {"language":"en","meaning":"mountain","isPrimary":true,"displayOrder":2}
    ],
    "partsOfSpeech":["NOUN"],
    "kanji":[{"character":"山","strokeCount":3,"meaningVi":"núi","meaningEn":"mountain","readings":[{"reading":"サン","readingType":"ON","displayOrder":1},{"reading":"やま","readingType":"KUN","displayOrder":2}]}],
    "pitchAccents":[{"reading":"やま","accentPattern":2}],
    "examples":[{"japaneseText":"山が見えます。","japaneseReading":"やまがみえます。","meaningVi":"Tôi nhìn thấy ngọn núi.","meaningEn":"I can see a mountain.","targetText":"山","displayOrder":1}]
  }
]
```

```powershell
curl.exe -H "Authorization: Bearer <ADMIN_ACCESS_TOKEN>" -F "file=@vocabulary.json;type=application/json" http://localhost:8080/api/vocabularies/import
curl.exe -H "Authorization: Bearer <ADMIN_ACCESS_TOKEN>" -H "Content-Type: application/json" --data-binary "@vocabulary.json" http://localhost:8080/api/vocabularies
```

Use either request for one import. The first successful create for either sample returns `{total:1,created:1,updated:0}` inside `data`, makes the word visible in N5 lesson 1, and persists the supplied children. A serial repeat yields `{total:1,created:0,updated:1}` with one example still attached.

| Source-derived mutation | Expected result |
| --- | --- |
| Wrap array in an object, empty array, null item, remove normalized word or remove sole primary reading flag | 400, no writes |
| Set language to `ja`, use lowercase `n5`, or specify a lesson level absent from `levels` | 400, no writes |
| Duplicate exact `word`, reference missing N5 lesson, or change an existing entry's lesson set | 400, no writes |
| Repeat an example with the same key and change its English translation | Success, existing or first translation preserved |
| Reference an unknown reading from a pitch accent on a new word | Create fails during relation writes and rolls back. The importer raises `IllegalArgumentException`; see `common/exception/handler/GlobalExceptionMapper.java` for generic unexpected failures |

Both samples passed the survey's Node UTF-8/JSON check. Backend acceptance and persistence are source-derived. The checked-in OpenAPI sections for both endpoints describe the common response and updated count. The list query fields are `level`, `lesson`, `page`, `size` and `includeLearning`, as bound in `FlashcardResource#getFlashcards`. See [verification commands](overview.md#verification). Confirm target DB collation and assignment inventory for real files.
