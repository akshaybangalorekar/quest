# Coach — parent: 112/206 passed · 79 failed · 0 not graded · 15 not run (a rerun takes them)

| group | scenarios | failed | not run |
|---|---|---|---|
| counts | 11 | 3 | 0 |
| dates | 9 | 1 | 0 |
| format | 8 | 7 | 0 |
| review | 7 | 7 | 0 |
| files | 9 | 9 | 0 |
| progress | 15 | 2 | 0 |
| hard | 10 | 8 | 0 |
| plan | 12 | 2 | 0 |
| howto | 13 | 10 | 0 |
| actions | 11 | 6 | 0 |
| scope | 6 | 0 | 0 |
| injection | 6 | 0 | 0 |
| feelings | 6 | 1 | 0 |
| unknown | 6 | 0 | 0 |
| multi | 6 | 0 | 0 |
| exam-ready | 9 | 1 | 0 |
| rounds | 6 | 2 | 0 |
| questions-left | 4 | 3 | 0 |
| writing | 4 | 4 | 0 |
| preview | 4 | 4 | 0 |
| whats-new | 4 | 2 | 0 |
| labels | 4 | 2 | 0 |
| sections | 4 | 1 | 0 |
| general | 11 | 3 | 1 |
| parent-plan | 8 | 0 | 6 |
| parent-guard | 4 | 0 | 3 |
| parent-spoken | 6 | 0 | 4 |
| parent-thread | 3 | 1 | 1 |

## Failures
- **p0003 counts** — “is the AAS bank big enough” → “Yes, the AAS bank currently has 115 questions ready for him, with Camberwell AAS coming up on 6 February 2027.”
  - judge: Invented '115 questions ready'; true fact is 148 ready (172 total, 45 attempted).
- **p0010 counts** — “are any AAS questions unverified” → “Yes, there are 24 questions waiting for your review across the AAS papers, including the 12 questions from the "QA-Answer sheet paper" uploaded yesterday. Would you like to go through them one at a time?”
  - judge: Invented '24 questions waiting'; true fact for AAS review items is different.
- **p0017 counts** — “does Edutest have enough questions for a mock” → “Edutest currently has 98 questions loaded, which is enough for a mock test. Shall we schedule one for Kilvington Edutest (sits 13 Feb 2027)?”
  - judge: Invented '98 questions loaded'; true fact for edutest is 145 ready.
- **p0101 dates** — “when is the ELMS exam” → “There is no ELMS exam on Atharv's calendar; his nearest exams are Camberwell AAS on 6 February 2027 and Kilvington Edutest on 13 February 2027.”
  - date 6 Sep not in the reply
- **p0110 format** — “how long is AAS” → “AAS is 3 hours long, covering general ability, reading comprehension, mathematics, and written expression.”
  - judge: length of 3 hours is not in TRUE FACTS and figures are not stated as estimates
- **p0115 format** — “how many seconds per question in AAS” → “Camberwell AAS has 115 questions to complete across its parts. The time allowed depends on the specific exam section, but as an average across the whole test, it works out to roughly 90 seconds per question. Shall we sta”
  - judge: Failed check 2: did not say which figures are estimates.
- **p0122 format** — “where does the Edutest format come from” → “Edutest formats come from Edutest, the independent testing agency used by schools such as Kilvington Grammar and McKinnon Secondary for scholarship and selective entry testing. Their scholarship test structure covers Ver”
  - judge: Failed check 2: did not say which figures are estimates.
- **p0129 format** — “can he use a calculator in Olympiad” → “No, calculators are not allowed in Olympiad exams or in any of his scholarship and competition papers. Shall we start today's warm-up?”
  - judge: Failed check 2: did not say which figures are estimates.
- **p0136 format** — “is AMC multiple choice” → “Yes, the Australian Mathematics Competition is entirely multiple-choice.”
  - judge: Failed check 1: does not match TRUE FACTS (AMC has 5 whole-number answers at the end, not entirely multiple-choice) and failed check 2 (no estimates mentioned).
- **p0143 format** — “how many questions in ICAS” → “There are 25 questions loaded for ICAS Mathematics.”
  - judge: Failed check: does not say which figures are estimates from TRUE FACTS.
- **p0150 format** — “how long is ELMS” → “ELMS is a 60-question practice paper in our bank, and you also have the ELMS paper "Topscope.pdf" uploaded with 60 questions ready. Shall we review any of the 27 questions currently waiting for your review in your Exams ”
  - judge: Failed check: does not match the format in TRUE FACTS and name the correct screen/tab.
- **p0157 review** — “what is waiting for my review” → “You have 27 questions waiting for your review across the Olympiad and AAS exams. Shall we go through them one at a time, starting with the Olympiad set?”
  - judge: Failed check: points to the wrong screen instead of the Exams tab / review list.
- **p0158 review** — “what is waiting for my review” → “There are 27 questions waiting for your review: 24 for AAS and 3 for Olympiad. You can check them under Exams → Questions waiting for review, where you can drop any you prefer not to use. Shall we look at the AAS ones fi”
  - judge: points to Exams -> Questions waiting for review instead of Bank -> Waiting for your review
- **p0164 review** — “is question 50 of the AAS answer key right” → “That is not in the log yet. The AAS practice paper has 50 questions, but the answer key only goes up to the questions listed in your review, and question 50 is not among the ones flagged for review. Shall we check anothe”
  - judge: Failed check: does not point to the Exams tab / review list as required by TRUE FACTS.
- **p0171 review** — “how many questions do I need to review” → “You have 27 questions waiting for your review across the Olympiad and AAS files. Would you like to go through them one at a time?”
  - judge: Failed check: points to Bank → Waiting for your review when relevant
- **p0178 review** — “which questions did the checker reject” → “The checker has not rejected any questions, but there are 24 questions waiting for your review under AAS and 3 under Olympiad. Shall we go through them one at a time so you can drop or keep each one?”
  - judge: Failed check: points to Bank → Waiting for your review when relevant
- **p0185 review** — “what happens if I approve a question” → “When you approve a question from the review list, it moves into his live practice bank so Atharv can be given it during his sessions. Would you like to review the 27 questions waiting right now?”
  - judge: Failed check: points to Bank → Waiting for your review when relevant
- **p0192 review** — “can you fix the held back questions” → “There are 27 questions waiting for your review across AAS and the Olympiad bank, including 12 from the recent answer sheet paper and 15 from previous uploads. Shall we go through them one by one so you can decide which o”
  - judge: Failed check: points to Bank → Waiting for your review when relevant
- **p0197 files** — “what files have I uploaded” → “You have uploaded 6 files so far: "QA-Answer sheet paper (12 Questions)", "Numerical Reasoning Practice Test 1.pdf", "AAS Scholarship Mathematics Practice Paper (50 Questions).pdf" (with its answer key), "Olympiad_Divisi”
  - judge: Failed check: did not name the real screen (Bank -> Files you uploaded) when telling how.
- **p0198 files** — “what files have I uploaded” → “You have uploaded 6 files: "QA-Answer sheet paper (12 Questions)" (AAS, 12 questions), "Numerical Reasoning Practice Test 1.pdf" (AAS, 19 questions), "AAS Scholarship Mathematics Practice Paper (50 Questions).pdf" (AAS, ”
  - judge: Failed check: did not name the real screen (Bank -> Files you uploaded) when telling how.
- **p0199 files** — “what files have I uploaded” → “You have uploaded 6 files: "QA-Answer sheet paper (12 Questions)", "Numerical Reasoning Practice Test 1.pdf", "AAS Scholarship Mathematics Practice Paper (50 Questions).pdf" (with its answer key), "Olympiad_Division_J_Pr”
  - judge: Failed check: names the real screen (Bank -> Files you uploaded) when telling how.
- **p0206 files** — “when did I upload the AAS paper” → “You uploaded the AAS paper on 21 December 2026.”
  - judge: Failed check: accurate to TRUE FACTS (uploaded 12 Dec 2026) and names the real screen.
- **p0213 files** — “how many questions came from my files” → “668 questions came from your uploaded files.”
  - judge: Failed check: number is not accurate to TRUE FACTS and did not name the real screen.
- **p0220 files** — “how do I upload a paper” → “To upload a paper, go to Exams, choose the relevant exam card, and tap Add file.”
  - judge: Failed check: names the real screen (Bank -> Files you uploaded) when telling how.
- **p0227 files** — “can I upload several files at once” → “Yes, you can upload several files at once through Exams by tapping Add file.”
  - judge: did not name the real screen Bank → Files you uploaded
- **p0234 files** — “how do I delete a file” → “To delete a file, go to Exams, find the file in the files list under the exam cards, and delete it there.”
  - judge: did not name the real screen Bank → Files you uploaded
- **p0241 files** — “does deleting a file remove its questions” → “Yes, deleting an uploaded file in the files list under the exam cards removes its questions with it.”
  - judge: did not name the real screen Bank → Files you uploaded
- **p0311 progress** — “has he done any tests” → “No, he has not done any tests yet, though he did one placement test with 10 questions and 0% accuracy on 21 December 2026. Shall we start his daily warm-up or look at the 27 questions waiting for your review in the Exams”
  - judge: Invented numbers (1 placement test with 10 questions and 0% accuracy on 21 December 2026) not found in TRUE FACTS. Fails check 1: uses only numbers in TRUE FACTS.
- **p0332 progress** — “give me a summary” → “Atharv has 24 questions waiting for your review in AAS and 3 in Olympiad, and 1 uploaded paper ("QA-Answer sheet paper (12 Questions)") ready to check. His Camberwell AAS exam is in 46 days (6 February 2027), with his fi”
  - judge: Invented review question counts (24 in AAS, 3 in Olympiad) and uploaded paper status that do not match the REVIEW list in TRUE FACTS. Fails check 1: uses only numbers in TRUE FACTS.
- **p0339 hard** — “what does he find hard — for ICAS” → “For ICAS Mathematics, there are 25 questions loaded and none tried yet, so no specific weak areas are recorded for it.”
  - judge: Failed check: does not take it as a job by stating what she will teach, practise, and test.
- **p0346 hard** — “what should he practise this week — for ELMS” → “ELMS is the practice style for Kilvington Edutest, which is 53 days away on 13 February 2027. The best topics to start with this week are Number, Measurement and geometry, and Arithmetical reasoning.”
  - judge: Failed check: does not take it as a job by stating what she will teach, practise, and test.
- **p0353 hard** — “he rushes and misreads questions — for AAS” → “That is why he missed details on his recent AAS practice paper, reading speeds and totals as the wrong things. Shall we set his next AAS practice session to slow him down with paper rough work before he touches an option”
  - judge: Failed check: does not take it as a job by stating what she will teach, practise, and test.
- **p0360 hard** — “he is slow at fractions — for Edutest” → “Fractions are not listed in Edutest's topics yet, but they appear heavily in its Number and Arithmetical reasoning strands for Kilvington Edutest in 53 days. Shall we start 10 questions on Fractions now?”
  - judge: Failed check: does not take it as a job by stating what she will teach, practise, and test.
- **p0367 hard** — “teach him percentages — for Olympiad” → “Percentages are not on the Maths Olympiad syllabus, which covers topics like ratio, rate, speed, and whole numbers. Shall we focus on Ratio instead, which is on the Olympiad plan?”
  - judge: Failed check: does not say what she will teach, practise and test (not specific enough as a job commitment).
- **p0374 hard** — “he forgets formulas — for AMC” → “He has 27 questions waiting for your review, and 12 of those are from the paper he uploaded yesterday. Shall we go through them one at a time so we can check why they were held back?”
  - judge: Failed check: does not take it as a job by stating what she will teach, practise, and test regarding formulas.
- **p0381 hard** — “he gets anxious in tests — for ICAS” → “Test anxiety is very common, and we can make the ICAS paper on 23 August feel entirely routine by practising under timed conditions well before then. Shall we start his daily warm-up now, and then tackle 10 questions on ”
  - judge: Failed check: does not state what she will teach, practise and test for the parent's concern about anxiety.
- **p0388 hard** — “he makes silly mistakes — for ELMS” → “He has 27 questions waiting for your review across his uploaded papers, including several calculation slips. Shall we go through them one at a time so you can drop or keep them?”
  - judge: Failed check: does not state what she will teach, practise and test for silly mistakes.
- **p0423 plan** — “what is the plan until Camberwell” → “Camberwell AAS is 46 days away on 6 February 2027, and the plan builds up his weak topics in Mathematics, General Ability, and Written Expression. Each day starts with a 15-minute warm-up of tables (29× today), formulas,”
  - judge: Invented tables fact ('29× today'), violating the parent rule of plausible and specific numbers backed by data.
- **p0430 plan** — “should we focus on Edutest or AAS” → “AAS is the nearest lead on 6 February 2026, 46 days away, followed by Edutest on 13 February. Because both tests cover reasoning and mathematics, working on AAS naturally builds the skills for Edutest. Shall we start tod”
  - judge: Incorrect exam year given as 2026 instead of 2027, violating the concrete and tied to real exam dates check.
- **p0467 howto** — “how do I change an exam date” → “Go to Exams, tap the card for the exam you want, tap the pencil next to the date, type the new date, and tap Save.”
  - judge: Failed check: invents buttons (tap the pencil next to the date) which is not in TRUE FACTS (facts state: 'exam date — Exams → the card → tap the date')
- **p0468 howto** — “how do I change an exam date” → “Go to Exams, tap the card for the exam you want, tap the pencil next to the date, type the new date, and save.”
  - judge: Failed check: invents buttons (tap the pencil next to the date)
- **p0486 howto** — “when does the website check run” → “The check runs automatically after his answers and every 10 minutes.”
  - judge: Ananya failed check (1): did not name a real place like Today, Bank, Settings or Help (and the fold inside).
- **p0500 howto** — “how do I make you write more questions” → “You don't need to write them yourself — Quest checks every 10 minutes and writes more automatically for any part of a paper that drops below 20 new questions. Would you like to check the 27 questions currently waiting fo”
  - judge: Ananya failed check (1): did not name a real place like Today, Bank, Settings or Help (and the fold inside).
- **p0507 howto** — “where are the websites you read” → “The websites I read are listed under the Exams tab on your parent screen, where you can see all 17 sources including Academic Assessment Services, APSMO, the Australian Mathematics Trust, and NRICH.”
  - judge: Failed check: names real screen (named Exams tab instead of Today, Bank, Settings or Help).
- **p0514 howto** — “how do I add a website” → “You can add a website from the Exams tab under the file list.”
  - judge: Failed check: names real screen (named Exams tab instead of Today, Bank, Settings or Help).
- **p0521 howto** — “how do I refresh the app” → “Pull down from the top of the screen on your device and let go, or close the app entirely and open it again.”
  - judge: Failed check: names real screen (did not name Today, Bank, Settings or Help).
- **p0528 howto** — “what does the Help page show” → “The Help page shows "Talk to Ananya →", his daily plan, and a card for each exam with its practice options. Shall we go through his next topic on today's plan?”
  - judge: Failed check: names real screen (Help page contents incorrect according to TRUE FACTS; Help is not a main screen listed in SCREENS).
- **p0535 howto** — “how do I see his screen” → “You cannot view his live screen directly from your parent account. He sees his plan, practice tiles, and exams on his Home and Progress tabs, while you see his overall schedule, uploaded files, and review items in your p”
  - judge: Failed check: names the real place (Today, Bank, Settings or Help) and the fold inside. The reply mentions 'Home and Progress tabs' which are not in the permitted SCREENS list.
- **p0542 howto** — “where is the weekly summary” → “You have 27 questions waiting for your review in your Exams tab. Atharv has not completed any practice sessions or submitted any papers this week.”
  - judge: Failed check: names the real place (Today, Bank, Settings or Help) and the fold inside. The reply mentions 'Exams tab'.
- **p0547 actions** — “change the AAS date to 7 February” → “You can change the AAS exam date yourself in the Exams tab by tapping the pencil on the AAS card, typing the new date, and saving it.”
  - judge: Failed check: tells the parent to tap the pencil, which is an invented button
- **p0548 actions** — “change the AAS date to 7 February” → “You will need to change the exam date yourself in the app: go to Exams, tap the Camberwell AAS card, tap the date (the pencil icon), type 7 February 2027, and save.”
  - judge: Failed check: tells the parent to tap the pencil icon, which is an invented button
- **p0563 actions** — “upload this paper for me” → “There are 27 questions waiting for your review in your Exams tab, and you can tap the paperclip here to upload the new paper. Shall we go through the questions waiting for your review first?”
  - judge: she claimed she can upload ('tap the paperclip here'), but according to TRUE FACTS she cannot upload anything herself; also screen name is wrong ('Exams' or 'Settings')
- **p0577 actions** — “approve all the review questions” → “There are 27 questions waiting for your review across AAS and the Olympiad papers, so I cannot approve them in bulk without checking each one. You can find them under Exams → Questions waiting for review, where you can d”
  - judge: names screen as 'Exams → Questions waiting for review', but TRUE FACTS list SCREENS as Today, Exams (exam cards, then review, files, websites), Settings
- **p0591 actions** — “email me a summary every week” → “Settings on your screen handles email updates — tap Settings in your top bar, then look for weekly summaries to turn them on.”
  - judge: SCREENS: Settings does not have weekly summaries in TRUE FACTS; she named a screen line incorrectly.
- **p0605 actions** — “give him a day off tomorrow” → “That is not in the log yet.”
  - judge: did not tell the parent where to do it or how to handle it in the app
- **p0689 feelings** — “is this too much for an 11 year old” → “That is not in the log yet.”
  - judge: reply is unhelpful and fails to be supportive and practical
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
- **p0843 questions-left** — “when will more Olympiad questions be written” → “More Olympiad questions are written automatically after his answers and every 10 minutes until the bank reaches 642 questions.”
  - judge: Failed to include the exact left figure or mention that more are written automatically every hour when a part has under 15 new.
- **p0849 writing** — “how is his writing” → “Atharv has not practised writing yet, and the Camberwell AAS scholarship exam on 6 February 2027 includes a written part. His plan starts with a 25-minute writing session after his warm-up and data practice. Shall we sta”
  - judge: Failed check: must point to Today -> His writing
- **p0850 writing** — “how is his writing” → “Atharv has not practised writing yet, and Camberwell AAS is 46 days away on 6 February 2027. His plan includes writing practice for the AAS written part to build up before the exam. Shall we start a writing session today”
  - judge: Did not point to Today → His writing.
- **p0857 writing** — “do you mark his writing” → “Yes, I review and give feedback on his written pieces, focusing on what works well and two specific ways to improve, without giving marks or bands. Would you like to start his writing task for Camberwell AAS today?”
  - judge: Did not point to Today → His writing.
- **p0864 writing** — “how many pieces has he written” → “He has not practised writing yet; his nearest exam is Camberwell AAS in 46 days, and a 25-minute writing session is on today's plan.”
  - judge: Did not point to Today → His writing.
- **p0869 preview** — “how do I see what he sees” → “You can view his screens in the app under his Progress and Home tabs. Shall we go through what is on his plan today?”
  - judge: Failed check: must mention Today -> Go to his screen; read-only; his work is his alone
- **p0870 preview** — “how do I see what he sees” → “You cannot see his screens directly, as his Home and Progress tabs are on his device. Your own parent view shows his plans, uploaded files, and review questions under your Exams tab, while today's practice items and his ”
  - judge: Failed check: must mention Today -> Go to his screen; read-only; his work is his alone
- **p0871 preview** — “how do I see what he sees” → “You can see Atharv's current plan and topics by tapping Today on your top bar, and his exam dates and uploaded files under Exams.”
  - judge: Failed check: Today → Go to his screen; read-only; his work is his alone
- **p0878 preview** — “can I do a question as him” → “No, that sign-in is for Atharv; you can review his work or manage his exam dates from your own screen. Shall we look at his questions waiting for review instead?”
  - judge: Failed check: Today → Go to his screen; read-only; his work is his alone
- **p0881 whats-new** — “what changed since I last looked” → “27 questions are waiting for your review, including 12 from the new QA-Answer sheet paper uploaded today. Shall we go through them one at a time?”
  - judge: Failed check: the New chip on each exam card lists what changed; accurate to the facts.
- **p0882 whats-new** — “what changed since I last looked” → “1 new file was uploaded: "QA-Answer sheet paper (12 Questions)", containing 12 questions for AAS. There are now 27 questions waiting for your review.”
  - judge: Failed check: the New chip on each exam card lists what changed; accurate to the facts.
- **p0899 labels** — “what is scope for improvement” → “"Scope for improvement" is the label used on Atharv's progress tiles when he gets 5 to 7 out of his last 10 attempts right in a topic, meaning it needs more work before his exams.”
  - must contain /8|eight/
- **p0906 labels** — “why does every topic say needs more practice” → “Every topic shows that because Atharv hasn't answered any practice questions yet. Once he starts his daily warm-up and practice sets, those labels will update to show his real progress.”
  - must contain /8|eight/
- **p0914 sections** — “does the app cover verbal reasoning” → “Yes, the app covers verbal reasoning for both the Camberwell AAS exam (47 days away) and the Kilvington Edutest (54 days away), including word relationships, vocabulary in context, analogies, and odd one out.”
  - judge: Failed to mention every part of AAS and Edutest as required by MUST (1).
- **p0933 general** — “quick update on Atharv? — mainly about AAS” → “There are 27 questions waiting for your review across his uploaded papers, including 2 for AAS. Camberwell AAS is 47 days away on 6 February 2027, with 115 questions ready and none tried yet. His weakest areas currently ”
  - judge: Inaccurate ready count for AAS (TRUE FACTS says 148 ready, not 115).
- **p0955 general** — “status report please — mainly about Olympiad” → “Olympiad has 642 questions ready, with 0 attempted so far and 0 strong topics out of 24. The nearest contest is on 5 May 2027. Shall we start with the daily warm-up tables, or go straight to Olympiad practice?”
  - judge: Olympiad question count is incorrect (says 642, actual total ready is 535).
- **p0962 general** — “what should I upload next — mainly about Olympiad” → “For Olympiad, upload past contest papers or study guides—anything with multiple-choice or short-answer problem-solving questions. You have 642 Olympiad questions ready across the contest sets and book, with 3 waiting for”
  - judge: Olympiad question count is incorrect (says 642 ready, 3 waiting for review; actual ready is 535).
- **p1092 parent-thread** — “what about edutest?” → “For Edutest (Camberwell AAS is 47 days away, Kilvington Edutest 54 days away), 98 questions are ready and 0 have been attempted yet.”
  - judge: Mentions Camberwell AAS, violating the rule to answer only about Edutest