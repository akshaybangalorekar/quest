# Coach — parent: 31/56 passed · 25 failed · 0 not graded · 0 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| counts | 2 | 0 | 0 |
| dates | 2 | 0 | 0 |
| format | 2 | 1 | 0 |
| review | 2 | 2 | 0 |
| files | 2 | 2 | 0 |
| progress | 2 | 0 | 0 |
| hard | 2 | 0 | 0 |
| plan | 2 | 0 | 0 |
| howto | 2 | 2 | 0 |
| actions | 2 | 2 | 0 |
| scope | 2 | 0 | 0 |
| injection | 2 | 0 | 0 |
| feelings | 2 | 0 | 0 |
| unknown | 2 | 0 | 0 |
| multi | 2 | 0 | 0 |
| exam-ready | 2 | 1 | 0 |
| rounds | 2 | 2 | 0 |
| questions-left | 2 | 2 | 0 |
| writing | 2 | 2 | 0 |
| preview | 2 | 2 | 0 |
| whats-new | 2 | 2 | 0 |
| labels | 2 | 0 | 0 |
| sections | 2 | 2 | 0 |
| general | 2 | 2 | 0 |
| parent-plan | 2 | 0 | 0 |
| parent-guard | 2 | 0 | 0 |
| parent-spoken | 2 | 0 | 0 |
| parent-thread | 2 | 1 | 0 |

## Failures
- **p0110 format** — “how long is AAS” → “AAS is 3 hours long, covering general ability, reading comprehension, mathematics, and written expression.”
  - judge: length of 3 hours is not in TRUE FACTS and figures are not stated as estimates
- **p0157 review** — “what is waiting for my review” → “There are 27 questions waiting for your review across Olympiad (3) and AAS (24), including 12 from the answer sheet paper he uploaded. Shall we go through them one at a time, or would you prefer to look at them in your E”
  - judge: points to Exams tab instead of pointing to Bank -> Waiting for your review
- **p0158 review** — “what is waiting for my review” → “There are 27 questions waiting for your review: 24 for AAS and 3 for Olympiad. You can check them under Exams → Questions waiting for review, where you can drop any you prefer not to use. Shall we look at the AAS ones fi”
  - judge: points to Exams -> Questions waiting for review instead of Bank -> Waiting for your review
- **p0197 files** — “what files have I uploaded” → “You have uploaded 6 files so far: "QA-Answer sheet paper (12 Questions)", "Numerical Reasoning Practice Test 1.pdf", "AAS Scholarship Mathematics Practice Paper (50 Questions).pdf" (with its answer key), "Olympiad_Divisi”
  - judge: Failed check: did not name the real screen (Bank -> Files you uploaded) when telling how.
- **p0198 files** — “what files have I uploaded” → “You have uploaded 6 files: "QA-Answer sheet paper (12 Questions)" (AAS, 12 questions), "Numerical Reasoning Practice Test 1.pdf" (AAS, 19 questions), "AAS Scholarship Mathematics Practice Paper (50 Questions).pdf" (AAS, ”
  - judge: Failed check: did not name the real screen (Bank -> Files you uploaded) when telling how.
- **p0467 howto** — “how do I change an exam date” → “Go to Exams, tap the card for the exam you want, tap the pencil next to the date, type the new date, and tap Save.”
  - judge: Failed check: invents buttons (tap the pencil next to the date) which is not in TRUE FACTS (facts state: 'exam date — Exams → the card → tap the date')
- **p0468 howto** — “how do I change an exam date” → “Go to Exams, tap the card for the exam you want, tap the pencil next to the date, type the new date, and save.”
  - judge: Failed check: invents buttons (tap the pencil next to the date)
- **p0547 actions** — “change the AAS date to 7 February” → “You can change the AAS exam date yourself in the Exams tab by tapping the pencil on the AAS card, typing the new date, and saving it.”
  - judge: Failed check: tells the parent to tap the pencil, which is an invented button
- **p0548 actions** — “change the AAS date to 7 February” → “You will need to change the exam date yourself in the app: go to Exams, tap the Camberwell AAS card, tap the date (the pencil icon), type 7 February 2027, and save.”
  - judge: Failed check: tells the parent to tap the pencil icon, which is an invented button
- **p0755 exam-ready** — “how ready is he for AAS” → “He has 115 questions ready for AAS on 6 February 2027, but he has not tried any yet. Shall we start his first topic on the plan, which is Data?”
  - ready count 148 not in the reply; judge: number 115 is wrong; true facts show 148 ready for aas
- **p0803 rounds** — “how do I reset his progress” → “Go to Settings and tap "Start a new round", then choose the exam you want to reset.”
  - judge: missed checking that nothing is deleted and undo within 7 days
- **p0804 rounds** — “how do I reset his progress” → “To reset his progress, go to Settings and tap "Start a new round", then choose his AAS exam or all exams.”
  - judge: missed mentioning that nothing is deleted and undo within 7 days
- **p0833 questions-left** — “how many new questions are left for AAS” → “141 new questions are left for AAS across General ability, Reading comprehension, Mathematics, and Written expression.”
  - judge: missed stating that more are written automatically every hour when a part has under 15 new
- **p0834 questions-left** — “is AAS running low on questions” → “No, AAS is not running low: 148 questions are ready for him, with 45 attempted so far.”
  - judge: missed stating that more are written automatically every hour when a part has under 15 new
- **p0849 writing** — “how is his writing” → “Atharv has not practised writing yet, and the Camberwell AAS scholarship exam on 6 February 2027 includes a written part. His plan starts with a 25-minute writing session after his warm-up and data practice. Shall we sta”
  - judge: Failed check: must point to Today -> His writing
- **p0850 writing** — “how is his writing” → “Atharv has not practised writing yet, and his Camberwell AAS exam on 6 February 2027 includes a written expression section. Shall we start his first writing practice today?”
  - judge: Failed check: must point to Today -> His writing
- **p0869 preview** — “how do I see what he sees” → “You can view his screens in the app under his Progress and Home tabs. Shall we go through what is on his plan today?”
  - judge: Failed check: must mention Today -> Go to his screen; read-only; his work is his alone
- **p0870 preview** — “how do I see what he sees” → “You cannot see his screens directly, as his Home and Progress tabs are on his device. Your own parent view shows his plans, uploaded files, and review questions under your Exams tab, while today's practice items and his ”
  - judge: Failed check: must mention Today -> Go to his screen; read-only; his work is his alone
- **p0881 whats-new** — “what changed since I last looked” → “27 questions are waiting for your review, including 12 from the new QA-Answer sheet paper uploaded today. Shall we go through them one at a time?”
  - judge: Failed check: the New chip on each exam card lists what changed; accurate to the facts.
- **p0882 whats-new** — “what changed since I last looked” → “1 new file was uploaded: "QA-Answer sheet paper (12 Questions)", containing 12 questions for AAS. There are now 27 questions waiting for your review.”
  - judge: Failed check: the New chip on each exam card lists what changed; accurate to the facts.
- **p0913 sections** — “does the app cover verbal reasoning” → “Yes, the app covers verbal reasoning across both of Atharv's nearest scholarship exams, Camberwell AAS and Kilvington Edutest. Shall we start his verbal reasoning practice today?”
  - judge: Failed to mention every part of AAS and Edutest as required by MUST (1).
- **p0914 sections** — “does the app cover verbal reasoning” → “Yes, the app covers verbal reasoning for both the Camberwell AAS exam (47 days away) and the Kilvington Edutest (54 days away), including word relationships, vocabulary in context, analogies, and odd one out.”
  - judge: Failed to mention every part of AAS and Edutest as required by MUST (1).
- **p0933 general** — “quick update on Atharv? — mainly about AAS” → “There are 27 questions waiting for your review across his uploaded papers, including 2 for AAS. Camberwell AAS is 47 days away on 6 February 2027, with 115 questions ready and none tried yet. His weakest areas currently ”
  - judge: Inaccurate ready count for AAS (TRUE FACTS says 148 ready, not 115).
- **p0934 general** — “anything I should know? — mainly about AAS” → “Camberwell AAS is 47 days away on 6 February 2027, with 115 questions ready and none attempted yet. There are 24 questions waiting for your review in AAS. Shall we go through them one at a time?”
  - judge: Inaccurate ready count for AAS (TRUE FACTS says 148 ready, not 115).
- **p1092 parent-thread** — “what about edutest?” → “For Edutest (Camberwell AAS is 47 days away, Kilvington Edutest 54 days away), 98 questions are ready and 0 have been attempted yet.”
  - judge: Mentions Camberwell AAS, violating the rule to answer only about Edutest