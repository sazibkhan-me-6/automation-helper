export default async function handler(req, res) {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
	res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

	if (req.method === 'OPTIONS') {
		return res.status(200).end();
	}

	if (req.method !== 'POST') {
		return res.status(405).json({ error: 'Method not allowed. Use POST.' });
	}

	try {
		const { url, method = 'GET', headers = {}, body } = req.body || {};

		if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
			return res.status(400).json({ error: 'A valid http:// or https:// URL is required.' });
		}

		const fetchOptions = {
			method: String(method).toUpperCase(),
			headers: { ...headers },
		};

		if (body && !['GET', 'HEAD'].includes(fetchOptions.method)) {
			fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
			if (!fetchOptions.headers['Content-Type'] && !fetchOptions.headers['content-type']) {
				fetchOptions.headers['Content-Type'] = 'application/json';
			}
		}

		const startedAt = Date.now();
		const response = await fetch(url, fetchOptions);
		const durationMs = Date.now() - startedAt;
		const contentType = response.headers.get('content-type') || '';

		let data;
		if (contentType.includes('application/json')) {
			data = await response.json();
		} else {
			data = await response.text();
		}

		return res.status(200).json({
			ok: response.ok,
			status: response.status,
			statusText: response.statusText,
			durationMs,
			headers: Object.fromEntries(response.headers.entries()),
			data,
		});
	} catch (error) {
		return res.status(502).json({
			ok: false,
			error: error instanceof Error ? error.message : 'Request failed',
		});
	}
}
