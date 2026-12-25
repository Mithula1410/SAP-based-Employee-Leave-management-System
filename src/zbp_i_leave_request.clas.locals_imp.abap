CLASS lcl_policy DEFINITION FINAL.
  PUBLIC SECTION.
    CONSTANTS pending TYPE zleave_req-status VALUE 'PENDING'.
    CLASS-METHODS valid_dates
      IMPORTING first TYPE d last TYPE d
      RETURNING VALUE(valid) TYPE abap_bool.
    CLASS-METHODS can_decide
      IMPORTING status TYPE zleave_req-status
      RETURNING VALUE(allowed) TYPE abap_bool.
ENDCLASS.

CLASS lcl_policy IMPLEMENTATION.
  METHOD valid_dates.
    valid = xsdbool( first IS NOT INITIAL AND last IS NOT INITIAL AND first <= last ).
  ENDMETHOD.
  METHOD can_decide.
    allowed = xsdbool( status = pending ).
  ENDMETHOD.
ENDCLASS.

CLASS lhc_request DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS global_auth FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR zi_leave_request RESULT result.
    METHODS instance_auth FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR zi_leave_request RESULT result.
    METHODS initialize FOR DETERMINE ON MODIFY
      IMPORTING keys FOR zi_leave_request~initialize.
    METHODS validateRequest FOR VALIDATE ON SAVE
      IMPORTING keys FOR zi_leave_request~validateRequest.
    METHODS features FOR INSTANCE FEATURES
      IMPORTING keys REQUEST requested_features FOR zi_leave_request RESULT result.
    METHODS approve FOR MODIFY
      IMPORTING keys FOR ACTION zi_leave_request~approve RESULT result.
    METHODS reject FOR MODIFY
      IMPORTING keys FOR ACTION zi_leave_request~reject RESULT result.
    METHODS decide
      IMPORTING keys TYPE TABLE FOR ACTION IMPORT zi_leave_request~approve
                target TYPE zleave_req-status
      CHANGING  result TYPE TABLE FOR ACTION RESULT zi_leave_request~approve
                failed TYPE RESPONSE FOR FAILED EARLY zi_leave_request
                reported TYPE RESPONSE FOR REPORTED EARLY zi_leave_request.
ENDCLASS.

CLASS lhc_request IMPLEMENTATION.
  METHOD global_auth.
    " Sandbox policy. Restrict creation to an employee role before deployment.
    result-%create = if_abap_behv=>auth-allowed.
  ENDMETHOD.

  METHOD instance_auth.
    READ ENTITIES OF zi_leave_request IN LOCAL MODE
      ENTITY zi_leave_request FIELDS ( CreatedBy Status )
      WITH CORRESPONDING #( keys ) RESULT DATA(rows).
    DATA review LIKE if_abap_behv=>auth-allowed.
    DATA(actor) = cl_abap_context_info=>get_user_technical_name( ).
    LOOP AT rows INTO DATA(row).
      review = COND #( WHEN row-CreatedBy IS NOT INITIAL
        AND row-CreatedBy <> actor AND row-Status = lcl_policy=>pending
        THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
      APPEND VALUE #( %tky = row-%tky
        %update = COND #( WHEN row-CreatedBy = actor AND row-Status = lcl_policy=>pending
          THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-approve = review %action-reject = review ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD initialize.
    MODIFY ENTITIES OF zi_leave_request IN LOCAL MODE
      ENTITY zi_leave_request UPDATE FIELDS ( Status )
      WITH VALUE #( FOR k IN keys ( %tky = k-%tky Status = lcl_policy=>pending ) ).
  ENDMETHOD.

  METHOD validateRequest.
    READ ENTITIES OF zi_leave_request IN LOCAL MODE
      ENTITY zi_leave_request
      FIELDS ( EmployeeId EmployeeName LeaveType StartDate EndDate )
      WITH CORRESPONDING #( keys ) RESULT DATA(rows).
    LOOP AT rows INTO DATA(row).
      DATA(bad_dates) = xsdbool( lcl_policy=>valid_dates(
        first = row-StartDate last = row-EndDate ) = abap_false ).
      IF bad_dates = abap_true OR row-EmployeeId IS INITIAL
         OR row-EmployeeName IS INITIAL OR row-LeaveType IS INITIAL.
        APPEND VALUE #( %tky = row-%tky ) TO failed-zi_leave_request.
        APPEND VALUE #( %tky = row-%tky
          %element-StartDate = COND #( WHEN bad_dates = abap_true THEN if_abap_behv=>mk-on ELSE if_abap_behv=>mk-off )
          %element-EndDate = COND #( WHEN bad_dates = abap_true THEN if_abap_behv=>mk-on ELSE if_abap_behv=>mk-off )
          %msg = new_message_with_text(
            severity = if_abap_behv_message=>severity-error
            text = COND string( WHEN bad_dates = abap_true
              THEN 'Enter both dates. End date must be on or after start date.'
              ELSE 'Enter employee ID, employee name and leave type.' ) )
        ) TO reported-zi_leave_request.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD features.
    DATA control LIKE if_abap_behv=>fc-o-enabled.
    READ ENTITIES OF zi_leave_request IN LOCAL MODE
      ENTITY zi_leave_request FIELDS ( Status )
      WITH CORRESPONDING #( keys ) RESULT DATA(rows).
    LOOP AT rows INTO DATA(row).
      control = COND #( WHEN lcl_policy=>can_decide( row-Status ) = abap_true
        THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled ).
      APPEND VALUE #( %tky = row-%tky %update = control
        %action-approve = control %action-reject = control ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD approve.
    decide( EXPORTING keys = keys target = 'APPROVED'
            CHANGING result = result failed = failed reported = reported ).
  ENDMETHOD.

  METHOD reject.
    decide( EXPORTING keys = CORRESPONDING #( keys ) target = 'REJECTED'
            CHANGING result = result failed = failed reported = reported ).
  ENDMETHOD.

  METHOD decide.
    READ ENTITIES OF zi_leave_request IN LOCAL MODE
      ENTITY zi_leave_request FIELDS ( Status )
      WITH CORRESPONDING #( keys ) RESULT DATA(rows)
      FAILED failed REPORTED reported.

    DATA updates TYPE TABLE FOR UPDATE zi_leave_request.
    LOOP AT rows INTO DATA(row).
      IF lcl_policy=>can_decide( row-Status ) = abap_false.
        APPEND VALUE #( %tky = row-%tky ) TO failed-zi_leave_request.
        APPEND VALUE #( %tky = row-%tky
          %msg = new_message_with_text(
            severity = if_abap_behv_message=>severity-error
            text = 'Only pending requests can be decided.' )
        ) TO reported-zi_leave_request.
        CONTINUE.
      ENDIF.
      APPEND VALUE #( %tky = row-%tky Status = target ) TO updates.
    ENDLOOP.
    CHECK updates IS NOT INITIAL.

    MODIFY ENTITIES OF zi_leave_request IN LOCAL MODE
      ENTITY zi_leave_request UPDATE FIELDS ( Status ) WITH updates
      FAILED DATA(rejected) REPORTED DATA(messages).
    APPEND LINES OF rejected-zi_leave_request TO failed-zi_leave_request.
    APPEND LINES OF messages-zi_leave_request TO reported-zi_leave_request.

    READ ENTITIES OF zi_leave_request IN LOCAL MODE
      ENTITY zi_leave_request ALL FIELDS WITH CORRESPONDING #( updates )
      RESULT DATA(saved).
    result = VALUE #( FOR item IN saved WHERE ( Status = target )
      ( %tky = item-%tky %param = item ) ).
  ENDMETHOD.
ENDCLASS.