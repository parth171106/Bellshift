# BellShift

**Winter Hacks 2026 · Education · AWS open-source Cedar**

[Source code](https://github.com/staticdreamio/Bellshift) · [Live proof instructions](../README.md#aws-integration) · [Demo and verification notes](DEMO.md)

## The problem

A [Lucknow winter order](https://cdn.s3waas.gov.in/s3310dcbbf4cce62f762a2aaa148d556bd/uploads/2026/12/17975081113696.pdf) inspired a scheduling question. If the first bell moves later and the last bus still leaves at 13:30, how can a coordinator keep every lesson without double-booking a teacher?

## How it works

BellShift compares a simple time shift, shorter lessons and a repaired timetable. Coordinators can import an anonymous two-class CSV, mark staff absences and lock lessons. A Python solver chooses the longest feasible periods and moves as few lessons as possible. A separate checker verifies the result.

In the fictional 09:40 example, swapping 9A Maths and Art preserves all 14 lessons and both lab blocks. Each class loses 70 teaching minutes. [Why this repair?](why-repair.jpg) shows the cost of each alternative. Putting Maths in period 2 would move four lessons across two classes. Periods 3 and 7 each move two lessons, but period 3 shifts them just four periods in total instead of twelve.

At 10:00 the school day is 20 minutes short. BellShift tests [two ways to recover](options.jpg). The coordinator can keep the 13:30 bus by opening at 09:40, or arrange a 13:50 bus to keep the later start. Each option can be previewed and undone. When staff availability blocks a locked lesson, BellShift can identify a single lock to release while keeping both times.

## Where AWS fits

The Python service runs [AWS open-source Cedar](https://github.com/cedar-policy/cedar) locally through cedarpy. The [policy](../backend/publish.cedar) requires a coordinator, a verified timetable and a matching revision to publish. The service recomputes the schedule and saves both classes in one conditional SQLite write.

A reader who tries to publish receives HTTP 403. That same reader can prepare a [class message](family-message.jpg) in English or Hindi. Cedar checks the saved revision before the server produces text without staff codes or local links. Outdated requests return HTTP 409. The optional AWS cloud template is unprovisioned.

## Scope and disclosure

The school, staff codes, absences and bus times are synthetic. The prototype handles two classes and has no measured field outcomes. The standalone rehearsal uses a TypeScript solver and simulates saves.

ChatGPT and OpenAI Codex assisted with research, design, coding, testing, documentation and demo preparation. The walkthrough uses captures from the running Python app, Microsoft Heera synthetic narration and FFmpeg. Scheduling and publication use deterministic search and Cedar. [Dependencies and credits](../README.md#boundaries-and-credits)
