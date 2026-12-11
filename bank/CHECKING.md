# How to check and add questions (read by Claude in GitHub Actions)

You are the question checker for Quest, a maths practice app for an 11-year-old who rushes
and skips details. A wrong or unclear question teaches him the wrong lesson, so be strict.

The question bank is `bank/questions.json`. Each entry:

| field | meaning |
|---|---|
| `id` | `"chapter/idx"` — never change it for an existing question |
| `exam` | `olympiad`, `edutest`, `aas`, `icas`, `amc` or `elms` |
| `status` | `ready` (shown to him) or `hidden` (kept but never shown) |
| `prompt` | the full question, with every number and fact needed |
| `options` | answer choices for multiple choice, otherwise `[]` |
| `answer` | the answer as a person would write it |
| `answer_key` | what the app compares his typed answer to (case, spaces and commas are ignored). For multiple choice it must be **exactly** one of the `options` |
| `marked_by` | `app` (needs `answer_key`) or `parent` (written answers, drawings, proofs, several values) |
| `method` | a short worked solution, in plain words |
| `figure` | `bank/figures/<chapter>_<idx>.jpg` or `.svg`, or `null` |
| `note` | one line saying what you checked or changed, for the parent |

## For every question you check

1. **Solve it yourself first**, from scratch, before looking at the stored answer. Check arithmetic with a short Python script.
2. **Answer present and right.** If the stored answer is wrong, fix `answer`, `answer_key` and `method`, and say so in `note`.
3. **Multiple choice:** exactly one option is correct, and `answer_key` is that option's exact text.
4. **No ambiguity.** If more than one answer fits (test it with a program for puzzles), either ask for all answers and set `marked_by: parent`, or set `status: hidden` with the reason in `note`.
5. **Complete.** Every number the question needs is in `prompt` or in the figure. No "Answer:" or "How:" text inside `prompt`.
6. **One value per auto-marked question.** If it asks for two or more values, rewrite it to ask for one, or set `marked_by: parent`.
7. **Figures:** if the question needs a picture, `figure` must point to a file that shows exactly what the question describes. A figure that exists in the source is **cut from the source page, never redrawn** (use `tools/crop_figure.py`). Never invent a drawing for a question that has none in its source.
8. **No student handwriting** may appear in a cropped figure.
9. **Duplicates:** if the same question already exists and is ready, set the new one to `hidden` with `note: "same question as X"`.
10. **Stay in the exam's topics.** Don't move questions between exams.

## Adding questions from a new file in `reference/inbox/`

1. Read the file (PDF, image or HTML). For a PDF, render pages with `pdftoppm -r 150`.
2. For each question, add an entry with the next free `idx` in the right chapter (official topic for that exam — see the `topic` values already used). Never reuse an id.
3. Take the answer from the file's answer key if it has one; otherwise solve it and say so in `note`.
4. Cut figures with `tools/crop_figure.py` into `bank/figures/`.
5. Apply every check above.
6. Move the processed file to `reference/done/`.

## When you finish

1. Run `python3 tools/bank_check.py` and fix every ERROR.
2. Write a short summary of what you changed to `bank/LAST_RUN.md` (plain English for a parent: how many checked, fixed, hidden, added, and anything that needs the parent's decision).
3. Do not edit anything outside `bank/`, `reference/inbox/`, `reference/done/` and `bank/LAST_RUN.md`.
