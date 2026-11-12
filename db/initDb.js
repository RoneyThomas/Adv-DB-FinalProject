const fs = require('fs/promises');
const path = require('path');
const { getConnection } = require('./oracle');

const SQL_DIR = path.join(__dirname, '..', 'sql');
const DROP_SCRIPT_PATH = path.join(SQL_DIR, 'drop-db.sql');
const SETUP_SCRIPT_PATH = path.join(SQL_DIR, 'coffee-brewery.sql');

// Oracle error codes safe to ignore when dropping objects that do not exist yet
const IGNORABLE_DROP_ERRORS = new Set([
    942,  // ORA-00942: table or view does not exist
    2289, // ORA-02289: sequence does not exist
    4080, // ORA-04080: trigger does not exist
    4043, // ORA-04043: object does not exist
]);

/**
 * Splits a SQL*Plus/SQL Developer script into individual executable statements.
 * Strips `--` comments and splits on `;` only when outside single-quoted literals.
 */
function splitSqlStatements(sqlText) {
    const statements = [];
    let current = '';
    let inSingleQuote = false;
    let inLineComment = false;

    for (let i = 0; i < sqlText.length; i++) {
        const ch = sqlText[i];
        const next = sqlText[i + 1];

        if (inLineComment) {
            if (ch === '\n') {
                inLineComment = false;
                current += ch;
            }
            continue;
        }

        if (inSingleQuote) {
            current += ch;
            if (ch === "'") {
                if (next === "'") {
                    // Escaped single quote inside Oracle string literal
                    current += next;
                    i++;
                } else {
                    inSingleQuote = false;
                }
            }
            continue;
        }

        if (ch === '-' && next === '-') {
            inLineComment = true;
            i++;
            continue;
        }

        if (ch === "'") {
            inSingleQuote = true;
            current += ch;
            continue;
        }

        if (ch === ';') {
            const trimmed = current.trim();
            if (trimmed) {
                statements.push(trimmed);
            }
            current = '';
            continue;
        }

        current += ch;
    }

    const trailing = current.trim();
    if (trailing) {
        statements.push(trailing);
    }

    return statements;
}

async function runSqlFile(connection, filePath, { ignoreDropErrors = false } = {}) {
    const content = await fs.readFile(filePath, 'utf8');
    const statements = splitSqlStatements(content);

    for (const stmt of statements) {
        if (/^commit$/i.test(stmt)) {
            await connection.commit();
            continue;
        }

        try {
            await connection.execute(stmt, [], { autoCommit: false });
        } catch (err) {
            if (ignoreDropErrors && IGNORABLE_DROP_ERRORS.has(err.errorNum)) {
                continue;
            }
            err.message = `Failed executing statement from ${path.basename(filePath)}:\n${stmt.slice(0, 200)}\n-> ${err.message}`;
            throw err;
        }
    }

    await connection.commit();
}

/**
 * Ensures the Brewbean's database schema is initialized on Express startup.
 * Skips setup if BB_DEPARTMENT already exists unless DB_RESET_ON_STARTUP=true.
 */
async function initDatabase() {
    const resetOnStartup = process.env.DB_RESET_ON_STARTUP === 'true';
    const connection = await getConnection();

    try {
        const checkResult = await connection.execute(
            `SELECT COUNT(*) AS CNT FROM user_tables WHERE table_name = 'BB_DEPARTMENT'`
        );
        const alreadyInitialized = checkResult.rows[0].CNT > 0;

        if (alreadyInitialized && !resetOnStartup) {
            console.log('Oracle schema already initialized (skipping sql/coffee-brewery.sql).');
            return;
        }

        if (resetOnStartup) {
            console.log('DB_RESET_ON_STARTUP=true: running sql/drop-db.sql...');
            await runSqlFile(connection, DROP_SCRIPT_PATH, { ignoreDropErrors: true });
        }

        console.log('Running sql/coffee-brewery.sql to create tables and seed data...');
        await runSqlFile(connection, SETUP_SCRIPT_PATH);
        console.log('Oracle schema initialized successfully.');
    } finally {
        await connection.close();
    }
}

module.exports = {
    initDatabase,
    splitSqlStatements,
};

