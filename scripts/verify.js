const assert = require('assert');

try {
    process.loadEnvFile();
} catch (err) {
    if (err.code !== 'ENOENT') throw err;
}

process.env.PORT = process.env.VERIFY_PORT || '3456';
process.env.DB_RESET_ON_STARTUP = 'true';

const { initPool, closePool, getConnection, execute, callFunction, oracledb } = require('../db/oracle');
const { initDatabase } = require('../db/initDb');
const { app } = require('../app');

const BASE = `http://localhost:${process.env.PORT}/api/v1`;

async function api(path, { method = 'GET', body, token } = {}) {
    const res = await fetch(`${BASE}${path}`, {
        method,
        headers: {
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
}

async function main() {
    let server;
    try {
        console.log('1. Resetting schema and compiling all 9 PL/SQL packages, triggers, and wrappers...');
        await initPool();
        await initDatabase();

        // Check user_errors and invalid objects
        const errRes = await execute(`SELECT name, type, line, text FROM user_errors`);
        assert.strictEqual(errRes.rows.length, 0, `Unexpected user_errors: ${JSON.stringify(errRes.rows)}`);

        const invRes = await execute(
            `SELECT object_name, object_type, status
               FROM user_objects
              WHERE (object_name LIKE 'BB_%' OR object_name LIKE 'PKG_%' OR object_name LIKE 'TRG_%'
                     OR object_name IN ('PROD_UPDATE_DESC_SP','PROD_ADD_SP','PROD_SEARCH_SP','PROD_LIST_SP',
                                        'CK_SALE_SF','TAX_COST_SP','STATUS_SHIP_SP','BASKET_ADD_SP',
                                        'CHECK_BASKET_STOCK_SP','TOT_PURCH_SF'))
                AND status <> 'VALID'`
        );
        assert.strictEqual(invRes.rows.length, 0, `Invalid objects found: ${JSON.stringify(invRes.rows)}`);
        console.log('   OK: 0 user_errors, 0 invalid objects.');

        server = await new Promise((resolve) => {
            const s = app.listen(Number(process.env.PORT), () => resolve(s));
        });
        console.log(`2. Test Express server listening on port ${process.env.PORT}.`);

        // Health check
        const statusRes = await api('/status');
        assert.strictEqual(statusRes.status, 200);

        // Login tests (staff + shopper + invalid + logon audit)
        const staffLogin = await api('/auth/login', {
            method: 'POST',
            body: { username: 'Crackj', password: 'flyby' },
        });
        assert.strictEqual(staffLogin.status, 200);
        assert.strictEqual(staffLogin.data.data.role, 'staff');
        const staffToken = staffLogin.data.token;

        const shopperLogin = await api('/auth/login', {
            method: 'POST',
            body: { username: 'rat55', password: 'kile' },
        });
        assert.strictEqual(shopperLogin.status, 200);
        assert.strictEqual(shopperLogin.data.data.role, 'shopper');
        const shopperToken = shopperLogin.data.token;

        const badLogin = await api('/auth/login', {
            method: 'POST',
            body: { username: 'spider', password: '' },
        });
        assert.strictEqual(badLogin.status, 400);

        const wrongPass = await api('/auth/login', {
            method: 'POST',
            body: { username: 'Crackj', password: 'wrong' },
        });
        assert.strictEqual(wrongPass.status, 401);

        const logonAudit = await execute(`SELECT COUNT(*) AS CNT FROM bb_audit_logon`);
        assert(logonAudit.rows[0].CNT >= 2, 'Expected BB_AUDIT_LOGON entries');

        // Role enforcement check
        const forbiddenDesc = await api('/products/1/description', {
            method: 'PUT',
            token: shopperToken,
            body: { description: 'Unauthorized edit' },
        });
        assert.strictEqual(forbiddenDesc.status, 403);
        console.log('   OK: Login, BB_AUDIT_LOGON, and staff role protection passed.');

        // Required #1: PROD_UPDATE_DESC_SP
        const updDesc = await api('/products/1/description', {
            method: 'PUT',
            token: staffToken,
            body: { description: 'CapressoBar Model #388' },
        });
        assert.strictEqual(updDesc.status, 200);
        const prod1 = await api('/products/1');
        assert.strictEqual(prod1.data.data.DESCRIPTION, 'CapressoBar Model #388');

        const missingProdUpd = await api('/products/9999/description', {
            method: 'PUT',
            token: staffToken,
            body: { description: 'Missing' },
        });
        assert.strictEqual(missingProdUpd.status, 404);

        // Audit trigger check
        const auditRows = await execute(
            `SELECT columnname, newvalue FROM bb_product_audit WHERE idproduct = 1`
        );
        assert.strictEqual(auditRows.rows.length, 1);
        assert.strictEqual(auditRows.rows[0].COLUMNNAME, 'DESCRIPTION');
        assert.strictEqual(auditRows.rows[0].NEWVALUE, 'CapressoBar Model #388');

        // Required #2: PROD_ADD_SP (API + 5-param standalone wrapper)
        const addProd = await api('/products', {
            method: 'POST',
            token: staffToken,
            body: {
                productName: 'Roasted Blend',
                description: 'Rich medium-dark coffee',
                productImage: 'roasted.jpg',
                price: 9.5,
                active: 1,
            },
        });
        assert.strictEqual(addProd.status, 201);
        assert(addProd.data.data.idProduct >= 15);

        await execute(`BEGIN prod_add_sp('Wrapper Blend', 'Standalone test', 'wrap.jpg', 11.25, 1); END;`);
        const wrapCheck = await execute(`SELECT COUNT(*) AS CNT FROM bb_product WHERE productname = 'Wrapper Blend'`);
        assert.strictEqual(wrapCheck.rows[0].CNT, 1);

        // Required #3: PROD_SEARCH_SP & PROD_LIST_SP + hostile sort input
        const listAll = await api('/products');
        const searchBlank = await api('/products?q=');
        assert.strictEqual(listAll.data.data.length, searchBlank.data.data.length);

        const searchCapresso = await api('/products?q=Capresso');
        assert(searchCapresso.data.data.length >= 2);

        const hostileSort = await api('/products?sort=price%3B%20DROP%20TABLE%20bb_product');
        assert.strictEqual(hostileSort.status, 400);

        // Required #4: CK_SALE_SF
        const onSale = await api('/sale?productId=6&date=2012-06-10');
        assert.strictEqual(onSale.data.data.saleStatus, 'ON SALE!');
        const offSale = await api('/sale?productId=6&date=2012-06-19');
        assert.strictEqual(offSale.data.data.saleStatus, 'Great Deal!');

        // Required #5: TAX_COST_SP
        const taxVa = await api('/tax?state=VA&subtotal=100');
        assert.strictEqual(taxVa.data.data.tax, 4.5);
        const taxUnknown = await api('/tax?state=ZZ&subtotal=100');
        assert.strictEqual(taxUnknown.data.data.tax, 0);

        // Required #6: STATUS_SHIP_SP + ORDER_TRACK_SP
        const shipRes = await api('/orders/3/ship', {
            method: 'POST',
            token: staffToken,
            body: { shipDate: '2012-02-20', shipper: 'UPS', trackingNumber: 'ZW2384YXK4957' },
        });
        assert.strictEqual(shipRes.status, 201);
        const trackRes = await api('/orders/3/status');
        assert(trackRes.data.data.some((r) => r.SHIPPINGNUM === 'ZW2384YXK4957'));

        // Required #7: BASKET_ADD_SP (basket 14, prod 8, 10.80, qty 1, size 2, form 4)
        const addItemRes = await api('/baskets/14/items', {
            method: 'POST',
            body: { idProduct: 8, price: 10.8, quantity: 1, option1: 2, option2: 4 },
        });
        assert.strictEqual(addItemRes.status, 201);

        // Trigger TRG_BB_BASKETITEM_STOCK rejects qty > stock (product 8 has stock 53, Quantity col is NUMBER(2))
        const overStockItem = await api('/baskets/14/items', {
            method: 'POST',
            body: { idProduct: 8, price: 10.8, quantity: 90 },
        });
        assert.strictEqual(overStockItem.status, 409);

        // Required #8: CHECK_BASKET_STOCK_SP + empty basket + low-stock rollback
        const stock14 = await api('/baskets/14/stock-check');
        assert.strictEqual(stock14.data.data.inStock, true);

        const emptyBasket = await api('/baskets', { method: 'POST', body: { idShopper: 21 } });
        assert.strictEqual(emptyBasket.status, 201);
        const emptyStock = await api(`/baskets/${emptyBasket.data.data.idBasket}/stock-check`);
        assert(emptyStock.data.data.message.includes('empty'));

        // Low-stock rollback check directly in one Oracle connection (basket 6 contains product 10)
        const conn = await getConnection();
        try {
            await conn.execute(`UPDATE bb_product SET stock = 0 WHERE idproduct = 10`, [], { autoCommit: false });
            const msgRes = await conn.execute(
                `BEGIN check_basket_stock_sp(6, :msg); END;`,
                { msg: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 4000 } }
            );
            assert(msgRes.outBinds.msg.includes('Insufficient stock'), msgRes.outBinds.msg);
            await conn.rollback();
            const afterRb = await conn.execute(`SELECT stock FROM bb_product WHERE idproduct = 10`);
            assert.strictEqual(afterRb.rows[0].STOCK, 50);
        } finally {
            await conn.close();
        }

        // Required #9: TOT_PURCH_SF & spending report (blank, valid, invalid)
        const tot21 = await callFunction('tot_purch_sf', oracledb.NUMBER, { p_idshopper: 21 });
        assert(tot21 > 0);
        const spendAll = await api('/reports/spending');
        assert(spendAll.data.data.length >= 7);
        const spend21 = await api('/reports/spending?shopperId=21');
        assert.strictEqual(spend21.data.data.length, 1);
        const spendInvalid = await api('/reports/spending?shopperId=9999');
        assert.strictEqual(spendInvalid.status, 404);
        console.log('   OK: All 9 required items + triggers + wrappers passed.');

        // Lookups & Checkout + Promo
        const lookupDepts = await api('/lookups/departments');
        assert(lookupDepts.data.data.length >= 3);

        // Shopper 21 creates basket, adds item, checks out with promo B
        const b21 = await api('/baskets', { method: 'POST', body: { idShopper: 21 } });
        const b21Id = b21.data.data.idBasket;
        await api(`/baskets/${b21Id}/items`, { method: 'POST', body: { idProduct: 7, quantity: 1 } });
        const totalsRes = await api(`/baskets/${b21Id}/totals`, { method: 'POST', body: { state: 'VA' } });
        assert.strictEqual(totalsRes.status, 200);
        const badStateRes = await api(`/baskets/${b21Id}/checkout`, {
            method: 'POST',
            body: { shipState: 'Virginia' },
        });
        assert.strictEqual(badStateRes.status, 400);
        const checkoutRes = await api(`/baskets/${b21Id}/checkout`, {
            method: 'POST',
            body: { shipState: 'VA', promoCode: 'B' },
        });
        assert.strictEqual(checkoutRes.status, 200);
        assert(checkoutRes.data.data.discount > 0);

        // Shopper 22 auto-applies active promo when promoCode is omitted
        const b22 = await api('/baskets', { method: 'POST', body: { idShopper: 22 } });
        await api(`/baskets/${b22.data.data.idBasket}/items`, { method: 'POST', body: { idProduct: 7, quantity: 1 } });
        const autoPromoCheckout = await api(`/baskets/${b22.data.data.idBasket}/checkout`, {
            method: 'POST',
            body: { shipState: 'VA' },
        });
        assert.strictEqual(autoPromoCheckout.status, 200);
        assert(autoPromoCheckout.data.data.discount > 0);

        // Inventory reorder (prod 5 succeeds, prod 10 rejected) + receive stock
        const reorder5 = await api('/inventory/reorder', {
            method: 'POST',
            token: staffToken,
            body: { idProduct: 5 },
        });
        assert.strictEqual(reorder5.status, 201);
        const reorder10 = await api('/inventory/reorder', {
            method: 'POST',
            token: staffToken,
            body: { idProduct: 10 },
        });
        assert.strictEqual(reorder10.status, 409);

        const receive5 = await api(`/inventory/requests/${reorder5.data.data.idRequest}/receive`, {
            method: 'POST',
            token: staffToken,
        });
        assert.strictEqual(receive5.status, 200);

        // Dynamic Report Runner + adding a new row with 0 code change
        const summaryRes = await api('/reports/sales-summary', { method: 'POST', token: staffToken });
        assert.strictEqual(summaryRes.status, 200);
        assert(summaryRes.data.data.rowsWritten > 0);

        const topSpenders = await api('/reports/TOP_SPENDERS');
        assert(topSpenders.data.data.length > 0);
        const sales2012 = await api('/reports/SALES_BY_MONTH?param1=2012');
        assert(sales2012.data.data.length > 0);

        await execute(
            `INSERT INTO bb_report_config (report_code, title, description, sql_text, param_names, staff_only)
             VALUES ('TEST_DEPT_COUNT', 'Department Count', 'Dynamic test', 'SELECT COUNT(*) AS dept_count FROM bb_department', NULL, 'N')`
        );
        const dynamicNewReport = await api('/reports/TEST_DEPT_COUNT');
        assert.strictEqual(dynamicNewReport.status, 200);
        assert.strictEqual(dynamicNewReport.data.data[0].DEPT_COUNT, 3);
        console.log('   OK: Lookups, checkout, promo, inventory, and dynamic report runner passed.');

        // Concurrency test: 2 concurrent checkouts for the last 1 unit of product 9
        await execute(`UPDATE bb_product SET stock = 1, reorder = 0 WHERE idproduct = 9`);
        const c1 = await api('/baskets', { method: 'POST', body: { idShopper: 21 } });
        const c2 = await api('/baskets', { method: 'POST', body: { idShopper: 22 } });
        await api(`/baskets/${c1.data.data.idBasket}/items`, { method: 'POST', body: { idProduct: 9, quantity: 1 } });
        await api(`/baskets/${c2.data.data.idBasket}/items`, { method: 'POST', body: { idProduct: 9, quantity: 1 } });

        const [r1, r2] = await Promise.all([
            api(`/baskets/${c1.data.data.idBasket}/checkout`, { method: 'POST', body: { shipState: 'VA' } }),
            api(`/baskets/${c2.data.data.idBasket}/checkout`, { method: 'POST', body: { shipState: 'VA' } }),
        ]);
        const statuses = [r1.status, r2.status].sort();
        assert.deepStrictEqual(statuses, [200, 409], `Expected [200, 409], got ${JSON.stringify(statuses)}`);
        const stockAfter = await execute(`SELECT stock FROM bb_product WHERE idproduct = 9`);
        assert.strictEqual(stockAfter.rows[0].STOCK, 0);
        console.log('   OK: 2-session concurrency checkout test passed (1 succeeded, 1 rejected, stock = 0).');

        // Clean reset so the database is fresh for demo
        console.log('3. Resetting database back to clean demo seed state...');
        await initDatabase();
        console.log('ALL VERIFICATION CHECKS PASSED!');
    } finally {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await closePool().catch(() => {});
    }
}

main().catch((err) => {
    console.error('VERIFICATION FAILED:', err);
    process.exit(1);
});
