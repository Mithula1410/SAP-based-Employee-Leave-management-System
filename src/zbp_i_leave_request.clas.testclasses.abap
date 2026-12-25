CLASS ltc_policy DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS same_day FOR TESTING.
    METHODS reversed_range FOR TESTING.
    METHODS missing_date FOR TESTING.
    METHODS pending_only FOR TESTING.
ENDCLASS.

CLASS ltc_policy IMPLEMENTATION.
  METHOD same_day.
    cl_abap_unit_assert=>assert_true( act = lcl_policy=>valid_dates(
      first = '20270115' last = '20270115' ) ).
  ENDMETHOD.
  METHOD reversed_range.
    cl_abap_unit_assert=>assert_false( act = lcl_policy=>valid_dates(
      first = '20270116' last = '20270115' ) ).
  ENDMETHOD.
  METHOD missing_date.
    cl_abap_unit_assert=>assert_false( act = lcl_policy=>valid_dates(
      first = '00000000' last = '20270115' ) ).
  ENDMETHOD.
  METHOD pending_only.
    cl_abap_unit_assert=>assert_true( act = lcl_policy=>can_decide( 'PENDING' ) ).
    cl_abap_unit_assert=>assert_false( act = lcl_policy=>can_decide( 'APPROVED' ) ).
    cl_abap_unit_assert=>assert_false( act = lcl_policy=>can_decide( 'REJECTED' ) ).
    cl_abap_unit_assert=>assert_false( act = lcl_policy=>can_decide( 'UNKNOWN' ) ).
  ENDMETHOD.
ENDCLASS.