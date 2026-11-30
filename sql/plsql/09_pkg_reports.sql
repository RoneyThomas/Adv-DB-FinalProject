-- ============================================================
-- PKG_REPORTS: Purchase totals, spending report, sales summary & dynamic report runner
-- Owner: Ashley
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_reports AS
  FUNCTION tot_purch_sf(
    p_idshopper IN NUMBER
  ) RETURN NUMBER;

  PROCEDURE spending_report_sp(
    p_idshopper IN  NUMBER DEFAULT NULL,
    p_cursor    OUT SYS_REFCURSOR
  );

  PROCEDURE top_spenders_sp(
    p_cursor OUT SYS_REFCURSOR
  );

  PROCEDURE sales_summary_sp(
    p_rows_written OUT NUMBER
  );

  PROCEDURE report_list_sp(
    p_include_staff IN  CHAR DEFAULT 'N',
    p_cursor        OUT SYS_REFCURSOR
  );

  PROCEDURE report_run_sp(
    p_code   IN  VARCHAR2,
    p_param1 IN  VARCHAR2 DEFAULT NULL,
    p_param2 IN  VARCHAR2 DEFAULT NULL,
    p_cursor OUT SYS_REFCURSOR
  );
END pkg_reports;
/

CREATE OR REPLACE PACKAGE BODY pkg_reports AS
  FUNCTION tot_purch_sf(
    p_idshopper IN NUMBER
  ) RETURN NUMBER IS
    v_cnt   NUMBER;
    v_total NUMBER(10,2);
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM bb_shopper WHERE idshopper = p_idshopper;
    IF v_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Shopper ID ' || p_idshopper || ' not found.');
    END IF;

    SELECT NVL(SUM(NVL(total, 0)), 0)
      INTO v_total
      FROM bb_basket
     WHERE idshopper = p_idshopper
       AND orderplaced = 1;

    RETURN v_total;
  END tot_purch_sf;

  -- Uses a PARAMETERISED cursor c_shopper_spend(cp_idshopper) for single-shopper or all-shoppers loop
  PROCEDURE spending_report_sp(
    p_idshopper IN  NUMBER DEFAULT NULL,
    p_cursor    OUT SYS_REFCURSOR
  ) IS
    CURSOR c_shopper_spend(cp_idshopper NUMBER) IS
      SELECT s.idshopper,
             NVL(SUM(CASE WHEN b.orderplaced = 1 THEN NVL(b.total, 0) ELSE 0 END), 0) AS total_spent
        FROM bb_shopper s
        LEFT JOIN bb_basket b ON b.idshopper = s.idshopper
       WHERE s.idshopper = cp_idshopper
       GROUP BY s.idshopper;

    v_cnt NUMBER;
    v_rec c_shopper_spend%ROWTYPE;

    PROCEDURE upsert_shop_sales(p_sid NUMBER, p_amt NUMBER) IS
    BEGIN
      MERGE INTO bb_shop_sales ss
      USING (SELECT p_sid AS idshopper, LEAST(NVL(p_amt, 0), 9999.99) AS total FROM DUAL) src
         ON (ss.idshopper = src.idshopper)
       WHEN MATCHED THEN
         UPDATE SET ss.total = src.total
       WHEN NOT MATCHED THEN
         INSERT (idshopper, total) VALUES (src.idshopper, src.total);
    END upsert_shop_sales;
  BEGIN
    IF p_idshopper IS NOT NULL THEN
      SELECT COUNT(*) INTO v_cnt FROM bb_shopper WHERE idshopper = p_idshopper;
      IF v_cnt = 0 THEN
        RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Shopper ID ' || p_idshopper || ' not found.');
      END IF;

      OPEN c_shopper_spend(p_idshopper);
      FETCH c_shopper_spend INTO v_rec;
      IF c_shopper_spend%FOUND THEN
        upsert_shop_sales(v_rec.idshopper, v_rec.total_spent);
      END IF;
      CLOSE c_shopper_spend;
      COMMIT;

      OPEN p_cursor FOR
        SELECT s.idshopper,
               s.firstname || ' ' || s.lastname AS shopper_name,
               s.username,
               COUNT(CASE WHEN b.orderplaced = 1 THEN 1 END) AS orders_placed,
               ss.total AS total_purchased
          FROM bb_shopper s
          JOIN bb_shop_sales ss ON ss.idshopper = s.idshopper
          LEFT JOIN bb_basket b ON b.idshopper = s.idshopper
         WHERE s.idshopper = p_idshopper
         GROUP BY s.idshopper, s.firstname, s.lastname, s.username, ss.total;
    ELSE
      FOR r IN (SELECT idshopper FROM bb_shopper ORDER BY idshopper) LOOP
        OPEN c_shopper_spend(r.idshopper);
        FETCH c_shopper_spend INTO v_rec;
        IF c_shopper_spend%FOUND THEN
          upsert_shop_sales(v_rec.idshopper, v_rec.total_spent);
        END IF;
        CLOSE c_shopper_spend;
      END LOOP;
      COMMIT;

      OPEN p_cursor FOR
        SELECT s.idshopper,
               s.firstname || ' ' || s.lastname AS shopper_name,
               s.username,
               COUNT(CASE WHEN b.orderplaced = 1 THEN 1 END) AS orders_placed,
               ss.total AS total_purchased
          FROM bb_shopper s
          JOIN bb_shop_sales ss ON ss.idshopper = s.idshopper
          LEFT JOIN bb_basket b ON b.idshopper = s.idshopper
         GROUP BY s.idshopper, s.firstname, s.lastname, s.username, ss.total
         ORDER BY ss.total DESC, s.idshopper;
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      IF c_shopper_spend%ISOPEN THEN
        CLOSE c_shopper_spend;
      END IF;
      RAISE;
  END spending_report_sp;

  PROCEDURE top_spenders_sp(
    p_cursor OUT SYS_REFCURSOR
  ) IS
  BEGIN
    OPEN p_cursor FOR
      SELECT s.idshopper,
             s.firstname || ' ' || s.lastname AS shopper_name,
             NVL(SUM(b.total), 0) AS total_spent,
             COUNT(b.idbasket) AS orders_placed,
             RANK() OVER (ORDER BY NVL(SUM(b.total), 0) DESC) AS spender_rank
        FROM bb_shopper s
        LEFT JOIN bb_basket b ON b.idshopper = s.idshopper AND b.orderplaced = 1
       GROUP BY s.idshopper, s.firstname, s.lastname
       ORDER BY spender_rank, s.idshopper;
  END top_spenders_sp;

  -- Uses BULK COLLECT with FORALL + Cursor FOR loop to populate BB_PROD_SALES
  PROCEDURE sales_summary_sp(
    p_rows_written OUT NUMBER
  ) IS
    TYPE t_sale_rec IS RECORD (
      idproduct bb_prod_sales.idproduct%TYPE,
      month     bb_prod_sales.month%TYPE,
      year      bb_prod_sales.year%TYPE,
      qty       bb_prod_sales.qty%TYPE,
      total     bb_prod_sales.total%TYPE
    );
    TYPE t_sale_tab IS TABLE OF t_sale_rec;
    v_sales t_sale_tab;
  BEGIN
    SELECT bi.idproduct,
           TO_CHAR(NVL(b.dtordered, b.dtcreated), 'MON', 'NLS_DATE_LANGUAGE=ENGLISH'),
           TO_CHAR(NVL(b.dtordered, b.dtcreated), 'YYYY'),
           SUM(bi.quantity),
           LEAST(ROUND(SUM(bi.price * bi.quantity), 2), 9999.99)
      BULK COLLECT INTO v_sales
      FROM bb_basketitem bi
      JOIN bb_basket b ON b.idbasket = bi.idbasket
     WHERE b.orderplaced = 1
     GROUP BY bi.idproduct,
              TO_CHAR(NVL(b.dtordered, b.dtcreated), 'MON', 'NLS_DATE_LANGUAGE=ENGLISH'),
              TO_CHAR(NVL(b.dtordered, b.dtcreated), 'YYYY');

    DELETE FROM bb_prod_sales;

    IF v_sales.COUNT > 0 THEN
      FORALL i IN 1 .. v_sales.COUNT
        INSERT INTO bb_prod_sales (idproduct, month, year, qty, total)
        VALUES (
          v_sales(i).idproduct,
          v_sales(i).month,
          v_sales(i).year,
          v_sales(i).qty,
          v_sales(i).total
        );
    END IF;

    p_rows_written := 0;
    FOR rec IN (SELECT idproduct FROM bb_prod_sales) LOOP
      p_rows_written := p_rows_written + 1;
    END LOOP;

    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      ROLLBACK;
      pkg_util.log_error(NULL, 'SALES_SUMMARY', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END sales_summary_sp;

  PROCEDURE report_list_sp(
    p_include_staff IN  CHAR DEFAULT 'N',
    p_cursor        OUT SYS_REFCURSOR
  ) IS
  BEGIN
    OPEN p_cursor FOR
      SELECT report_code,
             title,
             description,
             param_names,
             staff_only
        FROM bb_report_config
       WHERE (UPPER(NVL(p_include_staff, 'N')) = 'Y' OR staff_only = 'N')
       ORDER BY title;
  END report_list_sp;

  PROCEDURE report_run_sp(
    p_code   IN  VARCHAR2,
    p_param1 IN  VARCHAR2 DEFAULT NULL,
    p_param2 IN  VARCHAR2 DEFAULT NULL,
    p_cursor OUT SYS_REFCURSOR
  ) IS
    v_cfg        bb_report_config%ROWTYPE;
    v_param_cnt  NUMBER := 0;
  BEGIN
    SELECT *
      INTO v_cfg
      FROM bb_report_config
     WHERE UPPER(report_code) = UPPER(TRIM(p_code));

    IF v_cfg.param_names IS NOT NULL AND TRIM(v_cfg.param_names) IS NOT NULL THEN
      v_param_cnt := REGEXP_COUNT(v_cfg.param_names, ',') + 1;
    END IF;

    IF v_param_cnt = 0 THEN
      OPEN p_cursor FOR v_cfg.sql_text;
    ELSIF v_param_cnt = 1 THEN
      OPEN p_cursor FOR v_cfg.sql_text USING p_param1;
    ELSE
      OPEN p_cursor FOR v_cfg.sql_text USING p_param1, p_param2;
    END IF;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      pkg_util.log_error(NULL, 'REPORT_RUN_SP', TO_CHAR(pkg_util.c_err_not_found), 'Unknown report: ' || p_code);
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Report code not found: ' || p_code);
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'REPORT_RUN_SP', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END report_run_sp;
END pkg_reports;
/
