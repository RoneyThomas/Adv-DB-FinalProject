-- ============================================================
-- PKG_INVENTORY: Low-stock monitoring, product reorders & receiving stock
-- Owner: Milena
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_inventory AS
  PROCEDURE low_stock_list_sp(
    p_cursor OUT SYS_REFCURSOR
  );

  PROCEDURE list_requests_sp(
    p_cursor OUT SYS_REFCURSOR
  );

  PROCEDURE reorder_product_sp(
    p_idproduct IN  NUMBER,
    p_qty       IN  NUMBER DEFAULT NULL,
    p_cost      IN  NUMBER DEFAULT NULL,
    p_idvendor  IN  NUMBER DEFAULT NULL,
    p_idrequest OUT NUMBER,
    p_commit    IN  BOOLEAN DEFAULT TRUE
  );

  PROCEDURE check_and_reorder_sp(
    p_idproduct IN NUMBER
  );

  PROCEDURE receive_stock_sp(
    p_idrequest IN NUMBER
  );
END pkg_inventory;
/

CREATE OR REPLACE PACKAGE BODY pkg_inventory AS
  PROCEDURE low_stock_list_sp(
    p_cursor OUT SYS_REFCURSOR
  ) IS
  BEGIN
    OPEN p_cursor FOR
      SELECT idproduct,
             productname,
             price,
             stock,
             ordered,
             reorder,
             (reorder - stock) AS deficit
        FROM bb_product
       WHERE stock <= reorder
       ORDER BY (reorder - stock) DESC, idproduct;
  END low_stock_list_sp;

  PROCEDURE list_requests_sp(
    p_cursor OUT SYS_REFCURSOR
  ) IS
  BEGIN
    OPEN p_cursor FOR
      SELECT pr.idrequest,
             pr.idproduct,
             p.productname,
             pr.dtrequest,
             pr.dtrecd,
             pr.cost,
             pr.qty,
             pr.idvender
        FROM bb_product_request pr
        JOIN bb_product p ON p.idproduct = pr.idproduct
       ORDER BY pr.idrequest DESC;
  END list_requests_sp;

  PROCEDURE reorder_product_sp(
    p_idproduct IN  NUMBER,
    p_qty       IN  NUMBER DEFAULT NULL,
    p_cost      IN  NUMBER DEFAULT NULL,
    p_idvendor  IN  NUMBER DEFAULT NULL,
    p_idrequest OUT NUMBER,
    p_commit    IN  BOOLEAN DEFAULT TRUE
  ) IS
    v_stock   bb_product.stock%TYPE;
    v_ordered bb_product.ordered%TYPE;
    v_reorder bb_product.reorder%TYPE;
    v_price   bb_product.price%TYPE;
    v_qty     NUMBER;
    v_cost    NUMBER;
    v_vendor  NUMBER;
  BEGIN
    SELECT stock, ordered, reorder, price
      INTO v_stock, v_ordered, v_reorder, v_price
      FROM bb_product
     WHERE idproduct = p_idproduct;

    IF v_ordered > 0 THEN
      RAISE_APPLICATION_ERROR(
        pkg_util.c_err_already_on_order,
        'Product ' || p_idproduct || ' already has ' || v_ordered || ' units on order.'
      );
    END IF;

    IF v_stock > v_reorder THEN
      RAISE_APPLICATION_ERROR(
        pkg_util.c_err_invalid_input,
        'Product ' || p_idproduct || ' stock (' || v_stock || ') is above reorder level (' || v_reorder || ').'
      );
    END IF;

    v_qty    := NVL(p_qty, TO_NUMBER(NVL(pkg_util.get_config_sf('DEFAULT_REORDER_QTY'), '50')));
    v_cost   := NVL(p_cost, ROUND(NVL(v_price, 10) * 0.6 * v_qty, 2));
    v_vendor := NVL(p_idvendor, TO_NUMBER(NVL(pkg_util.get_config_sf('DEFAULT_VENDOR_ID'), '1')));

    INSERT INTO bb_product_request (
      idrequest, idproduct, dtrequest, cost, qty, idvender
    ) VALUES (
      bb_prodreq_seq.NEXTVAL, p_idproduct, SYSDATE, v_cost, v_qty, v_vendor
    )
    RETURNING idrequest INTO p_idrequest;

    UPDATE bb_product
       SET ordered = ordered + v_qty
     WHERE idproduct = p_idproduct;

    IF p_commit THEN
      COMMIT;
    END IF;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Product ID ' || p_idproduct || ' not found.');
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'REORDER_PRODUCT', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END reorder_product_sp;

  -- Called from CHECKOUT_SP after stock deduction (avoids ORA-04091 mutating trigger)
  PROCEDURE check_and_reorder_sp(
    p_idproduct IN NUMBER
  ) IS
    v_stock     bb_product.stock%TYPE;
    v_ordered   bb_product.ordered%TYPE;
    v_reorder   bb_product.reorder%TYPE;
    v_idrequest NUMBER;
  BEGIN
    SELECT stock, ordered, reorder
      INTO v_stock, v_ordered, v_reorder
      FROM bb_product
     WHERE idproduct = p_idproduct;

    IF v_stock <= v_reorder AND v_ordered = 0 THEN
      reorder_product_sp(
        p_idproduct => p_idproduct,
        p_idrequest => v_idrequest,
        p_commit    => FALSE
      );
    END IF;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      NULL;
  END check_and_reorder_sp;

  -- Uses FOR UPDATE with WHERE CURRENT OF on both request and product rows
  PROCEDURE receive_stock_sp(
    p_idrequest IN NUMBER
  ) IS
    CURSOR c_req IS
      SELECT idrequest, idproduct, qty, dtrecd
        FROM bb_product_request
       WHERE idrequest = p_idrequest
         FOR UPDATE;

    CURSOR c_prod(cp_idproduct NUMBER) IS
      SELECT stock, ordered
        FROM bb_product
       WHERE idproduct = cp_idproduct
         FOR UPDATE;

    v_req  c_req%ROWTYPE;
    v_prod c_prod%ROWTYPE;
  BEGIN
    OPEN c_req;
    FETCH c_req INTO v_req;
    IF c_req%NOTFOUND THEN
      CLOSE c_req;
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Product request ID ' || p_idrequest || ' not found.');
    END IF;

    IF v_req.dtrecd IS NOT NULL THEN
      CLOSE c_req;
      RAISE_APPLICATION_ERROR(pkg_util.c_err_already_received, 'Request ID ' || p_idrequest || ' was already received.');
    END IF;

    UPDATE bb_product_request
       SET dtrecd = SYSDATE
     WHERE CURRENT OF c_req;
    CLOSE c_req;

    OPEN c_prod(v_req.idproduct);
    FETCH c_prod INTO v_prod;
    IF c_prod%FOUND THEN
      UPDATE bb_product
         SET stock   = stock + v_req.qty,
             ordered = GREATEST(ordered - v_req.qty, 0)
       WHERE CURRENT OF c_prod;
    END IF;
    CLOSE c_prod;

    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      IF c_req%ISOPEN THEN CLOSE c_req; END IF;
      IF c_prod%ISOPEN THEN CLOSE c_prod; END IF;
      ROLLBACK;
      pkg_util.log_error(NULL, 'RECEIVE_STOCK', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END receive_stock_sp;
END pkg_inventory;
/
