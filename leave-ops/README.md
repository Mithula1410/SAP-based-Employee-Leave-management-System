# Orbit · Leave Operations

## Using the workspace

- Choose Maya Sen or Arjun Rao in the upper-right demo selector. The server saves records in SQLite. The standalone Preview.html uses temporary data and simulated checks.
- Select a status in the chart or a manager metric to filter the register. Open the calendar to move between weeks. Select a colored absence to review the request. CSV export follows the current search, status and sort order.
- As Maya, open a pending request and choose Edit request to change dates, type or reason. The server recalculates working days and replaces the reservation. Add a message for the reviewer.
- Switch to Arjun and choose Activity > Messages. Select the message to open its request. Messages are visible to both participants. Use the decision note box to reply or record a decision. For overlapping approved leave, include a coverage plan.
- Pending requests accept messages and edits. Each increments the revision. If another user changed the request, refresh before trying again. Activity is a history of events. The demo does not send email or push notifications.

The custom dashboard in app uses native HTML, CSS and JavaScript. It uses the Node/SQLite API locally or the CAP service when deployed. Fiori elements remains a separate read-only register. SAP tenant verification is pending.

For SAP approval checks see [SAP setup](SAP-SETUP.md). The local server and Preview.html simulate read-only SAP checks. The CAP service uses named destinations by default. For local CAP development with fixtures, set LEAVE_SIMULATE=1 before starting cds watch.

A staffing decision is the center of this demo. Maya has requested three working days. Nina is already on leave for two of them. Arjun can approve Maya's request once he records how the team will cover the overlap.

## Start here

- **Full local stack:** run `node local/server.js` in this directory with Node 24 or 26. Visit http://127.0.0.1:4317. On Windows you can also double-click **Start demo.cmd**. If the server is already running, use the link. No package download is needed.
- **Presentation fallback:** open **Preview.html** directly in a modern browser. The same interface and policy run entirely in that tab. Reloading restores fictional data.
- **SAP implementation:** the CAP service and Fiori elements register require the SAP dependencies below. They have not been compiled or deployed in this environment.

Never enter real HR records. The loopback server has a deliberately switchable identity and a reset button. It is for one presenter on one machine. Its SQLite file is local/demo.sqlite. Reset replaces demo records. The SAP service has no identity switch or reset endpoint.

## Three-minute interview walkthrough

1. Start as Arjun Rao. The queue has three pending requests and one coverage conflict. Point out Maya and Nina in the same week. Select Review for Maya.
2. Try Approve with an empty note. The server requires a plan. Enter “Dev covers the release handover on Tuesday and Wednesday.” Approve. Two requests remain pending.
3. Switch to Maya Sen. Open the approved request to see the note, decision time and reviewer. The days moved from reserved to approved. Available days stay the same because submission already reserved them.
4. Request a future weekday outside Maya's existing leave. Submit it and refresh. The row persists in SQLite. Withdraw it and show the released balance. Filter by Withdrawn and export a CSV. The export omits reasons and decision notes.
5. Explain the concurrency test. Two reviewers can have an old copy of the same row. The server checks revision and pending state. The first decision wins and the second receives a conflict. A second audit event is never written for the losing decision.

The sample calendar uses future dates relative to launch. Dates are inclusive and use UTC. The balance year selector controls employee metrics. Request history covers all years. Both leave types use one annual allowance. Public holidays, part days, regional calendars and multi-step approvals are outside this version.

## Architecture

```mermaid
flowchart LR
  A[Operations dashboard] --> B[Local Node HTTP API]
  B --> C[(SQLite)]
  A --> D[SAP CAP OData V4]
  E[SAPUI5 Fiori elements register] --> D
  D --> F[(HANA Cloud HDI)]
  G[AppRouter and XSUAA] --> D
  B --> H[Shared leave policy]
  D --> H
```

**lib/policy.js** owns eligibility, reservations, overlap and transitions. A pending request may become Approved, Rejected or Withdrawn once. Approval consumes a reservation. Rejection and withdrawal release it. A coverage conflict is an approved absence on at least one shared weekday.

**local/server.js** wraps the read, decision, row write and event insert in one SQLite transaction. The demo stores JSON payloads in two tables. **srv/leave.js** uses a separate relational CDS schema and CAP request transaction. The HANA path locks the team row before checking capacity and uses a conditional update for a stale revision. This deliberately trades write throughput for simple team-level coordination.

**app/index.html** is the custom dashboard shared by both backends. **app/inbox/** is a separate SAPUI5 Fiori elements list report and object page for read-only inspection. **app/annotations.cds** defines its columns, filters and detail fields. The dashboard handles decisions. The original ABAP RAP code in ../src stays separate. CAP reads approved absences from the separate RAP overlap service. Decisions stay in CAP.

## SAP development path

In SAP Business Application Studio or a Node development environment with npm access, open this directory and run the following commands.

```sh
npm install
npx cds compile srv --to edmx
npm run sap
```

Use http://localhost:4004/index.html for the dashboard and http://localhost:4004/inbox/index.html for the Fiori register. The UI5 bootstrap requires internet access. Use separate browser profiles for maya and arjun. Both mock passwords are demo. Test data in test/data contains profiles only. Create the first request as Maya and refresh as Arjun. In a fresh disposable development database, run `node test/cap-smoke.js` once to check submission, access denial, approval, stale decisions and audit retrieval.

| OData V4 operation under /odata/v4/leave/ | Purpose |
| --- | --- |
| GET profile() | Current employee, team and allowance |
| GET Requests and GET Events | Scoped reads for owner or assigned manager |
| POST submit | Accept kind, startsOn, endsOn and optional reason |
| POST approve or reject | Require manager role, assignment, ID and revision |
| POST revise | Owner updates dates, type and reason for a pending revision |
| POST comment | Assigned reviewer or owner posts a note for a pending revision |
| POST withdraw | Pending owner only, with ID and revision |

The MTA descriptor is a deployment starting point for Cloud Foundry. Run `mbt build` after resolving packages and validating the service. The build stages the web files for AppRouter, a Node service and HDI deployer. Review the generated archive before deploying to a development space. Provision HANA Cloud and XSUAA entitlements, configure role collections, and load Teams and People using actual identity IDs. Each reviewer must be in the same team and have both scopes. Test authorization, CSRF, concurrent writes, data retention and query performance in the target tenant. The proof of concept reads a team's history for decisions. For scale, filter by date range in SQL and index team, owner, status and dates.

## Verification

- `node --test test/leave.test.js` runs the policy and request-handler tests with a temporary database. The handler test dispatches requests in process and checks a restart. It does not cover a live network connection.
- `node test/ui.js` requires jsdom and exercises the local interface with simulated dialogs.
- `node local/build-preview.js` regenerates Preview.html from the dashboard, fixtures and shared policy.
- The CAP smoke test, live SAPUI5 rendering, MTA build and HANA/XSUAA integration remain unverified.
