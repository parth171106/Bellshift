# BellShift

**The first bell moves to 09:40. The last bus still leaves at 13:30.** BellShift helps a school coordinator keep every lesson, avoid staff clashes and publish one timetable for both classes. Families can read and print the notice in English or Hindi.

![BellShift's repaired timetable with 9A Art in period 1 and Maths in period 3, ending at 13:30](docs/planner.jpg)

**Why move Maths to period 3?** The teacher is away during period 1 and already teaching 9B in period 2. BellShift swaps 9A Maths with Art, keeps both lab blocks fixed and makes the cost explicit. Each class gives up **70 teaching minutes**.

Select **Why this repair?** to compare all seven destinations for a lesson that had a conflict. Each row shows the best timetable for **both classes** if that lesson goes there. A move means one lesson changes period. A step is one period of distance for one lesson.

| Where 9A Maths goes | Lessons moved | Total steps | Effect on the school |
| --- | ---: | ---: | --- |
| Period 2 | 4 | 4 | 9A swaps Maths and Hindi. 9B also has to move Maths and History. |
| **Period 3** | **2** | **4** | Only 9A Maths and Art move, two periods each. |
| Period 7 | 2 | 12 | Maths and PE each move six periods. |

[Inspect the cross-class comparison](docs/why-repair.jpg) · [See the phone layout](docs/why-mobile.jpg)

**What if the school opens at 10:00?** The day is 20 minutes short. BellShift blocks publication and solves two alternatives. Keep the 13:30 bus by opening at 09:40, or keep the 10:00 start and arrange a 13:50 departure. Preview either change and undo it before approval.

![The planner compares an earlier first bell and a later bus, each with two moves](docs/options.jpg)

**Winter Hacks 2026** · [Project summary](docs/SUBMISSION.md) · [AWS open-source Cedar policy](backend/publish.cedar) · [Demo and verification notes](docs/DEMO.md)

A [Lucknow district order dated 17 December 2026](https://cdn.s3waas.gov.in/s3310dcbbf4cce62f762a2aaa148d556bd/uploads/2026/12/17975081113696.pdf) motivates the start after 09:30. We use a fictional school on Friday, 18 December. Its original timetable, staff absences, lab restrictions, dismissal times and lesson-length rules are illustrative. This prototype has no pupil records, school endorsement, attendance record or field-impact data.

## Run the local app

On Windows, run **Start_BellShift.cmd** from a fresh checkout with the prerequisites below. It sets up Cedar, builds the UI if needed and opens the planner on loopback. Keep the terminal open while using the app. Close with Ctrl+C. The first setup from GitHub downloads packages from PyPI and npm.

For a clean checkout use Python 3.12 or 3.13 with pip, Node 22 and npm.

```sh
git clone https://github.com/staticdreamio/Bellshift.git
cd Bellshift
python tools/setup_local.py
cd web
npm ci
npm run build
cd ..
python -u run.py
```

Open [the planner](http://127.0.0.1:8741/) and [the family notice](http://127.0.0.1:8741/notice) on this computer. The SQLite file lives under the ignored .local folder. Set BELLSHIFT_PORT to an unused port for a separate, empty rehearsal school. A local link works on that computer only. **Family message** prepares a copyable English or Hindi text with the class, date, revision, lessons and break. The text leaves out staff codes and local URLs. Copied text is static. BellShift sends no messages.

If the server stops while a family notice is open, the page keeps the last loaded timetable and warns that it may be out of date. After the server restarts, use **Refresh** to check for changes. Opening the link in a new tab requires a running server.

To edit the UI, run the Python service on its default port and run `npm run dev` in web in another terminal. Vite proxies the API. Rebuild before using the Python-served UI again.

## Import a different school day

Open **Import CSV**. Download or try [the sample](examples/greenfield.csv). Import replaces the unsaved draft and clears prior staff absences. Only use fictional subjects and anonymous staff codes. Saved inputs and staff windows are visible through the demo API.

* The UTF-8 file takes up to 3,000 bytes and has five columns in the order `section,period,subject,teacher,locked`.
* Provide two distinct classes with periods 1–7 in each. Use 1–6 alphanumeric characters for a class and 1–8 for staff codes, starting the staff code with a letter. Reuse a code wherever one person teaches multiple lessons.
* Give subjects short English names, up to 20 characters. Use `Lab` for the shared lab. Each class needs two consecutive locked lab periods excluding the 3–4 break boundary. The shared room cannot be occupied by both classes at once. Locked values are true, false, 1 or 0.
* Open **Availability & locks**. For the sample choose staff Q from 09:50 to 10:10. Each window is half-open. The same teacher can have multiple windows, up to six windows across the day. A lock fixes the original period number while the bell times can change.
* Apply and repair. 8A Physics trades with Art. Now lock 8A Art and repair. Physics moves to period 7 instead. Period 6 would send Hindi into the other class's Hindi slot. Lock Physics in period 1 and the solver refuses to publish. Use **Restore sample** to return to the original school.
* The comparison displays the effect of a pure shift, shortening alone and optimised repair. The clash column counts affected lessons, so a double booking can count two. The finish limit is marked by a vertical line. Hatched time is an overrun.

## A two-minute trial

1. Start on **Compressed**. At 09:40, the 9A Maths teacher is unavailable from 09:50 until 10:10. Switching to the original view shows why retaining 40-minute periods would push the finish to 14:40.
2. Press **Repair timetable**, then **Why this repair?**. Select periods 2 and 7. Inspect the extra moves in 9B and the longer swap with PE. Close the comparison. The draft still has 9A Maths in period 3 and ends at 13:30.
3. Open **Cedar policy & solver details** and test a reader publish. The server returns HTTP 403. Inspect the policy. Close the dialog and review the schedule.
4. Open a second planner tab before publishing. In the first tab select **Review & publish**, then **Publish notice**. Open the notice and switch class or language. Try to publish a different draft from the older tab. The server should return HTTP 409 and offer a fresh review.
5. Change the first bell to 10:00 with a 13:30 limit. Try **13:50 dismissal**, then **Undo**. Try **09:40 first bell**. Check the school and bus arrangements before acting on a time change.
6. On the family notice, switch to 9B and Hindi. Open **अभिभावकों के लिए संदेश** to see the reader's Cedar decision and the versioned text. Open a new revision in the planner and publish it. The old message closes when the notice refreshes.

### How the alternatives work

The [solver](backend/solver.py) tries changing one constraint at a time. It looks for the latest earlier start after 09:30, the earliest later dismissal by 15:30 and, if time already fits, one non-lab lesson to unlock. A staff absence can invalidate a time that looks possible on paper. BellShift tests individual minutes for the first bell, skipping equivalent absence patterns, and checks the exact end times for 30, 35 and 40-minute lessons. It never shortens the break or removes an absence.

Among successful unlocks it favours longer lessons, then fewer moves, then timetable order. The live server independently verifies every suggested timetable. Selecting one changes the draft and runs the preview again. None of the suggestions grants permission to change a school's hours or move its bus.

For a different example, load the 8A / 8B CSV, set Q away from 09:50 to 10:10 and lock both 8A Physics and Art. Try unlocking just Physics. It moves to period 7 while Art stays in period 3.

## Engineering

```mermaid
flowchart TD
    A["Coordinator"] --> B["Preview or publish"]
    B --> C["Exact search"]
    C --> D["Independent verifier"]
    D --> E{"Cedar permits publish?"}
    D --> F["Preview and trade-offs"]
    E -->|No| G["Explain rejection"]
    E -->|Yes| H{"Atomic version check"}
    H -->|Conflict| G
    H -->|Success| I["Single day snapshot"]
    I --> J["Bilingual family notice"]
```

The program tries equal periods of 40, 35, then 30 minutes with a 20-minute break after period 3. Each default class has five movable lessons. The shared lab occupies fixed periods 4–5 for 9A and 6–7 for 9B. A lesson ending exactly as a teacher becomes unavailable does not overlap the absence.

There are at most 5! × 5! = 14,400 candidate pairs per duration. Filtering each class before joining leaves 9,216 pairs in the default case. Of those, 6,064 meet the shared-resource constraints. The solver minimises the number of changed cells, then absolute period displacement, then lesson IDs in row order. One move cannot permute a row. A two-cell fix is therefore optimal for this example. The independent checker reconstructs times, subjects, rooms and teachers from the fixture. A separate brute-force test verifies the complete ranking for all 36 presets.

During a preview the solver also keeps the best complete pair for each possible destination of every lesson flagged by the compressed timetable. These comparisons share the original search. Each feasible alternative passes the independent verifier at the selected period length. Unavailable rows distinguish staff absences, fixed lessons, occupied fixed periods and combinations with no valid assignment. The comparison is read-only and stays out of published records.

Runtime grows factorially with movable lessons and exponentially across extra sections. This exact solver is deliberately limited to the two-section case. A district-wide system would need a different model, school-specific data and authenticated identities.

## AWS integration

The [Winter Hacks brief](https://www.wemakedevs.org/aws/winter) lists [Cedar](https://github.com/cedar-policy/cedar) as an AWS open-source option. The app calls the real Cedar engine through [cedarpy 4.12.2](https://pypi.org/project/cedarpy/4.12.2/). The Windows wheel includes cedar-policy 4.12.0. The local path uses no AWS cloud account.

[The Cedar policy](backend/publish.cedar) governs two separate actions.

| Request | Conditions | Result |
| --- | --- | --- |
| Publish a timetable | Coordinator, verified solution and matching revision | Both classes saved in one conditional write |
| Publish as a reader | Wrong role | HTTP 403 |
| Publish an impossible day | Verification fails | HTTP 422 |
| Prepare a family message | Reader, verified published timetable and matching nonzero revision | One class in English or Hindi |
| Publish or prepare a message against a superseded revision | Version mismatch | HTTP 409 with no replacement or message text |

The server derives the role and recomputes the solution on publication. The database checks the version atomically to handle a race after authorisation. A retry of the latest accepted request with the same UUID and body returns its original revision. The publication receipt shows the revision checked before saving. The message receipt shows the published revision checked when the copy was prepared. The reader can see public demo data through the day endpoint. The message policy controls creation of the formatted text and cannot revoke a copy someone already has.

Run **Show_Cedar.cmd** on Windows or use the commands below. The proof uses a temporary database and the actual service. The standalone HTML rehearsal uses a separate browser solver. It simulates revision saves in browser storage and shows the policy text without running Cedar. Use the live Python app and proof in a judging video.

```sh
python tools/proof.py
python -m unittest discover -s tests -v
python tools/check_parity.py
```

The parity command requires web dependencies. It compares 105 scenarios, 441 period choices and 35 suggested edits across blocked cases. It renders 315 React timetable views without launching a browser. Generate a standalone file with `python tools/rehearsal.py BellShift_Preview.html` after building the web app. Live Cedar receipts and family message preparation require the Python app.

Tests cover CSV validation, multiple staff windows, fixed lessons, schedule corruption, minimality, all presets, minute-level boundaries, two simultaneous writers, stale writes, retries, missing credentials, HTTP wire parsing, static assets, Lambda events and a fake DynamoDB table. Run the frontend build first to include the asset test. See [the optional deployment notes](infra/README.md) for the separate cloud path.

## API

| Route | Payload and behaviour |
| --- | --- |
| GET /api/day | Latest version, timestamp, publication and policy receipt. Starts at revision 0. |
| POST /api/import | Accepts a JSON object with one csv string. Returns 14 validated lesson records or an actionable 400 response. No state is changed. |
| POST /api/preview | JSON object with startMin, cutoffMin and block. Use block NONE and supply lessons and an away array of teacher, startMin and endMin objects for custom rules. Returns slots, changes, conflicts, search statistics and policy examples. The placements array compares destinations for affected lessons. The recovery array suggests feasible edits for blocked inputs. |
| POST /api/publish | JSON object with input, expectedVersion and a lowercase canonical UUID requestId. Requires X-Editor-Key. Server recomputes slots. |
| POST /api/message | Accepts only expectedVersion, section and language (en or hi). Verifies the saved schedule and returns text and a Cedar receipt. Reads one snapshot and sends nothing. |
| GET /api/local-session | Loopback demo only. A same-origin request with X-BellShift set to coordinator receives the ephemeral editor token. This route does not exist in Lambda. |

Times are integer minutes after midnight IST. Live input accepts 09:31–10:30 for start and 13:00–15:30 for the latest finish. M1 means 09:50–10:10, M2 means 10:10–10:40 and NONE removes the shared Maths teacher's absence. Each ordinary class has its own room. API errors distinguish bad data (400), forbidden commands (403), stale revisions or reused IDs (409), infeasible publications (422) and service faults (503).

## Boundaries and credits

The local server is a trusted single-computer demo. Anyone at that machine can use the coordinator screen. The reader test sends no key. It is an authorisation demonstration, not identity verification for schools. The family screen supports two dynamic class labels. Common subject names are translated to Hindi and new labels fall back to the original English. The public demo is intended for synthetic data only. A saved PDF cannot update itself. The live notice refreshes on focus, every 15 seconds while visible, or on demand. The application cannot determine whether a government order still applies.

ChatGPT and OpenAI Codex assisted with research, design, code generation, debugging, testing and documentation. There is no runtime LLM or automated legal interpretation. React, React DOM, Scheduler, Lucide and Geist notices are included in [licenses](licenses/). Vite and TypeScript are build tools. Cedar and cedarpy use Apache 2.0. The district source is linked for context. The campus illustration and timetable fixture were made for this project.
