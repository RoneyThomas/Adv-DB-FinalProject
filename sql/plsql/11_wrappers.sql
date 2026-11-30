-- ============================================================
-- Standalone One-Line Wrappers for Required Course Objects
-- ============================================================

CREATE OR REPLACE PROCEDURE prod_update_desc_sp(
  p_idproduct IN NUMBER,
  p_desc      IN VARCHAR2
) AS
BEGIN
  pkg_catalog.prod_update_desc_sp(p_idproduct, p_desc);
END prod_update_desc_sp;
/

CREATE OR REPLACE PROCEDURE prod_add_sp(
  p_name   IN VARCHAR2,
  p_desc   IN VARCHAR2,
  p_image  IN VARCHAR2,
  p_price  IN NUMBER,
  p_active IN NUMBER DEFAULT 1
) AS
BEGIN
  pkg_catalog.prod_add_sp(p_name, p_desc, p_image, p_price, p_active);
END prod_add_sp;
/

CREATE OR REPLACE PROCEDURE prod_search_sp(
  p_name   IN  VARCHAR2,
  p_cursor OUT SYS_REFCURSOR
) AS
BEGIN
  pkg_catalog.prod_search_sp(p_name => p_name, p_cursor => p_cursor);
END prod_search_sp;
/

CREATE OR REPLACE PROCEDURE prod_list_sp(
  p_cursor OUT SYS_REFCURSOR
) AS
BEGIN
  pkg_catalog.prod_list_sp(p_cursor => p_cursor);
END prod_list_sp;
/

CREATE OR REPLACE FUNCTION ck_sale_sf(
  p_date      IN DATE,
  p_idproduct IN NUMBER
) RETURN VARCHAR2 AS
BEGIN
  RETURN pkg_catalog.ck_sale_sf(p_date, p_idproduct);
END ck_sale_sf;
/

CREATE OR REPLACE PROCEDURE tax_cost_sp(
  p_state    IN  VARCHAR2,
  p_subtotal IN  NUMBER,
  p_tax      OUT NUMBER
) AS
BEGIN
  pkg_basket.tax_cost_sp(p_state, p_subtotal, p_tax);
END tax_cost_sp;
/

CREATE OR REPLACE PROCEDURE status_ship_sp(
  p_idbasket IN NUMBER,
  p_date     IN DATE,
  p_shipper  IN VARCHAR2,
  p_shipnum  IN VARCHAR2
) AS
BEGIN
  pkg_orders.status_ship_sp(p_idbasket, p_date, p_shipper, p_shipnum);
END status_ship_sp;
/

CREATE OR REPLACE PROCEDURE basket_add_sp(
  p_idproduct IN NUMBER,
  p_idbasket  IN NUMBER,
  p_price     IN NUMBER,
  p_qty       IN NUMBER,
  p_opt1      IN NUMBER DEFAULT NULL,
  p_opt2      IN NUMBER DEFAULT NULL
) AS
BEGIN
  pkg_basket.basket_add_sp(p_idproduct, p_idbasket, p_price, p_qty, p_opt1, p_opt2);
END basket_add_sp;
/

CREATE OR REPLACE PROCEDURE check_basket_stock_sp(
  p_idbasket IN  NUMBER,
  p_message  OUT VARCHAR2
) AS
BEGIN
  pkg_basket.check_basket_stock_sp(p_idbasket, p_message);
END check_basket_stock_sp;
/

CREATE OR REPLACE FUNCTION tot_purch_sf(
  p_idshopper IN NUMBER
) RETURN NUMBER AS
BEGIN
  RETURN pkg_reports.tot_purch_sf(p_idshopper);
END tot_purch_sf;
/
