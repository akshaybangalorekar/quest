# The question bank

`questions.json` holds every Quest question (1028 at the start: 723 ready, 305 hidden),
with its exam, topic, answer, who marks it, a worked method and its figure.
`figures/` holds every figure the app shows. The app loads figures from here (GitHub Pages),
not from Supabase.

## How changes reach the app

1. Claude (GitHub Actions, on your Claude subscription) checks or adds questions and
   opens a pull request that changes `bank/` and adds one SQL file in `migrations/`.
2. You look at the pull request (the summary is in `bank/LAST_RUN.md`) and merge it.
3. You run that SQL file once in the Supabase SQL Editor.
4. The "Publish figures" workflow copies new figures to the live site by itself.

## Running Claude

- **Check questions:** GitHub → Actions → *Claude: check the question bank* → Run workflow.
  Type which questions to check (e.g. `chapter 14`, `edutest`, `all`), or leave the default.
- **Add a new paper:** put the PDF/photo/HTML in `reference/inbox/` and push. Claude reads it,
  adds the questions, checks them and opens a pull request.

Rules Claude follows: `CHECKING.md`.
