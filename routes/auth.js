const express = require('express');
const { callProcedure, oracledb } = require('../db/oracle');
const PROCS = require('../db/procedures');
const { resolveRole, createSession, deleteSession, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/v1/auth/login
router.post('/login', async (req, res) => {
    const username = req.body.username ?? req.body.userName;
    const { password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'username and password are required' });
    }

    const result = await callProcedure(PROCS.SECURITY.LOGIN_SP, {
        p_username: String(username),
        p_password: String(password),
        p_idshopper: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_role: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 30 },
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    const userRow = result.p_cursor.rows[0] || {
        IDSHOPPER: result.p_idshopper,
        USERNAME: String(username),
    };
    const role = resolveRole(userRow.USERNAME || username, result.p_role);
    const user = { ...userRow, ROLE: role, role };
    const token = createSession(user);

    res.json({
        message: 'Login successful',
        token,
        data: user,
    });
});

// GET /api/v1/auth/me
router.get('/me', optionalAuth, (req, res) => {
    res.json({ data: req.user || null });
});

// POST /api/v1/auth/logout
router.post('/logout', optionalAuth, (req, res) => {
    deleteSession(req.authToken);
    res.json({ message: 'Logged out' });
});

module.exports = router;
