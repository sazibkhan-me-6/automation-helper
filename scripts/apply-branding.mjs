import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BRANDING_DIR = join(__dirname, '..', 'branding');

function resolveEditorUiDist() {
	if (process.env.N8N_EDITOR_UI_DIST && existsSync(process.env.N8N_EDITOR_UI_DIST)) {
		return process.env.N8N_EDITOR_UI_DIST;
	}
	const npmRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
	const candidate = join(npmRoot, 'n8n', 'node_modules', 'n8n-editor-ui', 'dist');
	if (existsSync(candidate)) {
		return candidate;
	}
	throw new Error(
		`Could not locate n8n-editor-ui dist directory at "${candidate}". Install n8n globally with: npm install -g n8n`,
	);
}

const DIST_DIR = resolveEditorUiDist();
const STATIC_DIR = join(DIST_DIR, 'static');
const CACHE_PUBLIC_DIR = join(homedir(), '.cache', 'n8n', 'public');

mkdirSync(STATIC_DIR, { recursive: true });

// 1. Copy Automation Helper branding assets into dist/static
const assets = [
	'ah-logo-icon.svg',
	'ah-logo-full.svg',
	'automation-helper.css',
	'automation-helper.js',
];

for (const file of assets) {
	copyFileSync(join(BRANDING_DIR, file), join(STATIC_DIR, file));
}

// 2. Patch index.html (preserving a one-time backup of the original)
const indexPath = join(DIST_DIR, 'index.html');
const backupPath = join(DIST_DIR, 'index.html.n8n-backup');

if (!existsSync(backupPath)) {
	copyFileSync(indexPath, backupPath);
}

let html = readFileSync(backupPath, 'utf8');

html = html.replace(
	/<title>.*?<\/title>/i,
	'<title>Automation Helper - Workflow Automation</title>',
);

html = html.replace(
	/<link\s+rel="icon"\s+href="\/\{\{BASE_PATH\}\}\/favicon\.ico"\s*\/?>/i,
	'<link rel="icon" type="image/svg+xml" href="/{{BASE_PATH}}/static/ah-logo-icon.svg" />\n\t\t<link rel="alternate icon" href="/{{BASE_PATH}}/favicon.ico" />',
);

const brandingTags =
	'\t\t<link rel="stylesheet" href="/{{BASE_PATH}}/static/automation-helper.css" nonce="{{CSP_NONCE}}">\n' +
	'\t\t<script src="/{{BASE_PATH}}/static/automation-helper.js" type="text/javascript" nonce="{{CSP_NONCE}}"></script>\n';

html = html.replace(
	/(<link rel="stylesheet" href="\/\{\{BASE_PATH\}\}\/static\/prefers-color-scheme\.css"[^>]*>\s*)/i,
	`$1${brandingTags}`,
);

html = html.replace(/n8n Editor-UI/g, 'Automation Helper');

writeFileSync(indexPath, html, 'utf8');

// 3. Clear compiled static cache so fresh files are served on startup
if (existsSync(CACHE_PUBLIC_DIR)) {
	const cachedIndex = join(CACHE_PUBLIC_DIR, 'index.html');
	if (existsSync(cachedIndex)) {
		rmSync(cachedIndex, { force: true });
	}
	const cachedStatic = join(CACHE_PUBLIC_DIR, 'static');
	if (existsSync(cachedStatic)) {
		rmSync(cachedStatic, { recursive: true, force: true });
	}
}

console.log('Automation Helper branding applied successfully!');
