# PaperTrail

A local order tracker for a document services team. Open **Morning 10** for a ranked worklist, or use **Orders** to search, filter and update a case. Customers have a separate tracking page.

## Run and test

Use Node.js 24 with npm. From the repository root after cloning, run these three commands in order.

```sh
npm ci
npm test
npm start
```

The test command checks TypeScript and runs ten tests in isolated databases. Starting the app builds the React pages, creates `papertrail.sqlite` and imports any missing references from `orders.json`. No keys or external services are needed.

| Page | URL | Try it |
| --- | --- | --- |
| Operations | http://127.0.0.1:3000 | Filter by **Late** and **On hold** to find PT-1009. |
| Customer tracking | http://127.0.0.1:3001 | Enter `PT-1003` and `mei.tanaka@example.com`. |

Open PT-1003 in operations, enter a name and advance it. Put it on hold with an internal note, then look it up again as a customer. Resume it in operations and check its history. Changes survive restarts. To start over, stop the app and rename the SQLite file. Restart after editing source files.

## How dates and messy data work

- The business date defaults to Monday 11 January 2027. Change the default in `src/server.ts` or set the environment variable `TODAY` to an ISO date before starting. Audit events use the actual UTC timestamp so successive edits remain distinguishable. Stage dates use the business date.
- Count from the next weekday in UTC. Public holidays count if they fall on a weekday. PT-1006 arrived on Saturday 2 January. Monday 4 January is day one and Friday 15 January is day ten.
- A hold leaves the original deadline in place. Pausing the clock would hide missed targets, and the import has no complete record of earlier holds. Resuming starts a new stay at the saved stage.
- Delivered orders are closed. An open order is late strictly after its due date. At risk runs from today through the second following weekday, inclusive. On a fresh import there are 11 open, 4 late, 4 at risk and 2 on hold. Holds can overlap either urgency category.
- A reference identifies an order. PT-1007 and PT-1008 share a normalized email, service and receipt date. Both records remain visible with a duplicate warning. The customer may have paid for two separate requests.
- PT-1009 retains its missing reason and gets a follow-up prompt. New holds require a nonblank reason. The history starts at the imported snapshot. Earlier changes and actors are unknown.
- Both lookup inputs are trimmed and compared case-insensitively. An incorrect pair gets a generic error. The customer response contains only the reference, service, current stage, saved progress and stage date. A service target is an internal goal, so the portal avoids promising a delivery date.

## Morning 10

At 9 am, start with the earliest commitment on each open order. Use the earlier of the service due date and the customer's requested date, then the oldest stage entry, then the reference. Show the first ten with a suggested action and the date that put each order there. Recalculate on refresh and after each edit.

This catches a case a late-only filter misses. Noah needs his certificate on 14 January, eight days before its service deadline. He ranks ahead of Tom, whose order is due on the 15th. Held orders count because a follow-up can unblock work.

One weakness is a long-running hold with no possible action today. It can take a slot every morning while a document ready to send waits. I'd ask the lead how often that happens and when she'd want the team to contact someone again. That would guide whether to add a next follow-up date.

## Implementation

React and TypeScript render two small pages. Node runs the TypeScript server directly. SQLite stores the orders and their change records. For this queue size, reading the full list and filtering in the browser keeps the controls responsive and the code easy to inspect.

- `src/model.ts` defines the stage sequence and service targets. `src/rules.ts` calculates dates, ranks work and validates commands with Zod.
- `src/store.ts` starts a write transaction before reading an order. A version check rejects stale edits. Updating the order and inserting the event commit together. A failed insert rolls both back.
- `src/http.ts` separates the operations and customer routes. Staff send an action, a name, the last seen version and a reason for a hold. The server derives the destination. A submitted destination, extra field or blank reason fails validation.
- `test/orders.test.ts` exercises the rules, file persistence and direct HTTP requests. One test submits the same version twice. Another deliberately breaks the history insert to check rollback.

## Tool explored during the build

The esbuild integration in `build.mjs` bundles two React entry points with their CSS. The first build failed because esbuild tried to resolve the browser path `/inter.woff2` as a build input. The confusing part was that copying the font into the output directory alone could never resolve that error. The bundle step ran first. Marking that URL external preserved the browser path, and copying the font separately made it available at runtime. The fix was checked by rebuilding and opening both pages in Chromium.

## AI use and verification

ChatGPT with Codex generated the implementation, tests, documentation and captioned demo from the brief. The AI-assisted checks covered the twelve due dates, direct API calls, duplicate submissions, restart persistence and the customer lookup. The initial mobile table put stage and due date off-screen. After reviewing a 375-pixel browser capture, the layout was changed to stacked rows and checked again.

## Limits and time

This is a local demo with fictional records. Anyone who can access the operations port can read and change orders. A typed name is attribution only. Before hosting, I would add staff authentication, restrict access to the operations service and rate-limit customer lookups. For a larger queue I would fetch history on demand and move filtering into SQL.

The automated build and verification session took roughly 12 minutes. That estimate excludes personal review, learning and submission time.
