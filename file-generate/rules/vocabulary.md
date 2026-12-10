# Vocabulary and examples

Generate a nonempty JSON array for `POST /api/vocabularies/import` (multipart part `file`). Author entries for the current lesson. Use earlier vocabulary in examples where it fits the situation.

## Spelling, meanings, and examples

- Interpret romaji as a source hint. Honor explicit script notes such as `su-pa- (katakana)` → `スーパー`. Ask if a reading, spelling, or meaning disagrees with the source. Prefer the common spelling in context, including ordinary kanji. The import DTO has no dedicated romaji field. Use kana for reading fields and retain katakana where customary.
- Supply accurate English meanings with language `en`. Include Vietnamese meanings only if the user confirms they are needed. Vocabulary examples always need both English and Vietnamese translations. Ask about this language requirement before generating.
- Aim for 10 distinct, natural examples per entry. If only 3–9 meet the standard, explain the limitation and ask for approval before finalizing. The minimum is 3. If fewer than 3 are viable, resolve the sense, scope, or context with the user. Never pad with artificial variants.
- Each example contains the target vocabulary in the intended sense, including an appropriate inflection where useful. Put the exact visible target form in `targetText`. Use up to four consecutive sentences when context is needed. Keep the Japanese sentence, kana reading, and translations aligned in meaning, tense, politeness, and referents.
- Spread current and previously taught grammar, vocabulary, and situations across entries. Prefer natural exchanges and omit predictable repeated material when the local context makes it clear. Retain the target form explicitly. Avoid recycling one template with word substitutions.

## Resolve part-of-speech codes before generation

1. Trace the checked-out importer. Under `quarkus/src/main/java/com/japaneselearning/vocabulary/`, `importer/dto/VocabularyImportItem.java` declares `List<String> partsOfSpeech`. For example, `"partsOfSpeech": ["PRONOUN"]` uses the accepted JSON shape. `importer/VocabularyImportValidator#validatePartsOfSpeech` requires a nonempty list of nonblank strings. For new vocabulary, `importer/VocabularyPartOfSpeechImporter#importPartsOfSpeech` calls `repository/PartOfSpeechRepository#findByCode`, which queries the supplied code directly. It inserts the resolved numeric ID through `repository/VocabularyPartOfSpeechRepository#insert` into `vocabulary_parts_of_speech`. This lookup is dynamic and the importer has no enum or fixed allowlist. A missing code on create gives a `VALIDATION_ERROR` for `partsOfSpeech` and rolls back the import batch. Existing vocabulary retains its saved part-of-speech assignments and the example-append path does not perform this lookup.
2. Read the current SQL under `quarkus/src/main/resources/db/migration/` for creation, seed and later changes to `parts_of_speech`. At the surveyed revision, `V1__create_vocabulary_schema.sql` defines a unique `VARCHAR(50)` code and the vocabulary join, and `V2__insert_master_data.sql` seeds `NOUN`, `VERB`, `I_ADJECTIVE`, `NA_ADJECTIVE`, `ADVERB`, `PRONOUN`, `PARTICLE`, `AUXILIARY_VERB`, `CONJUNCTION`, `INTERJECTION`, and `COUNTER`. Recheck later migrations each run. Vocabulary samples demonstrate the file shape. The checked-in SQL describes migration state, while the target snapshot or lookup establishes which rows are deployed.
3. Use the exact stored codes for the confirmed target, including case. Verify them against a current master-data export for that target or an authorized read-only lookup such as `SELECT code, name_en, name_vi FROM parts_of_speech ORDER BY code`. A confirmed disposable fixture with known applied seeds also establishes its own data. For a newly introduced code, check that the target has the row before use. Pending migration files alone do not establish availability.
4. Classify each word by its intended Japanese sense and usage in the lesson. Include multiple distinct codes only when the taught senses warrant them and the target supports them. If the category is ambiguous, the code is missing, or deployment is unverified, ask before finalizing JSON. Include the word, intended sense or example, proposed category and code if known, and what needs confirmation. Keep this in the bundled clarification message.

### Fixed conversational expressions

Use `EXPRESSION` when teaching a greeting, routine reply, or other fixed conversational phrase as a complete utterance. `V13__add_expression_part_of_speech.sql` seeds the code. Emit `"partsOfSpeech": ["EXPRESSION"]` only after confirming that the target database has the row.

| Source romaji | Japanese | Usage classified as `EXPRESSION` |
| --- | --- | --- |
| `tadaima` | `ただいま` | Said when returning home |
| `itadakimasu` | `いただきます` | Said before eating |
| `okaerinasai` | `おかえりなさい` | Said to welcome someone home |
| `gochisousama deshita` | `ごちそうさまでした` | Said after a meal |
| `ittekimasu` | `いってきます` | Said when leaving and expecting to return |

For `ただいま` meaning “right now,” use the verified adverb code `ADVERB`. For `いただく` taught as a standalone verb, use the verified verb code `VERB`. Keep `これ`, `それ`, and `どちら` under `PRONOUN` when taught as pronouns. For fixed utterances, write short examples that make the setting clear and show when someone would actually say the phrase. A natural exchange such as `ただいま。おかえりなさい。` can show both speakers' roles.

## File checks

| Field | Generation and validation |
| --- | --- |
| `word`, `normalizedWord` | Nonblank strings, each within the 100-character storage limit. Use the confirmed canonical policy. The importer uses the supplied key directly and does not perform normalization. Check duplicate exact words, candidate canonical collisions and target database equality |
| `levels` | Nonempty distinct list of exact JLPT codes such as `["N5"]` |
| `lessons` | Nonempty list of `{level,lessonNumber,displayOrder}`. Level must be in `levels`. Use existing catalogue level/lesson pairs and positive integers for lesson number and **card** order. Keep pairs distinct within each entry |
| `readings` | Nonempty `{reading,isPrimary,displayOrder}` list. Nonblank reading ≤100 characters, distinct per entry. Use explicit booleans, at least one primary and intentional integer order |
| `meanings` | Nonempty `{language,meaning,isPrimary,displayOrder}` list. `language` is `en` or `vi`; meaning nonblank ≤500 characters. Use explicit boolean and integer order |
| `partsOfSpeech` | Nonempty distinct array of nonblank string codes (≤50 characters each) verified against the target master data and appropriate to the intended sense |
| `examples` | `{japaneseText,japaneseReading,meaningVi,meaningEn,targetText,displayOrder}`. All five strings nonblank. First four ≤1000 characters, target ≤200. Use an integer order. Deduplicate the exact triple `(japaneseText,japaneseReading,targetText)` per entry, including matches against known saved examples |
| `kanji` | Optional. Populate when relevant and verified. Each record supports `character` (nonblank ≤10), nullable integer `strokeCount`, nullable `meaningEn` / `meaningVi` (≤500 each), and required nonempty `readings` of `{reading,readingType,displayOrder}`. Use verified nonblank reading ≤100 and type ≤20, and intentional integer order. Check shared-kanji effects before supplying metadata |
| `pitchAccents` | Optional. Use verified `{reading,accentPattern}` only. The reading must resolve in the entry's readings, the pattern is a nonnegative integer, and reading/pattern pairs must be distinct |

Use exact supported keys. Omit optional material that cannot be verified. Shared kanji rows can be changed on a new vocabulary create, including by blanking nullable metadata, so confirm the intended values or leave the optional kanji section out. Keep within the configured batch limit (default 500) and the applicable upload limit. Each vocabulary association needs a lesson by import time. Never attempt to create it inside this file.

An existing canonical identity must have exactly the requested level and lesson sets. The importer appends distinct examples and preserves the other lexical and assignment fields. Verify that this matches the intended operation. The whole file is atomic if a record fails. Confirm lesson association changes through a separately authorized admin editing workflow.

For authority, read `quarkus/src/main/java/com/japaneselearning/vocabulary/importer/` (`dto/VocabularyImportItem.java`, `VocabularyImportValidator.java`, `VocabularyImporter.java` and the relation importers), and migrations V1–V5 under `quarkus/src/main/resources/db/migration/`. Existing checks include `VocabularyImportValidatorTest`, `VocabularyImportOrchestrationTest` and `VocabularyMysqlImportTest` under `quarkus/src/test/java/com/japaneselearning/`. The backend validator checks structure; also apply the column lengths, catalogue checks and editorial rules above.
