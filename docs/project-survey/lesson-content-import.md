# Grammar lesson content import

This contract is source-derived at the revisions in [the overview](overview.md). Paths use Q = `quarkus/src/main/java/com/japaneselearning/vocabulary/` and A = `angular/src/app/features/`.

## HTTP and routing

| Caller | Effective route | Purpose |
| --- | --- | --- |
| A `admin/lessons/lesson.routes.ts`, `pages/lesson-import.ts`, `services/lesson-content-import.service.ts#importFile` | Browser `/admin/lessons/import` → `POST /api/v1/lessons/content/import?mode=SKIP_EXISTING` | Upload metadata and a structured grammar document in one item |
| A `admin/imports/file-import.service.ts#importLessons` | Browser `/admin/lessons/import/metadata` → `POST /api/v1/lessons/batch` | Metadata creation only: array of `LessonWriteRequest` with numeric `levelId`, number, title, optional description and order. Q `LessonBatchFileReader` and `LessonBatchService` enforce 1 MiB and 100 items and report independent creation outcomes |
| A `admin/lessons/services/lesson-content.service.ts` | `PUT /api/v1/lessons/{lessonId}/content`, JSON object, optional transport `If-Match` binding | Direct editor save to existing numeric lesson ID. Uses Q `LessonContentRequestDeserializer` for a single `{schemaVersion,expectedVersion,content}` |
| Lesson metadata editor | `POST /api/v1/lessons` and `PUT /api/v1/lessons/{lessonId}` | Direct metadata CRUD, no content |
| Kanji quiz question upload | `POST /api/v1/admin/kanji-quiz/questions/import` | Independent quiz import, documented in `quarkus/docs/kanji-context-quiz-import.md` |

The content import is an Admin-only Bearer request. Q `resource/LessonResource.java#importLessonContents` binds one required multipart `FileUpload` part named `file`. Query `mode` is the enum `SKIP_EXISTING` (default) or `UPDATE_EXISTING`. Use exact uppercase values. No path identifiers and no `If-Match` header for the batch. ETags belong inside individual items. The Gateway forwards the path, Authorization and query unchanged, including the `/api` prefix.

HTTP 200 wraps `{total,created,updated,skipped,failed,results}` in `{success:true,data,meta}`. Results are in file order and have zero-based `index`, trimmed `level`, `lessonNumber`, `status` (`CREATED`, `UPDATED`, `SKIPPED`, `FAILED`), a `lessonId` on success/skip, or an `error` on failure. Java null fields are omitted by configured serialization. Counts include failed rows. See Q `dto/content/LessonContentImportResponse.java` and `service/LessonContentImportService.java`. The Angular form shows validation issues or ready count, requires review of the replacement mode, and displays counts and row results or an overall normalized error.

Parser/structure/schema failures use 400 (`LESSON_CONTENT_INVALID` or `LESSON_CONTENT_SCHEMA_UNSUPPORTED`). Unresolved level during preflight is 404 `JLPT_LEVEL_NOT_FOUND`; an order occupied by another lesson is 409 `LESSON_CONFLICT`. Body or serialized document overflow can produce 413. Missing part or invalid enum can fail framework binding before application validation; exact invalid-mode status was not locally exercised. Incorrect media type can produce 415, missing/invalid credentials 401, inadequate role 403. Revision or write-time conflicts are row errors inside the 200 response. See shared handlers under `quarkus/src/main/java/com/japaneselearning/common/exception/handler/`.

## File and storage contract

Generate a UTF-8 JSON array. The browser preview decodes bytes with fatal UTF-8 via `TextDecoder`. Backend `service/LessonContentImportReader.java` binds raw bytes with the dedicated Jackson mapper from `LessonContentValidator#json`. Unknown keys, duplicate object properties, trailing JSON values, scalar coercion and float-to-int conversion are forbidden by mapper settings. No aliases. No Markdown, HTML document, ZIP, CSV, or top-level wrapper. Default file limits are 5 MiB and 100 non-null items. Config keys `lesson.content.import.max-file-bytes` and `lesson.content.import.max-items` permit positive values up to 10 MiB and 500 respectively. Multipart limit applies to the enclosing request, including boundary overhead. Reader caps nesting at 12 and maximum JSON string parsing length at 1 MiB in parser units. `LessonContentValidator` independently caps reserialized content at 1 MiB of bytes. Direct editor PUT has its own request deserializer with depth, 100,000-token and offset limits. The Angular import preview independently uses fixed 5 MiB and 100-item limits.

| Field | Required shape | Verification and destination |
| --- | --- | --- |
| `level` | Nonblank string ≤10 characters before trim | Q `dto/content/LessonContentImportItem` Bean Validation, then `LessonContentImportPreflight#validate` trims and resolves code to lesson `level_id`. Generate exact seeded N1–N5 spellings |
| `lessonNumber` | Positive JSON integer within Java int | Bean Validation, lesson business key with level ID, `lessons.lesson_number` |
| `title` | Nonblank string ≤200 | Bean Validation, `LessonService` assigns `lessons.title` as supplied |
| `description` | String ≤1000, optional or null | Bean Validation, `lessons.description`; omitted and null both clear description on replacement |
| `displayOrder` | Positive int | Bean Validation, unique per level in upload and DB, `lessons.display_order`. Separate from vocabulary assignment order |
| `schemaVersion` | Integer exactly 1 | Bean Validation + `LessonContentValidator#validate`, `lesson_contents.schema_version` |
| `expectedVersion` | Nonnegative JSON integer in Java long range. Browser requires safe integer | Bean Validation + `LessonContentService#putContent`; precondition only. Use 0 for absent content |
| `etag` | Optional/null string ≤200. Existing content replacement requires the exact current quoted ETag, JSON-escaped inside the string | Bean Validation + `LessonContentService#requireRevision`; precondition only. For absent content omit or use null. Empty string differs from null |
| `content.blocks` | Required object with an array of 0–200 non-null blocks | `LessonContentDocument` + `LessonContentValidator`; typed document serialized into the `lesson_contents.content` JSON column |
| Block `id`, `type` | Required unique ASCII ID in document matching `[A-Za-z0-9_-]{1,64}` and exact type from matrix | Block record discriminator and validator. Stored with the block, UI tracks by ID |
| Inline run `text`, `marks` | Text required, nonempty, ≤10,000 UTF-16 units. Spaces-only runs allowed. Required array of 0–3 distinct strings from `bold`, `italic`, `underline` | Validator checks every run. Stored as supplied. All inline containers hold 1–100 runs. Null arrays/elements are invalid |

Example block text fields have the same plain-text limit and must additionally be nonblank. Content text rejects literal angle brackets and ISO controls except tab, CR, LF. The service validates and serializes plain data without stripping HTML from it. Learner interpolation treats all text as text. Metadata uses its own string checks and interpolation. Text and marks are not normalized into a different script or converted into HTML.

## Business flow and readback

1. `LessonContentImportReader#read/parse` checks the whole file before `LessonContentImportPreflight#validate` resolves all levels. It rejects repeats of level ID + lesson number and level ID + display order within the batch. An order occupied by a different lesson fails preflight even if an earlier row would move it or the current row would be skipped. Preflight failure writes nothing.
2. `LessonContentImportService#importLessons` processes prepared items sequentially. `LessonContentImportItemService#apply` locks the level and re-reads lesson by level ID and lesson number in a transaction. Skip mode returns existing ID without any mutation, including when that lesson has no content. Either mode creates missing lessons. Update mode updates matching lesson metadata and creates/replaces content in the same transaction.
3. `LessonContentService#putContent` locks the lesson, validates again, and requires expected version 0 and absent ETag for missing content. New content gets revision 1. Existing content requires both matching revision and exact ETag (format `"lessonId:createdAt:version"` from `LessonContentResponse#etag`), and replaces the whole document, incrementing revision even when content is identical. Failure rolls back that row's metadata and content, and subsequent rows continue. A stale identical re-import in update mode fails for existing content until refreshed. A valid skip-mode replay reports skipped.
4. Migrations `quarkus/src/main/resources/db/migration/V5__create_lessons_schema.sql` and `V12__create_lesson_contents.sql` implement lesson identity/order and the one-document-per-lesson FK. `GET /api/v1/lessons?level=N5` lists metadata in catalogue order; `GET /api/v1/lessons/{lessonId}` and `GET /api/v1/lessons/{lessonId}/content` are readable by User/Admin through the default JAX-RS roles. Content GET deserializes the stored JSON through the typed document and returns `lessonId,schemaVersion,version,content,createdAt,updatedAt` plus ETag header. A missing document returns 404 `LESSON_CONTENT_NOT_FOUND`.
5. A `grammar/services/lesson-read.service.ts` reads levels, metadata and content and checks response models. `grammar/pages/grammar-lesson-reader.ts/html` renders catalogue metadata, missing/empty/error states, document and adjacent lesson links at `/grammar/:lessonId`. `grammar/components/grammar-content.ts/html` and `grammar-inline-preview.ts` render it through Angular templates and Tailwind utility styles. There is no Markdown or rich-text rendering dependency in this pipeline.

The import screen's “preview” validates structure and shows counts/issues. It does not render the document or check database references/revisions. It uses JSON.parse and cannot distinguish repeated object properties after parsing. It uses its own TypeScript guard and safe integer range. The single-lesson editor's visual preview (`admin/lessons/components/grammar-preview.ts`) delegates to the same learner `GrammarContent`; learner outer metadata/navigation and editor controls differ.

## Formatting matrix

In this table, `I` means an inline run array such as `[{"text":"は","marks":["bold"]}]`. All block shapes also require `id`. Evidence symbols D = Q `dto/content/LessonContentDocument.java`, V = Q `service/LessonContentValidator.java`, R = A `grammar/components/grammar-content.html`, S = A `grammar/components/grammar-inline-preview.ts`.

| Feature | Exact syntax or shape | Backend behavior | Stored representation | Learner view | Evidence |
| --- | --- | --- | --- | --- | --- |
| Headings | `type:"heading",level:2,inlines:I` | Integer level 1–6 | Typed block | Corresponding h1–h6 and responsive text styles. Lesson title already uses h1 | D/V/R |
| Paragraphs | `type:"paragraph",inlines:I` | Validates runs | Typed block | Paragraph | D/V/R |
| Bold, italic, underline | `marks:["bold","italic","underline"]` on a run | Each mark distinct, any combination | Same flat runs | Span with font-bold, italic and underline classes. No nested markup model | D/V/S |
| Ordered and unordered lists | `type:"list",ordered:true,items:[I,I]`; use false for bullets | Explicit boolean, 1–100 entries, each a run array. Nested list objects rejected | Typed block | Decimal ol or bulleted ul. No nesting/start-index field | D/V/R |
| Tables | `type:"table",headers:[I,I],rows:[[I,I]]` | 1–100 rows, 1–20 cells per row, rectangular. Required `headers:[]` gives no headers, otherwise one header per column. No alignment, merge or span keys | Typed headers/rows; cells preserve runs | Left-aligned bordered table in scrollable focusable region. Optional thead with column scope. Per-cell bold/italic/underline and preserved line breaks | D/V/R/S |
| Line breaks | JSON escape `\n` in run or example text | Accepts LF, CR and tab | Preserved text | `whitespace-pre-wrap`; HTML br with angle brackets rejected | V/R/S |
| Notes/callouts | `type:"callout",variant:"note",inlines:I` | Also `tip`, `warning`, `information` | Typed block | Colored aside labeled by variant | D/V/R |
| Quote and divider | `type:"quote",inlines:I` or `type:"divider"` | Validates quote runs; divider has no body | Typed block | Bordered italic blockquote or hr | D/V/R |
| Japanese examples | `type:"example",japanese:"学生です。",reading:"がくせいです。",translations:{"vi":"Tôi là học sinh.","en":"I am a student."}` | Four nonblank plain text values | Typed figure data | Separate Japanese and reading lines, then Vietnamese and English, with language attributes | D/V/R |
| Furigana/ruby | Use separate `example.reading` | Ruby objects are unknown schema; literal ruby HTML rejected | Plain reading field only | Kana line, no interlinear ruby | D/V/R |
| Links, code, images, audio | No structured shape. Plain URL, backticks or Markdown image syntax may appear in `text` | Unsupported type/keys rejected; angle brackets rejected; plain punctuation accepted | Literal text when provided as text | No clickable authored link, syntax highlighting, image or audio playback from blocks | D/V/R/S |
| Markdown/HTML formatting | E.g. `**は**` inside a run or literal tags | Markdown accepted as literal chars. Content tags rejected | Literal Markdown punctuation, no generated markup | Visible punctuation as text; template interpolation also escapes arbitrary text when invoked directly | V/S, `grammar-content.spec.ts` |

## Examples and error cases

**Existing fixture:** `quarkus/docs/grammar-lessons-import-example.json` includes N5 lessons 1 and 2, heading, paragraph and bilingual example. Treat these as catalogue keys, even if already taken by seeded/local metadata. Existing input builders are in `quarkus/src/test/java/com/japaneselearning/vocabulary/service/LessonContentImportReaderTest.java`, `quarkus/src/test/java/com/japaneselearning/security/LessonContentImportMysqlTest.java` and A `admin/lessons/testing/lesson-import.fixture.ts`.

**Minimal, derived from source**, assuming seeded N5 and free ID/order key:

```json
[{"level":"N5","lessonNumber":91,"title":"助詞の練習","displayOrder":91,"schemaVersion":1,"expectedVersion":0,"content":{"blocks":[]}}]
```

An empty document is accepted and displays the learner's empty content state. A useful starting lesson adds at least one nonempty paragraph.

**Rich, derived from source**, assuming seeded N5 and free lesson/order 92:

```json
[
  {
    "level":"N5","lessonNumber":92,"title":"場所を表す に と で",
    "description":"Chọn trợ từ theo vai trò của địa điểm.",
    "displayOrder":92,"schemaVersion":1,"expectedVersion":0,
    "content":{"blocks":[
      {"id":"contrast","type":"heading","level":2,"inlines":[{"text":"Hai cách nói về địa điểm","marks":[]}]},
      {"id":"intro","type":"paragraph","inlines":[{"text":"に","marks":["bold"]},{"text":" chỉ nơi tồn tại hoặc đích đến. ","marks":[]},{"text":"で","marks":["bold"]},{"text":" chỉ nơi diễn ra hành động.","marks":[]}]},
      {"id":"patterns","type":"table","headers":[[{"text":"Trợ từ","marks":["bold"]}],[{"text":"Mẫu câu","marks":[]}]],"rows":[
        [[{"text":"に","marks":["bold"]}],[{"text":"図書館にいます。\nTôi đang ở thư viện.","marks":[]}]],
        [[{"text":"で","marks":["bold"]}],[{"text":"図書館で勉強します。\nTôi học ở thư viện.","marks":[]}]]
      ]},
      {"id":"reading","type":"example","japanese":"図書館で勉強します。","reading":"としょかんでべんきょうします。","translations":{"en":"I study at the library.","vi":"Tôi học ở thư viện."}},
      {"id":"check","type":"callout","variant":"tip","inlines":[{"text":"Hãy hỏi: địa điểm là nơi tồn tại hay nơi thực hiện hành động?","marks":[]}]},
      {"id":"practice","type":"list","ordered":true,"items":[[{"text":"公園（　）犬がいます。","marks":[]}],[{"text":"公園（　）走ります。","marks":[]}]]}
    ]}
  }
]
```

```powershell
curl.exe -H "Authorization: Bearer <ADMIN_ACCESS_TOKEN>" -F "file=@grammar.json;type=application/json" "http://localhost:8080/api/v1/lessons/content/import?mode=SKIP_EXISTING"
curl.exe -H "Authorization: Bearer <USER_OR_ADMIN_ACCESS_TOKEN>" "http://localhost:8080/api/v1/lessons/<LESSON_ID>/content"
```

Each fresh single-item sample returns total 1, created 1, updated/skipped/failed 0 and one CREATED result with a numeric lesson ID. GET returns the schema-1 document at revision 1 and a fresh ETag. From the templates, the rich document shows an article title and Vietnamese description, a section heading, a paragraph with bold に and で, a two-column table with bold particles and Japanese/Vietnamese lines, a kana example figure, a green tip aside, and numbered exercises. Local jsdom tests verified rendering of fixture block types and escaping. The rich sample's exact layout and responsive appearance are inferred from the templates and were not inspected in a browser.

| Derived negative case | Expected behavior |
| --- | --- |
| Object root, repeated JSON key, unknown key, string for an integer, unknown type, repeated block ID, jagged table, inline `<b>は</b>` | Whole request fails at reader/validator, no writes |
| Version 2 or whole file with no records | 400 before preflight |
| Duplicate lesson key/order, unknown level, existing order assigned to another lesson | 400, 404 or 409 respectively before any write |
| Update mode and existing content with version 0, absent ETag or stale ETag | 200 with FAILED row and conflict error; row metadata rolls back; other valid rows can succeed |
| Skip mode and existing metadata with no content | 200 SKIPPED, no document attached. Choose update mode with version 0 and absent ETag to populate it |

Both samples passed strict UTF-8 decoding, JSON parsing and Angular `parseGrammarImport` in the survey's Node check. Database state and backend acceptance are source-derived. The checked-in OpenAPI entry documents 404 for invalid mode, which was not locally exercised, and lists 409 for content revision clashes. The executable batch writer reports revision clashes as row errors in the 200 envelope. Direct PUT can return HTTP 409. See [verification commands](overview.md#verification).
