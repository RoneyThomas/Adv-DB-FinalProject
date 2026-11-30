-- ============================================================
-- Master Install Script (SQL Developer: Run as Script / F5 from sql/)
-- ============================================================

@@coffee-brewery.sql
@@plsql/01_pkg_util.sql
@@plsql/02_pkg_lookup.sql
@@plsql/03_pkg_catalog.sql
@@plsql/04_pkg_basket.sql
@@plsql/05_pkg_inventory.sql
@@plsql/06_pkg_checkout.sql
@@plsql/07_pkg_orders.sql
@@plsql/08_pkg_security.sql
@@plsql/09_pkg_reports.sql
@@plsql/10_triggers.sql
@@plsql/11_wrappers.sql

DECLARE
  v_rows NUMBER;
BEGIN
  pkg_reports.sales_summary_sp(v_rows);
  DBMS_OUTPUT.PUT_LINE('Initial sales summary rows populated: ' || v_rows);
END;
/

SELECT name, type, line, position, text
  FROM user_errors
 ORDER BY name, sequence;

SELECT object_name, object_type, status
  FROM user_objects
 WHERE (object_name LIKE 'BB_%' OR object_name LIKE 'PKG_%' OR object_name LIKE 'TRG_%'
        OR object_name IN ('PROD_UPDATE_DESC_SP','PROD_ADD_SP','PROD_SEARCH_SP','PROD_LIST_SP',
                           'CK_SALE_SF','TAX_COST_SP','STATUS_SHIP_SP','BASKET_ADD_SP',
                           'CHECK_BASKET_STOCK_SP','TOT_PURCH_SF'))
   AND status <> 'VALID'
 ORDER BY object_type, object_name;
