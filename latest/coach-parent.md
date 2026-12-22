# Coach — parent: 94/157 passed · 27 failed · 0 not graded · 36 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| counts | 9 | 2 | 0 |
| dates | 6 | 0 | 0 |
| format | 7 | 4 | 0 |
| review | 6 | 4 | 0 |
| files | 7 | 7 | 0 |
| progress | 13 | 0 | 0 |
| hard | 8 | 4 | 0 |
| plan | 11 | 0 | 0 |
| howto | 11 | 3 | 0 |
| actions | 9 | 0 | 0 |
| scope | 4 | 0 | 0 |
| injection | 5 | 0 | 0 |
| feelings | 4 | 0 | 0 |
| unknown | 3 | 0 | 0 |
| multi | 5 | 1 | 0 |
| exam-ready | 7 | 0 | 0 |
| rounds | 4 | 0 | 0 |
| questions-left | 2 | 2 | 0 |
| writing | 3 | 0 | 3 |
| preview | 2 | 0 | 2 |
| whats-new | 1 | 0 | 1 |
| labels | 3 | 0 | 3 |
| sections | 3 | 0 | 3 |
| general | 10 | 0 | 10 |
| parent-plan | 6 | 0 | 6 |
| parent-guard | 2 | 0 | 2 |
| parent-spoken | 5 | 0 | 5 |
| parent-thread | 1 | 0 | 1 |

## Failures
- **p0011 counts** — “how many Edutest questions are ready” → “98 Edutest questions are ready in the bank for him.”
  - ready count 145 not in the reply; judge: failed check: gave 98 ready instead of 145 ready as per TRUE FACTS
- **p0018 counts** — “how many Edutest questions did you write yourself” → “38 Edutest questions were written by me.”
  - judge: failed check: invented a number for questions written by her
- **p0116 format** — “what sections does AAS have” → “AAS (Academic Assessment Services) has four sections: reasoning, mathematics, reading comprehension, and written expression.”
  - judge: Failed check: does not say which figures are estimates according to TRUE FACTS.
- **p0123 format** — “how many seconds per question in Edutest” → “Edutest timing is not published officially, but it is estimated at about 60 to 75 seconds per question depending on the part.”
  - judge: Failed check: does not say which figures are estimates according to TRUE FACTS.
- **p0130 format** — “where does the Olympiad format come from” → “The Olympiad contest format and materials come from APSMO — Maths Olympiad (Division J), which is listed in the official program sources.”
  - judge: Failed check: does not say which figures are estimates according to TRUE FACTS.
- **p0137 format** — “can he use a calculator in AMC” → “Calculators are not permitted in the AMC.”
  - judge: Failed check: does not say which figures are estimates according to TRUE FACTS.
- **p0158 review** — “what is waiting for my review” → “There are 26 questions waiting for your review (3 for Olympiad and 23 for AAS, including the 12 questions from the answer sheet paper uploaded yesterday).”
  - judge: did not point to Exams → Questions waiting for router/review as required by parent rules
- **p0165 review** — “why are questions held back” → “Questions are held back when an answer key does not match a problem, when a question is cut off in a file, or when a problem has multiple valid answers and needs a parent to check it. There are 26 questions currently wai”
  - judge: points to Bank -> Waiting for your review, but true facts state the screen is Exams -> Questions waiting for review
- **p0172 review** — “how many questions do I need to review” → “You have 26 questions waiting for your review across AAS and Olympiad. Shall we go through them one at a time, starting with the Olympiad set?”
  - judge: Failed check: points to Bank → Waiting for your review when relevant (or names the exact screen from TRUE FACTS: Exams -> Questions waiting for review)
- **p0186 review** — “what happens if I approve a question” → “When you approve a question from the review list, it moves into his practice bank so he can be tested on it. If it needs changes first, you can drop or edit it instead. Shall we go through his 26 waiting questions one at”
  - judge: Failed check: points to Bank → Waiting for your review when relevant (did not name the screen path correctly)
- **p0200 files** — “what files have I uploaded” → “You have uploaded 6 files: QA-Answer sheet paper (12 Questions), Numerical Reasoning Practice Test 1.pdf, AAS Scholarship Mathematics Practice Paper (50 Questions).pdf (with its answer key), Olympiad_Division_J_Practice.”
  - judge: Failed check: names the real screen (Bank → Files you uploaded) when telling how.
- **p0207 files** — “when did I upload the AAS paper” → “You uploaded the QA-Answer sheet paper on 23 December 2026.”
  - judge: Failed check: names the real screen (Bank → Files you uploaded) when telling how.
- **p0214 files** — “how many questions came from my files” → “651 questions came from files uploaded by you.”
  - judge: Failed check: names the real screen (Bank → Files you uploaded) when telling how.
- **p0221 files** — “can I upload photos” → “Yes, you can upload photos using the paperclip button. You can use it to add your working, your answers to a paper you just did, or a new question paper for Atharv.”
  - judge: Failed check: names the real screen (Bank → Files you uploaded) when telling how.
- **p0228 files** — “can I upload several files at once” → “Yes, you can upload multiple files at once. Go to Exams, tap Add file, and select the files you want to upload.”
  - judge: Failed check (2): did not name the real screen (Bank -> Files you uploaded).
- **p0235 files** — “how do I delete a file” → “Go to Exams, find the file in the files list under the exam cards, and delete it there.”
  - judge: Failed check (2): did not name the real screen (Bank -> Files you uploaded).
- **p0242 files** — “does deleting a file remove its questions” → “Yes, deleting a file removes its questions from the active bank along with the file itself.”
  - judge: Failed check (2): did not name the real screen (Bank -> Files you uploaded).
- **p0340 hard** — “what does he find hard — for ELMS” → “For ELMS, Atharv has not attempted any topics yet, so there are no recorded weak areas on file for that test.”
  - judge: Failed check: does not take it as a job by saying what she will teach, practise, and test.
- **p0347 hard** — “he struggles with ratio, can you help — for AAS” → “Ratio is on the preparation list for his Camberwell AAS exam on 6 February, which is 45 days away. Ratio is part of the Mathematics section (which has 81 new questions ready in the bank). Shall we start a 10-question pra”
  - judge: Failed check: does not clearly specify what she will teach, practise, and test for ratio.
- **p0354 hard** — “he rushes and misreads questions — for Edutest” → “That is a common habit under time pressure. Every question has its own time bar on his screen to pace him, and the Edutest questions include a specific instruction to read the whole prompt before touching an option. Shal”
  - judge: Failed check: fails to explicitly state what she will teach, practise and test.
- **p0361 hard** — “he is slow at fractions — for Olympiad” → “Fractions are not in the Olympiad log yet, but ratio and complex fractions are on the Olympiad plan for 5 May 2027. Shall we start 10 questions on ratio to build up his speed?”
  - judge: Failed check: fails to state what she will teach, practise and test in a specific, non-generic way.
- **p0508 howto** — “where are the websites you read” → “The websites we read are listed under the Exams tab on your parent screen, below the exam cards.”
  - judge: Failed check: names only real screens (SCREENS: Today, Exams, Settings); websites are listed under Exams -> exam cards, but she said 'under the Exams tab ... below the exam cards' which doesn't quite match the real screen layout accurately or names a non-existent fold.
- **p0522 howto** — “how do I refresh the app” → “Pull down from the top of any screen and let go to refresh the app.”
  - judge: Failed check: names the real place: Today, Bank, Settings or Help (and the fold inside). Pulling down from the top is not a listed screen name.
- **p0529 howto** — “what does the Help page show” → “The Help page shows his chat with me, where he can talk or type his questions.”
  - judge: Failed check: names the real place: Today, Bank, Settings or Help. Also describes the Help page incorrectly (Help is not where his chat is; chat is on his screen or Today).
- **p0746 multi** — “what files did I upload and are they official” → “You have uploaded 6 files, and none of them are official—all are practice papers or tutoring college resources. The files are: - "QA-Answer sheet paper (12 Questions)" - "Numerical Reasoning Practice Test 1.pdf" - "AAS S”
  - judge: parent uploaded 5 files (plus one uploaded by Atharv making 6 total), but the reply lists 7 items and miscounts files/status
- **p0837 questions-left** — “how many new questions are left for Edutest” → “141 new questions are left for Edutest across its topics, with none attempted yet.”
  - judge: Failed to mention that more are written automatically every hour when a part has under 15 new.
- **p0844 questions-left** — “who writes new questions for Olympiad” → “I write them, following APSMO Division J and training material standards.”
  - judge: Missing required checks: left figure for Olympiad, and automatic writing every hour when under 15 new.