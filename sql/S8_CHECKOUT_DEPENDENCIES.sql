CREATE OR REPLACE TRIGGER BASKET_INVENTORY_TRG
BEFORE UPDATE OF ORDERPLACED ON BB_BASKET
FOR EACH ROW
WHEN (NEW.ORDERPLACED = 1 AND NVL(OLD.ORDERPLACED, 0) = 0)
BEGIN
    FOR rec IN (
        SELECT IDPRODUCT, SUM(QUANTITY) AS QTY
        FROM BB_BASKETITEM
        WHERE IDBASKET = :NEW.IDBASKET
        GROUP BY IDPRODUCT
    )
    LOOP
        UPDATE BB_PRODUCT
        SET STOCK = STOCK - rec.QTY
        WHERE IDPRODUCT = rec.IDPRODUCT
          AND STOCK >= rec.QTY;

        IF SQL%ROWCOUNT = 0 THEN
            RAISE_APPLICATION_ERROR(
                -20004,
                'Insufficient stock for product '
                || rec.IDPRODUCT
            );
        END IF;
    END LOOP;
END;

/

CREATE OR REPLACE PROCEDURE BASKET_TOTAL_SP (
    p_basket_id IN NUMBER,
    p_state IN VARCHAR2,
    p_subtotal OUT NUMBER,
    p_tax OUT NUMBER,
    p_shipping OUT NUMBER,
    p_total OUT NUMBER
)
AS
    v_quantity NUMBER;
    v_exists NUMBER;
BEGIN
    SELECT COUNT(*)
    INTO v_exists
    FROM BB_BASKET
    WHERE IDBASKET = p_basket_id;

    IF v_exists = 0 THEN
        RAISE_APPLICATION_ERROR(
            -20003, 'Basket not found!');
    END IF;

    SELECT NVL(SUM(PRICE * QUANTITY), 0),
           NVL(SUM(QUANTITY), 0)
    INTO p_subtotal, v_quantity
    FROM BB_BASKETITEM
    WHERE IDBASKET = p_basket_id;

    TAX_COST_SP(p_state, p_subtotal, p_tax);

    IF v_quantity = 0 THEN
        p_shipping := 0;
    ELSE
        p_shipping := SHIP_COST_SF(v_quantity);
    END IF;

    p_total := p_subtotal + p_tax + p_shipping;
END;

/

CREATE OR REPLACE PROCEDURE CHECK_BASKET_STOCK_SP (
    p_basket_id IN NUMBER,
    p_result OUT VARCHAR2
)
AS
    CURSOR cur_basket IS
        SELECT bi.quantity, p.stock
        FROM bb_basketitem bi
        JOIN bb_product p
          ON bi.idproduct = p.idproduct
        WHERE bi.idbasket = p_basket_id;

    lv_flag_txt CHAR(1) := 'Y';
    lv_count NUMBER := 0;

BEGIN
    FOR rec_basket IN cur_basket LOOP
        lv_count := lv_count + 1;

        IF rec_basket.stock < rec_basket.quantity THEN
            lv_flag_txt := 'N';
        END IF;
    END LOOP;

    IF lv_count = 0 THEN
        p_result := 'Basket is empty or not found!';
    ELSIF lv_flag_txt = 'Y' THEN
        p_result := 'All items in stock!';
    ELSE
        p_result := 'All items NOT in stock!';
    END IF;
END;

/

CREATE OR REPLACE PROCEDURE PROMO_APPLY_SP (
    p_basket_id IN NUMBER,
    p_subtotal IN NUMBER,
    p_discount OUT NUMBER
)
AS
    v_shopper NUMBER;
    v_rate NUMBER;
BEGIN
    p_discount := 0;

    SELECT IDSHOPPER
    INTO v_shopper
    FROM BB_BASKET
    WHERE IDBASKET = p_basket_id
      AND ORDERPLACED = 0
    FOR UPDATE;

    BEGIN
        SELECT p.AMOUNT
        INTO v_rate
        FROM BB_PROMOLIST pl
        JOIN BB_PROMO p
          ON TRIM(pl.PROMO_FLAG) = p.IDPROMO
        WHERE pl.IDSHOPPER = v_shopper
          AND pl.MONTH = TO_CHAR(
              SYSDATE, 'MON', 'NLS_DATE_LANGUAGE=ENGLISH')
          AND pl.YEAR = TO_CHAR(SYSDATE, 'YYYY')
          AND pl.USED = 'N'
        FOR UPDATE OF pl.USED;

    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RETURN;
    END;

    p_discount := ROUND(p_subtotal * v_rate, 2);

    UPDATE BB_PROMOLIST
    SET USED = 'Y'
    WHERE IDSHOPPER = v_shopper
      AND MONTH = TO_CHAR(
          SYSDATE, 'MON', 'NLS_DATE_LANGUAGE=ENGLISH')
      AND YEAR = TO_CHAR(SYSDATE, 'YYYY')
      AND USED = 'N';

    UPDATE BB_BASKET
    SET PROMO = p_discount
    WHERE IDBASKET = p_basket_id;
END;

/
