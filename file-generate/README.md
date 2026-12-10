# Generate Japanese lesson import files

Copy [the Vietnamese source template](source-template.txt) into `file-generate/source/`, rename it for the lesson, and fill it in. Include the intended catalogue, lesson number, vocabulary, and grammar. Run this from the repository root, replacing the example path with one selected source:

```powershell
codex 'Read file-generate/AGENTS.md and follow its procedure for exactly this source: file-generate/source/n5_lesson1.txt. Ask together about any unresolved inputs before generating.'
```

The example produces `vocabulary/n5/vocab_n5_lesson1.json`, `quiz/n5/quiz_n5_lesson1.json`, and `lesson/n5/lesson_n5_lesson1.json` under `file-generate/`. After validation, the source moves to `file-generate/archive/n5_lesson1.txt` with its original bytes. The workflow asks about existing destinations and any required Vietnamese translations before generation. Import and quiz publication are separate actions.
