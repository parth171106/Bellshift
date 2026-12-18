# BellShift development guide

This is a Python and React project. Keep the original two-class fixture available alongside CSV imports. The Python service is authoritative. The standalone HTML uses a separate TypeScript solver and simulated saves. Keep those modes visibly distinct. Use only anonymous demo data.

## Start here

* Read README.md and docs/DEMO.md. The planner starts at 09:40, ends at 13:30, and repairs 9A Maths with Art in two moves. At 10:00 it is 20 minutes short.
* Run `python tools/setup_local.py` for the local binding. In web run `npm install` if needed, then `npm run build`. Run `python -u run.py` from this directory for loopback-only access at http://127.0.0.1:8741/.
* Keep `backend/school.py`, `backend/solver.py`, `backend/verify.py`, `web/src/offline.ts` and the TypeScript types aligned. Read the policy in `backend/publish.cedar`. Do not accept a browser-computed schedule for live publication.
* Check `python -m unittest discover -s tests -v`, `python tools/check_parity.py` and `python tools/proof.py`. The second command needs Node and web dependencies. Rebuild before testing static assets, staging or exporting. Preserve the existing Git history.
* Use the ChatGPT background browser for interactive QA. Leave the user's external browser, mouse and keyboard alone. If browser access fails, report the untested interaction and distinguish component renders from end-to-end checks.
* Optional cloud deployment is described in infra/README.md. No deployment is needed for local Cedar. Keep service keys, local sessions, databases, private project archives and recordings out of commits.
