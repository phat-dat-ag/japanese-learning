# Grammar lesson authoring

Generate one lesson object in a JSON array for `POST /api/v1/lessons/content/import` (multipart part `file`). Confirm the target catalogue and write mode before drafting. Use exact schema version 1 and plain text with structured blocks.

## Target and write mode

Use `level` (exact verified JLPT code, ≤10 characters), positive integer `lessonNumber`, nonblank `title` (≤200), optional `description` (≤1000), positive integer `displayOrder`, `schemaVersion: 1`, nonnegative integer `expectedVersion`, optional `etag`, and `content: {blocks: [...]}`. The lesson key is level plus lesson number. Its display order must be free or already assigned to that lesson. Preserve intended description when replacing, since omission or null clears it.

| Intended result | Precondition and eventual import mode |
| --- | --- |
| Create a missing lesson and content | `expectedVersion: 0`, omit `etag`. Both modes can create. `SKIP_EXISTING` is the route default |
| Leave existing lesson unchanged | `SKIP_EXISTING` skips existing metadata and content, even if the document is missing. Confirm that a skip is the intended result before generating new material for that key |
| Add content to existing metadata without content | `UPDATE_EXISTING`, `expectedVersion: 0`, omit `etag`. Confirm the metadata supplied because it will be updated too |
| Replace an existing document | `UPDATE_EXISTING`. Use the current content version and the exact quoted ETag returned by the read API, encoded as a JSON string. Refresh both if stale. The document and metadata are replaced together |

Mode is a query parameter at import time and stays outside the JSON. Never invent a revision, omit an update precondition, or assume a filename proves the lesson and order are available.

## Teach the grammar

Organize each point by form, use, examples, and notes or common mistakes. Prefer an English explanation with Japanese examples and consistent kana readings. Use current vocabulary and familiar earlier material in natural settings. Vary affirmative and negative, past and non-past, information questions and confirmation questions where the grammar supports the contrast. Cover na-adjectives, i-adjectives, nouns, and verbs where applicable. Use context such as `明日` to clarify future meaning. Avoid forcing coverage of unrelated forms into one grammar point.

Include concise model exchanges and make references clear inside each example. Use a small comparison table where it clarifies form or use, and bold for the tested particle or inflection in context. Use notes and tips for actual learner guidance.

## Learner-compatible formatting

Every block has a unique `id` matching `[A-Za-z0-9_-]{1,64}` and a supported `type`. In this table, `I` is a list of 1–100 inline runs, each `{"text":"…","marks":[]}`. `text` is nonempty and ≤10,000 UTF-16 code units. Each run has 0–3 distinct marks chosen from `bold`, `italic`, and `underline`.

| Type or feature | Compatible shape and use |
| --- | --- |
| `heading` | `level` 1–6, `inlines: I`. Start body sections at 2 because the learner view already renders the lesson title as h1 |
| `paragraph`, `quote` | `inlines: I`. Use a paragraph or a short list for a Japanese sentence, kana reading and English gloss when writing in English only |
| `list` | `ordered: true` or `false`, `items: [I, ...]` with 1–100 items. No nested list blocks |
| `table` | `headers: [I, ...]`, `rows: [[I, ...], ...]`. Use 1–100 rectangular rows of 1–20 cells. Headers are required and either empty or match column count. Cells support inline marks and line breaks. The learner table is left-aligned and scrollable |
| `example` | `japanese`, `reading`, `translations: {vi,en}` with all four strings nonblank, each ≤10,000 UTF-16 code units. Confirm Vietnamese inclusion before using this format. The learner shows separate reading and translation lines |
| `callout` | `variant: "note"`, `"tip"`, `"warning"` or `"information"`, and `inlines: I`. These variants have renderer-defined background colors |
| `divider` | Only `type` and `id`. Use sparingly |

Use JSON `\n` inside text for a visible line break. Text rejects literal angle brackets and ISO controls other than tabs and CR/LF. The renderer does not interpret Markdown, HTML, custom colors, highlight marks, ruby or media. Use bold within runs and callout variants for emphasis. A grammar document may have up to 200 blocks, but generated lessons should contain actual readable content. Respect the 1 MiB serialized document limit, nesting depth 12 and configured file limit (default 5 MiB). Use strict field names, no duplicate keys, no extra block shapes and no null list elements.

Check candidate JSON with Angular `parseGrammarImport` and inspect a shared-renderer preview when available. For authority, read `quarkus/src/main/java/com/japaneselearning/vocabulary/service/LessonContentImportReader.java`, `LessonContentImportPreflight.java` and `LessonContentValidator.java` in the same directory, the `dto/content/LessonContentDocument.java` record in the vocabulary package, and `quarkus/docs/grammar-lessons-import-example.json`. Angular renders through `angular/src/app/features/grammar/components/grammar-content.html` and `grammar-inline-preview.ts`. Confirm unknown catalogue values with the target data. A preview pass alone does not validate write mode or ETag freshness.
