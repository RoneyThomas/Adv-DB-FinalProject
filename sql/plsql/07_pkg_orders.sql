-- ============================================================
-- PKG_ORDERS: Shipping status updates & order tracking history
-- Owner: Ashley
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_orders AS
  PROCEDURE status_ship_sp(
    p_idbasket IN NUMBER,
    p_date     IN DATE,
    p_shipper  IN VARCHAR2,
    p_shipnum  IN VARCHAR2
  );

  PROCEDURE order_track_sp(
    p_idbasket IN  NUMBER,
    p_cursor   OUT SYS_REFCURSOR
  );
END pkg_orders;
/

CREATE OR REPLACE PACKAGE BODY pkg_orders AS
  PROCEDURE status_ship_sp(
    p_idbasket IN NUMBER,
    p_date     IN DATE,
    p_shipper  IN VARCHAR2,
    p_shipnum  IN VARCHAR2
  ) IS
    v_cnt NUMBER;
  BEGIN
    IF p_shipper IS NULL OR TRIM(p_shipper) IS NULL OR p_shipnum IS NULL OR TRIM(p_shipnum) IS NULL THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_input, 'Shipper and tracking number are required.');
    END IF;

    SELECT COUNT(*) INTO v_cnt FROM bb_basket WHERE idbasket = p_idbasket;
    IF v_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
    END IF;

    INSERT INTO bb_basketstatus (
      idstatus, idbasket, idstage, dtstage, notes, shipper, shippingnum
    ) VALUES (
      bb_status_seq.NEXTVAL,
      p_idbasket,
      pkg_util.c_stage_shipped,
      NVL(p_date, SYSDATE),
      'Shipped via ' || SUBSTR(TRIM(p_shipper), 1, 20),
      SUBSTR(TRIM(p_shipper), 1, 20),
      SUBSTR(TRIM(p_shipnum), 1, 20)
    );

    UPDATE bb_basket
       SET shipflag = 'Y'
     WHERE idbasket = p_idbasket;

    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'STATUS_SHIP_SP', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END status_ship_sp;

  PROCEDURE order_track_sp(
    p_idbasket IN  NUMBER,
    p_cursor   OUT SYS_REFCURSOR
  ) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM bb_basket WHERE idbasket = p_idbasket;
    IF v_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
    END IF;

    OPEN p_cursor FOR
      SELECT bs.idstatus,
             bs.idbasket,
             bs.idstage,
             NVL(sv.stage_name, 'Stage ' || bs.idstage) AS stage_name,
             bs.dtstage,
             bs.notes,
             bs.shipper,
             bs.shippingnum,
             b.orderplaced,
             b.shipflag
        FROM bb_basketstatus bs
        JOIN bb_basket b ON b.idbasket = bs.idbasket
        LEFT JOIN bb_stages_vu sv ON sv.idstage = bs.idstage
       WHERE bs.idbasket = p_idbasket
       ORDER BY bs.dtstage NULLS LAST, bs.idstatus;
  END order_track_sp;
END pkg_orders;
/
