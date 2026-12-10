# Kanji Context Quiz questions

Generate a nonempty UTF-8 JSON array for `POST /api/v1/admin/kanji-quiz/questions/import` (multipart part `file`). Each object contains exactly `content` and `options`. The learner sees a sentence reading with a highlighted kana span and chooses its kanji spelling. The import and learner flow support **kana to kanji**. A kanji-to-reading item needs a different flow and should not be encoded as if this API supported it.

## Coverage and natural context

- Define `K` as the number of distinct current-lesson pairs of an eligible kanji-containing word form and a verified kana reading. Deduplicate pairs across entries. A pair is eligible when a natural sentence can highlight that reading and the intended kanji spelling can be a single unambiguous correct choice. Do not add unsupported spellings just to increase coverage. Flag uncertain eligibility when it affects the quiz count.
- For `K > 0`, author from `K + 1` to `3K` questions inclusive (within active importer limits). Cover every eligible pair before adding variations. If none are eligible, ask how to proceed before finalizing any file. An empty array fails the importer.
- Use earlier grammar and vocabulary to vary context. A standalone item must establish enough meaning to disambiguate the choice. Retain the tested kana span and use plausible distractors that are wrong in that context. Keep choices distinct after NFKC and avoid answers whose variation is equally acceptable.

## File checks

| Field | Generation and validation |
| --- | --- |
| `content.sourceType` | Exact `CUSTOM` for newly authored standalone items, or `EXAMPLE` for a verified saved example |
| `content.sentenceReading` | For CUSTOM, nonblank Japanese sentence reading of at most 1000 Unicode code points. For EXAMPLE, omit or use null and compute the span against the **saved** reading |
| `content.exampleId` | Required positive numeric example ID for EXAMPLE. For CUSTOM, omit or use null |
| `content.vocabularyId` | Optional existing numeric vocabulary ID. With EXAMPLE verify the vocabulary-to-example link |
| `content.targetStart`, `targetLength`, `targetReading` | Required. Compute zero-based start and positive length in Unicode code points against the final sentence. Exact substring match and equal code-point length, at most 200. Start the target with a Hiragana/Katakana letter. Follow the domain's allowed kana and combining/long-sound marks |
| `content.explanationEn`, `explanationVi` | Optional, each ≤2000 Unicode code points. Prefer `explanationEn` for contextual feedback. Omit `explanationVi` unless the target requirement was resolved with the user |
| `content.levelIds`, `lessonIds` | Both arrays required, each ≤100 distinct positive safe integer IDs. Resolve actual targets, or use `[]` for a confirmed unclassified dimension. Never use level codes or lesson numbers as IDs |
| `options` | Exactly four `{text,correct}` objects. Text nonblank, ≤200 code points, no surrounding whitespace and distinct after NFKC. Use explicit JSON booleans and exactly one `correct: true`. The correct flag follows its text when options are shuffled |

Recompute spans after every edit to the sentence or target. In JS use `Array.from(sentenceReading).slice(start, start + length).join('')` for the actual text being validated. Validate both exact equality and length. Keep option order independent of correctness, and do not include a correct index, version, status, or publishing flag.

Check duplicates by `(sourceType, saved example ID or exact CUSTOM sentence reading, targetStart, targetLength)` within the file and against verified question bank data across statuses. Option order, explanations and classification do not change a duplicate identity. A repeat import fails those rows while other valid rows can commit. All successful creates are drafts. Publishing and starting a session are separate actions. The session shuffles options, and the learner submits a snapshot option ID for grading.

Keep within the configured item and byte ceilings (defaults 100 items and 1 MiB; browser preview also caps file bytes at 1 MiB). Inspect `quarkus/src/main/java/com/japaneselearning/quiz/admin/service/QuizImportFileReader.java`, `QuizAdminWriteService.java` in the same directory, and `quiz/domain/QuestionTarget.java` and `QuizQuestionRules.java` relative to the same Java package root. See `quarkus/docs/kanji-context-quiz-import.md` for examples and status details. The existing Angular `parseQuizImport` preview should return ready with all row error arrays empty. Independently check EXAMPLE source matching, references, and uniqueness.
