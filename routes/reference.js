const express = require('express');
const { execute } = require('../db/oracle');

const router = express.Router();

// GET /api/v1/shipping
router.get('/shipping', async (req, res) => {
    const result = await execute(
        `SELECT idRange, Low, High, Fee FROM BB_Shipping ORDER BY idRange`
    );
    res.json({ data: result.rows });
});

// GET /api/v1/tax
router.get('/tax', async (req, res) => {
    const result = await execute(
        `SELECT idState, State, TaxRate FROM BB_Tax ORDER BY State`
    );
    res.json({ data: result.rows });
});

// GET /api/v1/promos/:code
router.get('/promos/:code', async (req, res) => {
    const result = await execute(
        `SELECT idPromo, amount FROM BB_Promo WHERE idPromo = :code`,
        { code: req.params.code }
    );
    if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Promo code not found' });
    }
    res.json({ data: result.rows[0] });
});

module.exports = router;

