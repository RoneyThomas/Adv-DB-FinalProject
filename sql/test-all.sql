-- ============================================================
-- SQL Developer Verification Script (Run after reset-all.sql)
-- Tests all 9 required assignment items, hostile dynamic SQL, and cursors
-- ============================================================
SET SERVEROUTPUT ON;

DECLARE
  v_sale    VARCHAR2(30);
  v_tax     NUMBER;
  v_msg     VARCHAR2(500);
  v_total   NUMBER;
  v_cur     SYS_REFCURSOR;
  v_id      NUMBER;
  v_name    VARCHAR2(100);
  v_desc    VARCHAR2(200);
  v_img     VARCHAR2(100);
  v_price   NUMBER;
  v_ss      DATE;
  v_se      DATE;
  v_sp      NUMBER;
  v_act     NUMBER;
  v_feat    NUMBER;
  v_type    CHAR(1);
  v_dept    NUMBER;
  v_dname   VARCHAR2(100);
  v_stock   NUMBER;
  v_ord     NUMBER;
  v_reord   NUMBER;
  v_label   VARCHAR2(50);
  v_shopid  NUMBER;
  v_sname   VARCHAR2(100);
  v_uname   VARCHAR2(50);
  v_ocnt    NUMBER;
BEGIN
  -- 1. PROD_UPDATE_DESC_SP: ID 1 becomes 'CapressoBar Model #388'
  prod_update_desc_sp(1, 'CapressoBar Model #388');
  SELECT description INTO v_desc FROM bb_product WHERE idproduct = 1;
  DBMS_OUTPUT.PUT_LINE('1. PROD_UPDATE_DESC_SP -> ' || v_desc);

  -- 2. PROD_ADD_SP: 'Roasted Blend', 9.50, 'roasted.jpg'
  prod_add_sp('Roasted Blend', 'Smooth medium-dark roast', 'roasted.jpg', 9.50, 1);
  SELECT COUNT(*) INTO v_id FROM bb_product WHERE productname = 'Roasted Blend';
  DBMS_OUTPUT.PUT_LINE('2. PROD_ADD_SP count for Roasted Blend -> ' || v_id);

  -- 3. PROD_SEARCH_SP: search 'Capresso'
  prod_search_sp('Capresso', v_cur);
  FETCH v_cur INTO v_id, v_name, v_desc, v_img, v_price, v_ss, v_se, v_sp, v_act, v_feat, v_type, v_dept, v_dname, v_stock, v_ord, v_reord, v_label;
  DBMS_OUTPUT.PUT_LINE('3. PROD_SEARCH_SP first match -> ' || v_name || ' (' || v_label || ')');
  CLOSE v_cur;

  -- 4. CK_SALE_SF: product 6 on 10-JUN-12 vs 19-JUN-12
  v_sale := ck_sale_sf(TO_DATE('10-JUN-2012', 'DD-MON-YYYY'), 6);
  DBMS_OUTPUT.PUT_LINE('4a. CK_SALE_SF (10-JUN-2012, 6) -> ' || v_sale);
  v_sale := ck_sale_sf(TO_DATE('19-JUN-2012', 'DD-MON-YYYY'), 6);
  DBMS_OUTPUT.PUT_LINE('4b. CK_SALE_SF (19-JUN-2012, 6) -> ' || v_sale);

  -- 5. TAX_COST_SP: VA & $100 -> $4.50; unknown state -> $0
  tax_cost_sp('VA', 100, v_tax);
  DBMS_OUTPUT.PUT_LINE('5a. TAX_COST_SP (VA, 100) -> ' || v_tax);
  tax_cost_sp('ZZ', 100, v_tax);
  DBMS_OUTPUT.PUT_LINE('5b. TAX_COST_SP (ZZ, 100) -> ' || v_tax);

  -- 6. STATUS_SHIP_SP: basket 3, 20-FEB-12, UPS, ZW2384YXK4957
  status_ship_sp(3, TO_DATE('20-FEB-2012', 'DD-MON-YYYY'), 'UPS', 'ZW2384YXK4957');
  DBMS_OUTPUT.PUT_LINE('6. STATUS_SHIP_SP inserted for basket 3');

  -- 7. BASKET_ADD_SP: basket 14, product 8, 10.80, qty 1, size 2, form 4
  basket_add_sp(p_idproduct => 8, p_idbasket => 14, p_price => 10.80, p_qty => 1, p_opt1 => 2, p_opt2 => 4);
  DBMS_OUTPUT.PUT_LINE('7. BASKET_ADD_SP added product 8 to basket 14');

  -- 8. CHECK_BASKET_STOCK_SP
  check_basket_stock_sp(14, v_msg);
  DBMS_OUTPUT.PUT_LINE('8a. CHECK_BASKET_STOCK_SP (14) -> ' || v_msg);

  -- Low-stock test with rollback (basket 6 contains product 10)
  UPDATE bb_product SET stock = 0 WHERE idproduct = 10;
  check_basket_stock_sp(6, v_msg);
  DBMS_OUTPUT.PUT_LINE('8b. CHECK_BASKET_STOCK_SP (6, prod 10 stock=0) -> ' || v_msg);
  ROLLBACK;

  -- 9. TOT_PURCH_SF & spending report
  v_total := tot_purch_sf(21);
  DBMS_OUTPUT.PUT_LINE('9a. TOT_PURCH_SF (21) -> ' || v_total);

  pkg_reports.spending_report_sp(21, v_cur);
  FETCH v_cur INTO v_shopid, v_sname, v_uname, v_ocnt, v_total;
  DBMS_OUTPUT.PUT_LINE('9b. SPENDING_REPORT_SP (21) -> ' || v_sname || ': ' || v_total);
  CLOSE v_cur;

  -- Hostile dynamic SQL test
  BEGIN
    pkg_catalog.prod_search_sp(
      p_sort_col => 'price; DROP TABLE bb_product',
      p_cursor   => v_cur
    );
    DBMS_OUTPUT.PUT_LINE('ERROR: Hostile sort was NOT rejected!');
  EXCEPTION
    WHEN OTHERS THEN
      DBMS_OUTPUT.PUT_LINE('10. Hostile sort rejected as expected -> ' || SQLERRM);
  END;
END;
/
