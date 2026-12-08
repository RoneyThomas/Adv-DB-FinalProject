-- ============================================================
-- PKG_BASKET: Shopping basket operations, tax, shipping, totals & stock check
-- Owner: Milena
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_basket AS
  PROCEDURE basket_create_sp(
    p_idshopper IN  NUMBER,
    p_idbasket  OUT NUMBER
  );

  -- Required parameter order: product first, basket second
  PROCEDURE basket_add_sp(
    p_idproduct IN NUMBER,
    p_idbasket  IN NUMBER,
    p_price     IN NUMBER DEFAULT NULL,
    p_qty       IN NUMBER DEFAULT 1,
    p_opt1      IN NUMBER DEFAULT NULL,
    p_opt2      IN NUMBER DEFAULT NULL
  );

  PROCEDURE basket_update_qty_sp(
    p_idbasketitem IN NUMBER,
    p_qty          IN NUMBER
  );

  PROCEDURE basket_remove_sp(
    p_idbasketitem IN NUMBER
  );

  PROCEDURE basket_get_sp(
    p_idbasket   IN  NUMBER,
    p_basket_cur OUT SYS_REFCURSOR,
    p_items_cur  OUT SYS_REFCURSOR
  );

  PROCEDURE shopper_baskets_sp(
    p_idshopper IN  NUMBER,
    p_cursor    OUT SYS_REFCURSOR
  );

  PROCEDURE tax_cost_sp(
    p_state    IN  VARCHAR2,
    p_subtotal IN  NUMBER,
    p_tax      OUT NUMBER
  );

  FUNCTION ship_cost_sf(
    p_idbasket IN NUMBER
  ) RETURN NUMBER;

  PROCEDURE basket_total_sp(
    p_idbasket IN  NUMBER,
    p_state    IN  VARCHAR2 DEFAULT 'VA',
    p_subtotal OUT NUMBER,
    p_shipping OUT NUMBER,
    p_tax      OUT NUMBER,
    p_total    OUT NUMBER,
    p_commit   IN  BOOLEAN DEFAULT TRUE
  );

  PROCEDURE check_basket_stock_sp(
    p_idbasket IN  NUMBER,
    p_message  OUT VARCHAR2
  );
END pkg_basket;
/

CREATE OR REPLACE PACKAGE BODY pkg_basket AS
  PROCEDURE recalc_basket_internal(p_idbasket IN NUMBER) IS
  BEGIN
    UPDATE bb_basket
       SET quantity = NVL((SELECT SUM(quantity) FROM bb_basketitem WHERE idbasket = p_idbasket), 0),
           subtotal = NVL((SELECT SUM(price * quantity) FROM bb_basketitem WHERE idbasket = p_idbasket), 0)
     WHERE idbasket = p_idbasket;
  END recalc_basket_internal;

  PROCEDURE ensure_open_basket(p_idbasket IN NUMBER) IS
    v_placed bb_basket.orderplaced%TYPE;
  BEGIN
    SELECT orderplaced
      INTO v_placed
      FROM bb_basket
     WHERE idbasket = p_idbasket;

    IF NVL(v_placed, 0) = 1 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_already_ordered, 'Basket ' || p_idbasket || ' has already been placed.');
    END IF;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
  END ensure_open_basket;

  PROCEDURE basket_create_sp(
    p_idshopper IN  NUMBER,
    p_idbasket  OUT NUMBER
  ) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM bb_shopper WHERE idshopper = p_idshopper;
    IF v_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Shopper ID ' || p_idshopper || ' not found.');
    END IF;

    INSERT INTO bb_basket (
      idbasket, quantity, idshopper, orderplaced, subtotal, total, shipping, tax, promo
    ) VALUES (
      bb_idbasket_seq.NEXTVAL, 0, p_idshopper, 0, 0, 0, 0, 0, 0
    )
    RETURNING idbasket INTO p_idbasket;

    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      pkg_util.log_error(p_idshopper, 'BASKET_CREATE', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END basket_create_sp;

  PROCEDURE basket_add_sp(
    p_idproduct IN NUMBER,
    p_idbasket  IN NUMBER,
    p_price     IN NUMBER DEFAULT NULL,
    p_qty       IN NUMBER DEFAULT 1,
    p_opt1      IN NUMBER DEFAULT NULL,
    p_opt2      IN NUMBER DEFAULT NULL
  ) IS
    v_price bb_product.price%TYPE;
  BEGIN
    IF p_qty IS NULL OR p_qty < 1 OR p_qty > 99 OR p_qty != TRUNC(p_qty) THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_input, 'Quantity must be a whole number between 1 and 99.');
    END IF;

    ensure_open_basket(p_idbasket);

    BEGIN
      SELECT price INTO v_price FROM bb_product WHERE idproduct = p_idproduct;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Product ID ' || p_idproduct || ' not found.');
    END;

    INSERT INTO bb_basketitem (
      idbasketitem, idproduct, price, quantity, idbasket, option1, option2
    ) VALUES (
      bb_idbasketitem_seq.NEXTVAL,
      p_idproduct,
      NVL(p_price, v_price),
      p_qty,
      p_idbasket,
      p_opt1,
      p_opt2
    );

    recalc_basket_internal(p_idbasket);
    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'BASKET_ADD_SP', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END basket_add_sp;

  PROCEDURE basket_update_qty_sp(
    p_idbasketitem IN NUMBER,
    p_qty          IN NUMBER
  ) IS
    v_idbasket bb_basketitem.idbasket%TYPE;
  BEGIN
    IF p_qty IS NULL OR p_qty < 1 OR p_qty > 99 OR p_qty != TRUNC(p_qty) THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_input, 'Quantity must be a whole number between 1 and 99.');
    END IF;

    BEGIN
      SELECT idbasket INTO v_idbasket FROM bb_basketitem WHERE idbasketitem = p_idbasketitem;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket item ID ' || p_idbasketitem || ' not found.');
    END;

    ensure_open_basket(v_idbasket);

    UPDATE bb_basketitem
       SET quantity = p_qty
     WHERE idbasketitem = p_idbasketitem;

    IF SQL%ROWCOUNT = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket item ID ' || p_idbasketitem || ' not found.');
    END IF;

    recalc_basket_internal(v_idbasket);
    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'BASKET_UPDATE_QTY', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END basket_update_qty_sp;

  PROCEDURE basket_remove_sp(
    p_idbasketitem IN NUMBER
  ) IS
    v_idbasket bb_basketitem.idbasket%TYPE;
  BEGIN
    BEGIN
      SELECT idbasket INTO v_idbasket FROM bb_basketitem WHERE idbasketitem = p_idbasketitem;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket item ID ' || p_idbasketitem || ' not found.');
    END;

    ensure_open_basket(v_idbasket);

    DELETE FROM bb_basketitem WHERE idbasketitem = p_idbasketitem;

    IF SQL%ROWCOUNT = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket item ID ' || p_idbasketitem || ' not found.');
    END IF;

    recalc_basket_internal(v_idbasket);
    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      pkg_util.log_error(NULL, 'BASKET_REMOVE', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END basket_remove_sp;

  PROCEDURE basket_get_sp(
    p_idbasket   IN  NUMBER,
    p_basket_cur OUT SYS_REFCURSOR,
    p_items_cur  OUT SYS_REFCURSOR
  ) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM bb_basket WHERE idbasket = p_idbasket;
    IF v_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
    END IF;

    OPEN p_basket_cur FOR
      SELECT idbasket,
             quantity,
             idshopper,
             orderplaced,
             subtotal,
             total,
             shipping,
             tax,
             dtcreated,
             dtordered,
             promo,
             shipfirstname,
             shiplastname,
             shipaddress,
             shipcity,
             shipstate,
             shipzipcode,
             shipflag,
             CASE
               WHEN cardnumber IS NOT NULL THEN '****' || SUBSTR(cardnumber, -4)
               ELSE NULL
             END AS masked_card
        FROM bb_basket
       WHERE idbasket = p_idbasket;

    OPEN p_items_cur FOR
      SELECT bi.idbasketitem,
             bi.idproduct,
             p.productname,
             p.productimage,
             p.stock,
             bi.price,
             bi.quantity,
             (bi.price * bi.quantity) AS line_total,
             bi.option1,
             o1.optionname AS option1_name,
             bi.option2,
             o2.optionname AS option2_name
        FROM bb_basketitem bi
        JOIN bb_product p ON p.idproduct = bi.idproduct
        LEFT JOIN bb_productoptiondetail o1 ON o1.idoption = bi.option1
        LEFT JOIN bb_productoptiondetail o2 ON o2.idoption = bi.option2
       WHERE bi.idbasket = p_idbasket
       ORDER BY bi.idbasketitem;
  END basket_get_sp;

  PROCEDURE shopper_baskets_sp(
    p_idshopper IN  NUMBER,
    p_cursor    OUT SYS_REFCURSOR
  ) IS
  BEGIN
    OPEN p_cursor FOR
      SELECT idbasket,
             quantity,
             idshopper,
             orderplaced,
             subtotal,
             total,
             shipping,
             tax,
             dtcreated,
             dtordered,
             promo,
             shipstate,
             shipflag,
             CASE
               WHEN cardnumber IS NOT NULL THEN '****' || SUBSTR(cardnumber, -4)
               ELSE NULL
             END AS masked_card
        FROM bb_basket
       WHERE idshopper = p_idshopper
       ORDER BY dtcreated DESC, idbasket DESC;
  END shopper_baskets_sp;

  PROCEDURE tax_cost_sp(
    p_state    IN  VARCHAR2,
    p_subtotal IN  NUMBER,
    p_tax      OUT NUMBER
  ) IS
    v_rate bb_tax.taxrate%TYPE := 0;
  BEGIN
    IF p_state IS NOT NULL AND TRIM(p_state) IS NOT NULL THEN
      BEGIN
        SELECT taxrate
          INTO v_rate
          FROM bb_tax
         WHERE UPPER(TRIM(state)) = UPPER(TRIM(p_state));
      EXCEPTION
        WHEN NO_DATA_FOUND THEN
          v_rate := 0;
      END;
    END IF;

    p_tax := ROUND(GREATEST(NVL(p_subtotal, 0), 0) * v_rate, 2);
  END tax_cost_sp;

  FUNCTION ship_cost_sf(
    p_idbasket IN NUMBER
  ) RETURN NUMBER IS
    v_qty bb_basket.quantity%TYPE;
    v_fee bb_shipping.fee%TYPE := 0;
  BEGIN
    SELECT NVL(quantity, 0)
      INTO v_qty
      FROM bb_basket
     WHERE idbasket = p_idbasket;

    IF v_qty <= 0 THEN
      RETURN 0;
    END IF;

    BEGIN
      SELECT fee
        INTO v_fee
        FROM bb_shipping
       WHERE v_qty BETWEEN low AND high;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        SELECT NVL(MAX(fee), 11) INTO v_fee FROM bb_shipping;
    END;

    RETURN v_fee;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
  END ship_cost_sf;

  PROCEDURE basket_total_sp(
    p_idbasket IN  NUMBER,
    p_state    IN  VARCHAR2 DEFAULT 'VA',
    p_subtotal OUT NUMBER,
    p_shipping OUT NUMBER,
    p_tax      OUT NUMBER,
    p_total    OUT NUMBER,
    p_commit   IN  BOOLEAN DEFAULT TRUE
  ) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM bb_basket WHERE idbasket = p_idbasket;
    IF v_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
    END IF;

    recalc_basket_internal(p_idbasket);

    SELECT NVL(subtotal, 0)
      INTO p_subtotal
      FROM bb_basket
     WHERE idbasket = p_idbasket;

    p_shipping := ship_cost_sf(p_idbasket);
    tax_cost_sp(p_state, p_subtotal, p_tax);
    p_total := ROUND(p_subtotal + p_shipping + p_tax, 2);

    UPDATE bb_basket
       SET subtotal = p_subtotal,
           shipping = p_shipping,
           tax      = p_tax,
           total    = p_total
     WHERE idbasket = p_idbasket;

    IF p_commit THEN
      COMMIT;
    END IF;
  END basket_total_sp;

  -- Report 1: uses an EXPLICIT cursor (OPEN / FETCH / CLOSE / %NOTFOUND)
  PROCEDURE check_basket_stock_sp(
    p_idbasket IN  NUMBER,
    p_message  OUT VARCHAR2
  ) IS
    CURSOR c_stock IS
      SELECT bi.idproduct,
             p.productname,
             SUM(bi.quantity) AS req_qty,
             NVL(p.stock, 0)  AS avail_stock
        FROM bb_basketitem bi
        JOIN bb_product p ON p.idproduct = bi.idproduct
       WHERE bi.idbasket = p_idbasket
       GROUP BY bi.idproduct, p.productname, NVL(p.stock, 0)
       ORDER BY bi.idproduct;

    v_rec       c_stock%ROWTYPE;
    v_cnt       NUMBER;
    v_item_rows NUMBER := 0;
    v_issues    VARCHAR2(4000) := '';
  BEGIN
    SELECT COUNT(*) INTO v_cnt FROM bb_basket WHERE idbasket = p_idbasket;
    IF v_cnt = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
    END IF;

    OPEN c_stock;
    LOOP
      FETCH c_stock INTO v_rec;
      EXIT WHEN c_stock%NOTFOUND;
      v_item_rows := v_item_rows + 1;

      IF v_rec.avail_stock < v_rec.req_qty THEN
        IF v_issues IS NOT NULL THEN
          v_issues := v_issues || '; ';
        END IF;
        v_issues := v_issues || v_rec.productname || ' (need ' || v_rec.req_qty || ', in stock ' || v_rec.avail_stock || ')';
      END IF;
    END LOOP;
    CLOSE c_stock;

    IF v_item_rows = 0 THEN
      p_message := 'Basket ' || p_idbasket || ' is empty.';
    ELSIF v_issues IS NULL THEN
      p_message := 'All items in stock!';
    ELSE
      p_message := 'Insufficient stock for: ' || SUBSTR(v_issues, 1, 3500);
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      IF c_stock%ISOPEN THEN
        CLOSE c_stock;
      END IF;
      RAISE;
  END check_basket_stock_sp;
END pkg_basket;
/
