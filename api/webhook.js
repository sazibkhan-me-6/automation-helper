import { createHmac, randomUUID } from 'node:crypto';

const MAX_EVENTS_PER_PATH = 25;
const webhookEventStore = new Map();
const webhookConfigStore = new Map();

function normalizePath(rawPath) {
	let p = String(rawPath || '/webhook/incoming-event').trim();
	if (!p.startsWith('/')) p = `/${p}`;
	return p.replace(/\/+$/, '') || '/webhook/incoming-event';
}

function redactSensitiveHeaders(headers = {}) {
	const clean = {};
	for (const [key, val] of Object.entries(headers)) {
		const lower = key.toLowerCase();
		if (lower.startsWith('x-vercel-') || lower === 'x-invocation-id' || lower === 'forwarded') {
			continue;
		}
		if (lower === 'authorization' || lower === 'cookie' || lower === 'x-api-key' || lower === 'x-webhook-secret') {
			const s = String(val || '');
			clean[key] = s.length > 8 ? `${s.slice(0, 4)}••••${s.slice(-4)}` : '••••';
		} else {
			clean[key] = val;
		}
	}
	return clean;
}

function verifyWebhookAuth(config, headers = {}) {
	if (!config || !config.authType || config.authType === 'None') {
		return { ok: true, mode: 'None' };
	}
	const expected = String(config.authToken || '').trim();
	if (!expected) return { ok: true, mode: config.authType };

	const normalizedHeaders = {};
	for (const [k, v] of Object.entries(headers)) {
		normalizedHeaders[k.toLowerCase()] = String(v ?? '');
	}

	if (config.authType === 'Bearer Token') {
		const authHeader = normalizedHeaders.authorization || '';
		const token = authHeader.replace(/^Bearer\s+/i, '').trim();
		return { ok: token === expected, mode: 'Bearer Token' };
	}

	if (config.authType === 'Header Auth') {
		const headerName = String(config.authHeaderName || 'x-webhook-secret').trim().toLowerCase();
		const received = (normalizedHeaders[headerName] || '').trim();
		return { ok: received === expected, mode: `Header Auth (${headerName})` };
	}

	if (config.authType === 'HMAC Signature') {
		const headerName = String(config.authHeaderName || 'x-hub-signature-256').trim().toLowerCase();
		const received = (normalizedHeaders[headerName] || '').trim();
		const expectedSig = `sha256=${createHmac('sha256', expected).update(String(config.rawBody || '')).digest('hex')}`;
		return { ok: received === expectedSig || received === expected, mode: 'HMAC Signature' };
	}

	return { ok: true, mode: config.authType };
}

function parseBodySafely(rawBody, contentType = '') {
	if (rawBody === undefined || rawBody === null) return {};
	if (typeof rawBody === 'object' && !Buffer.isBuffer(rawBody)) return rawBody;
	const text = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
	if (!text.trim()) return {};

	if (contentType.includes('application/x-www-form-urlencoded')) {
		return Object.fromEntries(new URLSearchParams(text).entries());
	}
	try {
		return JSON.parse(text);
	} catch {
		return { rawText: text };
	}
}

export default async function handler(req, res) {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
	res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Webhook-Secret, X-Hub-Signature-256, X-Custom-Header');

	if (req.method === 'OPTIONS') {
		return res.status(204).end();
	}

	const urlObj = new URL(req.url || '/api/webhook', 'http://localhost');
	const query = Object.fromEntries(urlObj.searchParams.entries());
	const rawPath = query.path || (urlObj.pathname.startsWith('/webhook') ? urlObj.pathname : '/webhook/incoming-event');
	const path = normalizePath(rawPath);
	const mode = String(query.mode || '').toLowerCase();

	// Poll mode lets the browser studio receive live incoming external events
	if (mode === 'poll') {
		const since = query.since || '';
		const events = webhookEventStore.get(path) || [];
		const filtered = since ? events.filter((ev) => ev.receivedAt > since) : events;
		return res.status(200).json({
			ok: true,
			path,
			count: filtered.length,
			events: filtered,
			latest: filtered[0] || null,
		});
	}

	// Register custom webhook config (auth / custom response) for this path
	if (mode === 'register' && req.method === 'POST') {
		const cfg = parseBodySafely(req.body, 'application/json');
		webhookConfigStore.set(path, {
			method: String(cfg.method || 'ANY').toUpperCase(),
			authType: cfg.authType || 'None',
			authHeaderName: cfg.authHeaderName || 'x-webhook-secret',
			authToken: cfg.authToken || '',
			statusCode: Number(cfg.statusCode) || 200,
			contentType: cfg.contentType || 'application/json',
			responseHeaders: cfg.responseHeaders && typeof cfg.responseHeaders === 'object' ? cfg.responseHeaders : {},
			responseBody: cfg.responseBody ?? null,
			updatedAt: new Date().toISOString(),
		});
		return res.status(200).json({ ok: true, registered: true, path });
	}

	if (mode === 'clear') {
		webhookEventStore.delete(path);
		return res.status(200).json({ ok: true, cleared: true, path });
	}

	const headers = req.headers || {};
	const contentType = String(headers['content-type'] || '');
	const bodyObj = parseBodySafely(req.body, contentType);
	const rawBodyStr = typeof req.body === 'string' ? req.body : JSON.stringify(bodyObj);

	const regConfig = webhookConfigStore.get(path);
	if (regConfig && regConfig.method !== 'ANY' && req.method !== regConfig.method) {
		return res.status(405).json({
			ok: false,
			error: `Method ${req.method} not allowed for ${path}. Expected ${regConfig.method}.`,
		});
	}

	const authCheck = verifyWebhookAuth(regConfig ? { ...regConfig, rawBody: rawBodyStr } : null, headers);
	if (!authCheck.ok) {
		return res.status(401).json({
			ok: false,
			error: `Webhook authentication failed (${authCheck.mode}).`,
		});
	}

	const cleanQuery = { ...query };
	delete cleanQuery.path;
	delete cleanQuery.mode;
	delete cleanQuery.since;

	const eventRecord = {
		requestId: `wh_${randomUUID().slice(0, 12)}`,
		path,
		method: req.method || 'POST',
		query: cleanQuery,
		headers: redactSensitiveHeaders(headers),
		body: bodyObj,
		authVerified: authCheck.ok,
		authMode: authCheck.mode,
		receivedAt: new Date().toISOString(),
	};

	const list = webhookEventStore.get(path) || [];
	list.unshift(eventRecord);
	webhookEventStore.set(path, list.slice(0, MAX_EVENTS_PER_PATH));

	const respStatus = Number(query.statusCode) || regConfig?.statusCode || 200;
	const customHeaders = regConfig?.responseHeaders || {};
	for (const [hk, hv] of Object.entries(customHeaders)) {
		if (hk && hv !== undefined) res.setHeader(hk, String(hv));
	}

	const responsePayload = regConfig?.responseBody && typeof regConfig.responseBody === 'object'
		? { ...regConfig.responseBody, requestId: eventRecord.requestId, receivedAt: eventRecord.receivedAt }
		: {
			ok: true,
			received: true,
			message: 'Webhook accepted by Automation Helper',
			requestId: eventRecord.requestId,
			webhookPath: path,
			method: eventRecord.method,
			query: eventRecord.query,
			headers: eventRecord.headers,
			body: eventRecord.body,
			receivedAt: eventRecord.receivedAt,
		};

	return res.status(respStatus).json(responsePayload);
}
