const express = require('express');
const { execute } = require('../db/oracle');

const departmentsRouter = require('./departments');
const productsRouter = require('./products');
const shoppersRouter = require('./shoppers');
const basketsRouter = require('./baskets');
const inventoryRouter = require('./inventory');
const referenceRouter = require('./reference');

const router = express.Router();

router.use(express.json());

// Health check & Oracle DB connectivity check
router.get('/api/v1/status', async (req, res) => {
    await execute('SELECT 1 AS OK FROM DUAL');
    res.status(200).json({
        status: 'success',
        message: 'API server and Oracle DB connection are running',
        timestamp: new Date().toISOString(),
    });
});

router.use('/api/v1/departments', departmentsRouter);
router.use('/api/v1/products', productsRouter);
router.use('/api/v1/shoppers', shoppersRouter);
router.use('/api/v1/baskets', basketsRouter);
router.use('/api/v1/inventory', inventoryRouter);
router.use('/api/v1', referenceRouter);

// 404 handler
router.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

// Centralized error handler (maps Oracle constraint errors to HTTP status codes)
router.use((err, req, res, next) => {
    if (err.statusCode) {
        return res.status(err.statusCode).json({ error: err.message });
    }

    if (err.errorNum === 1) {
        return res.status(409).json({ error: 'Duplicate record violates a unique constraint' });
    }
    if (err.errorNum === 2290) {
        return res.status(400).json({ error: 'Value violates a database check constraint' });
    }
    if (err.errorNum === 2291 || err.errorNum === 2292) {
        return res.status(400).json({ error: 'Invalid or referenced foreign key' });
    }

    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
});

module.exports = router;
