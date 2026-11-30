const express = require('express');
const { callProcedure, oracledb } = require('../db/oracle');
const PROCS = require('../db/procedures');
const { requireStaff } = require('../middleware/auth');

const router = express.Router();

// Staff protection for all inventory management routes
router.use(requireStaff);

// GET /api/v1/inventory/low-stock
router.get('/low-stock', async (req, res) => {
    const result = await callProcedure(PROCS.INVENTORY.LOW_STOCK, {
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        columns: result.p_cursor.columns,
        data: result.p_cursor.rows,
    });
});

// GET /api/v1/inventory/requests
router.get('/requests', async (req, res) => {
    const result = await callProcedure(PROCS.INVENTORY.LIST_REQUESTS, {
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        columns: result.p_cursor.columns,
        data: result.p_cursor.rows,
    });
});

// POST /api/v1/inventory/reorder (and alias POST /api/v1/inventory/requests)
async function handleReorder(req, res) {
    const { idProduct, qty = null, cost = null, idVendor = null } = req.body || {};
    if (idProduct === undefined || !Number.isInteger(Number(idProduct))) {
        return res.status(400).json({ error: 'Valid idProduct is required' });
    }

    const result = await callProcedure(PROCS.INVENTORY.REORDER, {
        p_idproduct: Number(idProduct),
        p_qty: qty !== null && qty !== '' ? Number(qty) : null,
        p_cost: cost !== null && cost !== '' ? Number(cost) : null,
        p_idvendor: idVendor !== null && idVendor !== '' ? Number(idVendor) : null,
        p_idrequest: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });

    res.status(201).json({
        message: 'Reorder request created',
        data: { idRequest: result.p_idrequest },
    });
}

router.post('/reorder', handleReorder);
router.post('/requests', handleReorder);

// POST /api/v1/inventory/requests/:id/receive
router.post('/requests/:id/receive', async (req, res) => {
    const idRequest = Number(req.params.id);
    if (!Number.isInteger(idRequest)) {
        return res.status(400).json({ error: 'Invalid request id' });
    }

    await callProcedure(PROCS.INVENTORY.RECEIVE_STOCK, {
        p_idrequest: idRequest,
    });

    res.json({ message: 'Stock received and inventory updated' });
});

module.exports = router;
