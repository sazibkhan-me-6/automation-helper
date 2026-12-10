function safeParseJson(str, fallback = {}) {
	if (!str || typeof str !== 'string') return fallback;
	try {
		return JSON.parse(str);
	} catch {
		return fallback;
	}
}

export function resolveTemplate(text, data = {}) {
	if (typeof text !== 'string') return text;
	return text.replace(/\{\{\s*(.*?)\s*\}\}/g, (_, expr) => {
		try {
			const fn = new Function('$json', `return (${expr});`);
			const result = fn(data);
			return result === undefined || result === null ? '' : String(result);
		} catch {
			return '';
		}
	});
}

export async function executeSingleNode(node, inputData = {}) {
	const startedAt = Date.now();
	const params = node.params || {};
	let output = {};
	let branch = 'main';

	switch (node.type) {
		case 'manual-trigger': {
			output = safeParseJson(params.payload, { triggered: true });
			output._trigger = 'manual';
			output._timestamp = new Date().toISOString();
			break;
		}
		case 'webhook-trigger': {
			output = safeParseJson(params.sampleBody, { event: 'webhook' });
			output._webhookPath = params.path || '/webhook/default';
			output._method = params.method || 'POST';
			output._timestamp = new Date().toISOString();
			break;
		}
		case 'schedule-trigger': {
			output = {
				scheduled: true,
				interval: params.interval || 'Every 15 minutes',
				cron: params.cron || '*/15 * * * *',
				triggeredAt: new Date().toISOString(),
			};
			break;
		}
		case 'set-fields': {
			const resolvedStr = resolveTemplate(params.fieldsJson || '{}', inputData);
			const parsed = safeParseJson(resolvedStr, {});
			output = { ...inputData, ...parsed };
			break;
		}
		case 'wait-delay': {
			const secs = Math.min(Math.max(Number(params.seconds) || 1, 0.2), 10);
			await new Promise((r) => setTimeout(r, secs * 1000));
			output = { ...inputData, delayedSeconds: secs };
			break;
		}
		case 'if-condition': {
			const fieldVal = inputData?.[params.field];
			const targetVal = params.value;
			let passed = false;
			switch (params.operator) {
				case 'equals':
					passed = String(fieldVal) === String(targetVal);
					break;
				case 'not_equals':
					passed = String(fieldVal) !== String(targetVal);
					break;
				case 'contains':
					passed = String(fieldVal ?? '').toLowerCase().includes(String(targetVal ?? '').toLowerCase());
					break;
				case 'greater_than':
					passed = Number(fieldVal) > Number(targetVal);
					break;
				case 'less_than':
					passed = Number(fieldVal) < Number(targetVal);
					break;
				case 'exists':
					passed = fieldVal !== undefined && fieldVal !== null && fieldVal !== '';
					break;
				default:
					passed = Boolean(fieldVal);
			}
			branch = passed ? 'true' : 'false';
			output = { ...inputData, _conditionMatched: passed, _branch: branch };
			break;
		}
		case 'http-request': {
			const url = resolveTemplate(params.url || '', inputData);
			const method = (params.method || 'GET').toUpperCase();
			const headers = safeParseJson(resolveTemplate(params.headers || '{}', inputData), {});
			const bodyStr = params.body ? resolveTemplate(params.body, inputData) : undefined;

			// Try Vercel serverless proxy first to avoid CORS; fall back to direct fetch locally
			let resJson;
			try {
				const proxyRes = await fetch('/api/http-proxy', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ url, method, headers, body: bodyStr }),
				});
				if (proxyRes.ok) {
					resJson = await proxyRes.json();
				}
			} catch {
				// fallback below
			}

			if (!resJson) {
				const directRes = await fetch(url, {
					method,
					headers,
					body: !['GET', 'HEAD'].includes(method) && bodyStr ? bodyStr : undefined,
				});
				const ct = directRes.headers.get('content-type') || '';
				const data = ct.includes('application/json') ? await directRes.json() : await directRes.text();
				resJson = { ok: directRes.ok, status: directRes.status, data };
			}

			if (resJson.data && typeof resJson.data === 'object' && !Array.isArray(resJson.data)) {
				output = { ...resJson.data, _httpStatus: resJson.status };
			} else {
				output = { data: resJson.data, _httpStatus: resJson.status };
			}
			break;
		}
		case 'code-js': {
			const fn = new Function('input', params.code || 'return input;');
			const result = await fn(inputData);
			output = result && typeof result === 'object' ? result : { result };
			break;
		}
		case 'ai-agent': {
			const resolvedPrompt = resolveTemplate(params.prompt || '', inputData);
			await new Promise((r) => setTimeout(r, 450));
			output = {
				...inputData,
				aiModel: params.model || 'Automation Helper AI',
				promptUsed: resolvedPrompt,
				aiResponse: `Analyzed "${resolvedPrompt.slice(0, 90)}". Recommendation: Prioritize automated routing, log execution metrics, and notify stakeholder channel.`,
				confidence: 0.96,
			};
			break;
		}
		case 'ai-summarizer': {
			const field = params.sourceField || 'title';
			const text = inputData[field] || JSON.stringify(inputData).slice(0, 120);
			await new Promise((r) => setTimeout(r, 300));
			output = {
				...inputData,
				summaryStyle: params.style || 'Concise Bullets',
				summary: `• Key Item: ${text}\n• Processed smoothly by Automation Helper`,
			};
			break;
		}
		case 'telegram-send': {
			const msg = resolveTemplate(params.message || '', inputData);
			await new Promise((r) => setTimeout(r, 250));
			output = {
				delivered: true,
				platform: 'Telegram',
				chatId: params.chatId || '@channel',
				messageSent: msg,
				sentAt: new Date().toISOString(),
			};
			break;
		}
		case 'slack-send': {
			const msg = resolveTemplate(params.message || '', inputData);
			await new Promise((r) => setTimeout(r, 250));
			output = {
				delivered: true,
				platform: 'Slack',
				channel: params.channel || '#general',
				messageSent: msg,
				sentAt: new Date().toISOString(),
			};
			break;
		}
		case 'email-send': {
			const body = resolveTemplate(params.body || '', inputData);
			await new Promise((r) => setTimeout(r, 250));
			output = {
				delivered: true,
				platform: 'Email',
				to: params.to || 'owner@example.com',
				subject: resolveTemplate(params.subject || 'Report', inputData),
				bodyPreview: body,
				sentAt: new Date().toISOString(),
			};
			break;
		}
		default:
			output = { ...inputData, executed: true };
	}

	return {
		output,
		branch,
		durationMs: Date.now() - startedAt,
	};
}

export async function runWorkflow(workflow, callbacks = {}) {
	const { onNodeStart, onNodeComplete, onNodeError, onWireActive } = callbacks;
	const nodesMap = new Map(workflow.nodes.map((n) => [n.id, n]));
	const incomingCount = new Map(workflow.nodes.map((n) => [n.id, 0]));
	for (const conn of workflow.connections) {
		incomingCount.set(conn.to, (incomingCount.get(conn.to) || 0) + 1);
	}

	// Start from trigger nodes or any root node with 0 incoming edges
	const roots = workflow.nodes.filter((n) => (incomingCount.get(n.id) || 0) === 0);
	const queue = roots.map((n) => ({ nodeId: n.id, input: {} }));
	const results = {};
	const logs = [];
	const visited = new Set();

	while (queue.length > 0) {
		const { nodeId, input } = queue.shift();
		if (visited.has(nodeId)) continue;
		visited.add(nodeId);

		const node = nodesMap.get(nodeId);
		if (!node) continue;

		onNodeStart?.(node);
		try {
			const res = await executeSingleNode(node, input);
			results[nodeId] = { input, output: res.output, status: 'success', durationMs: res.durationMs };
			logs.push({ nodeId, nodeName: node.name, status: 'success', durationMs: res.durationMs, output: res.output });
			onNodeComplete?.(node, res);

			// Enqueue matching outgoing edges
			const nextConns = workflow.connections.filter(
				(c) => c.from === nodeId && (!c.fromPort || c.fromPort === 'main' || c.fromPort === res.branch),
			);
			for (const conn of nextConns) {
				onWireActive?.(conn.id);
				queue.push({ nodeId: conn.to, input: res.output });
			}
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			results[nodeId] = { input, output: { error: message }, status: 'error', durationMs: 0 };
			logs.push({ nodeId, nodeName: node.name, status: 'error', durationMs: 0, output: { error: message } });
			onNodeError?.(node, message);
		}
	}

	return { results, logs };
}
