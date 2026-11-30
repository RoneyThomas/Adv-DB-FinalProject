const express = require('express');
const { callProcedure, execute, oracledb } = require('../db/oracle');
const PROCS = require('../db/procedures');
const { requireStaff } = require('../middleware/auth');

const router = express.Router();

// GET /api/v1/reports
router.get('/', async (req, res) => {
    const includeStaff = req.user?.role === 'staff' ? 'Y' : 'N';
    const result = await callProcedure(PROCS.REPORTS.LIST, {
        p_include_staff: includeStaff,
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        columns: result.p_cursor.columns,
        data: result.p_cursor.rows,
    });
});

// GET /api/v1/reports/spending?shopperId=
router.get('/spending', async (req, res) => {
    const raw = req.query.shopperId;
    let idShopper = null;

    if (raw !== undefined && String(raw).trim() !== '') {
        idShopper = Number(raw);
        if (!Number.isInteger(idShopper)) {
            return res.status(400).json({ error: 'Invalid shopperId' });
        }
    }

    const result = await callProcedure(PROCS.REPORTS.SPENDING, {
        p_idshopper: idShopper,
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        columns: result.p_cursor.columns,
        data: result.p_cursor.rows,
    });
});

// POST /api/v1/reports/sales-summary (staff only)
router.post('/sales-summary', requireStaff, async (req, res) => {
    const result = await callProcedure(PROCS.REPORTS.SALES_SUMMARY, {
        p_rows_written: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });

    res.json({
        message: 'Sales summary refreshed',
        data: { rowsWritten: result.p_rows_written },
    });
});

// GET /api/v1/reports/:code?param1=...&param2=... (or named query params from PARAM_NAMES)
router.get('/:code', async (req, res) => {
    const code = String(req.params.code).toUpperCase();

    const metaRes = await execute(
        `SELECT staff_only, param_names FROM bb_report_config WHERE UPPER(report_code) = :code`,
        { code }
    );
    if (metaRes.rows.length === 0) {
        return res.status(404).json({ error: `Report code "${code}" not found` });
    }

    const cfg = metaRes.rows[0];
    if (cfg.STAFF_ONLY === 'Y' && req.user?.role !== 'staff') {
        return res.status(403).json({ error: 'Staff access required for this report.' });
    }

    const paramNames = cfg.PARAM_NAMES
        ? cfg.PARAM_NAMES.split(',').map((p) => p.trim()).filter(Boolean)
        : [];

    const p1 = req.query.param1 ?? (paramNames[0] ? req.query[paramNames[0]] : null) ?? null;
    const p2 = req.query.param2 ?? (paramNames[1] ? req.query[paramNames[1]] : null) ?? null;

    const result = await callProcedure(PROCS.REPORTS.RUN, {
        p_code: code,
        p_param1: p1 !== '' ? p1 : null,
        p_param2: p2 !== '' ? p2 : null,
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        code,
        columns: result.p_cursor.columns,
        data: result.p_cursor.rows,
    });
});

module.exports = router;
