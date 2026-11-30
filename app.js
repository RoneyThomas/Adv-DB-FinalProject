const express = require('express');

try {
    process.loadEnvFile();
} catch (err) {
    if (err.code !== 'ENOENT') {
        throw err;
    }
}

const { initPool, closePool } = require('./db/oracle');
const { initDatabase } = require('./db/initDb');
const apiRoutes = require('./routes/apiRoutes');

const app = express();

// Allow requests from the React frontend during development
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }
    next();
});

app.use('/', apiRoutes);

const PORT = process.env.PORT || 3000;
let server;

async function startServer() {
    try {
        await initPool();
        await initDatabase();

        server = app.listen(PORT, () => {
            console.log(`Server running on port http://localhost:${PORT}`);
        });
        return server;
    } catch (err) {
        console.error('Failed to start server:', err);
        await closePool().catch(() => { });
        if (require.main === module) {
            process.exit(1);
        }
        throw err;
    }
}

async function shutdown(signal) {
    console.log(`Received ${signal}, shutting down...`);
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await closePool();
    if (require.main === module) {
        process.exit(0);
    }
}

if (require.main === module) {
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    startServer();
}

module.exports = { app, startServer, shutdown };
