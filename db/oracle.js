const oracledb = require('oracledb');

// Return rows as plain JS objects keyed by column name (e.g. { IDPRODUCT: 1, PRODUCTNAME: '...' })
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

let pool = null;

/**
 * Builds an Oracle connect string from environment variables, defaulting to
 * the SID-based descriptor matching jdbc:oracle:thin:@192.168.215.2:1521:XE.
 */
function getConnectString() {
    if (process.env.DB_CONNECT_STRING) {
        return process.env.DB_CONNECT_STRING;
    }
    const host = process.env.DB_HOST || '192.168.215.2';
    const port = process.env.DB_PORT || '1521';
    const sid = process.env.DB_SID || 'XE';
    return `(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=${host})(PORT=${port}))(CONNECT_DATA=(SID=${sid})))`;
}

/**
 * Initializes the shared Oracle connection pool using node-oracledb Thin mode.
 */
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

/**
 * Executes a single SQL statement or PL/SQL block using a pooled connection.
 * Automatically commits DML by default (override via options.autoCommit = false).
 */
async function execute(sql, binds = {}, options = {}) {
    const connection = await getConnection();
    try {
        const execOptions = {
            autoCommit: true,
            ...options,
        };
        return await connection.execute(sql, binds, execOptions);
    } finally {
        await connection.close();
    }
}

/**
 * Runs multiple statements inside a single transaction, committing on success
 * and rolling back on any error. Ideal for multi-step writes or PL/SQL calls.
 */
async function withTransaction(callback) {
    const connection = await getConnection();
    try {
        const result = await callback(connection);
        await connection.commit();
        return result;
    } catch (err) {
        try {
            await connection.rollback();
        } catch (rollbackErr) {
            console.error('Rollback failed:', rollbackErr);
        }
        throw err;
    } finally {
        await connection.close();
    }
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
    withTransaction,
    closePool,
};

