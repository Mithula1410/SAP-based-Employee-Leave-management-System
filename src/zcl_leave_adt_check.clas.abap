CLASS zcl_leave_adt_check DEFINITION
  PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_oo_adt_classrun.
ENDCLASS.

CLASS zcl_leave_adt_check IMPLEMENTATION.
  METHOD if_oo_adt_classrun~main.
    " Run as a standalone ADT console program in the development tenant only.
    DATA(today) = cl_abap_context_info=>get_system_date( ).
    MODIFY ENTITIES OF zi_leave_request
      ENTITY zi_leave_request
      CREATE FIELDS ( EmployeeId EmployeeName LeaveType StartDate EndDate Reason )
      WITH VALUE #( ( %cid = 'ORBIT_CHECK'
                      EmployeeId = '00001001'
                      EmployeeName = 'Orbit Test'
                      LeaveType = 'Annual'
                      StartDate = today
                      EndDate = today
                      Reason = 'Transactional buffer check' ) )
      MAPPED DATA(created)
      FAILED DATA(create_failed)
      REPORTED DATA(create_reported).

    IF create_failed-zi_leave_request IS NOT INITIAL
       OR lines( created-zi_leave_request ) <> 1.
      ROLLBACK ENTITIES.
      out->write( 'FAIL - create rejected. Inspect create_failed and create_reported in ADT.' ).
      RETURN.
    ENDIF.

    DATA(id) = created-zi_leave_request[ 1 ]-LeaveId.
    READ ENTITIES OF zi_leave_request
      ENTITY zi_leave_request FIELDS ( Status StartDate EndDate )
      WITH VALUE #( ( LeaveId = id ) )
      RESULT DATA(buffered)
      FAILED DATA(read_failed).
    ROLLBACK ENTITIES.

    IF id IS INITIAL OR read_failed-zi_leave_request IS NOT INITIAL
       OR lines( buffered ) <> 1.
      out->write( 'FAIL - managed numbering or transactional read.' ).
      RETURN.
    ENDIF.
    DATA(item) = buffered[ 1 ].
    IF item-Status <> 'PENDING' OR item-StartDate <> today OR item-EndDate <> today.
      out->write( 'FAIL - unexpected status or date in the transactional buffer.' ).
      RETURN.
    ENDIF.

    SELECT SINGLE FROM zleave_req FIELDS leave_id
      WHERE leave_id = @id INTO @DATA(persisted).
    IF sy-subrc = 0.
      out->write( 'FAIL - database row found after rollback.' ).
      RETURN.
    ENDIF.
    out->write( 'PASS - managed key, pending status, same-day read and rollback.' ).
    out->write( 'Save validations, OData and reviewer permissions require separate tests.' ).
  ENDMETHOD.
ENDCLASS.