import { execSync, spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Apply branding first
execSync(`node "${join(__dirname, 'apply-branding.mjs')}"`, { stdio: 'inherit' });

// Locate global n8n CLI entrypoint
const npmRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
const n8nBin = join(npmRoot, 'n8n', 'bin', 'n8n');

console.log('Starting Automation Helper on http://localhost:5678 ...');
const child = spawn(process.execPath, [n8nBin, 'start'], {
	stdio: 'inherit',
	env: process.env,
});

child.on('exit', (code) => process.exit(code ?? 0));
