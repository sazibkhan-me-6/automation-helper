import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import proxyHandler from '../api/http-proxy.js';
import freeAiHandler from '../api/free-ai-agent.js';
import googleSheetsHandler from '../api/google-sheets.js';
import webhookHandler from '../api/webhook.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.json': 'application/json',
	'.png': 'image/png',
};

const server = createServer(async (req, res) => {
	const urlPath = (req.url || '/').split('?')[0];

	if (urlPath === '/api/http-proxy' || urlPath === '/api/free-ai-agent' || urlPath === '/api/google-sheets' || urlPath === '/api/webhook' || urlPath.startsWith('/webhook/')) {
		let raw = '';
		for await (const chunk of req) raw += chunk;
		try {
			req.body = raw ? JSON.parse(raw) : {};
		} catch {
			req.body = raw;
		}
		const vercelRes = {
			setHeader: (k, v) => res.setHeader(k, v),
			status: (code) => {
				res.statusCode = code;
				return vercelRes;
			},
			json: (obj) => {
				res.setHeader('Content-Type', 'application/json');
				res.end(JSON.stringify(obj));
			},
			end: () => res.end(),
		};
		if (urlPath === '/api/free-ai-agent') return freeAiHandler(req, vercelRes);
		if (urlPath === '/api/google-sheets') return googleSheetsHandler(req, vercelRes);
		if (urlPath === '/api/webhook' || urlPath.startsWith('/webhook/')) return webhookHandler(req, vercelRes);
		return proxyHandler(req, vercelRes);
	}

	let filePath = join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
	if (!existsSync(filePath)) filePath = join(PUBLIC_DIR, 'index.html');

	res.setHeader('Content-Type', MIME[extname(filePath)] || 'application/octet-stream');
	res.end(readFileSync(filePath));
});

server.listen(PORT, () => {
	console.log(`Automation Helper Studio running at http://localhost:${PORT}`);
});
