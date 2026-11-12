const express = require('express');
const { execute, withTransaction, oracledb } = require('../db/oracle');

const router = express.Router();

async function recalculateBasket(connection, idBasket) {
    await connection.execute(
        `UPDATE BB_Basket
            SET Quantity = NVL((SELECT SUM(Quantity) FROM BB_BasketItem WHERE idBasket = :idBasket), 0),
                SubTotal = NVL((SELECT SUM(Price * Quantity) FROM BB_BasketItem WHERE idBasket = :idBasket), 0)
          WHERE idBasket = :idBasket`,
        { idBasket },
        { autoCommit: false }
    );
}

// GET /api/v1/baskets/:id (basket + items + status history)
router.get('/:id', async (req, res) => {
    const idBasket = Number(req.params.id);
    if (!Number.isInteger(idBasket)) {
        return res.status(400).json({ error: 'Invalid basket id' });
    }

    const basketResult = await execute(
        `SELECT * FROM BB_Basket WHERE idBasket = :idBasket`,
        { idBasket }
    );
    if (basketResult.rows.length === 0) {
        return res.status(404).json({ error: 'Basket not found' });
    }

    const itemsResult = await execute(
        `SELECT bi.idBasketItem, bi.idProduct, p.ProductName, p.ProductImage,
                bi.Price, bi.Quantity, bi.option1, o1.OptionName AS Option1Name,
                bi.option2, o2.OptionName AS Option2Name
           FROM BB_BasketItem bi
           JOIN BB_Product p ON p.idProduct = bi.idProduct
           LEFT JOIN BB_ProductOptionDetail o1 ON o1.idOption = bi.option1
           LEFT JOIN BB_ProductOptionDetail o2 ON o2.idOption = bi.option2
          WHERE bi.idBasket = :idBasket
          ORDER BY bi.idBasketItem`,
        { idBasket }
    );

    const statusResult = await execute(
        `SELECT idStatus, idStage, dtStage, Notes, shipper, ShippingNum
           FROM BB_BasketStatus
          WHERE idBasket = :idBasket
          ORDER BY idStatus`,
        { idBasket }
    );

    res.json({
        data: {
            ...basketResult.rows[0],
            items: itemsResult.rows,
            statuses: statusResult.rows,
        },
    });
});

// POST /api/v1/baskets (create empty basket for a shopper)
router.post('/', async (req, res) => {
    const { idShopper } = req.body;
    if (idShopper === undefined) {
        return res.status(400).json({ error: 'idShopper is required' });
    }

    const result = await execute(
        `INSERT INTO BB_Basket (
            idBasket, Quantity, idShopper, OrderPlaced, SubTotal, Total, Shipping, Tax, Promo
         ) VALUES (
            bb_idBasket_seq.NEXTVAL, 0, :idShopper, 0, 0, 0, 0, 0, 0
         )
         RETURNING idBasket INTO :idBasket`,
        {
            idShopper: Number(idShopper),
            idBasket: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
    );

    res.status(201).json({
        message: 'Basket created',
        data: { idBasket: result.outBinds.idBasket[0] },
    });
});

// POST /api/v1/baskets/:id/items
router.post('/:id/items', async (req, res) => {
    const idBasket = Number(req.params.id);
    const { idProduct, quantity = 1, option1 = null, option2 = null } = req.body;

    if (!Number.isInteger(idBasket) || idProduct === undefined) {
        return res.status(400).json({ error: 'Valid basket id and idProduct are required' });
    }

    const idBasketItem = await withTransaction(async (connection) => {
        const prodResult = await connection.execute(
            `SELECT Price, SalePrice, SaleStart, SaleEnd
               FROM BB_Product
              WHERE idProduct = :idProduct`,
            { idProduct: Number(idProduct) }
        );

        if (prodResult.rows.length === 0) {
            const err = new Error('Product not found');
            err.statusCode = 404;
            throw err;
        }

        const product = prodResult.rows[0];
        const unitPrice = product.PRICE;

        const insertResult = await connection.execute(
            `INSERT INTO BB_BasketItem (
                idBasketItem, idProduct, Price, Quantity, idBasket, option1, option2
             ) VALUES (
                bb_idBasketitem_seq.NEXTVAL, :idProduct, :price, :quantity, :idBasket, :option1, :option2
             )
             RETURNING idBasketItem INTO :idBasketItem`,
            {
                idProduct: Number(idProduct),
                price: unitPrice,
                quantity: Number(quantity),
                idBasket,
                option1: option1 !== null ? Number(option1) : null,
                option2: option2 !== null ? Number(option2) : null,
                idBasketItem: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
            },
            { autoCommit: false }
        );

        await recalculateBasket(connection, idBasket);
        return insertResult.outBinds.idBasketItem[0];
    });

    res.status(201).json({
        message: 'Item added to basket',
        data: { idBasketItem },
    });
});

// PUT /api/v1/baskets/:id/items/:itemId
router.put('/:id/items/:itemId', async (req, res) => {
    const idBasket = Number(req.params.id);
    const idBasketItem = Number(req.params.itemId);
    const { quantity } = req.body;

    if (!Number.isInteger(idBasket) || !Number.isInteger(idBasketItem) || quantity === undefined) {
        return res.status(400).json({ error: 'Valid basket id, itemId, and quantity are required' });
    }

    await withTransaction(async (connection) => {
        const updateResult = await connection.execute(
            `UPDATE BB_BasketItem
                SET Quantity = :quantity
              WHERE idBasketItem = :idBasketItem AND idBasket = :idBasket`,
            { quantity: Number(quantity), idBasketItem, idBasket },
            { autoCommit: false }
        );

        if (updateResult.rowsAffected === 0) {
            const err = new Error('Basket item not found');
            err.statusCode = 404;
            throw err;
        }

        await recalculateBasket(connection, idBasket);
    });

    res.json({ message: 'Basket item updated' });
});

// DELETE /api/v1/baskets/:id/items/:itemId
router.delete('/:id/items/:itemId', async (req, res) => {
    const idBasket = Number(req.params.id);
    const idBasketItem = Number(req.params.itemId);

    if (!Number.isInteger(idBasket) || !Number.isInteger(idBasketItem)) {
        return res.status(400).json({ error: 'Invalid basket or item id' });
    }

    await withTransaction(async (connection) => {
        const deleteResult = await connection.execute(
            `DELETE FROM BB_BasketItem
              WHERE idBasketItem = :idBasketItem AND idBasket = :idBasket`,
            { idBasketItem, idBasket },
            { autoCommit: false }
        );

        if (deleteResult.rowsAffected === 0) {
            const err = new Error('Basket item not found');
            err.statusCode = 404;
            throw err;
        }

        await recalculateBasket(connection, idBasket);
    });

    res.json({ message: 'Basket item removed' });
});

// POST /api/v1/baskets/:id/checkout
// NOTE: This currently computes shipping/tax/total in SQL/JS.
// When you add your PL/SQL stored procedures later, you can replace the body of
// withTransaction with: await connection.execute(`BEGIN your_checkout_proc(:idBasket, ...); END;`, ...);
router.post('/:id/checkout', async (req, res) => {
    const idBasket = Number(req.params.id);
    if (!Number.isInteger(idBasket)) {
        return res.status(400).json({ error: 'Invalid basket id' });
    }

    const { shipState = 'VA', promoCode = null } = req.body || {};

    const summary = await withTransaction(async (connection) => {
        await recalculateBasket(connection, idBasket);

        const basketRes = await connection.execute(
            `SELECT Quantity, SubTotal, OrderPlaced FROM BB_Basket WHERE idBasket = :idBasket`,
            { idBasket }
        );
        if (basketRes.rows.length === 0) {
            const err = new Error('Basket not found');
            err.statusCode = 404;
            throw err;
        }
        const basket = basketRes.rows[0];
        if (basket.ORDERPLACED === 1) {
            const err = new Error('Basket has already been checked out');
            err.statusCode = 409;
            throw err;
        }

        const shipRes = await connection.execute(
            `SELECT Fee FROM BB_Shipping WHERE :qty BETWEEN Low AND High`,
            { qty: basket.QUANTITY }
        );
        const shipping = shipRes.rows[0]?.FEE ?? 0;

        const taxRes = await connection.execute(
            `SELECT TaxRate FROM BB_Tax WHERE State = :state`,
            { state: String(shipState).toUpperCase() }
        );
        const taxRate = taxRes.rows[0]?.TAXRATE ?? 0;

        let discountRate = 0;
        if (promoCode) {
            const promoRes = await connection.execute(
                `SELECT amount FROM BB_Promo WHERE idPromo = :promoCode`,
                { promoCode }
            );
            discountRate = promoRes.rows[0]?.AMOUNT ?? 0;
        }

        const subtotal = Number(basket.SUBTOTAL || 0);
        const discountedSubtotal = subtotal * (1 - discountRate);
        const tax = Number((discountedSubtotal * taxRate).toFixed(2));
        const total = Number((discountedSubtotal + shipping + tax).toFixed(2));

        await connection.execute(
            `UPDATE BB_Basket
                SET OrderPlaced = 1,
                    Shipping = :shipping,
                    Tax = :tax,
                    Total = :total,
                    ShipState = :shipState,
                    dtOrdered = SYSDATE
              WHERE idBasket = :idBasket`,
            {
                shipping,
                tax,
                total,
                shipState: String(shipState).toUpperCase(),
                idBasket,
            },
            { autoCommit: false }
        );

        await connection.execute(
            `INSERT INTO BB_BasketStatus (idStatus, idBasket, idStage, dtStage, Notes)
             VALUES (bb_status_seq.NEXTVAL, :idBasket, 1, SYSDATE, 'Order placed via API')`,
            { idBasket },
            { autoCommit: false }
        );

        return { subtotal, shipping, tax, total };
    });

    res.json({
        message: 'Order placed successfully',
        data: { idBasket, ...summary },
    });
});

module.exports = router;

