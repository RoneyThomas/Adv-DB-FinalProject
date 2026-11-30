-- ============================================================
-- PKG_SECURITY: Shopper/Staff login & logon audit trail
-- Owner: Ashley
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_security AS
  FUNCTION login_sf(
    p_username IN VARCHAR2,
    p_password IN VARCHAR2
  ) RETURN NUMBER;

  PROCEDURE login_sp(
    p_username  IN  VARCHAR2,
    p_password  IN  VARCHAR2,
    p_idshopper OUT NUMBER,
    p_role      OUT VARCHAR2,
    p_cursor    OUT SYS_REFCURSOR
  );
END pkg_security;
/

CREATE OR REPLACE PACKAGE BODY pkg_security AS
  PROCEDURE log_logon_internal(p_username IN VARCHAR2) IS
    PRAGMA AUTONOMOUS_TRANSACTION;
  BEGIN
    INSERT INTO bb_audit_logon (userid, logdate)
    VALUES (SUBSTR(NVL(p_username, 'UNKNOWN'), 1, 10), SYSDATE);
    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      ROLLBACK;
  END log_logon_internal;

  FUNCTION login_sf(
    p_username IN VARCHAR2,
    p_password IN VARCHAR2
  ) RETURN NUMBER IS
    v_idshopper bb_shopper.idshopper%TYPE;
  BEGIN
    IF p_username IS NULL OR TRIM(p_username) IS NULL
       OR p_password IS NULL OR TRIM(p_password) IS NULL THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_login, 'Username and password are required.');
    END IF;

    SELECT idshopper
      INTO v_idshopper
      FROM bb_shopper
     WHERE username = TRIM(p_username)
       AND password = p_password;

    log_logon_internal(TRIM(p_username));
    RETURN v_idshopper;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      pkg_util.log_error(NULL, 'LOGIN_FAILED', TO_CHAR(pkg_util.c_err_invalid_login), 'Failed login for: ' || p_username);
      RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_login, 'Invalid username or password.');
  END login_sf;

  PROCEDURE login_sp(
    p_username  IN  VARCHAR2,
    p_password  IN  VARCHAR2,
    p_idshopper OUT NUMBER,
    p_role      OUT VARCHAR2,
    p_cursor    OUT SYS_REFCURSOR
  ) IS
  BEGIN
    p_idshopper := login_sf(p_username, p_password);

    IF pkg_util.is_staff_sf(p_username) = 'Y' THEN
      p_role := 'staff';
    ELSE
      p_role := 'shopper';
    END IF;

    OPEN p_cursor FOR
      SELECT idshopper,
             firstname,
             lastname,
             email,
             username,
             city,
             state,
             zipcode,
             promo,
             CASE
               WHEN pkg_util.is_staff_sf(username) = 'Y' THEN 'staff'
               ELSE 'shopper'
             END AS role
        FROM bb_shopper
       WHERE idshopper = p_idshopper;
  END login_sp;
END pkg_security;
/
