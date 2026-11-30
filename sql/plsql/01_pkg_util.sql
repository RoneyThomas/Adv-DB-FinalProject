-- ============================================================
-- PKG_UTIL: Shared constants, error logging, config & SQL identifier safety
-- Owner: Roney
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_util AS
  -- Order stage constants
  c_stage_submitted   CONSTANT NUMBER := 1;
  c_stage_processing  CONSTANT NUMBER := 2;
  c_stage_shipped     CONSTANT NUMBER := 3;
  c_stage_backordered CONSTANT NUMBER := 4;
  c_stage_delivered   CONSTANT NUMBER := 5;

  -- Application error codes
  c_err_not_found          CONSTANT NUMBER := -20001;
  c_err_invalid_input      CONSTANT NUMBER := -20002;
  c_err_insufficient_stock CONSTANT NUMBER := -20003;
  c_err_empty_basket       CONSTANT NUMBER := -20004;
  c_err_already_ordered    CONSTANT NUMBER := -20005;
  c_err_invalid_login      CONSTANT NUMBER := -20006;
  c_err_invalid_identifier CONSTANT NUMBER := -20007;
  c_err_invalid_promo      CONSTANT NUMBER := -20008;
  c_err_already_on_order   CONSTANT NUMBER := -20009;
  c_err_already_received   CONSTANT NUMBER := -20010;

  PROCEDURE log_error(
    p_shopper IN NUMBER,
    p_action  IN VARCHAR2,
    p_errcode IN VARCHAR2,
    p_errmsg  IN VARCHAR2
  );

  FUNCTION get_config_sf(p_key IN VARCHAR2) RETURN VARCHAR2;

  FUNCTION validate_identifier_sf(p_name IN VARCHAR2) RETURN VARCHAR2;

  FUNCTION is_staff_sf(p_username IN VARCHAR2) RETURN CHAR;
END pkg_util;
/

CREATE OR REPLACE PACKAGE BODY pkg_util AS
  PROCEDURE log_error(
    p_shopper IN NUMBER,
    p_action  IN VARCHAR2,
    p_errcode IN VARCHAR2,
    p_errmsg  IN VARCHAR2
  ) IS
    PRAGMA AUTONOMOUS_TRANSACTION;
  BEGIN
    INSERT INTO bb_trans_log (shopper, appaction, errcode, errmsg)
    VALUES (
      p_shopper,
      SUBSTR(NVL(p_action, 'UNKNOWN'), 1, 20),
      SUBSTR(NVL(p_errcode, 'ERR'), 1, 10),
      SUBSTR(NVL(p_errmsg, 'Unknown error'), 1, 80)
    );
    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      ROLLBACK;
  END log_error;

  FUNCTION get_config_sf(p_key IN VARCHAR2) RETURN VARCHAR2 IS
    v_val bb_config.config_value%TYPE;
  BEGIN
    SELECT config_value
      INTO v_val
      FROM bb_config
     WHERE UPPER(config_key) = UPPER(TRIM(p_key));
    RETURN v_val;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RETURN NULL;
  END get_config_sf;

  FUNCTION validate_identifier_sf(p_name IN VARCHAR2) RETURN VARCHAR2 IS
    v_clean VARCHAR2(128);
  BEGIN
    IF p_name IS NULL OR TRIM(p_name) IS NULL THEN
      RAISE_APPLICATION_ERROR(c_err_invalid_identifier, 'SQL identifier cannot be blank.');
    END IF;
    v_clean := DBMS_ASSERT.SIMPLE_SQL_NAME(TRIM(p_name));
    RETURN v_clean;
  EXCEPTION
    WHEN OTHERS THEN
      log_error(NULL, 'VALIDATE_IDENT', TO_CHAR(SQLCODE), 'Rejected identifier: ' || p_name);
      RAISE_APPLICATION_ERROR(
        c_err_invalid_identifier,
        'Invalid or unsafe SQL identifier rejected: ' || SUBSTR(p_name, 1, 60)
      );
  END validate_identifier_sf;

  FUNCTION is_staff_sf(p_username IN VARCHAR2) RETURN CHAR IS
    v_staff_list VARCHAR2(400);
  BEGIN
    IF p_username IS NULL OR TRIM(p_username) IS NULL THEN
      RETURN 'N';
    END IF;
    v_staff_list := REPLACE(LOWER(NVL(get_config_sf('STAFF_USERNAMES'), '')), ' ', '');
    IF INSTR(',' || v_staff_list || ',', ',' || LOWER(TRIM(p_username)) || ',') > 0 THEN
      RETURN 'Y';
    END IF;
    RETURN 'N';
  END is_staff_sf;
END pkg_util;
/
