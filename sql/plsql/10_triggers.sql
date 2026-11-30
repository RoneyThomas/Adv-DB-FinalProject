-- ============================================================
-- Database Triggers: Basket item stock check & product audit log
-- ============================================================

CREATE OR REPLACE TRIGGER trg_bb_basketitem_stock
  BEFORE INSERT OR UPDATE OF quantity ON bb_basketitem
  FOR EACH ROW
DECLARE
  v_stock bb_product.stock%TYPE;
  v_name  bb_product.productname%TYPE;
BEGIN
  SELECT NVL(stock, 0), productname
    INTO v_stock, v_name
    FROM bb_product
   WHERE idproduct = :NEW.idproduct;

  IF :NEW.quantity > v_stock THEN
    RAISE_APPLICATION_ERROR(
      pkg_util.c_err_insufficient_stock,
      'Requested quantity (' || :NEW.quantity || ') exceeds available stock (' ||
      v_stock || ') for ' || v_name || '.'
    );
  END IF;
EXCEPTION
  WHEN NO_DATA_FOUND THEN
    RAISE_APPLICATION_ERROR(pkg_util.c_err_not_found, 'Product ID ' || :NEW.idproduct || ' not found.');
END trg_bb_basketitem_stock;
/

CREATE OR REPLACE TRIGGER trg_bb_product_audit
  AFTER UPDATE OF description, price ON bb_product
  FOR EACH ROW
BEGIN
  IF NVL(:OLD.description, '<NULL>') <> NVL(:NEW.description, '<NULL>') THEN
    pkg_catalog.log_product_audit_sp(
      p_idproduct  => :NEW.idproduct,
      p_columnname => 'DESCRIPTION',
      p_oldvalue   => :OLD.description,
      p_newvalue   => :NEW.description
    );
  END IF;

  IF NVL(:OLD.price, -1) <> NVL(:NEW.price, -1) THEN
    pkg_catalog.log_product_audit_sp(
      p_idproduct  => :NEW.idproduct,
      p_columnname => 'PRICE',
      p_oldvalue   => TO_CHAR(:OLD.price, 'FM99990.00'),
      p_newvalue   => TO_CHAR(:NEW.price, 'FM99990.00')
    );
  END IF;
END trg_bb_product_audit;
/
