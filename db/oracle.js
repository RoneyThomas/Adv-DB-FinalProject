const oracledb = require('oracledb');

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

let pool = null;

function getConnectString() {
    if (process.env.DB_CONNECT_STRING) {
        return process.env.DB_CONNECT_STRING;
    }
    const host = process.env.DB_HOST || '192.168.215.2';
    const port = process.env.DB_PORT || '1521';
    const sid = process.env.DB_SID || 'XE';
    return `(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=${host})(PORT=${port}))(CONNECT_DATA=(SID=${sid})))`;
}

async function initPool() {
    if (pool) {
        return pool;
    }

    const user = process.env.DB_USER;
    const password = process.env.DB_PASSWORD;

    if (!user || !password) {
        throw new Error(
            'Missing Oracle credentials. Set DB_USER and DB_PASSWORD in your .env file (see .env.example).'
        );
    }

    pool = await oracledb.createPool({
        user,
        password,
        connectString: getConnectString(),
        poolMin: 1,
        poolMax: 10,
        poolIncrement: 1,
    });

    console.log(`Oracle connection pool created (${getConnectString()})`);
    return pool;
}

async function getConnection() {
    if (!pool) {
        await initPool();
    }
    return pool.getConnection();
}

async function execute(sql, binds = {}, options = {}) {
    const connection = await getConnection();
    try {
        return await connection.execute(sql, binds, {
            autoCommit: true,
            ...options,
        });
    } finally {
        await connection.close();
    }
}

/**
 * Drains an Oracle REF CURSOR ResultSet in batches of 100 and closes it safely.
 */
async function drainCursor(resultSet) {
    const columns = (resultSet.metaData || []).map((col) => col.name);
    const rows = [];
    try {
        while (true) {
            const batch = await resultSet.getRows(100);
            if (!batch || batch.length === 0) {
                break;
            }
            rows.push(...batch);
        }
    } finally {
        await resultSet.close();
    }
    return { columns, rows };
}

/**
 * Invokes a PL/SQL packaged procedure using named parameter binds only.
 * Any OUT oracledb.CURSOR bind is drained into { columns, rows }.
 */
async function callProcedure(procName, binds = {}, options = {}) {
    const paramNames = Object.keys(binds);
    const argList = paramNames.map((name) => `${name} => :${name}`).join(', ');
    const plsql = argList
        ? `BEGIN ${procName}(${argList}); END;`
        : `BEGIN ${procName}; END;`;

    const connection = await getConnection();
    try {
        const result = await connection.execute(plsql, binds, {
            autoCommit: false,
            ...options,
        });

        const out = {};
        if (result.outBinds) {
            for (const [key, val] of Object.entries(result.outBinds)) {
                if (val && typeof val.getRows === 'function') {
                    out[key] = await drainCursor(val);
                } else {
                    out[key] = val;
                }
            }
        }
        return out;
    } finally {
        await connection.close();
    }
}

/**
 * Invokes a PL/SQL packaged function using named parameter binds only.
 */
async function callFunction(funcName, returnType, binds = {}, options = {}) {
    const paramNames = Object.keys(binds);
    const argList = paramNames.map((name) => `${name} => :${name}`).join(', ');
    const plsql = argList
        ? `BEGIN :ret := ${funcName}(${argList}); END;`
        : `BEGIN :ret := ${funcName}; END;`;

    const execBinds = {
        ...binds,
        ret: {
            dir: oracledb.BIND_OUT,
            type: returnType,
            ...(returnType === oracledb.STRING ? { maxSize: 4000 } : {}),
        },
    };

    const connection = await getConnection();
    try {
        const result = await connection.execute(plsql, execBinds, {
            autoCommit: false,
            ...options,
        });
        return result.outBinds.ret;
    } finally {
        await connection.close();
    }
}

/**
 * Parses YYYY-MM-DD (or ISO string) into a UTC-noon Date so Oracle DATE
 * values do not shift across local timezones.
 */
function parseDate(value) {
    if (!value) {
        return null;
    }
    if (value instanceof Date) {
        return value;
    }
    const str = String(value).trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (match) {
        const [, y, m, d] = match;
        return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 12, 0, 0));
    }
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) {
        const err = new Error(`Invalid date format "${value}". Use YYYY-MM-DD.`);
        err.statusCode = 400;
        throw err;
    }
    return parsed;
}

function maskCardNumber(card) {
    if (!card) {
        return null;
    }
    const digits = String(card).trim();
    if (digits.length <= 4) {
        return '****';
    }
    return `****${digits.slice(-4)}`;
}

async function closePool() {
    if (pool) {
        await pool.close(10);
        pool = null;
        console.log('Oracle connection pool closed');
    }
}

module.exports = {
    oracledb,
    initPool,
    getConnection,
    execute,
    callProcedure,
    callFunction,
    parseDate,
    maskCardNumber,
    closePool,
};
