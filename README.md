# SAP-based Employee Leave Management System

**Orbit** is a leave management application for employees and team leads. It reserves leave when a request is submitted, flags overlapping absences, and keeps a history of edits, messages, and decisions.

[Quick start](#quick-start) · [Architecture](#architecture) · [SAP setup](leave-ops/SAP-SETUP.md) · [Eclipse ADT](ADT-START.md) · [Tests](#tests)

![Manager overview showing pending requests, coverage conflicts, team availability and the request register](docs/screenshots/manager.png)

## Quick start

Use **Node.js 24 or 26**. The local application uses built-in SQLite and needs no package installation.

```sh
git clone https://github.com/Mithula1410/SAP-based-Employee-Leave-management-System.git
cd SAP-based-Employee-Leave-management-System/leave-ops
node local/server.js
```

Open [Orbit on localhost](http://127.0.0.1:4317). On Windows, double-click `leave-ops/Start demo.cmd` to launch the server. For a browser-only tour, download the project and open [Preview.html](leave-ops/Preview.html). The preview resets on reload.

> The demo uses fictional employees, switchable identities, and simulated responses from SAP systems. Keep it on your own machine and use synthetic data. Live SAP deployment is pending.

## Walk through a coverage conflict

1. **Arjun Rao · Manager** — Open Maya's pending request. The calendar shows that Nina is already away for part of the same period.
2. **Review** — Try approving without a note. The server requires a coverage plan. Enter “Dev will cover the release handover” and approve.
3. **Maya Sen · Employee** — Switch profiles from the top right. Open the approved request to see the note. The reserved days move to approved days without a second deduction.
4. **Follow up** — Submit a new request for a future weekday, edit its dates, and send a message. Switch back to Arjun and open **Activity → Messages**.

An employee can withdraw a pending request. Withdrawal and rejection release the reservation. A stale revision receives HTTP 409, preventing a second decision from overwriting the first.

## Screenshots

| Employee dashboard | Manager review |
| --- | --- |
| ![Employee allowance, reservations and request history](docs/screenshots/employee.png) | ![Review panel with overlapping absence and coverage warning](docs/screenshots/review.png) |

Captured in Chrome from the self-contained demo with fictional records. The [capture script](docs/capture.mjs) runs when the preview changes.

## Architecture

```mermaid
flowchart LR
  UI[Orbit dashboard] --> Local[Node.js API]
  Worklist[SAPUI5 worklist] --> Local
  Local --> SQLite[(SQLite)]
  Local --> Policy[Shared leave policy]
  UI --> CAP[SAP CAP / OData V4]
  Worklist --> CAP
  FE[Fiori elements register] --> CAP
  CAP --> Policy
  CAP --> HANA[(SAP HANA Cloud)]
  CAP --> ERP[ERP organizational assignment]
  CAP --> S4[S/4HANA cost center]
  CAP --> RAP[ABAP RAP absence check]
```

| Component | Implementation |
| --- | --- |
| [Dashboard](leave-ops/app) | Team calendar, leave balances, request filters, CSV export and activity history |
| [Local backend](leave-ops/local) | Node.js, SQLite transactions, and the OData subset used by the worklist |
| [Business rules](leave-ops/lib/policy.js) | Weekday counting, annual allowance, ownership checks, coverage conflicts and revision control |
| [SAP CAP](leave-ops/srv) | CDS service, scoped OData V4 reads, actions and SAP destination calls |
| [SAP Fiori](leave-ops/app/inbox) | Fiori elements list report and object page, plus a [SAPUI5 review worklist](leave-ops/app/worklist) |
| [ABAP RAP](src) | CDS views, behavior pool, validations, service definitions and ADT test sources |
| [ERP](leave-ops/erp) and [S/4HANA](leave-ops/lib/sap-checks.js) | Read-only assignment, cost center and absence checks before approval |
| [SAP BTP](leave-ops/mta.yaml) | Cloud Foundry deployment descriptor, AppRouter, XSUAA, HDI, Destination and Connectivity configuration |

The local [SAPUI5 manager worklist](http://127.0.0.1:4317/worklist/index.html) loads the SAPUI5 runtime from the internet. The separate Fiori elements register requires CAP. The SAP adapters perform read-only checks. They do not post leave to payroll.

## Tests

Run these commands from `leave-ops`.

```sh
node --test test/*.test.js
```

The tests cover policy rules, persistence, authorization, concurrent decisions, OData paging and simulated SAP responses. For the UI simulation and CAP build checks, install the development dependencies in a clean development workspace.

```sh
npm install
npm run test:ui
node test/ui.js --preview
npm run verify:sap
```

The CAP check requires SAP packages. ABAP activation, production identity checks, live ERP and S/4HANA connections, and BTP deployment require separate verification in a development tenant.

See the [developer guide](leave-ops/README.md) for API operations and the [SAP configuration guide](leave-ops/SAP-SETUP.md) for destination names and access requirements.
