# SAP approval checks

Start with ../ADT-START.md for the existing Eclipse connection.

## Worklist and build verification

- With the local server running, visit http://127.0.0.1:4317/worklist/index.html to use the SAPUI5 manager worklist. The browser must be able to load the UI5 runtime from ui5.sap.com. This development page selects the fictional reviewer Arjun. Its local OData V4 subset supports Requests paging and the approve and reject actions. Decisions use the same SQLite transaction as Orbit. ERP, S/4HANA and RAP checks remain simulated. Use only fictional records.
- On CAP, the same worklist uses the signed-in profile and the CAP OData service. The separate Fiori elements register is at /inbox/index.html on CAP. The local subset does not implement the full Fiori elements protocol.
- With npm access in a clean development workspace, install packages with `npm install` and run `npm run verify:sap`. This checks CDS metadata, tests a disposable development CAP instance with simulated destinations, then stages a production build if the checks pass. It does not deploy or prove connectivity to live SAP systems.


The dashboard submits an OData V4 approve action to CAP. CAP checks the reviewer, pending revision and coverage note, then reads three systems. It repeats the local checks under a HANA team lock before saving the decision and verification summary together. The Fiori elements register displays the saved verification on the list and detail pages. Outbound integrations use GET only. They do not post leave to payroll, change the ERP assignment or synchronize decisions to RAP.

## Development setup

The offline preview and SQLite server use fictional OData payloads. Approve Maya's request with a coverage note, filter for Approved and open the request to see the simulation result. Previously approved examples have no verification receipt.

For a disposable CAP test, install dependencies and set the PowerShell environment variable `$env:LEAVE_SIMULATE='1'` before `npm run sap`. Run `node test/cap-smoke.js` from another shell. This switch is ignored by the connector in the production profile and Cloud Foundry. A failed destination request never switches to simulated data.

## SAP artifacts and destinations

Use a development subaccount with the Destination and Connectivity services bound by mta.yaml. Supply authenticated HTTP destinations with the exact names below. Set the URL to each service root, excluding the entity name and trailing slash. Use Cloud Connector for private on-premise systems. Maintain credentials in BTP. Use read-only principals restricted to the intended employee population.

| Destination | Development system setup | Expected entity |
| --- | --- | --- |
| LEAVE_ERP | SAP ERP HCM with PA0001 and classic ABAP CDS publishing support. Define authorization object ZLO_HR with BUKRS and ACTVT. Activate the two erp sources together, register ZLO_ASSIGNMENT_CDS in Gateway and inspect its metadata. | ZLO_Assignment, V2 |
| LEAVE_S4 | Enable the SAP S/4HANA cost center API at /sap/opu/odata/sap/API_COSTCENTER_SRV. The connector targets the original V2 contract. | A_CostCenter, V2 |
| LEAVE_RAP | In ADT use the table in ../src, define ZLO_EMP for the employee ID and ZLO_RAP with ZLO_EMP and ACTVT. Activate ZI_LEAVE_OVERLAP and its access control, activate ZAPI_LEAVE_OVERLAP, create a Web API OData V4 binding, publish in the sandbox and copy its service URL. | ApprovedAbsences, V4 |

Before deploying, compare the three $metadata documents with lib/sap-checks.js. Match the eight-digit People.personnel value to both ERP PersonnelNumber and RAP EmployeeId. Verify ERP and S/4HANA use identical controlling area and cost center keys. A split assignment or cost center validity interval requires manual review. The custom ERP CDS role is a demo access model. Obtain HR approval and apply the organization's personnel authorization rules before using real data.

Use a known overlapping absence as a positive control for every permitted RAP scope. Missing read grants can hide records and make a query return an empty collection. Disable approvals until the technical principal's visibility is verified. Cross-system reads are snapshots and cannot prevent a new absence being committed concurrently in another system.

## Release checks

1. Compile the CDS model, run ABAP syntax checks and ABAP Unit in ADT, and verify both authorization roles with allowed and denied users.
2. Build the MTA with mbt build. Review the generated HANA artifacts, bind XSUAA roles, provision employee profiles and test destination access from the deployed service.
3. Approve a nonconflicting request. Confirm the verification summary on Requests and Events. Test a known RAP overlap, an expired center and an unavailable destination. Each must leave the request pending.
4. Run the Fiori register at /inbox/index.html and confirm the manager and employee only see authorized rows.

Only the local policy, simulated OData responses, SQLite handlers and UI simulation were exercised here. ABAP activation, CAP compilation, SAPUI5 rendering and deployment are pending.
