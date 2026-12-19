# BellShift recording plan

Aim for 2 minutes 40 seconds including the optional import demonstration. Use the real Python app. Have the server terminal and two planner tabs ready. Run Show_Cedar.cmd for a separate live proof if a browser window is hard to film. Use full-screen mode, hide bookmarks, silence notifications and keep credentials out of the frame. On a previously used computer, set BELLSHIFT_PORT to another unused port before opening the launcher for a clean school. New ports have their own database.

| Time | On screen | Voiceover |
| --- | --- | --- |
| 0:00–0:14 | Start with the red 9A Maths conflict. Show 09:40 and 13:30, then click Repair. | “Lucknow schools were told to start after nine thirty. Suppose the last bus still leaves at one thirty. Our Maths teacher is unavailable, and the next period is already taken. Watch these two lessons.” |
| 0:14–0:31 | Replay Original, Compressed and Repaired. Show the published order link, with the date visible. Avoid showing contacts or signatures. | “I built BellShift for the school coordinator who has to fix that morning. The order is real. These two classes are fictional. Shifting everything moves dismissal to two forty. Shortening the day alone creates a staff conflict.” |
| 0:31–0:52 | Point to 9A Art and Maths, 9B Maths and the fixed labs. Open solver details. | “Art trades places with Maths. That frees the teacher for both classes. Each class keeps seven lessons, its break and its lab block. The trade-off is seventy fewer teaching minutes per class. For this case the solver checks nine thousand two hundred and sixteen pairs and chooses the smallest change.” |
| 0:52–1:08 | First bell 10:00, dismissal 13:30. Show the refusal. Try 13:50. Then select Restore sample and Repair timetable. | “If I delay the bell another twenty minutes, the minimum day no longer fits. BellShift blocks publication and shows the missing minutes. A later bus would make this possible. I’ll keep our original deadline.” |
| 1:08–1:37 | Open Cedar policy and solver details. Expand the policy, click the live reader test and show HTTP 403. Close, review and publish v1 from tab A. | “AWS open-source Cedar runs on the server. Its policy checks the coordinator, the verified schedule and the current revision. Here’s a real publish request without editing rights. Denied. As coordinator, I review the loss of teaching time. The server recomputes the plan, checks the policy, and writes both classes together.” |
| 1:37–1:58 | In tab B still at v0, change the teacher window, repair and submit the draft. Show the stale message. Optional cut to the proof terminal with 403, 422, 200 and 409. | “This tab still has the old revision. Its change is blocked. Even if two valid requests arrive at once, the database accepts only one write at that version. I tested that race with simultaneous workers.” |
| 1:58–2:20 | Show the v1 family notice. Switch 9A to 9B, then Hindi. End on first bell and dismissal. | “Families see the latest approved times in English or Hindi. The school can print the notice as a PDF. This is a two-class prototype running locally. The next step is to try it with a real coordinator. When winter changes the first bell, families should still know exactly when school ends.” |

### A 20-second proof of flexibility

After the family view, cut to **Import CSV → Try sample 8A / 8B → Load timetable**. Open **Availability & locks**. Add a window for Q from 09:50 to 10:10 and pin Art in 8A period 3. Apply, repair and point to Physics moving from 1 to 7. This is a different school input. The second class already has Hindi at period 1, so period 6 cannot supply a two-cell swap. End on the comparison panel. If this is too long, use a prepared second tab and show the lock change.

Only narrate behaviours visible in the recording. If a network or screen capture fails, shorten the story. Do not use recorded HTML outcomes as the live AWS segment. Do not claim field adoption, school-wide scale or AWS cloud deployment.

## Local verification · 18 December 2026

The background browser reached the Python app on loopback with a separate SQLite database. The default repair swapped 9A Maths and Art, kept both lab blocks and ended at 13:30. The 10:00 start was 20 minutes short and recovered at 13:50.

* The reader received HTTP 403. The coordinator saved v1. A second tab with a different teacher window received HTTP 409. **Load latest** restored the first timetable.
* Both the built-in sample and the file picker loaded all 14 rows of `greenfield.csv`. With Q away, Physics moved to period 3. Locking Art moved Physics to period 7. Locking Physics blocked publication. After unlocking Physics and saving v2, the v1 family link showed the new classes and a replacement warning.
* **Custom times** previously suggested 13:50 for a 09:31–13:20 day. The rebuilt app showed “1 minute short” and applied 13:21. The standalone rehearsal also passed this check with simulated saves.
* The live family notice displayed both languages and switched classes. The background browser timed out on **Print / PDF**. A separate rehearsal copy with the print styles applied showed the Hindi 9B lessons, break and revision without controls. Native print preview, pagination and PDF export remain unverified.

### Connection loss and recovery · 19 December 2026

With a v1 link showing v2, a failed refresh previously displayed both an offline warning and a claim that v2 was current. After the fix, stopping the test server kept all seven 8B lessons and the break visible. English and Hindi both warned that the notice might be out of date. Restarting the server and refreshing restored the v2 confirmation and kept the selected class and language.

## Paste-ready project description

BellShift repairs a school's timetable after a winter late-start order. A 17 December Lucknow order inspired the scenario. In a fictional two-class example, shifting every lesson would miss dismissal by 70 minutes. Shortening lessons alone creates a shared Maths teacher conflict.

A coordinator can import an anonymous two-class CSV, add teacher absences, lock periods and compare the shifted, shortened and repaired plans. An exact search chooses the longest workable periods and minimises moves. A separate checker validates staff, rooms, lessons and fixed lab blocks. The sample needs only a Maths and Art swap. It preserves all 14 lessons while making the loss of teaching minutes explicit. An impossible day is blocked.

I used AWS open-source Cedar through cedarpy to authorise publication. The server verifies each proposed schedule, and a conditional SQLite write prevents competing updates from overwriting one another. Families get one versioned, printable English or Hindi notice. The demo runs locally on synthetic data. A separate TypeScript rehearsal solver matched the Python implementation on 100 test cases.

## AI and source disclosure

I used ChatGPT and OpenAI Codex for research, design, implementation, debugging, tests and documentation. BellShift uses deterministic search and Cedar policy evaluation at runtime. The linked Lucknow order provides the timing context. All school data is synthetic. Third-party dependencies and licences are listed in the repository.

Update this disclosure for any additional tools you actually use. Include a public repository link and a signed-out-accessible YouTube link. The [event page](https://www.wemakedevs.org/aws/winter) and [rules](https://www.wemakedevs.org/aws/winter/rules) govern the entry.
