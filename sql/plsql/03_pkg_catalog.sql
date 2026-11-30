-- ============================================================
-- PKG_CATALOG: Product management, dynamic search, sale check & audit helper
-- Owner: Roney
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_catalog AS
  FUNCTION ck_sale_sf(
    p_date      IN DATE,
    p_idproduct IN NUMBER
  ) RETURN VARCHAR2;

  PROCEDURE prod_update_desc_sp(
    p_idproduct IN NUMBER,
    p_desc      IN VARCHAR2
  );

  -- Required 5-parameter assignment signature
  PROCEDURE prod_add_sp(
    p_name   IN VARCHAR2,
    p_desc   IN VARCHAR2,
    p_image  IN VARCHAR2,
    p_price  IN NUMBER,
    p_active IN NUMBER DEFAULT 1
  );

  -- Extended overload returning the generated ID for API callers
  PROCEDURE prod_add_sp(
    p_name         IN  VARCHAR2,
    p_desc         IN  VARCHAR2,
    p_image        IN  VARCHAR2,
    p_price        IN  NUMBER,
    p_active       IN  NUMBER,
    p_iddepartment IN  NUMBER,
    p_type         IN  CHAR,
    p_stock        IN  NUMBER,
    p_reorder      IN  NUMBER,
    p_idproduct    OUT NUMBER
  );

  PROCEDURE prod_list_sp(
    p_date   IN  DATE DEFAULT SYSDATE,
    p_cursor OUT SYS_REFCURSOR
  );

  PROCEDURE prod_search_sp(
    p_name      IN  VARCHAR2 DEFAULT NULL,
    p_dept_id   IN  NUMBER   DEFAULT NULL,
    p_max_price IN  NUMBER   DEFAULT NULL,
    p_on_sale   IN  CHAR     DEFAULT NULL,
    p_sort_col  IN  VARCHAR2 DEFAULT 'idProduct',
    p_date      IN  DATE     DEFAULT SYSDATE,
    p_cursor    OUT SYS_REFCURSOR
  );

  PROCEDURE prod_detail_sp(
    p_idproduct IN  NUMBER,
    p_date      IN  DATE DEFAULT SYSDATE,
    p_prod_cur  OUT SYS_REFCURSOR,
    p_opt_cur   OUT SYS_REFCURSOR
  );

  PROCEDURE log_product_audit_sp(
    p_idproduct  IN NUMBER,
    p_columnname IN VARCHAR2,
    p_oldvalue   IN VARCHAR2,
    p_newvalue   IN VARCHAR2
  );
END pkg_catalog;
/

CREATE OR REPLACE PACKAGE BODY pkg_catalog AS
  FUNCTION ck_sale_sf(
    p_date      IN DATE,
    p_idproduct IN NUMBER
  ) RETURN VARCHAR2 IS
    v_start bb_product.salestart%TYPE;
    v_end   bb_product.saleend%TYPE;
    v_date  DATE := TRUNC(NVL(p_date, SYSDATE));
  BEGIN
    SELECT salestart, saleend
      INTO v_start, v_end
      FROM bb_product
     WHERE idproduct = p_idproduct;

    IF v_start IS NOT NULL AND v_end IS NOT NULL
       AND v_date BETWEEN TRUNC(v_start) AND TRUNC(v_end) THEN
      RETURN 'ON SALE!';
    END IF;

    RETURN 'Great Deal!';
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Product ID ' || p_idproduct || ' not found.');
  END ck_sale_sf;

  PROCEDURE prod_update_desc_sp(
    p_idproduct IN NUMBER,
    p_desc      IN VARCHAR2
  ) IS
  BEGIN
    IF p_desc IS NULL OR TRIM(p_desc) IS NULL THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_input, 'New description cannot be empty.');
    END IF;

    UPDATE bb_product
       SET description = p_desc
     WHERE idproduct = p_idproduct;

    IF SQL%ROWCOUNT = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Product ID ' || p_idproduct || ' not found.');
    END IF;

    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'PROD_UPDATE_DESC', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END prod_update_desc_sp;

  PROCEDURE prod_add_sp(
    p_name   IN VARCHAR2,
    p_desc   IN VARCHAR2,
    p_image  IN VARCHAR2,
    p_price  IN NUMBER,
    p_active IN NUMBER DEFAULT 1
  ) IS
    v_idproduct NUMBER;
    v_dept      NUMBER;
    v_type      CHAR(1);
  BEGIN
    v_dept := TO_NUMBER(NVL(pkg_util.get_config_sf('DEFAULT_DEPARTMENT'), '1'));
    v_type := SUBSTR(NVL(pkg_util.get_config_sf('DEFAULT_PRODUCT_TYPE'), 'C'), 1, 1);

    prod_add_sp(
      p_name         => p_name,
      p_desc         => p_desc,
      p_image        => p_image,
      p_price        => p_price,
      p_active       => p_active,
      p_iddepartment => v_dept,
      p_type         => v_type,
      p_stock        => 0,
      p_reorder      => 0,
      p_idproduct    => v_idproduct
    );
  END prod_add_sp;

  PROCEDURE prod_add_sp(
    p_name         IN  VARCHAR2,
    p_desc         IN  VARCHAR2,
    p_image        IN  VARCHAR2,
    p_price        IN  NUMBER,
    p_active       IN  NUMBER,
    p_iddepartment IN  NUMBER,
    p_type         IN  CHAR,
    p_stock        IN  NUMBER,
    p_reorder      IN  NUMBER,
    p_idproduct    OUT NUMBER
  ) IS
  BEGIN
    IF p_name IS NULL OR TRIM(p_name) IS NULL OR p_price IS NULL OR p_price < 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_input, 'Product name and non-negative price are required.');
    END IF;

    INSERT INTO bb_product (
      idproduct, productname, description, productimage, price,
      active, featured, type, iddepartment, stock, ordered, reorder
    ) VALUES (
      bb_prodid_seq.NEXTVAL,
      p_name,
      p_desc,
      p_image,
      p_price,
      NVL(p_active, 1),
      0,
      NVL(p_type, 'C'),
      NVL(p_iddepartment, 1),
      NVL(p_stock, 0),
      0,
      NVL(p_reorder, 0)
    )
    RETURNING idproduct INTO p_idproduct;

    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'PROD_ADD_SP', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END prod_add_sp;

  PROCEDURE prod_list_sp(
    p_date   IN  DATE DEFAULT SYSDATE,
    p_cursor OUT SYS_REFCURSOR
  ) IS
    v_date DATE := NVL(p_date, SYSDATE);
  BEGIN
    OPEN p_cursor FOR
      SELECT p.idproduct,
             p.productname,
             p.description,
             p.productimage,
             p.price,
             p.salestart,
             p.saleend,
             p.saleprice,
             p.active,
             p.featured,
             p.type,
             p.iddepartment,
             d.deptname,
             p.stock,
             p.ordered,
             p.reorder,
             pkg_catalog.ck_sale_sf(v_date, p.idproduct) AS sale_status
        FROM bb_product p
        LEFT JOIN bb_department d ON d.iddepartment = p.iddepartment
       ORDER BY p.idproduct;
  END prod_list_sp;

  PROCEDURE prod_search_sp(
    p_name      IN  VARCHAR2 DEFAULT NULL,
    p_dept_id   IN  NUMBER   DEFAULT NULL,
    p_max_price IN  NUMBER   DEFAULT NULL,
    p_on_sale   IN  CHAR     DEFAULT NULL,
    p_sort_col  IN  VARCHAR2 DEFAULT 'idProduct',
    p_date      IN  DATE     DEFAULT SYSDATE,
    p_cursor    OUT SYS_REFCURSOR
  ) IS
    v_sort_raw VARCHAR2(128) := NVL(TRIM(p_sort_col), 'idProduct');
    v_sort_id  VARCHAR2(128);
    v_order_by VARCHAR2(128);
    v_sql      VARCHAR2(4000);
    v_date     DATE := NVL(p_date, SYSDATE);
    v_name     VARCHAR2(100);
  BEGIN
    -- Hostile input defence: reject any non-identifier syntax first
    v_sort_id := UPPER(pkg_util.validate_identifier_sf(v_sort_raw));

    -- Whitelist mapping to real column expressions
    v_order_by := CASE v_sort_id
      WHEN 'IDPRODUCT'    THEN 'p.idproduct ASC'
      WHEN 'PRODUCTNAME'  THEN 'p.productname ASC'
      WHEN 'PRICE'        THEN 'p.price ASC'
      WHEN 'PRICE_DESC'   THEN 'p.price DESC'
      WHEN 'STOCK'        THEN 'p.stock DESC'
      WHEN 'IDDEPARTMENT' THEN 'p.iddepartment ASC, p.idproduct ASC'
      ELSE NULL
    END;

    IF v_order_by IS NULL THEN
      pkg_util.log_error(NULL, 'PROD_SEARCH_SORT', TO_CHAR(pkg_util.c_err_invalid_identifier), 'Disallowed sort: ' || v_sort_raw);
      RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_identifier, 'Unsupported sort column: ' || v_sort_raw);
    END IF;

    v_name := CASE WHEN TRIM(p_name) IS NOT NULL THEN '%' || LOWER(TRIM(p_name)) || '%' ELSE NULL END;

    -- Use CTE params so each bind placeholder appears strictly once for OPEN ... FOR ... USING
    v_sql := q'[
      WITH params AS (
        SELECT :p_date      AS p_date,
               :p_name      AS p_name,
               :p_dept_id   AS p_dept_id,
               :p_max_price AS p_max_price,
               :p_on_sale   AS p_on_sale
          FROM DUAL
      )
      SELECT p.idproduct,
             p.productname,
             p.description,
             p.productimage,
             p.price,
             p.salestart,
             p.saleend,
             p.saleprice,
             p.active,
             p.featured,
             p.type,
             p.iddepartment,
             d.deptname,
             p.stock,
             p.ordered,
             p.reorder,
             pkg_catalog.ck_sale_sf(params.p_date, p.idproduct) AS sale_status
        FROM bb_product p
        LEFT JOIN bb_department d ON d.iddepartment = p.iddepartment
       CROSS JOIN params
       WHERE (params.p_name IS NULL OR LOWER(p.productname) LIKE params.p_name OR LOWER(p.description) LIKE params.p_name)
         AND (params.p_dept_id IS NULL OR p.iddepartment = params.p_dept_id)
         AND (params.p_max_price IS NULL OR p.price <= params.p_max_price)
         AND (params.p_on_sale IS NULL
              OR (UPPER(params.p_on_sale) = 'Y' AND pkg_catalog.ck_sale_sf(params.p_date, p.idproduct) = 'ON SALE!')
              OR (UPPER(params.p_on_sale) = 'N' AND pkg_catalog.ck_sale_sf(params.p_date, p.idproduct) = 'Great Deal!'))
       ORDER BY ]' || v_order_by;

    OPEN p_cursor FOR v_sql
      USING v_date, v_name, p_dept_id, p_max_price, p_on_sale;
  EXCEPTION
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'PROD_SEARCH_SP', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END prod_search_sp;

  PROCEDURE prod_detail_sp(
    p_idproduct IN  NUMBER,
    p_date      IN  DATE DEFAULT SYSDATE,
    p_prod_cur  OUT SYS_REFCURSOR,
    p_opt_cur   OUT SYS_REFCURSOR
  ) IS
    v_cnt  NUMBER;
    v_date DATE := NVL(p_date, SYSDATE);
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM bb_product WHERE idproduct = p_idproduct;
    IF v_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Product ID ' || p_idproduct || ' not found.');
    END IF;

    OPEN p_prod_cur FOR
      SELECT p.idproduct,
             p.productname,
             p.description,
             p.productimage,
             p.price,
             p.salestart,
             p.saleend,
             p.saleprice,
             p.active,
             p.featured,
             p.type,
             p.iddepartment,
             d.deptname,
             p.stock,
             p.ordered,
             p.reorder,
             pkg_catalog.ck_sale_sf(v_date, p.idproduct) AS sale_status
        FROM bb_product p
        LEFT JOIN bb_department d ON d.iddepartment = p.iddepartment
       WHERE p.idproduct = p_idproduct;

    OPEN p_opt_cur FOR
      SELECT po.idproductoption,
             pod.idoption,
             pod.optionname,
             poc.idoptioncategory,
             poc.categoryname
        FROM bb_productoption po
        JOIN bb_productoptiondetail pod ON pod.idoption = po.idoption
        JOIN bb_productoptioncategory poc ON poc.idoptioncategory = pod.idoptioncategory
       WHERE po.idproduct = p_idproduct
       ORDER BY poc.idoptioncategory, pod.idoption;
  END prod_detail_sp;

  PROCEDURE log_product_audit_sp(
    p_idproduct  IN NUMBER,
    p_columnname IN VARCHAR2,
    p_oldvalue   IN VARCHAR2,
    p_newvalue   IN VARCHAR2
  ) IS
  BEGIN
    INSERT INTO bb_product_audit (
      idaudit, idproduct, columnname, oldvalue, newvalue, changedby, changedat
    ) VALUES (
      bb_audit_seq.NEXTVAL,
      p_idproduct,
      SUBSTR(p_columnname, 1, 30),
      SUBSTR(p_oldvalue, 1, 100),
      SUBSTR(p_newvalue, 1, 100),
      USER,
      SYSDATE
    );
  END log_product_audit_sp;
END pkg_catalog;
/
