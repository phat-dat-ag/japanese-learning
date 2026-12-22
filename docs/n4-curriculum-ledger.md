# N4 curriculum ledger

The 25 Vietnamese catalogue descriptions in `file-generate/catalogue/n4/catalogue_n4.json` define the progression and review topics. All 25 metadata records were created and matched the N4 list in `jp_learning_dev`. Do not repeat that batch here.

## Verified baseline

All 25 lessons are live. The local mapping is level 2 and IDs 26–50. Reuse the files on another machine with the mapping procedure below. No pending imports or publication retries.

The 76 N4 files contain 1,527 new words with 15,288 example assignments and 14,461 distinct Japanese texts. Each word has at least ten examples. All 25,977 vocabulary-related rows matched MySQL. Lesson readback matched 4,543 blocks with 76 dialogues, 51 readings and 890 worked prompts. The published column also counts the eligible pairs covered. All 1,301 questions were eligible for new games. N5 retained 886 published questions and all 17,555 vocabulary-related rows matched its 76 files.

| Lesson | Title | Words | Examples | Distinct | Blocks | Dialogues | Readings | Worked | Published |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Sao bạn lại xuống ở ga này? | 50 | 501 | 442 | 160 | 3 | 2 | 31 | 46 |
| 2 | Chỗ nào nghe rõ tiếng đàn nhất? | 53 | 530 | 465 | 174 | 3 | 2 | 33 | 45 |
| 3 | Một buổi sáng vừa làm vừa học | 59 | 590 | 540 | 171 | 3 | 2 | 34 | 51 |
| 4 | Cánh cửa không đóng được | 54 | 540 | 511 | 165 | 3 | 2 | 33 | 43 |
| 5 | Ai đã chuẩn bị phòng họp? | 58 | 582 | 544 | 161 | 3 | 2 | 33 | 48 |
| 6 | Mùa xuân tới, mình sẽ sống ở đâu? | 63 | 630 | 604 | 178 | 3 | 2 | 34 | 56 |
| 7 | Có nên hoãn chuyến leo núi? | 56 | 560 | 560 | 181 | 3 | 2 | 34 | 49 |
| 8 | Tấm biển đỏ trước công trường | 59 | 590 | 590 | 189 | 3 | 2 | 35 | 54 |
| 9 | Làm bánh theo công thức của bà | 61 | 610 | 610 | 182 | 3 | 2 | 35 | 53 |
| 10 | Nếu đổi tuyến thì có kịp không? | 58 | 580 | 580 | 193 | 3 | 2 | 37 | 50 |
| 11 | Từ ngại gọi điện đến tự đặt lịch | 58 | 580 | 580 | 182 | 3 | 2 | 35 | 49 |
| 12 | Chiếc xe đạp của tôi bị dời đi đâu? | 61 | 610 | 610 | 180 | 3 | 2 | 35 | 53 |
| 13 | Điều tôi thích ở câu lạc bộ ảnh | 61 | 611 | 601 | 198 | 3 | 2 | 36 | 53 |
| 14 | Lời xin lỗi khi giao hàng trễ | 60 | 600 | 494 | 184 | 3 | 2 | 36 | 52 |
| 15 | Thử xem máy ảnh còn hoạt động không | 61 | 613 | 517 | 181 | 3 | 2 | 36 | 45 |
| 16 | Nhờ hàng xóm trông mèo | 63 | 631 | 558 | 184 | 3 | 2 | 36 | 51 |
| 17 | Chọn chiếc túi cho chuyến công tác | 67 | 674 | 593 | 178 | 3 | 2 | 36 | 59 |
| 18 | Hình như trời sắp đổ mưa | 68 | 681 | 622 | 182 | 3 | 2 | 36 | 60 |
| 19 | Chỉnh điện thoại cho bố mẹ | 67 | 671 | 608 | 174 | 3 | 2 | 36 | 53 |
| 20 | Đã đặt trước mà vẫn hết chỗ | 63 | 630 | 603 | 194 | 3 | 2 | 38 | 57 |
| 21 | Bưu kiện vừa rời kho | 65 | 651 | 643 | 195 | 3 | 2 | 38 | 52 |
| 22 | Tin lễ hội đổi địa điểm có đúng không? | 62 | 620 | 604 | 190 | 3 | 2 | 38 | 51 |
| 23 | Cho con tự đi mua đồ lần đầu | 65 | 651 | 648 | 194 | 3 | 2 | 38 | 55 |
| 24 | Đón vị khách đến sớm | 65 | 652 | 640 | 197 | 4 | 2 | 38 | 54 |
| 25 | Một ngày tự điều phối hội chợ | 70 | 700 | 695 | 176 | 3 | 3 | 39 | 62 |

## Reuse and review notes

- MySQL utf8mb4_0900_ai_ci equated ペット with existing ベッド. Lesson 16 teaches ペット in context and introduces ペット用品 as a distinct compound. Lesson 18 teaches 喉 and 止む as spellings of previously introduced のど and やむ.
- The final review added ばよかった in 7, たがる and 欲しがる in 13, おかげで and せいで in 14, and てほしい in 16. Lesson 15 block n4_15_101 now includes the reading for 保証は本体だけです。 All five updated documents matched API readback. Use live version and ETag only in the update request. Canonical first imports retain expectedVersion 0 without etag.
- Coverage follows practical N4 learning goals. Structural and persistence checks covered the full files. Linguistic review used targeted checks and samples, not independent human certification.

## Fresh deployment

1. Run the existing migrations and authenticate an authorized Admin. Resolve the codes from GET /api/v1/jlpt-levels.
2. Finish N5, including publication, following [the N5 ledger](n5-curriculum-ledger.md). Then repeat the sequence for N4. For each level send a request copy of the catalogue with the resolved levelId to POST /api/v1/lessons/batch using multipart field file. Check every item.
3. Map lessonNumber to id from GET /api/v1/lessons?level=N4 for N4 or the corresponding N5 query. Replace each quiz content.lessonIds in memory with the mapped ID for the file's level and lesson. Keep levelIds empty. Stored numeric IDs are environment-specific.
4. Per lesson, use multipart field file for POST /api/vocabularies/import, POST /api/v1/lessons/content/import?mode=UPDATE_EXISTING and POST /api/v1/admin/kanji-quiz/questions/import. First attachment uses expectedVersion 0 without etag. Reconcile counts and item statuses before retrying any failure.
5. Validate drafts against the file, then POST /api/v1/admin/kanji-quiz/questions/{id}/publish with the current version. Verify both levels against canonical data, including learner quiz availability and flashcards.
