export default async function handler(req, res) {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
	res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

	if (req.method === 'OPTIONS') return res.status(200).end();
	if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed. Use POST.' });

	try {
		const {
			operation = 'Append Row',
			spreadsheetId = '',
			sheetName = 'Sheet1',
			oauthToken = '',
			appsScriptUrl = '',
			rowValues = [],
		} = req.body || {};

		// Option A: Google Apps Script Web App bridge (zero OAuth setup needed)
		if (appsScriptUrl && /^https:\/\/script\.google\.com\//i.test(appsScriptUrl)) {
			const gsRes = await fetch(appsScriptUrl, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ operation, spreadsheetId, sheetName, rowValues }),
			});
			const text = await gsRes.text();
			let data;
			try { data = JSON.parse(text); } catch { data = { raw: text }; }
			return res.status(200).json({ ok: gsRes.ok, mode: 'Google Apps Script', status: gsRes.status, data });
		}

		// Option B: Direct Google Sheets REST API v4 with user's Google OAuth Token
		if (!oauthToken || !spreadsheetId) {
			return res.status(400).json({ error: 'Google OAuth Access Token and Spreadsheet ID are required for live Google API.' });
		}

		const safeSheet = encodeURIComponent(sheetName || 'Sheet1');
		const headers = {
			Authorization: `Bearer ${oauthToken}`,
			'Content-Type': 'application/json',
		};

		if (operation === 'Read Rows') {
			const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${safeSheet}!A1:Z100`;
			const apiRes = await fetch(url, { headers });
			const data = await apiRes.json();
			return res.status(apiRes.status).json({ ok: apiRes.ok, mode: 'Google Sheets API v4', status: apiRes.status, data });
		}

		if (operation === 'Update Row') {
			const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${safeSheet}!A2?valueInputOption=USER_ENTERED`;
			const apiRes = await fetch(url, {
				method: 'PUT',
				headers,
				body: JSON.stringify({ values: [rowValues] }),
			});
			const data = await apiRes.json();
			return res.status(apiRes.status).json({ ok: apiRes.ok, mode: 'Google Sheets API v4', status: apiRes.status, data });
		}

		// Default: Append Row
		const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${safeSheet}!A1:append?valueInputOption=USER_ENTERED`;
		const apiRes = await fetch(url, {
			method: 'POST',
			headers,
			body: JSON.stringify({ values: [rowValues] }),
		});
		const data = await apiRes.json();
		return res.status(apiRes.status).json({ ok: apiRes.ok, mode: 'Google Sheets API v4', status: apiRes.status, data });
	} catch (error) {
		return res.status(502).json({
			ok: false,
			error: error instanceof Error ? error.message : 'Google Sheets request failed',
		});
	}
}
