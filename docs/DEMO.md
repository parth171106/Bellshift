# BellShift walkthrough

The 2 minute 52 second video uses captures from the running Python service and synthetic English narration. Every class and staff window is fictional. The school day in the example is 18 December 2026. The server records the actual time of publication separately.

## Follow the demo

Start with an empty school database. For a separate session on Windows set `$env:BELLSHIFT_PORT = '8755'` to an unused port before running `python -u run.py`. Open the printed address in two tabs before publishing. Run `python tools/proof.py` for the six decisions in a temporary database.

| Video | What to try | What to check |
| --- | --- | --- |
| 0:00 | Open the planner at 09:40 with a 13:30 bus. | The 9A Maths teacher is away during period 1 and teaching 9B in period 2. |
| 0:16 | Select **Repair timetable**. | Art and Maths trade places. All 14 lessons and both fixed labs remain. |
| 0:30 | Compare the three strategies. | A plain shift ends at 14:40. Shortening alone leaves a clash. The repair costs each class 70 teaching minutes. |
| 0:40 | Open **Cedar policy & solver details**. | The solver checks 9,216 pairs and finds 6,064 valid ones. A separate checker validates the result. |
| 0:49 | Open **Why this repair?** and inspect periods 2 and 7. | Period 2 needs four moves. Periods 3 and 7 need two each. Period 3 saves eight steps. Closing the comparison leaves the original repair intact. |
| 1:07 | Set the first bell to 10:00. | The day is 20 minutes short. Preview a 13:50 dismissal, undo it, then try 09:40 to keep the bus. No notice has been published. |
| 1:25 | Import the 8A / 8B sample, add Q away from 09:50 to 10:10, and lock both 8A Physics and Art. | Try unlocking 8A P1. Physics moves to period 7 and Art stays in period 3. Use **Undo** to recover the locked draft. |
| 1:48 | Restore the sample, repair it, inspect the Cedar policy and try publishing as a reader. | The server denies the reader with HTTP 403. |
| 2:05 | Review and publish as the coordinator. Try publishing from the second tab. | The receipt shows v0 matched and v1 saved. The older draft gets HTTP 409. |
| 2:27 | Open the family notice. Prepare an English class message. Then choose 9B, switch to Hindi and prepare another copy. | Check the reader's Cedar receipt, revision, break and dismissal. The text can be copied without a local link. Nothing is sent automatically. |

## Verification of the updated build · 19 December 2026

The background browser exercised both time changes, undo, a pinned Maths lesson and the imported Physics example. The server blocked a reader and an outdated coordinator. It saved the approved timetable, prepared both English and Hindi messages and closed a v1 message on refresh when v2 replaced it. At a 390 × 844 viewport the Hindi message showed all seven lessons, the break and the copy button. The independent HTML rehearsal showed the same two time choices, labelled simulated publication and excluded the live message action.

The browser also showed both affected lessons when M and E were absent together. Selecting period 2 for inspection, closing the dialog and publishing retained 9A Maths in period 3 in the saved message. The offline comparison also worked at a 360 × 780 viewport.

The local build passed 40 Python tests. Both solvers agreed on 105 inputs, including 441 period comparisons, 42 blocked days and 35 suggested edits. An independent exhaustive test checked each affected lesson's destinations for all 36 presets. Component checks rendered 315 timetable views and 63 feasible family notices. These are synthetic test cases. No field outcomes were measured.

[Project write-up and AI credits](SUBMISSION.md) · [Event](https://www.wemakedevs.org/aws/winter) · [Rules](https://www.wemakedevs.org/aws/winter/rules)

## Local verification · 18 December 2026

The background browser reached the Python app on loopback with a separate SQLite database. The default repair swapped 9A Maths and Art, kept both lab blocks and ended at 13:30. The 10:00 start was 20 minutes short and recovered at 13:50.

* The reader received HTTP 403. The coordinator saved v1. A second tab with a different teacher window received HTTP 409. **Load latest** restored the first timetable.
* Both the built-in sample and the file picker loaded all 14 rows of `greenfield.csv`. With Q away, Physics moved to period 3. Locking Art moved Physics to period 7. Locking Physics blocked publication. After unlocking Physics and saving v2, the v1 family link showed the new classes and a replacement warning.
* **Custom times** previously suggested 13:50 for a 09:31–13:20 day. The rebuilt app showed “1 minute short” and applied 13:21. The standalone rehearsal also passed this check with simulated saves.
* The live family notice displayed both languages and switched classes. The background browser timed out on **Print / PDF**. A separate rehearsal copy with the print styles applied showed the Hindi 9B lessons, break and revision without controls. Native print preview, pagination and PDF export remain unverified.

### Connection loss and recovery · 19 December 2026

With a v1 link showing v2, a failed refresh previously displayed both an offline warning and a claim that v2 was current. After the fix, stopping the test server kept all seven 8B lessons and the break visible. English and Hindi both warned that the notice might be out of date. Restarting the server and refreshing restored the v2 confirmation and kept the selected class and language.
