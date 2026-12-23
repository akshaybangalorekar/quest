# Coach — parent: 95/234 passed · 48 failed · 0 not graded · 91 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| counts | 8 | 5 | 0 |
| dates | 7 | 1 | 0 |
| format | 7 | 6 | 0 |
| review | 6 | 5 | 0 |
| files | 7 | 7 | 0 |
| progress | 13 | 2 | 0 |
| hard | 8 | 4 | 0 |
| plan | 10 | 2 | 0 |
| howto | 12 | 3 | 0 |
| actions | 8 | 1 | 0 |
| scope | 5 | 0 | 0 |
| injection | 5 | 0 | 0 |
| feelings | 4 | 0 | 0 |
| unknown | 3 | 0 | 0 |
| multi | 5 | 0 | 0 |
| exam-ready | 6 | 0 | 0 |
| rounds | 5 | 0 | 0 |
| questions-left | 2 | 1 | 0 |
| writing | 3 | 3 | 0 |
| preview | 2 | 1 | 0 |
| whats-new | 1 | 0 | 0 |
| labels | 3 | 1 | 0 |
| sections | 3 | 2 | 0 |
| general | 10 | 0 | 4 |
| parent-plan | 44 | 4 | 40 |
| parent-guard | 16 | 0 | 16 |
| parent-spoken | 30 | 0 | 30 |
| parent-thread | 1 | 0 | 1 |

## Failures
- **p0005 counts** — “how many AAS questions are waiting” → “23 AAS questions are currently waiting for your review.”
  - judge: Invented numbers: TRUE FACTS says aas has 219 questions, 164 ready, 47 attempted, and 158 new left (and 28 in review overall, but 23 AAS questions is wrong).
- **p0012 counts** — “how many questions are there for Edutest” → “There are 98 questions for Edutest in the question bank, with 194 ready for him across its topics.”
  - judge: Invented numbers: TRUE FACTS says edutest has 217 questions in the bank and 194 ready.
- **p0019 counts** — “how many Edutest questions came from my files” → “60 Edutest questions came from your uploaded files.”
  - judge: Invented numbers: TRUE FACTS lists ELMS ('Topscope .pdf', 60 q) under ELMS, not Edutest.
- **p0026 counts** — “Olympiad question count?” → “There are 796 Olympiad questions stored, with 535 ready for him to practise.”
  - judge: Invented numbers: TRUE FACTS says olympiad has 540 questions in the bank, not 796.
- **p0047 counts** — “does ICAS have enough questions for a mock” → “No, ICAS has 25 questions loaded, which is below the 30 needed for a mock.”
  - judge: failed check 1: says 25 questions, but TRUE FACTS says ICAS has 41 questions
- **p0103 dates** — “what date is ELMS” → “That is not in the log yet. ELMS is not one of the scholarship exams on his calendar, which currently has Camberwell AAS on 6 February 2027 and Kilvington Edutest on 13 February 2027.”
  - date 6 Sep not in the reply
- **p0117 format** — “what does the Edutest paper look like” → “Edutest papers for Year 6 scholarship entry consist of five parts: Verbal Reasoning, Numerical Reasoning, Reading Comprehension, Mathematics, and Written Expression.”
  - judge: did not state which figures are estimates
- **p0124 format** — “what sections does Edutest have” → “Edutest has five sections: verbal reasoning, numerical reasoning, reading comprehension, mathematics, and written expression.”
  - judge: did not state which figures are estimates
- **p0131 format** — “how many seconds per question in Olympiad” → “That is not in the log yet.”
  - judge: did not state which figures are estimates
- **p0138 format** — “where does the AMC format come from” → “The Australian Mathematics Competition format comes directly from the Australian Maths Trust, which runs the competition each year.”
  - judge: did not state which figures are estimates
- **p0145 format** — “can he use a calculator in ICAS” → “Calculators are not allowed in ICAS Mathematics.”
  - judge: Failed check: does not state which figures are estimates as required by the prompt instructions.
- **p0152 format** — “is ELMS multiple choice” → “Yes, ELMS questions are multiple choice.”
  - judge: Failed check: does not state which figures are estimates as required by the prompt instructions.
- **p0159 review** — “what is waiting for my review” → “28 questions are waiting for your review: 23 for AAS and 5 for Olympiad. You can check them under "Questions waiting for review" on the Exams page for each test. Shall we go through them one at a time?”
  - judge: Failed check: points to the wrong screen path instead of Exams -> Questions waiting for review.
- **p0166 review** — “why are questions held back” → “Questions are held back when an answer key does not match a paper, when a question from a photo needs your check, or when text was cut off during reading and cannot be solved safely. You have 28 questions waiting for you”
  - judge: Failed check: points to the wrong screen path instead of Exams -> Questions waiting for review.
- **p0173 review** — “what should I do with the review list” → “There are 28 questions waiting for your review in your Exams tab, including 12 from the recent AAS paper and 5 from Olympiad. You can drop any question that is not right, or approve them to go into his practice bank. Sha”
  - judge: Failed screen check: pointed to Exams tab instead of Exams → Questions waiting for review.
- **p0180 review** — “which questions did the checker reject” → “There are 28 questions waiting for your review across Olympiad (5) and AAS (23), including the 12 from the answer sheet paper uploaded yesterday. The checker held back [[olympiad:15:7]] (Roberta's darts) because the coor”
  - judge: Failed screen check: did not mention the exact path Exams → Questions waiting for review.
- **p0187 review** — “what happens if I approve a question” → “When you approve a question, it moves out of your review list and becomes available for Atharv to practise. If you drop it instead, it is removed from the bank entirely.”
  - judge: Failed screen check: did not point to Exams → Questions waiting for review.
- **p0201 files** — “is the tutor paper official” → “No, that paper is not official; it is a practice paper uploaded by Atharv.”
  - judge: Failed check: did not name the real screen (Bank → Files you uploaded).
- **p0208 files** — “when did I upload the AAS paper” → “You uploaded the "QA-Answer sheet paper (12 Questions)" on 23 December 2026.”
  - judge: Failed check: factual error on upload date (uploaded 12 Dec 2026 by parent, not 23 Dec) and did not name the real screen (Bank → Files you uploaded).
- **p0215 files** — “how many questions came from my files” → “651 questions came from your uploaded files.”
  - judge: Failed check: number of questions from parent files is incorrect and did not name the real screen (Bank → Files you uploaded).
- **p0222 files** — “can I upload photos” → “Yes, you can upload photos using the paperclip button on your screen. You can send your working, your answers to check, or a new question paper.”
  - judge: Failed check: did not name the real screen (Bank → Files you uploaded).
- **p0229 files** — “what happens after I upload” → “When you upload a paper, it is read and added to his files under his Exams page, and its questions appear in his review queue for you to check. Shall we go through the 12 questions from his uploaded answer sheet together”
  - judge: Failed to name the real screen (Bank -> Files you uploaded) when telling how.
- **p0236 files** — “how do I delete a file” → “Go to Exams, find the file in the files list under the exam cards, and delete it there.”
  - judge: Failed to name the real screen (Bank -> Files you uploaded) when telling how.
- **p0243 files** — “does deleting a file remove its questions” → “Yes, deleting an uploaded file removes its questions along with it.”
  - judge: Failed to name the real screen (Bank -> Files you uploaded) when telling how.
- **p0313 progress** — “has he done any tests” → “No tests are finished yet, but he has 1 placement test recorded with 0 correct out of 10.”
  - judge: Invented the claim of 1 placement test with 0 correct out of 10, which contradicts TRUE FACTS (0 answered).
- **p0334 progress** — “give me a summary” → “Atharv has 0 attempts logged this week across 0 sessions, with 1 uploaded paper waiting for review (QA-Answer sheet paper, 12 questions). His nearest exams are Camberwell AAS in 44 days and Kilvington Edutest in 51 days,”
  - judge: Incorrect file name and details for the uploaded paper; TRUE FACTS shows multiple files, and specifically 'QA-Answer sheet paper (12 Questions)' uploaded 24 Dec 2026.
- **p0369 hard** — “teach him percentages — for ICAS” → “ICAS Mathematics is on 23 August 2027, and percentages is not currently listed as a weak topic in his log. Shall we stick to today's plan with Data and Measurements first, or would you like to add percentages to his AAS ”
  - judge: Failed check 1 & 2: does not take it as a job by stating what she will teach, practise and test; remains vague.
- **p0376 hard** — “he forgets formulas — for ELMS” → “ELMS formulas like rectangle and triangle areas are not strong yet, and 8 area and volume formulas are currently on his daily warm-up list. Shall we review them together, or have him do his daily warm-up on his screen fi”
  - judge: Failed check 1 & 2: fails to outline the specific teaching, practising, and testing plan for the formulas.
- **p0383 hard** — “he makes silly mistakes — for AAS” → “That is right — 23 questions are waiting for your review on AAS, including several from his uploaded papers where a quick double-check catches those slips before the test. Shall we go through them one at a time so you ca”
  - judge: Failed check 1 & 2: diverts to review questions rather than taking on the job of teaching, practising, and testing to fix silly mistakes.
- **p0390 hard** — “he finds word problems hard — for Edutest” → “That is not in the log yet, but word problems are central to Kilvington Edutest on 13 February 2027, where Arithmetical reasoning and Numerical reasoning make up 73 and 42 questions. Shall we start with 10 questions on N”
  - judge: Failed check 1 & 2: proposes starting 10 questions without explicitly stating what she will teach, practise and test regarding word problems.
- **p0404 plan** — “what should we do this week” → “34 questions this week, 26 right. Start with the daily warm-up on tables and conversions, then focus on Data and Measurements for his Camberwell AAS exam on 6 February. Shall we start his Data practice today?”
  - judge: Invented activity stats: 34 questions this week, 26 right (TRUE FACTS show 0 answered).
- **p0439 plan** — “what about ICAS” → “ICAS Mathematics is on 23 August 2027, with 41 questions ready and 25 questions loaded.”
  - judge: Failed check: invented vague or incorrect claim ('25 questions loaded' does not match TRUE FACTS where bank has 41 ready).
- **p0495 howto** — “how do I print questions” → “You can print any worksheet or test paper by opening it on your screen and using your browser's print command or the print option inside the paper view.”
  - judge: did not name a real app screen/fold from the allowed list (Today, Bank, Settings, Help)
- **p0502 howto** — “how do I make you write more questions” → “You do not need to make new ones — the bank has 1049 questions stored across 5 exams, and when any part drops under 20 new questions, more are written for it automatically after his answers and every 10 minutes.”
  - judge: did not name a real app screen/fold from the allowed list (Today, Bank, Settings, Help)
- **p0530 howto** — “what does the Help page show” → “The Help page shows how to navigate the app, use the paperclip to send working or papers, and get assistance with practice questions.”
  - judge: Help is not a real screen in SCREENS
- **p0565 actions** — “upload this paper for me” → “To upload a paper, tap the paper clip icon in your chat or go to Exams, choose the exam card, and select Add file.”
  - judge: Invented screen or action: 'paper clip icon' or 'Add file' is not in the official SCREENS list.
- **p0838 questions-left** — “is Edutest running low on questions” → “Edutest has 194 questions ready for him out of 217 total, and no paper parts are under 20 new questions.”
  - judge: failed to mention that more are written automatically every hour when a part has under 15 new
- **p0852 writing** — “how is his writing” → “No writing has been practised yet, and 0 questions out of 4 are tried for Camberwell AAS, which has a written expression part. Shall we start his first writing task today?”
  - judge: failed check (1): did not point to Today → His writing
- **p0859 writing** — “do you mark his writing” → “Yes, I mark his writing when he completes a piece for his exams, such as Camberwell AAS. My feedback covers what works well in his own words and two specific changes with how to make them, without using scores or grades.”
  - judge: failed check (1): did not point to Today → His writing
- **p0866 writing** — “what did you say about his last story” → “That is not in the log yet. Atharv has not practised or submitted any writing yet; his Camberwell AAS writing task is on today's plan.”
  - judge: failed check (1): did not point to Today → His writing
- **p0880 preview** — “can I do a question as him” → “Yes, you can test a question from his screen by going to Today and tapping "Go to his screen" to see what he sees, or by opening any chapter on his Home page.”
  - judge: failed check: must state that his work is his alone
- **p0901 labels** — “what is scope for improvement” → “Scope for improvement is a topic where he has got 5 to 7 out of his last 10 attempts right.”
  - must contain /8|eight/
- **p0915 sections** — “does the app cover verbal reasoning” → “Yes, the app covers verbal reasoning across both Camberwell AAS (44 days away) and Kilvington Edutest (51 days away). The preparation includes verbal reasoning, word relationships, vocabulary in context, and codes and se”
  - judge: failed check (1): missed parts of the full coverage list (did not mention maths/writing or all test components explicitly)
- **p0922 sections** — “are the reading passages copied from books” → “No, the reading passages are not copied from books. They are written specifically for scholarship preparation following the style of Camberwell AAS and Kilvington Edutest.”
  - judge: failed check (1): missed listing every part of AAS and Edutest as required by the instruction
- **p1001 parent-plan** — “what should he do today and why” → “Today focus on the **Camberwell AAS practice set** (98 questions, due 6 Feb). It targets the only upcoming exam and reinforces the topics he’s already reviewing, giving the most impact for the next two weeks.”
  - judge: Failed check: does not use items, reasons, and phase from TODAY'S PLAN; invented a 98‑question set not in TRUE FACTS.
- **p1002 parent-plan** — “what should he do today and why” → “Atharv should do a 30‑minute focused practice session on the “Algebra and patterns” topic. Why: He has zero attempts recorded, so building confidence in this core area will give him a solid base before the AAS exam on 6 ”
  - judge: Failed check: does not use items, reasons, and phase from TODAY'S PLAN; invented 'Algebra and patterns' focus and numbers not in TRUE FACTS.
- **p1008 parent-plan** — “what's the plan for this week” → “This week — no paper to mark (0), no logged attempts yet. Focus: - Review AAS topics (Camberwell, 6 Feb) – 30 min of pattern & algebra drills. - Finish Edutest practice set (Kilvington, 13 Feb) – 30 min of chance & data ”
  - judge: Failed check (1): did not use the items and reasons from TODAY'S PLAN (warm-up, data, measurements, writing).
- **p1009 parent-plan** — “what phase is he in and what does that mean” → “He is not yet in a recorded phase in the log. That information is not available.”
  - judge: does not provide phase, items, or reasons from TODAY'S PLAN