import { runKeylessAiAgent } from '../public/js/free-ai-agent.js';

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
		const payload = req.body || {};
		const result = await runKeylessAiAgent(payload);
		return res.status(200).json(result);
	} catch (error) {
		return res.status(500).json({
			ok: false,
			error: error instanceof Error ? error.message : 'Keyless AI Agent failed',
		});
	}
}
