const express = require('express');
const { callProcedure, callFunction, oracledb } = require('../db/oracle');
const PROCS = require('../db/procedures');

const router = express.Router();

// GET /api/v1/lookups/:name
router.get('/lookups/:name', async (req, res) => {
    const result = await callProcedure(PROCS.LOOKUP.GET_LIST, {
        p_lookup_name: req.params.name,
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        columns: result.p_cursor.columns,
        data: result.p_cursor.rows,
    });
});

// GET /api/v1/config/:key
router.get('/config/:key', async (req, res) => {
    const value = await callFunction(PROCS.UTIL.GET_CONFIG, oracledb.STRING, {
        p_key: req.params.key,
    });

    if (value === null || value === undefined) {
        return res.status(404).json({ error: `Config key "${req.params.key}" not found` });
    }

    res.json({
        data: { key: req.params.key.toUpperCase(), value },
    });
});

module.exports = router;
