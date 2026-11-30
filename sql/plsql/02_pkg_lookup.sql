-- ============================================================
-- PKG_LOOKUP: Dynamic drop-down lists backed by BB_LOOKUP_REGISTRY
-- Owner: Roney
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_lookup AS
  PROCEDURE get_list_sp(
    p_lookup_name IN  VARCHAR2,
    p_cursor      OUT SYS_REFCURSOR
  );
END pkg_lookup;
/

CREATE OR REPLACE PACKAGE BODY pkg_lookup AS
  PROCEDURE get_list_sp(
    p_lookup_name IN  VARCHAR2,
    p_cursor      OUT SYS_REFCURSOR
  ) IS
    v_row   bb_lookup_registry%ROWTYPE;
    v_tbl   VARCHAR2(128);
    v_val   VARCHAR2(128);
    v_lbl   VARCHAR2(128);
    v_ord   VARCHAR2(128);
    v_sql   VARCHAR2(1000);
  BEGIN
    SELECT *
      INTO v_row
      FROM bb_lookup_registry
     WHERE LOWER(lookup_name) = LOWER(TRIM(p_lookup_name));

    v_tbl := pkg_util.validate_identifier_sf(v_row.table_name);
    v_val := pkg_util.validate_identifier_sf(v_row.value_col);
    v_lbl := pkg_util.validate_identifier_sf(v_row.label_col);

    v_sql := 'SELECT ' || v_val || ' AS value, ' || v_lbl || ' AS label FROM ' || v_tbl;

    IF v_row.where_clause IS NOT NULL THEN
      v_sql := v_sql || ' WHERE ' || v_row.where_clause;
    END IF;

    IF v_row.order_col IS NOT NULL THEN
      v_ord := pkg_util.validate_identifier_sf(v_row.order_col);
      v_sql := v_sql || ' ORDER BY ' || v_ord;
    END IF;

    OPEN p_cursor FOR v_sql;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      pkg_util.log_error(NULL, 'PKG_LOOKUP', TO_CHAR(pkg_util.c_err_not_found), 'Unknown lookup: ' || p_lookup_name);
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Lookup list not registered: ' || p_lookup_name);
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'PKG_LOOKUP', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END get_list_sp;
END pkg_lookup;
/
