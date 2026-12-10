function safeParseJson(str, fallback = {}) {
	if (!str || typeof str !== 'string') return fallback;
	try {
		return JSON.parse(str);
	} catch {
		return fallback;
	}
}

export function resolveTemplate(text, data = {}, vars = {}) {
	if (typeof text !== 'string') return text;
	return text.replace(/\{\{\s*(.*?)\s*\}\}/g, (_, expr) => {
		try {
			const fn = new Function('$json', '$vars', `return (${expr});`);
			const result = fn(data, vars);
			return result === undefined || result === null ? '' : String(result);
		} catch {
			return '';
		}
	});
}

async function sha256Hex(message) {
	const data = new TextEncoder().encode(String(message));
	const hashBuf = await crypto.subtle.digest('SHA-256', data);
	return Array.from(new Uint8Array(hashBuf))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

export async function executeSingleNode(node, inputData = {}, context = {}) {
	const { vars = {}, credentials = [] } = context;
	const startedAt = Date.now();

	if (node.disabled) {
		return {
			output: { ...inputData, _skipped: true, _reason: 'Node disabled' },
			branch: 'main',
			durationMs: 0,
			skipped: true,
		};
	}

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
		case 'form-trigger': {
			output = safeParseJson(params.sampleSubmission, { submitted: true });
			output._formTitle = params.formTitle || 'Form';
			output._submittedAt = new Date().toISOString();
			break;
		}
		case 'chat-trigger': {
			output = {
				chatInput: params.chatInput || 'Hello!',
				sessionId: params.sessionId || 'session-001',
				receivedAt: new Date().toISOString(),
			};
			break;
		}
		case 'error-trigger': {
			output = safeParseJson(params.sampleError, { error: 'Sample error' });
			output._caughtAt = new Date().toISOString();
			break;
		}
		case 'set-fields': {
			const resolvedStr = resolveTemplate(params.fieldsJson || '{}', inputData, vars);
			const parsed = safeParseJson(resolvedStr, {});
			output = { ...inputData, ...parsed };
			break;
		}
		case 'merge-data': {
			const extra = safeParseJson(resolveTemplate(params.extraJson || '{}', inputData, vars), {});
			output = { ...inputData, ...extra, _mergeMode: params.mode || 'Append & Combine' };
			break;
		}
		case 'loop-items': {
			const arr = Array.isArray(inputData?.[params.arrayField]) ? inputData[params.arrayField] : [inputData];
			const batchSize = Math.max(1, Number(params.batchSize) || 10);
			output = {
				...inputData,
				batchCount: Math.ceil(arr.length / batchSize),
				totalItems: arr.length,
				processedItems: arr,
			};
			break;
		}
		case 'wait-delay': {
			const secs = Math.min(Math.max(Number(params.seconds) || 1, 0.2), 10);
			await new Promise((r) => setTimeout(r, secs * 1000));
			output = { ...inputData, delayedSeconds: secs };
			break;
		}
		case 'stop-error': {
			throw new Error(resolveTemplate(params.errorMessage || 'Stopped by Stop & Error node', inputData, vars));
		}
		case 'if-condition': {
			const fieldVal = inputData?.[params.field];
			const targetVal = resolveTemplate(params.value ?? '', inputData, vars);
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
		case 'switch-router': {
			const fieldVal = String(inputData?.[params.field] ?? '');
			const matched = fieldVal === String(params.matchValue ?? '');
			branch = matched ? 'true' : 'false';
			output = { ...inputData, _switchMatched: matched, _route: branch };
			break;
		}
		case 'filter-items': {
			const fieldVal = String(inputData?.[params.field] ?? '');
			const keep = fieldVal === String(params.equals ?? '');
			output = { ...inputData, _filterPassed: keep };
			break;
		}
		case 'date-time': {
			const now = new Date();
			const field = params.outputField || 'currentDate';
			let val = now.toISOString();
			if (params.action === 'Readable Local Date') val = now.toLocaleString();
			if (params.action === 'Unix Epoch (ms)') val = now.getTime();
			output = { ...inputData, [field]: val };
			break;
		}
		case 'crypto-hash': {
			const sourceVal = inputData?.[params.sourceField] ?? JSON.stringify(inputData);
			if (params.operation === 'Generate UUID v4') {
				output = { ...inputData, uuid: crypto.randomUUID() };
			} else if (params.operation === 'Base64 Encode') {
				output = { ...inputData, base64: btoa(unescape(encodeURIComponent(String(sourceVal)))) };
			} else {
				output = { ...inputData, hash: await sha256Hex(sourceVal), algorithm: 'SHA-256' };
			}
			break;
		}
		case 'aggregate-data': {
			const arr = Array.isArray(inputData?.[params.arrayField]) ? inputData[params.arrayField] : [];
			const nums = arr.map(Number).filter((n) => !Number.isNaN(n));
			const sum = nums.reduce((a, b) => a + b, 0);
			output = {
				...inputData,
				summaryStats: {
					count: arr.length,
					sum,
					avg: nums.length ? Number((sum / nums.length).toFixed(2)) : 0,
					min: nums.length ? Math.min(...nums) : null,
					max: nums.length ? Math.max(...nums) : null,
				},
			};
			break;
		}
		case 'http-request': {
			const url = resolveTemplate(params.url || '', inputData, vars);
			const method = (params.method || 'GET').toUpperCase();
			const headers = safeParseJson(resolveTemplate(params.headers || '{}', inputData, vars), {});
			const bodyStr = params.body ? resolveTemplate(params.body, inputData, vars) : undefined;

			let resJson;
			try {
				const proxyRes = await fetch('/api/http-proxy', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ url, method, headers, body: bodyStr }),
				});
				if (proxyRes.ok) resJson = await proxyRes.json();
			} catch {
				// fallback to direct fetch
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
		case 'respond-webhook': {
			output = {
				statusCode: Number(params.statusCode) || 200,
				responseBody: safeParseJson(resolveTemplate(params.responseBody || '{}', inputData, vars), {}),
				respondedAt: new Date().toISOString(),
			};
			break;
		}
		case 'code-js': {
			const fn = new Function('input', '$vars', params.code || 'return input;');
			const result = await fn(inputData, vars);
			output = result && typeof result === 'object' ? result : { result };
			break;
		}
		case 'ai-agent': {
			const resolvedPrompt = resolveTemplate(params.prompt || '', inputData, vars);
			const model = params.model || 'Built-in Smart Simulator';
			const openAiCred = credentials.find((c) => /openai/i.test(c.name) || /openai/i.test(c.type));

			if (model.includes('OpenAI') && openAiCred?.value) {
				const proxyRes = await fetch('/api/http-proxy', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						url: 'https://api.openai.com/v1/chat/completions',
						method: 'POST',
						headers: { Authorization: `Bearer ${openAiCred.value}` },
						body: {
							model: 'gpt-4o-mini',
							messages: [
								{ role: 'system', content: params.systemPrompt || 'You are a helpful automation assistant.' },
								{ role: 'user', content: resolvedPrompt },
							],
						},
					}),
				});
				const resData = await proxyRes.json();
				const reply = resData?.data?.choices?.[0]?.message?.content || 'No response from OpenAI';
				output = { ...inputData, aiModel: 'OpenAI GPT-4o', promptUsed: resolvedPrompt, aiResponse: reply };
			} else {
				await new Promise((r) => setTimeout(r, 380));
				output = {
					...inputData,
					aiModel: model,
					promptUsed: resolvedPrompt,
					aiResponse: `Analyzed "${resolvedPrompt.slice(0, 95)}". Next action: Route payload, store audit log, and notify subscribed channels.`,
					confidence: 0.96,
				};
			}
			break;
		}
		case 'ai-classifier': {
			const cats = (params.categories || 'General').split(',').map((s) => s.trim()).filter(Boolean);
			const text = String(inputData?.[params.sourceField] || JSON.stringify(inputData)).toLowerCase();
			let chosen = cats[0] || 'General';
			for (const c of cats) {
				if (text.includes(c.toLowerCase())) {
					chosen = c;
					break;
				}
			}
			output = { ...inputData, classification: chosen, availableCategories: cats };
			break;
		}
		case 'ai-sentiment': {
			const text = String(inputData?.[params.sourceField] || JSON.stringify(inputData)).toLowerCase();
			const positiveWords = ['love', 'great', 'awesome', 'ready', 'good', 'excellent', 'upgrade', 'happy'];
			const negativeWords = ['bad', 'error', 'fail', 'broken', 'angry', 'slow', 'cancel', 'issue'];
			let score = 0;
			positiveWords.forEach((w) => { if (text.includes(w)) score += 1; });
			negativeWords.forEach((w) => { if (text.includes(w)) score -= 1; });
			const sentiment = score > 0 ? 'Positive' : score < 0 ? 'Negative' : 'Neutral';
			output = { ...inputData, sentiment, sentimentScore: score };
			break;
		}
		case 'ai-summarizer': {
			const text = inputData?.[params.sourceField || 'title'] || JSON.stringify(inputData).slice(0, 120);
			await new Promise((r) => setTimeout(r, 250));
			output = {
				...inputData,
				summaryStyle: params.style || 'Concise Bullets',
				summary: `• Key Highlight: ${text}\n• Verified by Automation Helper AI`,
			};
			break;
		}
		case 'telegram-send':
		case 'slack-send':
		case 'discord-send':
		case 'whatsapp-send':
		case 'email-send':
		case 'google-sheets':
		case 'notion-action':
		case 'postgres-sql':
		case 'github-action': {
			await new Promise((r) => setTimeout(r, 220));
			const resolvedParams = {};
			for (const [k, v] of Object.entries(params)) {
				resolvedParams[k] = typeof v === 'string' ? resolveTemplate(v, inputData, vars) : v;
			}
			output = {
				...inputData,
				delivered: true,
				integration: node.type,
				details: resolvedParams,
				executedAt: new Date().toISOString(),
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

export async function runWorkflow(workflow, callbacks = {}, context = {}) {
	const { onNodeStart, onNodeComplete, onNodeError, onWireActive } = callbacks;
	const nodesMap = new Map(workflow.nodes.map((n) => [n.id, n]));
	const incomingCount = new Map(workflow.nodes.map((n) => [n.id, 0]));
	for (const conn of workflow.connections) {
		incomingCount.set(conn.to, (incomingCount.get(conn.to) || 0) + 1);
	}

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
			const res = await executeSingleNode(node, input, context);
			results[nodeId] = { input, output: res.output, status: res.skipped ? 'skipped' : 'success', durationMs: res.durationMs };
			logs.push({ nodeId, nodeName: node.name, status: res.skipped ? 'skipped' : 'success', durationMs: res.durationMs, output: res.output });
			onNodeComplete?.(node, res);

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

/**
 * Convert a real n8n workflow JSON export into Automation Helper format automatically!
 */
export function normalizeImportedWorkflow(raw) {
	// Native Automation Helper format
	if (Array.isArray(raw.nodes) && Array.isArray(raw.connections)) {
		return {
			name: raw.name || 'Imported Workflow',
			nodes: raw.nodes,
			connections: raw.connections,
			notes: Array.isArray(raw.notes) ? raw.notes : [],
		};
	}

	// Real n8n JSON format (nodes have `position: [x, y]` and `connections` is an object map)
	if (Array.isArray(raw.nodes) && raw.connections && typeof raw.connections === 'object') {
		const nameToId = new Map();
		const nodes = raw.nodes.map((n, i) => {
			const id = n.id || `n_${i + 1}`;
			nameToId.set(n.name, id);
			const t = String(n.type || '').toLowerCase();
			let mappedType = 'set-fields';
			if (t.includes('manualtrigger')) mappedType = 'manual-trigger';
			else if (t.includes('webhook')) mappedType = 'webhook-trigger';
			else if (t.includes('schedule') || t.includes('cron')) mappedType = 'schedule-trigger';
			else if (t.includes('formtrigger')) mappedType = 'form-trigger';
			else if (t.includes('chattrigger')) mappedType = 'chat-trigger';
			else if (t.includes('httprequest')) mappedType = 'http-request';
			else if (t.includes('if')) mappedType = 'if-condition';
			else if (t.includes('switch')) mappedType = 'switch-router';
			else if (t.includes('code') || t.includes('function')) mappedType = 'code-js';
			else if (t.includes('telegram')) mappedType = 'telegram-send';
			else if (t.includes('slack')) mappedType = 'slack-send';
			else if (t.includes('discord')) mappedType = 'discord-send';
			else if (t.includes('gmail') || t.includes('email')) mappedType = 'email-send';
			else if (t.includes('googlesheets')) mappedType = 'google-sheets';
			else if (t.includes('agent') || t.includes('openai') || t.includes('langchain')) mappedType = 'ai-agent';
			else if (t.includes('wait')) mappedType = 'wait-delay';

			return {
				id,
				type: mappedType,
				name: n.name || `Node ${i + 1}`,
				x: Array.isArray(n.position) ? n.position[0] : 80 + i * 260,
				y: Array.isArray(n.position) ? n.position[1] : 180,
				disabled: Boolean(n.disabled),
				params: n.parameters || {},
			};
		});

		const connections = [];
		let cIdx = 1;
		for (const [srcName, outputs] of Object.entries(raw.connections)) {
			const fromId = nameToId.get(srcName);
			if (!fromId || !outputs?.main) continue;
			outputs.main.forEach((branchArr, branchIndex) => {
				if (!Array.isArray(branchArr)) return;
				for (const target of branchArr) {
					const toId = nameToId.get(target.node);
					if (toId) {
						connections.push({
							id: `c_${cIdx++}`,
							from: fromId,
							fromPort: branchIndex === 0 ? 'main' : 'false',
							to: toId,
						});
					}
				}
			});
		}

		return {
			name: raw.name || 'Imported n8n Workflow',
			nodes,
			connections,
			notes: [],
		};
	}

	throw new Error('Unrecognized workflow JSON structure');
}
