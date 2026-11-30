const express = require('express');
const { execute } = require('../db/oracle');
const { optionalAuth } = require('../middleware/auth');

const authRouter = require('./auth');
const lookupRouter = require('./lookup');
const catalogRouter = require('./catalog');
const basketRouter = require('./basket');
const ordersRouter = require('./orders');
const inventoryRouter = require('./inventory');
const reportsRouter = require('./reports');

const router = express.Router();

router.use(express.json());
router.use(optionalAuth);

// Health check & Oracle DB connectivity check
router.get('/api/v1/status', async (req, res) => {
    await execute('SELECT 1 AS OK FROM DUAL');
    res.status(200).json({
        status: 'success',
        message: 'API server and Oracle DB connection are running',
        timestamp: new Date().toISOString(),
    });
});

router.use('/api/v1/auth', authRouter);
router.use('/api/v1', lookupRouter);
router.use('/api/v1', catalogRouter);
router.use('/api/v1', basketRouter);
router.use('/api/v1/orders', ordersRouter);
router.use('/api/v1/inventory', inventoryRouter);
router.use('/api/v1/reports', reportsRouter);

// 404 handler
router.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

/**
 * Extracts a clean user-facing message from an Oracle error by keeping the
 * first line and stripping the ORA-xxxxx prefix and PL/SQL stack trace.
 */
function formatOracleError(err) {
    const firstLine = String(err.message || 'Database error').split('\n')[0];
    return firstLine.replace(/^ORA-\d{5}:\s*/i, '').trim();
}

const ORACLE_STATUS_MAP = new Map([
    [20001, 404], // Not found
    [20002, 400], // Invalid input
    [20003, 409], // Insufficient stock
    [20004, 400], // Empty basket
    [20005, 409], // Already ordered
    [20006, 401], // Invalid login
    [20007, 400], // Invalid SQL identifier
    [20008, 400], // Invalid promo
    [20009, 409], // Already on order
    [20010, 409], // Already received
    [1, 409],     // Unique constraint
    [1438, 400],  // Value larger than column precision
    [1722, 400],  // Invalid number
    [2290, 400],  // Check constraint
    [2291, 400],  // Parent key not found
    [2292, 409],  // Child record found
]);

router.use((err, req, res, next) => {
    if (err.statusCode) {
        return res.status(err.statusCode).json({ error: err.message });
    }

    if (err.errorNum && ORACLE_STATUS_MAP.has(err.errorNum)) {
        return res
            .status(ORACLE_STATUS_MAP.get(err.errorNum))
            .json({ error: formatOracleError(err), oraCode: `ORA-${err.errorNum}` });
    }

    if (err.errorNum) {
        console.error('Unhandled Oracle error:', err);
        return res.status(500).json({
            error: formatOracleError(err),
            oraCode: `ORA-${err.errorNum}`,
        });
    }

    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
});

module.exports = router;
