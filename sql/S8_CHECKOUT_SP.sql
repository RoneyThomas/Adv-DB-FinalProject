CREATE OR REPLACE PROCEDURE CHECKOUT_SP (
    p_basket_id IN NUMBER,
    p_state IN VARCHAR2
)
AS
    v_result VARCHAR2(200);
    v_subtotal NUMBER;
    v_tax NUMBER;
    v_shipping NUMBER;
    v_total NUMBER;
    v_discount NUMBER;
    v_orderplaced NUMBER;
BEGIN
    SAVEPOINT checkout_start;

    SELECT orderplaced
    INTO v_orderplaced
    FROM BB_BASKET
    WHERE idbasket = p_basket_id
    FOR UPDATE;

    IF v_orderplaced = 1 THEN
        RAISE_APPLICATION_ERROR(
            -20010, 'Order already placed');
    END IF;

    CHECK_BASKET_STOCK_SP(p_basket_id, v_result);

    IF NVL(v_result, 'Unknown') <> 'All items in stock!' THEN
        RAISE_APPLICATION_ERROR(-20011, v_result);
    END IF;

    BASKET_TOTAL_SP(
        p_basket_id, p_state,
        v_subtotal, v_tax,
        v_shipping, v_total
    );

    PROMO_APPLY_SP(
        p_basket_id, v_subtotal, v_discount
    );

    UPDATE BB_BASKET
    SET subtotal = v_subtotal,
        tax = v_tax,
        shipping = v_shipping,
        promo = NVL(v_discount, 0),
        total = v_total - NVL(v_discount, 0),
        shipstate = UPPER(TRIM(p_state)),
        dtordered = SYSDATE,
        orderplaced = 1
    WHERE idbasket = p_basket_id;

    INSERT INTO BB_BASKETSTATUS (
        idstatus, idbasket, idstage,
        dtstage, notes
    )
    VALUES (
        BB_STATUS_SEQ.NEXTVAL,
        p_basket_id, 1,
        SYSDATE, 'Order placed'
    );

    COMMIT;

EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK TO checkout_start;
        RAISE;
END;
/
