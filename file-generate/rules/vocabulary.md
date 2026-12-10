# Vocabulary and examples

Generate a nonempty JSON array for `POST /api/vocabularies/import` (multipart part `file`). Author entries for the current lesson. Use earlier vocabulary in examples where it fits the situation.

## Spelling, meanings, and examples

- Interpret romaji as a source hint. Honor explicit script notes such as `su-pa- (katakana)` → `スーパー`. Ask if a reading, spelling, or meaning disagrees with the source. Prefer the common spelling in context, including ordinary kanji. The import DTO has no dedicated romaji field. Use kana for reading fields and retain katakana where customary.
- Supply accurate English meanings with language `en`. Include Vietnamese meanings only if the user confirms they are needed. Vocabulary examples always need both English and Vietnamese translations. Ask about this language requirement before generating. Use a seeded or verified part-of-speech code suited to the intended sense.
- Aim for 10 distinct, natural examples per entry. If only 3–9 meet the standard, explain the limitation and ask for approval before finalizing. The minimum is 3. If fewer than 3 are viable, resolve the sense, scope, or context with the user. Never pad with artificial variants.
- Each example contains the target vocabulary in the intended sense, including an appropriate inflection where useful. Put the exact visible target form in `targetText`. Use up to four consecutive sentences when context is needed. Keep the Japanese sentence, kana reading, and translations aligned in meaning, tense, politeness, and referents.
- Spread current and previously taught grammar, vocabulary, and situations across entries. Prefer natural exchanges and omit predictable repeated material when the local context makes it clear. Retain the target form explicitly. Avoid recycling one template with word substitutions.

## File checks

| Field | Generation and validation |
| --- | --- |
| `word`, `normalizedWord` | Nonblank strings, each within the 100-character storage limit. Use the confirmed canonical policy. The importer uses the supplied key directly and does not perform normalization. Check duplicate exact words, candidate canonical collisions and target database equality |
| `levels` | Nonempty distinct list of exact JLPT codes such as `["N5"]` |
| `lessons` | Nonempty list of `{level,lessonNumber,displayOrder}`. Level must be in `levels`. Use existing catalogue level/lesson pairs and positive integers for lesson number and **card** order. Keep pairs distinct within each entry |
| `readings` | Nonempty `{reading,isPrimary,displayOrder}` list. Nonblank reading ≤100 characters, distinct per entry. Use explicit booleans, at least one primary and intentional integer order |
| `meanings` | Nonempty `{language,meaning,isPrimary,displayOrder}` list. `language` is `en` or `vi`; meaning nonblank ≤500 characters. Use explicit boolean and integer order |
| `partsOfSpeech` | Nonempty distinct array of verified codes. Seeds include `NOUN`, `VERB`, `I_ADJECTIVE`, `NA_ADJECTIVE`, `ADVERB`, `PRONOUN`, `PARTICLE`, `AUXILIARY_VERB`, `CONJUNCTION`, `INTERJECTION`, `COUNTER` |
| `examples` | `{japaneseText,japaneseReading,meaningVi,meaningEn,targetText,displayOrder}`. All five strings nonblank. First four ≤1000 characters, target ≤200. Use an integer order. Deduplicate the exact triple `(japaneseText,japaneseReading,targetText)` per entry, including matches against known saved examples |
| `kanji` | Optional. Populate when relevant and verified. Each record supports `character` (nonblank ≤10), nullable integer `strokeCount`, nullable `meaningEn` / `meaningVi` (≤500 each), and required nonempty `readings` of `{reading,readingType,displayOrder}`. Use verified nonblank reading ≤100 and type ≤20, and intentional integer order. Check shared-kanji effects before supplying metadata |
| `pitchAccents` | Optional. Use verified `{reading,accentPattern}` only. The reading must resolve in the entry's readings, the pattern is a nonnegative integer, and reading/pattern pairs must be distinct |

Use exact supported keys. Omit optional material that cannot be verified. Shared kanji rows can be changed on a new vocabulary create, including by blanking nullable metadata, so confirm the intended values or leave the optional kanji section out. Keep within the configured batch limit (default 500) and the applicable upload limit. Each vocabulary association needs a lesson by import time. Never attempt to create it inside this file.

An existing canonical identity must have exactly the requested level and lesson sets. The importer appends distinct examples and preserves the other lexical and assignment fields. Verify that this matches the intended operation. The whole file is atomic if a record fails. Confirm lesson association changes through a separately authorized admin editing workflow.

For authority, read `quarkus/src/main/java/com/japaneselearning/vocabulary/importer/` (`dto/VocabularyImportItem.java`, `VocabularyImportValidator.java`, `VocabularyImporter.java` and the relation importers), and migrations V1–V5 under `quarkus/src/main/resources/db/migration/`. Existing checks include `VocabularyImportValidatorTest`, `VocabularyImportOrchestrationTest` and `VocabularyMysqlImportTest` under `quarkus/src/test/java/com/japaneselearning/`. The backend validator checks structure; also apply the column lengths, catalogue checks and editorial rules above.
