const crypto = require('crypto');

const sessions = new Map();

/**
 * Resolves staff role using .env STAFF_USERNAMES override if provided,
 * otherwise falls back to the role determined by Oracle PKG_SECURITY.
 */
function resolveRole(username, dbRole) {
    const envStaff = process.env.STAFF_USERNAMES;
    if (envStaff && envStaff.trim().length > 0) {
        const list = envStaff
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
        return list.includes(String(username || '').trim().toLowerCase())
            ? 'staff'
            : 'shopper';
    }
    return dbRole === 'staff' ? 'staff' : 'shopper';
}

function createSession(user) {
    const token = crypto.randomBytes(24).toString('hex');
    const session = {
        token,
        user,
        createdAt: Date.now(),
    };
    sessions.set(token, session);
    return token;
}

function getSession(token) {
    if (!token) {
        return null;
    }
    return sessions.get(token) || null;
}

function deleteSession(token) {
    if (token) {
        sessions.delete(token);
    }
}

function extractToken(req) {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    return null;
}

function optionalAuth(req, res, next) {
    const token = extractToken(req);
    const session = getSession(token);
    req.user = session ? session.user : null;
    req.authToken = token;
    next();
}

function requireAuth(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    next();
}

function requireStaff(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    if (req.user.role !== 'staff') {
        return res.status(403).json({ error: 'Staff access required for this operation.' });
    }
    next();
}

module.exports = {
    resolveRole,
    createSession,
    getSession,
    deleteSession,
    optionalAuth,
    requireAuth,
    requireStaff,
};
