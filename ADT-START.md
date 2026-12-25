# Eclipse ADT · ABAP_Leave_Management

The configured development connection is TRL, an SAP BTP ABAP trial. Local source files do not update the server. Use ADT to compare against current server versions before activation. Never edit Eclipse's semantic cache.

## Verify the existing service first

1. In Eclipse open the ABAP perspective. Open ABAP_Leave_Management and sign in through SAP if prompted.
2. Press Ctrl+Shift+A, find ZUI_LEAVE_REQUEST_SVB and open it. Check the current service binding and publication status. For an active UI binding, select LeaveRequest and choose Preview. The cached project also references ZUI_LEAVE_ANALYTICS_SVB.
3. Use the server editor to check ZLEAVE_REQ and ZI_LEAVE_REQUEST. The files under src are proposed changes based on an earlier local snapshot. Reconcile any server edits. The local behavior definition omits delete and changes the rules for status and edits.

## Development-only implementation check

Match each source to its ADT object. Use a development package and synthetic data. Keep the initial scope to the leave business object.

| ADT target | Local source |
| --- | --- |
| Database table | src/zleave_req.tabl.txt |
| Root CDS data definition | src/zi_leave_request.ddls.txt |
| Behavior definition | src/zi_leave_request.bdef.txt |
| Behavior pool and Local Types | src/zbp_i_leave_request.clas.abap and .clas.locals_imp.abap |
| Test Classes tab | src/zbp_i_leave_request.clas.testclasses.abap |
| Metadata extension | src/zi_leave_request_met.ddlx.txt |
| Service definition | src/zui_leave_request_srv.srvds.txt |

Syntax-check the merged objects and activate related definitions together in the development system. Run ABAP Unit on the behavior pool. Create the class ZCL_LEAVE_ADT_CHECK from src/zcl_leave_adt_check.clas.abap and use Run As > ABAP Application (Console). It requests a temporary create and checks managed numbering, initial status, dates and rollback. It contains no commit. Verify save validation and authorization separately using two development accounts. Do not run it against a productive system.

## Connections still needed

The overlap service requires its own read authorization and binding. See leave-ops/SAP-SETUP.md for the remaining objects. TRL is not an ECC HCM or S/4HANA system. Do not activate the PA0001 extract in the ABAP trial. Supply dedicated ERP and S/4HANA development endpoints and a Cloud Foundry development space for the full workflow. Keep SAP credentials in the platform's own sign-in and destination settings.
