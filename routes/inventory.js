const express = require('express');
const { execute, withTransaction, oracledb } = require('../db/oracle');

const router = express.Router();

// GET /api/v1/inventory/low-stock
router.get('/low-stock', async (req, res) => {
    const result = await execute(
        `SELECT idProduct, ProductName, stock, ordered, reorder
           FROM BB_Product
          WHERE stock <= reorder
          ORDER BY (stock - reorder) ASC`
    );
    res.json({ data: result.rows });
});

// GET /api/v1/inventory/requests
router.get('/requests', async (req, res) => {
    const result = await execute(
        `SELECT pr.idRequest, pr.idproduct, p.ProductName, pr.dtrequest,
                pr.dtrecd, pr.cost, pr.qty, pr.idvender
           FROM BB_Product_Request pr
           JOIN BB_Product p ON p.idProduct = pr.idproduct
          ORDER BY pr.idRequest DESC`
    );
    res.json({ data: result.rows });
});

// POST /api/v1/inventory/requests (create a reorder request)
router.post('/requests', async (req, res) => {
    const { idProduct, cost, qty, idVendor = 1 } = req.body;
    if (idProduct === undefined || cost === undefined || qty === undefined) {
        return res.status(400).json({ error: 'idProduct, cost, and qty are required' });
    }

    const idRequest = await withTransaction(async (connection) => {
        const insertRes = await connection.execute(
            `INSERT INTO BB_Product_Request (
                idRequest, idproduct, dtrequest, cost, qty, idvender
             ) VALUES (
                bb_prodreq_seq.NEXTVAL, :idProduct, SYSDATE, :cost, :qty, :idVendor
             )
             RETURNING idRequest INTO :idRequest`,
            {
                idProduct: Number(idProduct),
                cost: Number(cost),
                qty: Number(qty),
                idVendor: Number(idVendor),
                idRequest: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
            },
            { autoCommit: false }
        );

        await connection.execute(
            `UPDATE BB_Product
                SET ordered = ordered + :qty
              WHERE idProduct = :idProduct`,
            { qty: Number(qty), idProduct: Number(idProduct) },
            { autoCommit: false }
        );

        return insertRes.outBinds.idRequest[0];
    });

    res.status(201).json({
        message: 'Reorder request created',
        data: { idRequest },
    });
});

// POST /api/v1/inventory/requests/:id/receive
router.post('/requests/:id/receive', async (req, res) => {
    const idRequest = Number(req.params.id);
    if (!Number.isInteger(idRequest)) {
        return res.status(400).json({ error: 'Invalid request id' });
    }

    await withTransaction(async (connection) => {
        const reqRes = await connection.execute(
            `SELECT idproduct, qty, dtrecd
               FROM BB_Product_Request
              WHERE idRequest = :idRequest`,
            { idRequest }
        );

        if (reqRes.rows.length === 0) {
            const err = new Error('Product request not found');
            err.statusCode = 404;
            throw err;
        }

        const requestRow = reqRes.rows[0];
        if (requestRow.DTRECD !== null) {
            const err = new Error('Product request has already been received');
            err.statusCode = 409;
            throw err;
        }

        await connection.execute(
            `UPDATE BB_Product_Request
                SET dtrecd = SYSDATE
              WHERE idRequest = :idRequest`,
            { idRequest },
            { autoCommit: false }
        );

        await connection.execute(
            `UPDATE BB_Product
                SET stock = stock + :qty,
                    ordered = GREATEST(ordered - :qty, 0)
              WHERE idProduct = :idProduct`,
            { qty: requestRow.QTY, idProduct: requestRow.IDPRODUCT },
            { autoCommit: false }
        );
    });

    res.json({ message: 'Stock received and inventory updated' });
});

// GET /api/v1/inventory/audit
router.get('/audit', async (req, res) => {
    const result = await execute(
        `SELECT idaudit, idproduct, columnname, oldvalue, newvalue, changedby, changedat
           FROM BB_Product_Audit
          ORDER BY changedat DESC, idaudit DESC`
    );
    res.json({ data: result.rows });
});

module.exports = router;

