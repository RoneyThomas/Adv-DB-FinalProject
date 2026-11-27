const express = require('express');
const { execute, withTransaction, oracledb } = require('../db/oracle');

const router = express.Router();

async function recalculateBasket(connection, idBasket) {
    await connection.execute(
        `UPDATE BB_Basket
         SET Quantity = NVL(
             (SELECT SUM(Quantity)
              FROM BB_BasketItem
              WHERE idBasket = :idBasket), 0),
             SubTotal = NVL(
             (SELECT SUM(Price * Quantity)
              FROM BB_BasketItem
              WHERE idBasket = :idBasket), 0)
         WHERE idBasket = :idBasket`,
        { idBasket },
        { autoCommit: false }
    );
}

// GET basket details, items and status history
router.get('/:id', async (req, res) => {
    const idBasket = Number(req.params.id);

    if (!Number.isInteger(idBasket)) {
        return res.status(400).json({
            error: 'Invalid basket id'
        });
    }

    const basketResult = await execute(
        `SELECT * FROM BB_Basket
         WHERE idBasket = :idBasket`,
        { idBasket }
    );

    if (basketResult.rows.length === 0) {
        return res.status(404).json({
            error: 'Basket not found'
        });
    }

    const itemsResult = await execute(
        `SELECT bi.idBasketItem,
                bi.idProduct,
                p.ProductName,
                p.ProductImage,
                bi.Price,
                bi.Quantity,
                bi.option1,
                o1.OptionName AS Option1Name,
                bi.option2,
                o2.OptionName AS Option2Name
         FROM BB_BasketItem bi
         JOIN BB_Product p
             ON p.idProduct = bi.idProduct
         LEFT JOIN BB_ProductOptionDetail o1
             ON o1.idOption = bi.option1
         LEFT JOIN BB_ProductOptionDetail o2
             ON o2.idOption = bi.option2
         WHERE bi.idBasket = :idBasket
         ORDER BY bi.idBasketItem`,
        { idBasket }
    );

    const statusResult = await execute(
        `SELECT idStatus, idStage, dtStage,
                Notes, shipper, ShippingNum
         FROM BB_BasketStatus
         WHERE idBasket = :idBasket
         ORDER BY idStatus`,
        { idBasket }
    );

    res.json({
        data: {
            ...basketResult.rows[0],
            items: itemsResult.rows,
            statuses: statusResult.rows
        }
    });
});

// POST create a new basket
router.post('/', async (req, res) => {
    const { idShopper } = req.body;

    if (idShopper === undefined) {
        return res.status(400).json({
            error: 'idShopper is required'
        });
    }

    const result = await execute(
        `INSERT INTO BB_Basket (
            idBasket, Quantity, idShopper,
            OrderPlaced, SubTotal, Total,
            Shipping, Tax, Promo
         ) VALUES (
            bb_idBasket_seq.NEXTVAL,
            0, :idShopper, 0, 0, 0, 0, 0, 0
         )
         RETURNING idBasket INTO :idBasket`,
        {
            idShopper: Number(idShopper),
            idBasket: {
                dir: oracledb.BIND_OUT,
                type: oracledb.NUMBER
            }
        }
    );

    res.status(201).json({
        message: 'Basket created',
        data: {
            idBasket: result.outBinds.idBasket[0]
        }
    });
});

// POST add an item to a basket
router.post('/:id/items', async (req, res) => {
    const idBasket = Number(req.params.id);

    const {
        idProduct,
        quantity = 1,
        option1 = null,
        option2 = null
    } = req.body;

    if (!Number.isInteger(idBasket) ||
        idProduct === undefined) {
        return res.status(400).json({
            error: 'Valid basket id and idProduct are required'
        });
    }

    const idBasketItem = await withTransaction(
        async (connection) => {

            const prodResult = await connection.execute(
                `SELECT Price, SalePrice,
                        SaleStart, SaleEnd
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
                    idBasketItem, idProduct,
                    Price, Quantity, idBasket,
                    option1, option2
                 ) VALUES (
                    bb_idBasketitem_seq.NEXTVAL,
                    :idProduct, :price, :quantity,
                    :idBasket, :option1, :option2
                 )
                 RETURNING idBasketItem INTO :idBasketItem`,
                {
                    idProduct: Number(idProduct),
                    price: unitPrice,
                    quantity: Number(quantity),
                    idBasket,
                    option1: option1 !== null
                        ? Number(option1) : null,
                    option2: option2 !== null
                        ? Number(option2) : null,
                    idBasketItem: {
                        dir: oracledb.BIND_OUT,
                        type: oracledb.NUMBER
                    }
                },
                { autoCommit: false }
            );

            await recalculateBasket(connection, idBasket);

            return insertResult.outBinds.idBasketItem[0];
        }
    );

    res.status(201).json({
        message: 'Item added to basket',
        data: { idBasketItem }
    });
});

// PUT update basket item quantity
router.put('/:id/items/:itemId', async (req, res) => {
    const idBasket = Number(req.params.id);
    const idBasketItem = Number(req.params.itemId);
    const { quantity } = req.body;

    if (!Number.isInteger(idBasket) ||
        !Number.isInteger(idBasketItem) ||
        quantity === undefined) {
        return res.status(400).json({
            error: 'Valid basket id, itemId, and quantity are required'
        });
    }

    await withTransaction(async (connection) => {
        const updateResult = await connection.execute(
            `UPDATE BB_BasketItem
             SET Quantity = :quantity
             WHERE idBasketItem = :idBasketItem
             AND idBasket = :idBasket`,
            {
                quantity: Number(quantity),
                idBasketItem,
                idBasket
            },
            { autoCommit: false }
        );

        if (updateResult.rowsAffected === 0) {
            const err = new Error('Basket item not found');
            err.statusCode = 404;
            throw err;
        }

        await recalculateBasket(connection, idBasket);
    });

    res.json({
        message: 'Basket item updated'
    });
});

// DELETE remove an item from a basket
router.delete('/:id/items/:itemId', async (req, res) => {
    const idBasket = Number(req.params.id);
    const idBasketItem = Number(req.params.itemId);

    if (!Number.isInteger(idBasket) ||
        !Number.isInteger(idBasketItem)) {
        return res.status(400).json({
            error: 'Invalid basket or item id'
        });
    }

    await withTransaction(async (connection) => {
        const deleteResult = await connection.execute(
            `DELETE FROM BB_BasketItem
             WHERE idBasketItem = :idBasketItem
             AND idBasket = :idBasket`,
            {
                idBasketItem,
                idBasket
            },
            { autoCommit: false }
        );

        if (deleteResult.rowsAffected === 0) {
            const err = new Error('Basket item not found');
            err.statusCode = 404;
            throw err;
        }

        await recalculateBasket(connection, idBasket);
    });

    res.json({
        message: 'Basket item removed'
    });
});

// POST checkout using Oracle PL/SQL stored procedure
router.post('/:id/checkout', async (req, res) => {
    const idBasket = Number(req.params.id);

    if (!Number.isInteger(idBasket) || idBasket <= 0) {
        return res.status(400).json({
            error: 'Invalid basket id'
        });
    }

    const { shipState = 'VA', promoCode = null } = req.body || {};
    const state = String(shipState).trim().toUpperCase();

    if (!/^[A-Z]{2}$/.test(state)) {
        return res.status(400).json({
            error: 'Invalid shipping state'
        });
    }

    if (promoCode !== null) {
        return res.status(400).json({
            error: 'Promotions are applied automatically during checkout'
        });
    }

    const basketResult = await execute(
        `SELECT OrderPlaced
         FROM BB_Basket
         WHERE idBasket = :idBasket`,
        { idBasket }
    );

    if (basketResult.rows.length === 0) {
        return res.status(404).json({
            error: 'Basket not found'
        });
    }

    if (basketResult.rows[0].ORDERPLACED === 1) {
        return res.status(409).json({
            error: 'Basket has already been checked out'
        });
    }

    try {
        await execute(
            `BEGIN
                CHECKOUT_SP(:idBasket, :shipState);
             END;`,
            {
                idBasket,
                shipState: state
            },
            { autoCommit: false }
        );
    } catch (err) {
        if (err.errorNum === 20010) {
            return res.status(409).json({
                error: 'Basket has already been checked out'
            });
        }

        if (err.errorNum === 20011) {
            return res.status(409).json({
                error: 'Stock availability check failed'
            });
        }

        if (err.errorNum === 1403) {
            return res.status(404).json({
                error: 'Required checkout record not found'
            });
        }

        throw err;
    }

    const result = await execute(
        `SELECT SubTotal, Shipping, Tax, Promo, Total
         FROM BB_Basket
         WHERE idBasket = :idBasket`,
        { idBasket }
    );

    const basket = result.rows[0];

    res.json({
        message: 'Order placed successfully',
        data: {
            idBasket,
            subtotal: basket.SUBTOTAL,
            shipping: basket.SHIPPING,
            tax: basket.TAX,
            discount: basket.PROMO,
            total: basket.TOTAL
        }
    });
});

module.exports = router;