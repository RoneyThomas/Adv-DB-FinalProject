-- ============================================================
-- PKG_CHECKOUT: Promotional discounts & transactional checkout
-- Owner: Milena
-- ============================================================

CREATE OR REPLACE PACKAGE pkg_checkout AS
  PROCEDURE promo_apply_sp(
    p_idbasket   IN  NUMBER,
    p_promo_code IN  VARCHAR2 DEFAULT NULL,
    p_discount   OUT NUMBER,
    p_commit     IN  BOOLEAN DEFAULT TRUE
  );

  PROCEDURE checkout_sp(
    p_idbasket   IN  NUMBER,
    p_state      IN  VARCHAR2 DEFAULT 'VA',
    p_promo_code IN  VARCHAR2 DEFAULT NULL,
    p_subtotal   OUT NUMBER,
    p_shipping   OUT NUMBER,
    p_tax        OUT NUMBER,
    p_discount   OUT NUMBER,
    p_total      OUT NUMBER
  );
END pkg_checkout;
/

CREATE OR REPLACE PACKAGE BODY pkg_checkout AS
  PROCEDURE promo_apply_sp(
    p_idbasket   IN  NUMBER,
    p_promo_code IN  VARCHAR2 DEFAULT NULL,
    p_discount   OUT NUMBER,
    p_commit     IN  BOOLEAN DEFAULT TRUE
  ) IS
    v_idshopper  bb_basket.idshopper%TYPE;
    v_subtotal   bb_basket.subtotal%TYPE;
    v_rate       bb_promo.amount%TYPE;
    v_used       bb_promolist.used%TYPE;
    v_promo_flag bb_promolist.promo_flag%TYPE;
    v_month      CHAR(3);
    v_year       CHAR(4);
  BEGIN
    p_discount := 0;

    SELECT idshopper, NVL(subtotal, 0)
      INTO v_idshopper, v_subtotal
      FROM bb_basket
     WHERE idbasket = p_idbasket;

    v_month := TO_CHAR(SYSDATE, 'MON', 'NLS_DATE_LANGUAGE=ENGLISH');
    v_year  := TO_CHAR(SYSDATE, 'YYYY');

    IF p_promo_code IS NULL OR TRIM(p_promo_code) IS NULL THEN
      -- Automatic lookup of an unused current-month promotion (graceful no-op if none)
      BEGIN
        SELECT pl.promo_flag, pl.used, p.amount
          INTO v_promo_flag, v_used, v_rate
          FROM bb_promolist pl
          JOIN bb_promo p ON UPPER(TRIM(p.idpromo)) = UPPER(TRIM(pl.promo_flag))
         WHERE pl.idshopper = v_idshopper
           AND TRIM(pl.month) = TRIM(v_month)
           AND TRIM(pl.year) = TRIM(v_year)
           AND UPPER(TRIM(pl.used)) = 'N'
           AND ROWNUM = 1
           FOR UPDATE OF pl.used;
      EXCEPTION
        WHEN NO_DATA_FOUND THEN
          p_discount := 0;
          RETURN;
      END;
    ELSE
      BEGIN
        SELECT pl.promo_flag, pl.used, p.amount
          INTO v_promo_flag, v_used, v_rate
          FROM bb_promolist pl
          JOIN bb_promo p ON UPPER(TRIM(p.idpromo)) = UPPER(TRIM(pl.promo_flag))
         WHERE pl.idshopper = v_idshopper
           AND TRIM(pl.month) = TRIM(v_month)
           AND TRIM(pl.year) = TRIM(v_year)
           AND UPPER(TRIM(pl.promo_flag)) = UPPER(TRIM(p_promo_code))
           FOR UPDATE OF pl.used;
      EXCEPTION
        WHEN NO_DATA_FOUND THEN
          RAISE_APPLICATION_ERROR(
            pkg_util.c_err_invalid_promo,
            'Promo code "' || p_promo_code || '" is not active for this shopper this month.'
          );
      END;

      IF UPPER(TRIM(v_used)) = 'Y' THEN
        RAISE_APPLICATION_ERROR(pkg_util.c_err_invalid_promo, 'Promo code "' || p_promo_code || '" has already been used.');
      END IF;
    END IF;

    p_discount := ROUND(v_subtotal * v_rate, 2);

    UPDATE bb_promolist
       SET used = 'Y'
     WHERE idshopper = v_idshopper
       AND TRIM(month) = TRIM(v_month)
       AND TRIM(year) = TRIM(v_year)
       AND UPPER(TRIM(promo_flag)) = UPPER(TRIM(v_promo_flag));

    UPDATE bb_basket
       SET promo = 1
     WHERE idbasket = p_idbasket;

    IF p_commit THEN
      COMMIT;
    END IF;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
  END promo_apply_sp;

  -- Uses SAVEPOINT, Cursor FOR loop, FOR UPDATE + WHERE CURRENT OF for concurrency safety
  PROCEDURE checkout_sp(
    p_idbasket   IN  NUMBER,
    p_state      IN  VARCHAR2 DEFAULT 'VA',
    p_promo_code IN  VARCHAR2 DEFAULT NULL,
    p_subtotal   OUT NUMBER,
    p_shipping   OUT NUMBER,
    p_tax        OUT NUMBER,
    p_discount   OUT NUMBER,
    p_total      OUT NUMBER
  ) IS
    v_idshopper   bb_basket.idshopper%TYPE := NULL;
    v_orderplaced bb_basket.orderplaced%TYPE;
    v_item_count  NUMBER := 0;
    v_state       VARCHAR2(10) := UPPER(NVL(TRIM(p_state), 'VA'));
    v_net_sub     NUMBER;

    CURSOR c_lock_prod(cp_idproduct NUMBER) IS
      SELECT stock, productname
        FROM bb_product
       WHERE idproduct = cp_idproduct
         FOR UPDATE;

    v_prod_rec c_lock_prod%ROWTYPE;
  BEGIN
    SAVEPOINT sp_checkout;

    BEGIN
      SELECT idshopper, NVL(orderplaced, 0)
        INTO v_idshopper, v_orderplaced
        FROM bb_basket
       WHERE idbasket = p_idbasket
         FOR UPDATE;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Basket ID ' || p_idbasket || ' not found.');
    END;

    IF v_orderplaced = 1 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_already_ordered, 'Basket ' || p_idbasket || ' has already been checked out.');
    END IF;

    -- Cursor FOR loop over grouped items; locks each product row with FOR UPDATE + WHERE CURRENT OF
    FOR item IN (
      SELECT idproduct, SUM(quantity) AS total_qty
        FROM bb_basketitem
       WHERE idbasket = p_idbasket
       GROUP BY idproduct
       ORDER BY idproduct
    ) LOOP
      v_item_count := v_item_count + 1;

      OPEN c_lock_prod(item.idproduct);
      FETCH c_lock_prod INTO v_prod_rec;
      IF c_lock_prod%NOTFOUND THEN
        CLOSE c_lock_prod;
        RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Product ID ' || item.idproduct || ' not found.');
      END IF;

      IF NVL(v_prod_rec.stock, 0) < item.total_qty THEN
        CLOSE c_lock_prod;
        RAISE_APPLICATION_ERROR(
          pkg_util.c_err_insufficient_stock,
          'Insufficient stock for ' || v_prod_rec.productname ||
          ' (requested ' || item.total_qty || ', available ' || NVL(v_prod_rec.stock, 0) || ').'
        );
      END IF;

      UPDATE bb_product
         SET stock = stock - item.total_qty
       WHERE CURRENT OF c_lock_prod;
      CLOSE c_lock_prod;

      -- Trigger auto-reorder check safely outside product trigger
      pkg_inventory.check_and_reorder_sp(item.idproduct);
    END LOOP;

    IF v_item_count = 0 THEN
      RAISE_APPLICATION_ERROR(pkg_util.c_err_empty_basket, 'Cannot checkout an empty basket.');
    END IF;

    -- Reuse PKG_BASKET.BASKET_TOTAL_SP (which calls SHIP_COST_SF and TAX_COST_SP)
    pkg_basket.basket_total_sp(
      p_idbasket => p_idbasket,
      p_state    => v_state,
      p_subtotal => p_subtotal,
      p_shipping => p_shipping,
      p_tax      => p_tax,
      p_total    => p_total,
      p_commit   => FALSE
    );

    p_discount := 0;
    promo_apply_sp(
      p_idbasket   => p_idbasket,
      p_promo_code => p_promo_code,
      p_discount   => p_discount,
      p_commit     => FALSE
    );
    IF p_discount > 0 THEN
      v_net_sub := GREATEST(p_subtotal - p_discount, 0);
      pkg_basket.tax_cost_sp(v_state, v_net_sub, p_tax);
      p_total := ROUND(v_net_sub + p_shipping + p_tax, 2);
    END IF;

    UPDATE bb_basket
       SET orderplaced = 1,
           dtordered   = SYSDATE,
           shipstate   = SUBSTR(v_state, 1, 2),
           tax         = p_tax,
           total       = p_total
     WHERE idbasket = p_idbasket;

    INSERT INTO bb_basketstatus (
      idstatus, idbasket, idstage, dtstage, notes
    ) VALUES (
      bb_status_seq.NEXTVAL,
      p_idbasket,
      pkg_util.c_stage_submitted,
      SYSDATE,
      'Order placed'
    );

    COMMIT;
  EXCEPTION
    WHEN OTHERS THEN
      IF c_lock_prod%ISOPEN THEN
        CLOSE c_lock_prod;
      END IF;
      ROLLBACK TO sp_checkout;
      pkg_util.log_error(v_idshopper, 'CHECKOUT_SP', TO_CHAR(SQLCODE), SQLERRM);
      RAISE;
  END checkout_sp;
END pkg_checkout;
/
