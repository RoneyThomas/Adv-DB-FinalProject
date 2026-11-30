const { spawn } = require('child_process');

const noWatch = process.argv.includes('--no-watch');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const apiArgs = noWatch ? ['app.js'] : ['--watch', 'app.js'];
const apiProc = spawn(process.execPath, apiArgs, { stdio: 'inherit' });
const clientProc = spawn(npmCmd, ['--prefix', 'client', 'run', 'dev'], { stdio: 'inherit' });

const children = [apiProc, clientProc];
let shuttingDown = false;

function shutdown(signal, exitCode = 0) {
    if (shuttingDown) {
        return;
    }
    shuttingDown = true;

    for (const child of children) {
        if (!child.killed && child.exitCode === null) {
            child.kill(signal);
        }
    }

    setTimeout(() => process.exit(exitCode), 150).unref();
}

for (const child of children) {
    child.on('exit', (code, signal) => {
        if (!shuttingDown) {
            const exitCode = code ?? (signal ? 1 : 0);
            shutdown('SIGTERM', exitCode);
        }
    });
}

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));
