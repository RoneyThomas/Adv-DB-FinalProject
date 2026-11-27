CREATE OR REPLACE FUNCTION SHIP_COST_SF (
    p_item_count IN NUMBER
)
RETURN NUMBER
AS
    v_fee NUMBER;
BEGIN
    SELECT fee
    INTO v_fee
    FROM bb_shipping
    WHERE p_item_count BETWEEN low AND high;

    RETURN v_fee;
END;

/

CREATE OR REPLACE PROCEDURE TAX_COST_SP (
    p_state IN VARCHAR2,
    p_subtotal IN NUMBER,
    p_tax OUT NUMBER
)
AS
    v_taxrate NUMBER;
BEGIN
    SELECT taxrate
    INTO v_taxrate
    FROM bb_tax
    WHERE state = UPPER(TRIM(p_state));

    p_tax := ROUND(p_subtotal * v_taxrate, 2);

EXCEPTION
    WHEN NO_DATA_FOUND THEN
        p_tax := 0;
END;

/
