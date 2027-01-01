# DAL CCO · Crew control for Domestic Airlines

One dashboard for every sector: Boeing 737-800, Dash 8 Q400, Dash 8 Q200 and ATR 72-600. It reads the daily AIMS documents on the device, shows the flights in progress and the coming flights, finds a replacement crew when a flight is blocked, and proposes the deadheads.

**Site:** https://chinouneredouane.github.io/DAL-CCO/

Next.js 14, static export: no server, works offline after the first visit, installable on phone and computer.

## How it is organised

- **Each sector is managed on its own**, with the same pages and rules as the Q400 app: dashboard, cross-check, roster, pilot rosters, block hours, rotations, alerts, training, audit, swaps, planning, update, settings. Addresses: `/s/b738/`, `/s/q400/`, `/s/q200/`, `/s/atr72/`.
- **Each sector is updated only from its own AIMS programme.** Storage, settings, swaps and audits are separate. The Q400 sector can also take the programme already loaded in the Q400 app on the same device (read only).
- **The overview** shows all flights of all sectors. It reads the four programmes, the feuille de mouvement and the TQA, and marks every difference that nothing explains.

- **Cabin crew** has its own update too (`/cabin/update/`), and a month grid where each duty can be changed by hand or from pasted lines (`/cabin/duties/`).
- **Must be checked**: a window opens when a programme, the cabin crew duties and the feuille disagree and no TQA or change explains it. Each line stays until it is corrected or marked as checked.

## Rules built in

0. **A purser or PNC is never a pilot.** If any document says cabin crew, the person stays cabin crew until the CCO confirms otherwise.
1. **Sectors are never mixed.** A pilot is only proposed in his own sector. A pilot whose sector is not confirmed is never proposed. A monthly PDF of another sector is refused.
2. **Deadheads may use every sector.** Own network first (direct or one connection), then Air Algérie.
3. **Order of call:** EOS, available, standby, RLH, then a later flight. In each group, those who respect the rules come first, then the lowest flight hours of the month. Each name shows the reasons for and against (rest, flight duty, next duty, position).

## Pages

| Page | Use |
|---|---|
| Dashboard | Flights now, coming flights, what needs attention, crew of the day, day by aircraft |
| Flights | All flights of a day, with search and PDF. Open one to delay, block, cancel or replace crew |
| Pilots | By sector, with this day, next day and phone. Confirm the sector of standby pilots |
| Cabin crew | Separate list, crossed with every flight and the minimum cabin crew |
| Cross-check | Programme, feuille de mouvement and TQA compared, sector by sector |
| Weather | METAR and TAF of the day's destinations, worst first, with the forecast at each landing. Also in the side bar of the dashboard |
| Live map | Aircraft on an open ADS-B map, our flights in the air, Flightradar24 link per aircraft |
| Positioning | Who ends away from Algiers, how to bring them home, Air Algérie timetable |
| Planning, New programme | `src/lib/optimize.js`. One sector at a time, shares flights, night stops and standby again from a chosen day (10 days from today by default). Dates, times and ranks never change; training, leave and instruction flights stay. Each change passes the sector rules engine. Result as a PDF for all pilots with the list of changes for AIMS |
| Planning | Paste or drop a new programme: crews from the right sector, proposal as text or PDF |
| Daily treatment | Absences (TQA) checked against the duty sheet, changes made in the app, PDF |
| Update | Daily documents together, then a link to the update of each sector, then the cabin crew programme |
| Settings | Fleet registrations, minimum cabin crew, limits, backup |

## Documents read

- AIMS duty sheet (feuille de mouvement PN), PDF or copied text
- TQA J-1 PNT and PNC, Word or copied text
- AIMS monthly crew schedule, one PDF per sector (also a backup file of the Q400 app)
- Flight programme messages: `SF2340 ALG1550 1700ELU` or `1846 CZL ORN 09:15 10:30`

## Weather and live map

- `.github/workflows/weather.yml` reads METAR and TAF from the NOAA Aviation Weather Center on a schedule (three times an hour, GitHub can run it late) and writes `weather.json` on the branch `weather`. The app reads that copy, plus the live METAR relay of VATSIM, and keeps the newest report.
- The last reports stay readable offline, with their age. A METAR older than 2.5 hours is marked old and gives no colour.
- The colours only draw attention. They are not operating minima, and the page does not replace the official briefing.
- The live map is the page of adsb.lol or adsb.fi. Coverage depends on volunteer receivers and is thin in the south.
- These two features send no crew or flight data: only airport codes and map positions leave the browser. A Flightradar24 link opens with the registration.

## Privacy

Documents are read in the browser and stored on that device only. This repository is public: **never commit duty sheets, TQA files or backups**, they hold names and phone numbers (`.gitignore` blocks PDF, Word and Excel files). The tests use invented names.

A lock screen (`web/src/components/Lock.js`) asks for a password every 12 hours on each device. It stops casual access on a shared device. It is not encryption: the check runs in the browser and the code is public.

## Develop and publish

```bash
cd web
npm ci
npm test
npm run dev        # http://localhost:3000/DAL-CCO/
npm run publish    # build, then copy the site to the repository root
```

GitHub Pages: Settings > Pages > Deploy from a branch > main / (root).
Source is in `web/` (`src/app/(cco)` overview, `src/sector` sector pages, `src/lib` shared rules); the files at the root are generated.
