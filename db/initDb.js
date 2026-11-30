const fs = require('fs/promises');
const path = require('path');
const { getConnection, oracledb } = require('./oracle');

const SQL_DIR = path.join(__dirname, '..', 'sql');
const PLSQL_DIR = path.join(SQL_DIR, 'plsql');
const DROP_SCRIPT_PATH = path.join(SQL_DIR, 'drop-db.sql');
const SETUP_SCRIPT_PATH = path.join(SQL_DIR, 'coffee-brewery.sql');

// Oracle error codes safe to ignore when dropping objects that do not exist yet
const IGNORABLE_DROP_ERRORS = new Set([
    942,  // ORA-00942: table or view does not exist
    2289, // ORA-02289: sequence does not exist
    4043, // ORA-04043: object does not exist
    4080, // ORA-04080: trigger does not exist
]);

/**
 * Splits a standard SQL script (DDL/DML) into individual statements on `;`,
 * ignoring `--` line comments and semicolons inside single-quoted literals.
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

/**
 * Splits a PL/SQL script into compilation blocks delimited by standalone `/` lines.
 */
function splitPlsqlBlocks(plsqlText) {
    return plsqlText
        .split(/^\s*\/\s*$/m)
        .map((block) => block.trim())
        .filter((block) => block.length > 0 && !/^(?:--[^\n]*\s*)+$/.test(block));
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

async function runPlsqlFile(connection, filePath) {
    const content = await fs.readFile(filePath, 'utf8');
    const blocks = splitPlsqlBlocks(content);

    for (const block of blocks) {
        try {
            await connection.execute(block, [], { autoCommit: false });
        } catch (err) {
            err.message = `Failed compiling PL/SQL block in ${path.basename(filePath)}:\n${block.slice(0, 200)}\n-> ${err.message}`;
            throw err;
        }
    }
}

async function installPlsqlSuite(connection) {
    const entries = await fs.readdir(PLSQL_DIR);
    const sqlFiles = entries.filter((name) => name.endsWith('.sql')).sort();

    for (const file of sqlFiles) {
        await runPlsqlFile(connection, path.join(PLSQL_DIR, file));
    }

    const errRes = await connection.execute(
        `SELECT name, type, line, position, text
           FROM user_errors
          ORDER BY name, sequence`
    );
    if (errRes.rows.length > 0) {
        const formatted = errRes.rows
            .map((e) => `${e.TYPE} ${e.NAME} (${e.LINE}:${e.POSITION}): ${e.TEXT}`)
            .join('\n');
        throw new Error(`PL/SQL compilation errors found:\n${formatted}`);
    }

    // Populate BB_PROD_SALES summary table on fresh PL/SQL install
    await connection.execute(
        `BEGIN pkg_reports.sales_summary_sp(:rows_written); END;`,
        { rows_written: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } },
        { autoCommit: false }
    );
    await connection.commit();
}

/**
 * Ensures tables, views, config registries, and all PL/SQL packages/triggers
 * are compiled and valid on Express startup.
 */
async function initDatabase() {
    const resetOnStartup = process.env.DB_RESET_ON_STARTUP === 'true';
    const connection = await getConnection();

    try {
        const tblRes = await connection.execute(
            `SELECT COUNT(*) AS CNT
               FROM user_tables
              WHERE table_name IN ('BB_DEPARTMENT', 'BB_CONFIG', 'BB_LOOKUP_REGISTRY', 'BB_REPORT_CONFIG')`
        );
        const tableCount = tblRes.rows[0].CNT;

        const pkgRes = await connection.execute(
            `SELECT COUNT(*) AS CNT
               FROM user_objects
              WHERE object_name IN (
                'PKG_UTIL','PKG_LOOKUP','PKG_CATALOG','PKG_BASKET',
                'PKG_INVENTORY','PKG_CHECKOUT','PKG_ORDERS','PKG_SECURITY','PKG_REPORTS'
              )
                AND object_type = 'PACKAGE BODY'
                AND status = 'VALID'`
        );
        const validPkgCount = pkgRes.rows[0].CNT;

        if (resetOnStartup || (tableCount > 0 && tableCount < 4)) {
            console.log(
                resetOnStartup
                    ? 'DB_RESET_ON_STARTUP=true: dropping and recreating schema + PL/SQL...'
                    : 'Upgrading existing schema with new config/registry tables and PL/SQL packages...'
            );
            await runSqlFile(connection, DROP_SCRIPT_PATH, { ignoreDropErrors: true });
            await runSqlFile(connection, SETUP_SCRIPT_PATH);
            await installPlsqlSuite(connection);
            console.log('Oracle schema and PL/SQL packages initialized successfully.');
            return;
        }

        if (tableCount === 0) {
            console.log('Running sql/coffee-brewery.sql and compiling PL/SQL packages...');
            await runSqlFile(connection, SETUP_SCRIPT_PATH);
            await installPlsqlSuite(connection);
            console.log('Oracle schema and PL/SQL packages initialized successfully.');
            return;
        }

        if (validPkgCount < 9) {
            console.log('Compiling PL/SQL packages, triggers, and wrappers...');
            await installPlsqlSuite(connection);
            console.log('PL/SQL packages compiled successfully.');
            return;
        }

        console.log('Oracle schema and 9 PL/SQL packages already valid (skipping startup install).');
    } finally {
        await connection.close();
    }
}

module.exports = {
    initDatabase,
    splitSqlStatements,
    splitPlsqlBlocks,
};
