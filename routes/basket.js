const express = require('express');
const { callProcedure, maskCardNumber, oracledb } = require('../db/oracle');
const PROCS = require('../db/procedures');

const router = express.Router();

// GET /api/v1/tax?state=&subtotal=
router.get('/tax', async (req, res) => {
    const state = req.query.state !== undefined ? String(req.query.state) : '';
    const subtotal = Number(req.query.subtotal ?? 0);

    if (Number.isNaN(subtotal) || subtotal < 0) {
        return res.status(400).json({ error: 'Valid non-negative subtotal is required' });
    }

    const result = await callProcedure(PROCS.BASKET.TAX_COST, {
        p_state: state,
        p_subtotal: subtotal,
        p_tax: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });

    res.json({
        data: {
            state: state.toUpperCase(),
            subtotal,
            tax: result.p_tax,
        },
    });
});

// POST /api/v1/baskets
router.post('/baskets', async (req, res) => {
    const idShopper = Number(req.body.idShopper);
    if (!Number.isInteger(idShopper)) {
        return res.status(400).json({ error: 'Valid idShopper is required' });
    }

    const result = await callProcedure(PROCS.BASKET.CREATE, {
        p_idshopper: idShopper,
        p_idbasket: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });

    res.status(201).json({
        message: 'Basket created',
        data: { idBasket: result.p_idbasket },
    });
});

// GET /api/v1/shoppers/:id/baskets
router.get('/shoppers/:id/baskets', async (req, res) => {
    const idShopper = Number(req.params.id);
    if (!Number.isInteger(idShopper)) {
        return res.status(400).json({ error: 'Invalid shopper id' });
    }

    const result = await callProcedure(PROCS.BASKET.SHOPPER_BASKETS, {
        p_idshopper: idShopper,
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    const rows = result.p_cursor.rows.map((row) => ({
        ...row,
        MASKED_CARD: row.MASKED_CARD || maskCardNumber(row.CARDNUMBER),
    }));

    res.json({
        columns: result.p_cursor.columns,
        data: rows,
    });
});

// GET /api/v1/baskets/:id
router.get('/baskets/:id', async (req, res) => {
    const idBasket = Number(req.params.id);
    if (!Number.isInteger(idBasket)) {
        return res.status(400).json({ error: 'Invalid basket id' });
    }

    const [basketRes, trackRes] = await Promise.all([
        callProcedure(PROCS.BASKET.GET_BASKET, {
            p_idbasket: idBasket,
            p_basket_cur: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
            p_items_cur: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
        }),
        callProcedure(PROCS.ORDERS.TRACK, {
            p_idbasket: idBasket,
            p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
        }),
    ]);

    const basketRow = basketRes.p_basket_cur.rows[0];
    res.json({
        data: {
            ...basketRow,
            MASKED_CARD: basketRow.MASKED_CARD || maskCardNumber(basketRow.CARDNUMBER),
            items: basketRes.p_items_cur.rows,
            statuses: trackRes.p_cursor.rows,
        },
    });
});

// POST /api/v1/baskets/:id/items
router.post('/baskets/:id/items', async (req, res) => {
    const idBasket = Number(req.params.id);
    const {
        idProduct,
        price = null,
        quantity = 1,
        option1 = null,
        option2 = null,
    } = req.body;

    if (!Number.isInteger(idBasket) || idProduct === undefined) {
        return res.status(400).json({ error: 'Valid basket id and idProduct are required' });
    }

    await callProcedure(PROCS.BASKET.ADD_ITEM, {
        p_idproduct: Number(idProduct),
        p_idbasket: idBasket,
        p_price: price !== null && price !== '' ? Number(price) : null,
        p_qty: Number(quantity),
        p_opt1: option1 !== null && option1 !== '' ? Number(option1) : null,
        p_opt2: option2 !== null && option2 !== '' ? Number(option2) : null,
    });

    res.status(201).json({ message: 'Item added to basket' });
});

// PUT /api/v1/baskets/:id/items/:itemId
router.put('/baskets/:id/items/:itemId', async (req, res) => {
    const idBasketItem = Number(req.params.itemId);
    const { quantity } = req.body;

    if (!Number.isInteger(idBasketItem) || quantity === undefined) {
        return res.status(400).json({ error: 'Valid itemId and quantity are required' });
    }

    await callProcedure(PROCS.BASKET.UPDATE_QTY, {
        p_idbasketitem: idBasketItem,
        p_qty: Number(quantity),
    });

    res.json({ message: 'Basket item quantity updated' });
});

// DELETE /api/v1/baskets/:id/items/:itemId
router.delete('/baskets/:id/items/:itemId', async (req, res) => {
    const idBasketItem = Number(req.params.itemId);
    if (!Number.isInteger(idBasketItem)) {
        return res.status(400).json({ error: 'Invalid itemId' });
    }

    await callProcedure(PROCS.BASKET.REMOVE_ITEM, {
        p_idbasketitem: idBasketItem,
    });

    res.json({ message: 'Basket item removed' });
});

// POST /api/v1/baskets/:id/totals
router.post('/baskets/:id/totals', async (req, res) => {
    const idBasket = Number(req.params.id);
    if (!Number.isInteger(idBasket)) {
        return res.status(400).json({ error: 'Invalid basket id' });
    }

    const state = req.body?.state || 'VA';
    const result = await callProcedure(PROCS.BASKET.BASKET_TOTAL, {
        p_idbasket: idBasket,
        p_state: String(state),
        p_subtotal: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_shipping: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_tax: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_total: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });

    res.json({
        message: 'Basket totals updated',
        data: {
            idBasket,
            subtotal: result.p_subtotal,
            shipping: result.p_shipping,
            tax: result.p_tax,
            total: result.p_total,
        },
    });
});

// GET /api/v1/baskets/:id/stock-check
router.get('/baskets/:id/stock-check', async (req, res) => {
    const idBasket = Number(req.params.id);
    if (!Number.isInteger(idBasket)) {
        return res.status(400).json({ error: 'Invalid basket id' });
    }

    const result = await callProcedure(PROCS.BASKET.CHECK_STOCK, {
        p_idbasket: idBasket,
        p_message: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 4000 },
    });

    res.json({
        data: {
            idBasket,
            message: result.p_message,
            inStock: result.p_message === 'All items in stock!',
        },
    });
});

// POST /api/v1/baskets/:id/promo
router.post('/baskets/:id/promo', async (req, res) => {
    const idBasket = Number(req.params.id);
    const { promoCode } = req.body || {};

    if (!Number.isInteger(idBasket) || !promoCode) {
        return res.status(400).json({ error: 'Valid basket id and promoCode are required' });
    }

    const result = await callProcedure(PROCS.CHECKOUT.APPLY_PROMO, {
        p_idbasket: idBasket,
        p_promo_code: String(promoCode),
        p_discount: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });

    res.json({
        message: 'Promo code applied',
        data: { idBasket, promoCode, discount: result.p_discount },
    });
});

// POST /api/v1/baskets/:id/checkout
router.post('/baskets/:id/checkout', async (req, res) => {
    const idBasket = Number(req.params.id);
    if (!Number.isInteger(idBasket) || idBasket <= 0) {
        return res.status(400).json({ error: 'Invalid basket id' });
    }

    const { shipState = 'VA', promoCode = null } = req.body || {};
    const state = String(shipState).trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(state)) {
        return res.status(400).json({ error: 'Invalid shipping state' });
    }

    const result = await callProcedure(PROCS.CHECKOUT.CHECKOUT, {
        p_idbasket: idBasket,
        p_state: state,
        p_promo_code: promoCode && String(promoCode).trim() !== '' ? String(promoCode).trim() : null,
        p_subtotal: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_shipping: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_tax: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_discount: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_total: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });

    res.json({
        message: 'Order placed successfully',
        data: {
            idBasket,
            subtotal: result.p_subtotal,
            shipping: result.p_shipping,
            tax: result.p_tax,
            discount: result.p_discount,
            total: result.p_total,
        },
    });
});

module.exports = router;
