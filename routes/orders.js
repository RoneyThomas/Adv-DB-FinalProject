const express = require('express');
const { callProcedure, parseDate, oracledb } = require('../db/oracle');
const PROCS = require('../db/procedures');
const { requireStaff } = require('../middleware/auth');

const router = express.Router();

// POST /api/v1/orders/:id/ship (staff only)
router.post('/:id/ship', requireStaff, async (req, res) => {
    const idBasket = Number(req.params.id);
    const { shipDate, shipper, trackingNumber } = req.body || {};

    if (!Number.isInteger(idBasket)) {
        return res.status(400).json({ error: 'Invalid basket/order id' });
    }
    if (!shipper || !trackingNumber) {
        return res.status(400).json({ error: 'shipper and trackingNumber are required' });
    }

    await callProcedure(PROCS.ORDERS.SHIP, {
        p_idbasket: idBasket,
        p_date: parseDate(shipDate) || new Date(),
        p_shipper: String(shipper),
        p_shipnum: String(trackingNumber),
    });

    res.status(201).json({
        message: 'Shipment recorded (Stage 3)',
        data: { idBasket, shipper, trackingNumber },
    });
});

// GET /api/v1/orders/:id/status
router.get('/:id/status', async (req, res) => {
    const idBasket = Number(req.params.id);
    if (!Number.isInteger(idBasket)) {
        return res.status(400).json({ error: 'Invalid basket/order id' });
    }

    const result = await callProcedure(PROCS.ORDERS.TRACK, {
        p_idbasket: idBasket,
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        columns: result.p_cursor.columns,
        data: result.p_cursor.rows,
    });
});

module.exports = router;
