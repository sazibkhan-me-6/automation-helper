import { INTEGRATION_NODES } from './integrations.js';
import { runKeylessAiAgent } from './free-ai-agent.js';

const INTEGRATION_MAP = new Map(INTEGRATION_NODES.map((n) => [n.type, n]));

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

function resolveJsonTemplate(text, data = {}, vars = {}) {
	if (typeof text !== 'string') return text;
	return text.replace(/\{\{\s*(.*?)\s*\}\}/g, (match, expr, offset) => {
		try {
			const fn = new Function('$json', '$vars', `return (${expr});`);
			const result = fn(data, vars);
			const strVal = result === undefined || result === null ? '' : String(result);
			// Count unescaped quotes before this placeholder to detect if inside a JSON string literal
			let inString = false;
			for (let i = 0; i < offset; i += 1) {
				if (text[i] === '"' && text[i - 1] !== '\\') inString = !inString;
			}
			return inString ? JSON.stringify(strVal).slice(1, -1) : strVal;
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

/* ==================== PERSISTENT LOCAL DATABASE ==================== */
const memoryDbFallback = {};
const DB_STORAGE_KEY = 'ah_db_v1';

export function getDatabaseStore() {
	try {
		if (typeof localStorage !== 'undefined') {
			const raw = localStorage.getItem(DB_STORAGE_KEY);
			return raw ? JSON.parse(raw) : { records: [], crm_contacts: [], orders: [], inventory: { 'SKU-PRO-100': 50 } };
		}
	} catch {
		// fallback
	}
	if (!memoryDbFallback.store) {
		memoryDbFallback.store = { records: [], crm_contacts: [], orders: [], inventory: { 'SKU-PRO-100': 50 } };
	}
	return memoryDbFallback.store;
}

export function saveDatabaseStore(db) {
	try {
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
		}
	} catch {
		// ignore storage quota errors
	}
	memoryDbFallback.store = db;
}

/* ==================== PURE JS PDF GENERATOR (%PDF-1.4) ==================== */
function escapePdfText(str) {
	return String(str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[^\x20-\x7E]/g, ' ');
}

export function generateSimplePdfBase64(title, bodyText) {
	const lines = [
		title,
		`Generated: ${new Date().toISOString()}`,
		'------------------------------------------------------------',
		...String(bodyText || '').split(/\r?\n/),
	].slice(0, 38);

	let textStream = 'BT\n/F1 14 Tf\n50 760 Td\n';
	lines.forEach((line, idx) => {
		if (idx === 1) textStream += '/F1 10 Tf\n0 -20 Td\n';
		else if (idx > 1) textStream += '0 -16 Td\n';
		textStream += `(${escapePdfText(line.slice(0, 88))}) Tj\n`;
	});
	textStream += 'ET';

	const objs = [
		'1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
		'2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
		'3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
		`4 0 obj\n<< /Length ${textStream.length} >>\nstream\n${textStream}\nendstream\nendobj\n`,
		'5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
	];

	let pdf = '%PDF-1.4\n';
	const offsets = [0];
	for (const obj of objs) {
		offsets.push(pdf.length);
		pdf += obj;
	}
	const xrefPos = pdf.length;
	pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
	for (let i = 1; i < offsets.length; i++) {
		pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
	}
	pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

	const bytes = new TextEncoder().encode(pdf);
	let bin = '';
	bytes.forEach((b) => { bin += String.fromCharCode(b); });
	return {
		base64: btoa(bin),
		byteSize: bytes.length,
	};
}

/* ==================== LIVE FETCH HELPER (PROXY + DIRECT FALLBACK) ==================== */
async function performHttpCall({ url, method = 'GET', headers = {}, body }) {
	const hasWindowOrigin = typeof window !== 'undefined' && window.location?.origin?.startsWith('http');
	if (hasWindowOrigin) {
		try {
			const proxyRes = await fetch('/api/http-proxy', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ url, method, headers, body }),
			});
			if (proxyRes.ok) {
				return await proxyRes.json();
			}
		} catch {
			// fallback to direct fetch below
		}
	}

	const directRes = await fetch(url, {
		method,
		headers,
		body: !['GET', 'HEAD'].includes(method) && body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
	});
	const ct = directRes.headers.get('content-type') || '';
	const data = ct.includes('application/json') ? await directRes.json() : await directRes.text();
	return { ok: directRes.ok, status: directRes.status, data };
}

/* ==================== NODE EXECUTION ENGINE ==================== */
export async function executeSingleNode(node, inputData = {}, context = {}) {
	const { vars = {}, credentials = [], googleAccount = null, aiAccount = null } = context;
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
		// 1. TRIGGERS & SCHEDULING
		case 'manual-trigger': {
			output = safeParseJson(params.payload, { triggered: true });
			output._trigger = 'manual';
			output._timestamp = new Date().toISOString();
			break;
		}
		case 'webhook-trigger': {
			const incoming = context.webhookInput || null;
			const configuredMethod = String(params.method || 'POST').toUpperCase();
			const activeMethod = incoming?.method ? String(incoming.method).toUpperCase() : (configuredMethod === 'ANY' ? 'POST' : configuredMethod);
			if (incoming && configuredMethod !== 'ANY' && activeMethod !== configuredMethod) {
				throw new Error(`HTTP Method ${activeMethod} not allowed. Expected ${configuredMethod}.`);
			}

			const normalizedPath = params.path || '/webhook/incoming-event';
			const headersObj = incoming?.headers && typeof incoming.headers === 'object'
				? incoming.headers
				: safeParseJson(resolveTemplate(params.headersJson || '{}', inputData, vars), { 'content-type': 'application/json' });
			const queryObj = incoming?.query && typeof incoming.query === 'object'
				? incoming.query
				: safeParseJson(resolveTemplate(params.queryParamsJson || '{}', inputData, vars), {});
			const bodyObj = incoming?.body !== undefined
				? incoming.body
				: safeParseJson(resolveTemplate(params.sampleBody || '{}', inputData, vars), { event: 'webhook' });

			const authType = params.authType || 'None';
			const expectedToken = String(params.authToken || '').trim();
			let authVerified = true;
			if (authType !== 'None' && expectedToken) {
				const lowerHeaders = {};
				for (const [hk, hv] of Object.entries(headersObj || {})) {
					lowerHeaders[hk.toLowerCase()] = String(hv ?? '');
				}
				if (authType === 'Bearer Token') {
					const got = (lowerHeaders.authorization || '').replace(/^Bearer\s+/i, '').trim();
					authVerified = got === expectedToken;
				} else if (authType === 'Header Auth') {
					const hName = String(params.authHeaderName || 'x-webhook-secret').trim().toLowerCase();
					authVerified = (lowerHeaders[hName] || '').trim() === expectedToken;
				} else if (authType === 'HMAC Signature') {
					const hName = String(params.authHeaderName || 'x-hub-signature-256').trim().toLowerCase();
					const got = (lowerHeaders[hName] || '').trim();
					authVerified = Boolean(got && got.length >= 8);
				}
				if (incoming && !authVerified) {
					throw new Error(`Webhook authentication failed (${authType}) — 401 Unauthorized`);
				}
			}

			const origin = typeof window !== 'undefined' && window.location?.origin?.startsWith('http')
				? window.location.origin
				: 'https://automation-helper.vercel.app';
			const webhookUrl = `${origin}/api/webhook?path=${encodeURIComponent(normalizedPath)}`;
			const flattenedBody = bodyObj && typeof bodyObj === 'object' && !Array.isArray(bodyObj) ? bodyObj : { value: bodyObj };

			output = {
				...flattenedBody,
				headers: headersObj,
				query: queryObj,
				params: { path: normalizedPath },
				body: bodyObj,
				webhookUrl,
				method: activeMethod,
				requestId: incoming?.requestId || `wh_${Date.now().toString(36)}`,
				authType,
				authVerified,
				responseMode: params.responseMode || 'Using Respond to Webhook Node',
				_webhookPath: normalizedPath,
				_method: activeMethod,
				_liveEvent: Boolean(incoming),
				_timestamp: incoming?.receivedAt || new Date().toISOString(),
			};
			break;
		}
		case 'schedule-trigger': {
			const secs = Number(params.intervalSeconds) || 30;
			const nextRun = new Date(Date.now() + secs * 1000).toISOString();
			output = {
				...inputData,
				service: 'Workflow Scheduling',
				scheduled: true,
				interval: params.interval || 'Every 15 minutes',
				intervalSeconds: secs,
				cron: params.cron || '*/15 * * * *',
				autoRunEnabled: params.autoRunEnabled !== 'false',
				triggeredAt: new Date().toISOString(),
				nextScheduledRun: nextRun,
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

		// 2. AI AUTOMATION & AI AGENTS
		case 'ai-automation': {
			const mode = params.taskMode || 'Smart Task Automation';
			const instruction = resolveTemplate(params.instruction || '', inputData, vars);
			const fieldVal = inputData?.[params.inputField || 'topic'] || JSON.stringify(inputData).slice(0, 120);
			await new Promise((r) => setTimeout(r, 120));
			output = {
				...inputData,
				service: 'AI Automation',
				taskMode: mode,
				analyzedInput: fieldVal,
				automatedDecision: {
					priority: String(fieldVal).toLowerCase().includes('urgent') ? 'CRITICAL' : 'HIGH',
					recommendedWorkflow: 'Enrich -> Store in DB -> Notify Customer',
					actionItems: [
						`Processed "${String(fieldVal).slice(0, 60)}" under mode: ${mode}`,
						`Applied instruction: ${instruction.slice(0, 80)}`,
						'Ready for downstream CRM/Email/WhatsApp actions',
					],
				},
				confidenceScore: 0.95,
				executedAt: new Date().toISOString(),
			};
			break;
		}
		case 'ai-agent': {
			const resolvedPrompt = resolveTemplate(params.prompt || '', inputData, vars);
			const model = params.model || 'Built-in Smart Simulator';
			const agentName = params.agentName || 'Personal AI Agent';
			const toolsList = String(params.tools || 'Web Search, Calculator').split(',').map((t) => t.trim()).filter(Boolean);
			const openAiCred = credentials.find((c) => /openai/i.test(c.name) || /openai/i.test(c.type));
			const geminiCred = credentials.find((c) => /gemini/i.test(c.name) || /gemini/i.test(c.type));
			const activeOpenAiKey = (aiAccount?.provider === 'openai' && aiAccount?.apiKey) || openAiCred?.value || '';
			const activeGeminiKey = (aiAccount?.provider === 'gemini' && aiAccount?.apiKey) || geminiCred?.value || '';

			if (model.includes('OpenAI') && activeOpenAiKey) {
				const resData = await performHttpCall({
					url: 'https://api.openai.com/v1/chat/completions',
					method: 'POST',
					headers: { Authorization: `Bearer ${activeOpenAiKey}`, 'Content-Type': 'application/json' },
					body: {
						model: 'gpt-4o-mini',
						messages: [
							{ role: 'system', content: params.systemPrompt || 'You are a helpful automation assistant.' },
							{ role: 'user', content: resolvedPrompt },
						],
					},
				});
				const reply = resData?.data?.choices?.[0]?.message?.content || 'No response from OpenAI';
				output = {
					...inputData,
					service: 'AI Agents',
					aiAccount: aiAccount?.email || 'OpenAI Connected',
					agentName,
					role: params.role || 'Assistant',
					toolsUsed: toolsList,
					aiModel: 'OpenAI GPT-4o',
					promptUsed: resolvedPrompt,
					aiResponse: reply,
				};
			} else if (model.includes('Gemini') && activeGeminiKey) {
				const resData = await performHttpCall({
					url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(activeGeminiKey)}`,
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: { contents: [{ parts: [{ text: `${params.systemPrompt ? params.systemPrompt + '\n\n' : ''}${resolvedPrompt}` }] }] },
				});
				const reply = resData?.data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response from Gemini';
				output = {
					...inputData,
					service: 'AI Agents',
					aiAccount: aiAccount?.email || 'Gemini Connected',
					agentName,
					role: params.role || 'Assistant',
					toolsUsed: toolsList,
					aiModel: 'Google Gemini 2.5 Flash',
					promptUsed: resolvedPrompt,
					aiResponse: reply,
				};
			} else {
				const agentOut = await runKeylessAiAgent({
					prompt: resolvedPrompt,
					agentName,
					role: params.role || 'Autonomous Keyless Assistant',
					systemPrompt: params.systemPrompt || '',
					tools: toolsList,
					inputData,
				});
				output = {
					...inputData,
					service: 'AI Agents',
					keyless: true,
					aiAccount: aiAccount?.email || 'Free Keyless AI Session',
					agentName,
					role: agentOut.role,
					toolsEquipped: toolsList,
					toolsUsed: agentOut.toolsUsed,
					reasoningTrace: agentOut.reasoningTrace,
					aiModel: agentOut.model,
					promptUsed: resolvedPrompt,
					aiResponse: agentOut.reply,
					findings: agentOut.findings,
					generatedWorkflow: agentOut.generatedWorkflow || undefined,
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
			await new Promise((r) => setTimeout(r, 100));
			output = {
				...inputData,
				summaryStyle: params.style || 'Concise Bullets',
				summary: `• Key Highlight: ${text}\n• Verified by Automation Helper AI`,
			};
			break;
		}

		// 3. BUSINESS & GROWTH: LEAD GENERATION, CRM, E-COMMERCE, CUSTOMER SUPPORT
		case 'lead-generation': {
			const niche = resolveTemplate(params.niche || 'E-commerce Founders', inputData, vars);
			const location = resolveTemplate(params.location || 'Global', inputData, vars);
			const count = Math.min(Math.max(Number(params.leadCount) || 3, 1), 10);
			const sampleNames = ['Arif Rahman', 'Nadia Karim', 'Tariq Hasan', 'Sofia Chen', 'Liam Walker', 'Maya Patel', 'Rashed Mia', 'Elena Gomez', 'Zayd Khan', 'Noah Brooks'];
			const leads = Array.from({ length: count }, (_, idx) => {
				const name = sampleNames[idx % sampleNames.length];
				const slug = name.toLowerCase().replace(/\s+/g, '.');
				const score = 95 - idx * 6;
				return {
					id: `lead_${Date.now()}_${idx + 1}`,
					name,
					email: `${slug}@${niche.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'company'}.io`,
					company: `${name.split(' ')[0]} Ventures`,
					niche,
					location,
					leadScore: score,
					status: score >= 85 ? 'Hot Lead' : 'Warm Lead',
				};
			});

			if (params.saveToCrm !== 'false') {
				const db = getDatabaseStore();
				db.crm_contacts = db.crm_contacts || [];
				for (const l of leads) {
					if (!db.crm_contacts.some((c) => c.email === l.email)) {
						db.crm_contacts.push({ ...l, stage: 'New Lead', dealValue: 1200, updatedAt: new Date().toISOString() });
					}
				}
				saveDatabaseStore(db);
			}

			output = {
				...inputData,
				service: 'Lead Generation',
				niche,
				location,
				leadsFound: leads.length,
				topLead: leads[0],
				leads,
				savedToCrm: params.saveToCrm !== 'false',
			};
			break;
		}
		case 'crm-automation': {
			const db = getDatabaseStore();
			db.crm_contacts = db.crm_contacts || [];
			const op = params.operation || 'Upsert Contact';
			const name = resolveTemplate(params.contactName || 'Customer', inputData, vars);
			const email = resolveTemplate(params.contactEmail || 'customer@example.com', inputData, vars).toLowerCase();
			const dealValue = Number(params.dealValue) || 0;
			const stage = params.stage || 'Qualified';

			if (op === 'List All Contacts') {
				output = { ...inputData, service: 'CRM Automation', operation: op, totalContacts: db.crm_contacts.length, contacts: db.crm_contacts };
			} else if (op === 'Delete Contact') {
				const before = db.crm_contacts.length;
				db.crm_contacts = db.crm_contacts.filter((c) => c.email !== email);
				saveDatabaseStore(db);
				output = { ...inputData, service: 'CRM Automation', operation: op, removedCount: before - db.crm_contacts.length, totalContacts: db.crm_contacts.length };
			} else {
				const existingIdx = db.crm_contacts.findIndex((c) => c.email === email);
				const record = { id: existingIdx >= 0 ? db.crm_contacts[existingIdx].id : `crm_${Date.now()}`, name, email, dealValue, stage, updatedAt: new Date().toISOString() };
				if (existingIdx >= 0) db.crm_contacts[existingIdx] = record;
				else db.crm_contacts.push(record);
				saveDatabaseStore(db);
				output = { ...inputData, service: 'CRM Automation', operation: op, contact: record, totalContacts: db.crm_contacts.length };
			}
			break;
		}
		case 'ecommerce-automation': {
			const db = getDatabaseStore();
			db.inventory = db.inventory || { 'SKU-PRO-100': 50 };
			db.orders = db.orders || [];
			const action = params.action || 'Process Order & Update Inventory';
			const orderId = resolveTemplate(params.orderId || `ORD-${Date.now().toString().slice(-4)}`, inputData, vars);
			const sku = resolveTemplate(params.sku || 'SKU-PRO-100', inputData, vars);
			const qty = Math.max(1, Number(params.quantity) || 1);
			const price = Math.max(0, Number(params.unitPrice) || 100);
			if (db.inventory[sku] === undefined) db.inventory[sku] = 50;

			if (action === 'Restock SKU') {
				db.inventory[sku] += qty;
				saveDatabaseStore(db);
				output = { ...inputData, service: 'E-commerce Automation', action, sku, newStock: db.inventory[sku] };
			} else if (action === 'Check Inventory Status') {
				output = { ...inputData, service: 'E-commerce Automation', action, sku, availableStock: db.inventory[sku], lowStockAlert: db.inventory[sku] < 10 };
			} else {
				db.inventory[sku] = Math.max(0, db.inventory[sku] - qty);
				const totalAmount = qty * price;
				const orderRecord = {
					orderId,
					sku,
					quantity: qty,
					unitPrice: price,
					totalAmount,
					paymentStatus: params.paymentStatus || 'Paid',
					fulfillmentStatus: params.paymentStatus === 'Paid' ? 'Ready to Ship' : 'Awaiting Payment',
					remainingStock: db.inventory[sku],
					processedAt: new Date().toISOString(),
				};
				db.orders.unshift(orderRecord);
				saveDatabaseStore(db);
				output = { ...inputData, service: 'E-commerce Automation', action, ...orderRecord, lowStockAlert: db.inventory[sku] < 10 };
			}
			break;
		}
		case 'customer-support': {
			const customerName = resolveTemplate(params.customerName || 'Customer', inputData, vars);
			const msg = resolveTemplate(params.customerMessage || '', inputData, vars);
			const lower = msg.toLowerCase();
			let intent = 'General Inquiry';
			let urgency = 'Normal';
			if (lower.includes('order') || lower.includes('track') || lower.includes('shipping')) intent = 'Order Tracking';
			else if (lower.includes('refund') || lower.includes('payment') || lower.includes('bill')) {
				intent = 'Billing & Refund';
				urgency = 'High';
			} else if (lower.includes('error') || lower.includes('bug') || lower.includes('down')) {
				intent = 'Technical Issue';
				urgency = 'High';
			}

			const ticketId = `TKT-${Date.now().toString().slice(-5)}`;
			const autoReplyText = `Hi ${customerName}, thank you for contacting Automation Helper Support (${params.channel || 'Live Chat'}). Your ticket #${ticketId} under "${intent}" is being handled with ${urgency} priority.`;

			output = {
				...inputData,
				service: 'Customer Support',
				ticketId,
				channel: params.channel || 'Live Chat',
				detectedIntent: intent,
				urgency,
				autoReplySent: params.autoReply !== 'false',
				replyMessage: autoReplyText,
				resolvedAt: new Date().toISOString(),
			};
			break;
		}

		// 4. COMMUNICATION & SOCIAL
		case 'email-send': {
			const to = resolveTemplate(params.to || 'client@example.com', inputData, vars);
			const subject = resolveTemplate(params.subject || 'Automation Update', inputData, vars);
			const body = resolveTemplate(params.body || '', inputData, vars);
			const followDays = Number(params.followUpDays) || 3;
			await new Promise((r) => setTimeout(r, 120));
			output = {
				...inputData,
				service: 'Email Automation',
				delivered: true,
				mode: params.mode || 'Send Email + Follow-up Sequence',
				to,
				subject,
				bodyPreview: body,
				followUpScheduled: !String(params.mode).includes('Single'),
				nextFollowUpAt: new Date(Date.now() + followDays * 86400000).toISOString(),
				messageId: `mail_${Date.now()}`,
			};
			break;
		}
		case 'whatsapp-send': {
			const phone = resolveTemplate(params.phone || '+8801700000000', inputData, vars);
			const text = resolveTemplate(params.text || '', inputData, vars);
			await new Promise((r) => setTimeout(r, 120));
			output = {
				...inputData,
				service: 'WhatsApp Automation',
				delivered: true,
				messageType: params.messageType || 'Customer Notification',
				phone,
				messageSent: text,
				receiptId: `wa_${Date.now()}`,
				sentAt: new Date().toISOString(),
			};
			break;
		}
		case 'social-media': {
			const content = resolveTemplate(params.content || '', inputData, vars);
			const hashtags = resolveTemplate(params.hashtags || '', inputData, vars);
			const platform = params.platform || 'All (Facebook, Instagram, LinkedIn)';
			const targets = platform.startsWith('All') ? ['Facebook', 'Instagram', 'LinkedIn'] : [platform];
			await new Promise((r) => setTimeout(r, 120));
			output = {
				...inputData,
				service: 'Social Media Automation',
				action: params.action || 'Publish Post Now',
				platformsTargeted: targets,
				publishedPost: `${content}\n\n${hashtags}`.trim(),
				characterCount: content.length,
				postIds: targets.map((p) => `${p.toLowerCase().slice(0, 2)}_${Date.now().toString().slice(-6)}`),
				publishedAt: new Date().toISOString(),
			};
			break;
		}

		// 5. DATA SCRAPING, PROCESSING & DOCUMENTS
		case 'data-scraping': {
			const url = resolveTemplate(params.url || 'https://example.com', inputData, vars);
			const extractType = params.extractType || 'Page Title, Headings & Links';
			const res = await performHttpCall({ url, method: 'GET', headers: { Accept: 'text/html,application/json' } });

			if (typeof res.data === 'object' && res.data !== null) {
				output = {
					...inputData,
					service: 'Data Scraping',
					url,
					extractType: 'JSON API Data',
					httpStatus: res.status,
					scrapedData: res.data,
				};
			} else {
				const html = String(res.data || '');
				const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
				const pageTitle = titleMatch ? titleMatch[1].trim() : 'Untitled Page';
				const headings = Array.from(html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi))
					.map((m) => m[1].replace(/<[^>]+>/g, '').trim())
					.filter(Boolean)
					.slice(0, 10);
				const links = Array.from(html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi))
					.map((m) => m[1])
					.slice(0, 15);
				const emails = Array.from(new Set(html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/gi) || []));

				output = {
					...inputData,
					service: 'Data Scraping',
					url,
					extractType,
					httpStatus: res.status,
					pageTitle,
					headings,
					links,
					emailsFound: emails,
					htmlBytes: html.length,
				};
			}
			break;
		}
		case 'data-processing': {
			const op = params.operation || 'Sort, Deduplicate & Analyze';
			const field = params.arrayField || 'items';
			const order = params.sortOrder || 'desc';
			const rawArr = Array.isArray(inputData?.[field])
				? inputData[field]
				: Array.isArray(inputData?.links)
					? inputData.links
					: Object.values(inputData).filter((v) => typeof v === 'number' || typeof v === 'string');

			const unique = Array.from(new Set(rawArr));
			const sorted = [...unique].sort((a, b) => {
				if (typeof a === 'number' && typeof b === 'number') return order === 'asc' ? a - b : b - a;
				return order === 'asc' ? String(a).localeCompare(String(b)) : String(b).localeCompare(String(a));
			});
			const nums = sorted.map(Number).filter((n) => !Number.isNaN(n));
			const sum = nums.reduce((acc, n) => acc + n, 0);

			output = {
				...inputData,
				service: 'Data Processing',
				operation: op,
				processedCount: sorted.length,
				processedItems: sorted,
				analytics: {
					totalNumericValues: nums.length,
					sum,
					average: nums.length ? Number((sum / nums.length).toFixed(2)) : 0,
					min: nums.length ? Math.min(...nums) : null,
					max: nums.length ? Math.max(...nums) : null,
				},
			};
			break;
		}
		case 'document-automation': {
			const docType = params.docType || 'PDF Report';
			const fileName = resolveTemplate(params.fileName || 'automation-report.pdf', inputData, vars);
			const title = resolveTemplate(params.title || 'Automation Helper Report', inputData, vars);
			const content = resolveTemplate(params.content || JSON.stringify(inputData, null, 2), inputData, vars);

			const pdf = generateSimplePdfBase64(title, content);
			output = {
				...inputData,
				service: 'Document Automation',
				docType,
				fileName,
				title,
				generatedAt: new Date().toISOString(),
				pdfByteSize: pdf.byteSize,
				downloadDataUri: `data:application/pdf;base64,${pdf.base64}`,
				previewText: content,
			};
			break;
		}

		// 6. API INTEGRATION & DATABASE AUTOMATION
		case 'api-integration': {
			const url = resolveTemplate(params.url || '', inputData, vars);
			const method = (params.method || 'GET').toUpperCase();
			const headers = safeParseJson(resolveTemplate(params.headers || '{}', inputData, vars), {});
			if (params.authType?.includes('Bearer')) {
				const bearerCred = credentials.find((c) => /bearer|api|openai/i.test(c.type) || /token/i.test(c.name));
				if (bearerCred?.value) headers.Authorization = `Bearer ${bearerCred.value}`;
			}
			const bodyStr = params.body ? resolveTemplate(params.body, inputData, vars) : undefined;
			const resJson = await performHttpCall({ url, method, headers, body: bodyStr });

			output = {
				...inputData,
				service: 'API Integration',
				connector: params.connector || 'Custom REST API',
				_httpStatus: resJson.status,
				apiResponse: resJson.data,
				...(resJson.data && typeof resJson.data === 'object' && !Array.isArray(resJson.data) ? resJson.data : {}),
			};
			break;
		}
		case 'database-automation': {
			const db = getDatabaseStore();
			const table = (params.table || 'records').trim();
			if (!Array.isArray(db[table])) db[table] = [];
			const op = (params.operation || 'INSERT').toUpperCase();

			if (op === 'SELECT') {
				output = {
					...inputData,
					service: 'Database Automation',
					operation: 'SELECT',
					table,
					rowCount: db[table].length,
					rows: db[table],
				};
			} else if (op === 'UPDATE') {
				const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
				const idx = params.recordId ? db[table].findIndex((r) => r.id === params.recordId) : db[table].length - 1;
				if (idx >= 0 && db[table][idx]) {
					db[table][idx] = { ...db[table][idx], ...payload, updatedAt: new Date().toISOString() };
					saveDatabaseStore(db);
					output = { ...inputData, service: 'Database Automation', operation: 'UPDATE', table, updatedRow: db[table][idx] };
				} else {
					output = { ...inputData, service: 'Database Automation', operation: 'UPDATE', table, updated: false, message: 'No matching row found' };
				}
			} else if (op === 'DELETE') {
				const before = db[table].length;
				db[table] = params.recordId ? db[table].filter((r) => r.id !== params.recordId) : [];
				saveDatabaseStore(db);
				output = { ...inputData, service: 'Database Automation', operation: 'DELETE', table, deletedCount: before - db[table].length };
			} else {
				const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
				const row = { id: `row_${Date.now()}`, ...payload, createdAt: new Date().toISOString() };
				db[table].push(row);
				saveDatabaseStore(db);
				output = { ...inputData, service: 'Database Automation', operation: 'INSERT', table, insertedRow: row, totalRows: db[table].length };
			}
			break;
		}

		// 7. EXISTING CORE / FLOW / OTHER NODES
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
			const secs = Math.min(Math.max(Number(params.seconds) || 1, 0.1), 10);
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
			const resJson = await performHttpCall({ url, method, headers, body: bodyStr });

			if (resJson.data && typeof resJson.data === 'object' && !Array.isArray(resJson.data)) {
				output = { ...resJson.data, _httpStatus: resJson.status };
			} else {
				output = { data: resJson.data, _httpStatus: resJson.status };
			}
			break;
		}
		case 'respond-webhook': {
			const respondWith = params.respondWith || 'JSON';
			const parsedCode = Number(resolveTemplate(String(params.statusCode || '200'), inputData, vars));
			const statusCode = Number.isFinite(parsedCode) && parsedCode >= 100 && parsedCode <= 599 ? parsedCode : 200;
			const contentType = params.contentType || (respondWith === 'HTML' ? 'text/html' : respondWith === 'Text' ? 'text/plain' : 'application/json');
			const responseHeaders = safeParseJson(resolveJsonTemplate(params.responseHeaders || '{}', inputData, vars), {});

			let responseBody;
			if (respondWith === 'All Incoming Data') {
				responseBody = { ...inputData };
			} else if (respondWith === 'Text' || respondWith === 'HTML') {
				responseBody = resolveTemplate(params.responseBody || '', inputData, vars);
			} else {
				const resolvedStr = resolveJsonTemplate(params.responseBody || '{}', inputData, vars);
				responseBody = safeParseJson(resolvedStr, { text: resolvedStr });
			}

			const passthrough = params.passthroughInput !== 'false';
			const httpResponse = {
				status: statusCode,
				headers: { 'Content-Type': contentType, ...responseHeaders },
				body: responseBody,
			};
			output = {
				...(passthrough ? inputData : {}),
				service: 'Webhook Response',
				respondWith,
				statusCode,
				contentType,
				responseHeaders,
				responseBody,
				httpResponse,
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
		case 'google-sheets': {
			const op = params.operation || 'Append Row';
			const spreadsheetId = resolveTemplate(params.spreadsheetId || '', inputData, vars).trim();
			const sheetName = resolveTemplate(params.sheetName || 'Leads_2026', inputData, vars).trim();
			const rowObj = safeParseJson(resolveTemplate(params.rowValuesJson || '{}', inputData, vars), {
				name: inputData.name || inputData.user || 'Sazib',
				email: inputData.email || 'user@example.com',
				status: 'Updated',
			});

			const oauthToken = googleAccount?.oauthToken || credentials.find((c) => /google/i.test(c.type) || /google/i.test(c.name))?.value || '';
			const appsScriptUrl = googleAccount?.appsScriptUrl || '';

			if ((oauthToken && spreadsheetId) || appsScriptUrl) {
				const hasWindowOrigin = typeof window !== 'undefined' && window.location?.origin?.startsWith('http');
				const rowValues = Object.values(rowObj).map((v) => (v === undefined || v === null ? '' : String(v)));
				if (hasWindowOrigin) {
					const gsRes = await fetch('/api/google-sheets', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ operation: op, spreadsheetId, sheetName, oauthToken, appsScriptUrl, rowValues }),
					});
					const gsJson = await gsRes.json();
					output = {
						...inputData,
						service: 'Google Sheets',
						connectedGoogleAccount: googleAccount?.email || 'OAuth Connected',
						liveSync: true,
						operation: op,
						sheetName,
						spreadsheetId,
						googleResponse: gsJson,
						executedAt: new Date().toISOString(),
					};
					break;
				}
			}

			// Persistent built-in Google Sheet store tagged with connected Google account
			const db = getDatabaseStore();
			db.google_sheets = db.google_sheets || {};
			if (!Array.isArray(db.google_sheets[sheetName])) db.google_sheets[sheetName] = [];

			if (op === 'Read Rows') {
				output = {
					...inputData,
					service: 'Google Sheets',
					connectedGoogleAccount: googleAccount?.email || 'Local Workspace (Sign in to sync live)',
					operation: op,
					sheetName,
					rowCount: db.google_sheets[sheetName].length,
					rows: db.google_sheets[sheetName],
					executedAt: new Date().toISOString(),
				};
			} else if (op === 'Update Row') {
				const idx = db.google_sheets[sheetName].length - 1;
				if (idx >= 0) {
					db.google_sheets[sheetName][idx] = { ...db.google_sheets[sheetName][idx], ...rowObj, updatedAt: new Date().toISOString() };
				} else {
					db.google_sheets[sheetName].push({ rowNumber: 1, ...rowObj, updatedAt: new Date().toISOString() });
				}
				saveDatabaseStore(db);
				output = {
					...inputData,
					service: 'Google Sheets',
					connectedGoogleAccount: googleAccount?.email || 'Local Workspace',
					operation: op,
					sheetName,
					updatedRow: db.google_sheets[sheetName][db.google_sheets[sheetName].length - 1],
					totalRows: db.google_sheets[sheetName].length,
					executedAt: new Date().toISOString(),
				};
			} else {
				const newRow = { rowNumber: db.google_sheets[sheetName].length + 1, ...rowObj, appendedAt: new Date().toISOString() };
				db.google_sheets[sheetName].push(newRow);
				saveDatabaseStore(db);
				output = {
					...inputData,
					service: 'Google Sheets',
					connectedGoogleAccount: googleAccount?.email || 'Local Workspace',
					operation: op,
					sheetName,
					appendedRow: newRow,
					totalRows: db.google_sheets[sheetName].length,
					executedAt: new Date().toISOString(),
				};
			}
			break;
		}
		case 'telegram-send':
		case 'slack-send':
		case 'discord-send':
		case 'notion-action':
		case 'postgres-sql':
		case 'github-action': {
			await new Promise((r) => setTimeout(r, 120));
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
		default: {
			const intDef = INTEGRATION_MAP.get(node.type);
			if (intDef) {
				output = await executeIntegrationNode(intDef, node, inputData, vars, credentials);
			} else {
				output = { ...inputData, executed: true };
			}
		}
	}

	return {
		output,
		branch,
		durationMs: Date.now() - startedAt,
	};
}

async function executeIntegrationNode(def, node, inputData, vars, credentials) {
	const params = node.params || {};
	const operation = params.operation || def.defaultParams?.operation || 'Execute';
	const target = resolveTemplate(params.target || def.defaultParams?.target || def.name, inputData, vars);
	const liveUrl = resolveTemplate(params.liveWebhookUrl || '', inputData, vars).trim();
	const profile = def.integrationProfile || 'workspace';

	// Optional live HTTP call if user supplied an API / Webhook URL
	if (liveUrl && /^https?:\/\//i.test(liveUrl)) {
		const rawBody = params.payloadJson || params.queryOrPayload || params.prompt || '';
		const body = resolveTemplate(rawBody, inputData, vars);
		const res = await performHttpCall({
			url: liveUrl,
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body,
		});
		return {
			...inputData,
			integration: def.name,
			nodeType: def.type,
			category: def.category,
			operation,
			target,
			liveHttpStatus: res.status,
			apiResponse: res.data,
			executedAt: new Date().toISOString(),
		};
	}

	const db = getDatabaseStore();

	switch (profile) {
		case 'ai': {
			const model = params.model || def.defaultParams?.model || 'default';
			const prompt = resolveTemplate(params.prompt || def.defaultParams?.prompt || '', inputData, vars);
			if (def.type === 'int-openai') {
				const openAiCred = credentials.find((c) => /openai/i.test(c.name) || /openai/i.test(c.type));
				if (openAiCred?.value) {
					const res = await performHttpCall({
						url: 'https://api.openai.com/v1/chat/completions',
						method: 'POST',
						headers: { Authorization: `Bearer ${openAiCred.value}`, 'Content-Type': 'application/json' },
						body: { model: model || 'gpt-4o-mini', messages: [{ role: 'user', content: prompt }] },
					});
					const reply = res?.data?.choices?.[0]?.message?.content;
					if (reply) {
						return { ...inputData, integration: def.name, category: def.category, operation, model, aiResponse: reply, executedAt: new Date().toISOString() };
					}
				}
			}
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				model,
				promptUsed: prompt,
				aiResponse: `[${def.name} • ${model}] Processed "${prompt.slice(0, 75)}" via ${operation}.`,
				tokensEstimated: Math.max(24, Math.ceil(prompt.length / 3) + 42),
				executedAt: new Date().toISOString(),
			};
		}

		case 'vector': {
			db.vectors = db.vectors || {};
			if (!Array.isArray(db.vectors[target])) db.vectors[target] = [];
			const payload = safeParseJson(resolveTemplate(params.queryOrPayload || '{}', inputData, vars), {});
			const vecEntry = {
				id: payload.id || `vec_${Date.now()}`,
				namespace: target,
				metadata: payload,
				dimensions: 1536,
				score: 0.94,
				indexedAt: new Date().toISOString(),
			};
			if (/query|search|scroll|retrieve/i.test(operation)) {
				return {
					...inputData,
					integration: def.name,
					nodeType: def.type,
					category: def.category,
					operation,
					index: target,
					matchesFound: db.vectors[target].length,
					matches: db.vectors[target].length ? db.vectors[target].slice(-5) : [vecEntry],
					executedAt: new Date().toISOString(),
				};
			}
			db.vectors[target].push(vecEntry);
			saveDatabaseStore(db);
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				index: target,
				upsertedVector: vecEntry,
				totalVectors: db.vectors[target].length,
				executedAt: new Date().toISOString(),
			};
		}

		case 'database': {
			const tableName = target || 'records';
			if (!Array.isArray(db[tableName])) db[tableName] = [];
			const rawQuery = resolveTemplate(params.queryOrPayload || '{}', inputData, vars);
			const parsed = safeParseJson(rawQuery, { query: rawQuery });
			if (/select|find|list|query|get|scan|search/i.test(operation)) {
				return {
					...inputData,
					integration: def.name,
					nodeType: def.type,
					category: def.category,
					operation,
					table: tableName,
					rowCount: db[tableName].length,
					rows: db[tableName],
					executedAt: new Date().toISOString(),
				};
			}
			const row = { id: `${def.type}_${Date.now()}`, source: def.name, ...parsed, savedAt: new Date().toISOString() };
			db[tableName].push(row);
			saveDatabaseStore(db);
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				table: tableName,
				savedRow: row,
				totalRows: db[tableName].length,
				executedAt: new Date().toISOString(),
			};
		}

		case 'storage': {
			db.storage_files = db.storage_files || [];
			const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
			const fileEntry = {
				id: `file_${Date.now()}`,
				provider: def.name,
				path: target,
				metadata: payload,
				shareUrl: `https://storage.automation-helper.local/${encodeURIComponent(target)}`,
				updatedAt: new Date().toISOString(),
			};
			if (/list|get|download/i.test(operation)) {
				const files = db.storage_files.filter((f) => f.provider === def.name);
				return { ...inputData, integration: def.name, nodeType: def.type, category: def.category, operation, path: target, fileCount: files.length, files, executedAt: new Date().toISOString() };
			}
			db.storage_files.push(fileEntry);
			saveDatabaseStore(db);
			return { ...inputData, integration: def.name, nodeType: def.type, category: def.category, operation, uploadedFile: fileEntry, executedAt: new Date().toISOString() };
		}

		case 'crm': {
			db.crm_contacts = db.crm_contacts || [];
			const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
			const contact = {
				id: `crm_${Date.now()}`,
				provider: def.name,
				name: payload.name || inputData.name || payload.user || 'Prospect Contact',
				email: payload.email || inputData.email || `contact@${def.type.replace('int-', '')}.io`,
				company: payload.company || 'Automation Client',
				enrichedScore: 91,
				updatedAt: new Date().toISOString(),
			};
			db.crm_contacts.push(contact);
			saveDatabaseStore(db);
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				target,
				contact,
				totalCrmContacts: db.crm_contacts.length,
				executedAt: new Date().toISOString(),
			};
		}

		case 'ecommerce': {
			db.orders = db.orders || [];
			const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
			const order = {
				id: `ord_${Date.now()}`,
				platform: def.name,
				operation,
				storeTarget: target,
				amount: payload.amount || 149,
				currency: 'USD',
				status: 'Processed',
				payload,
				processedAt: new Date().toISOString(),
			};
			db.orders.unshift(order);
			saveDatabaseStore(db);
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				order,
				totalOrders: db.orders.length,
				executedAt: new Date().toISOString(),
			};
		}

		case 'pm': {
			db.pm_tasks = db.pm_tasks || [];
			const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
			const task = {
				id: `task_${Date.now()}`,
				tool: def.name,
				boardOrProject: target,
				title: payload.title || inputData.topic || 'Automated Task',
				status: 'In Progress',
				createdAt: new Date().toISOString(),
			};
			db.pm_tasks.push(task);
			saveDatabaseStore(db);
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				task,
				totalTasks: db.pm_tasks.length,
				executedAt: new Date().toISOString(),
			};
		}

		case 'social': {
			const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				channel: target,
				delivered: true,
				postId: `${def.type}_${Date.now().toString().slice(-6)}`,
				payload,
				publishedAt: new Date().toISOString(),
			};
		}

		case 'devtools': {
			db.dev_events = db.dev_events || [];
			const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
			const ev = { id: `dev_${Date.now()}`, tool: def.name, repo: target, operation, status: 'Succeeded', payload, triggeredAt: new Date().toISOString() };
			db.dev_events.push(ev);
			saveDatabaseStore(db);
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				event: ev,
				executedAt: new Date().toISOString(),
			};
		}

		default: {
			const payload = safeParseJson(resolveTemplate(params.payloadJson || '{}', inputData, vars), {});
			return {
				...inputData,
				integration: def.name,
				nodeType: def.type,
				category: def.category,
				operation,
				target,
				delivered: true,
				payload,
				executedAt: new Date().toISOString(),
			};
		}
	}
}

export async function runWorkflow(workflow, callbacks = {}, context = {}) {
	const { onNodeStart, onNodeComplete, onNodeError, onWireActive } = callbacks;
	const nodesMap = new Map(workflow.nodes.map((n) => [n.id, n]));
	const incomingCount = new Map(workflow.nodes.map((n) => [n.id, 0]));
	for (const conn of workflow.connections) {
		incomingCount.set(conn.to, (incomingCount.get(conn.to) || 0) + 1);
	}

	const roots = workflow.nodes.filter((n) => (incomingCount.get(n.id) || 0) === 0);
	const queue = roots.map((n) => ({ nodeId: n.id, input: context.initialInput || {} }));
	const results = {};
	const logs = [];
	const visited = new Set();
	let webhookResponse = null;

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
			logs.push({ nodeId, nodeType: node.type, nodeName: node.name, status: res.skipped ? 'skipped' : 'success', durationMs: res.durationMs, output: res.output });
			onNodeComplete?.(node, res);

			if (node.type === 'respond-webhook' && res.output?.httpResponse) {
				webhookResponse = res.output.httpResponse;
			}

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
			logs.push({ nodeId, nodeType: node.type, nodeName: node.name, status: 'error', durationMs: 0, output: { error: message } });
			onNodeError?.(node, message);
		}
	}

	if (!webhookResponse) {
		const webhookTriggerNode = workflow.nodes.find((n) => n.type === 'webhook-trigger');
		const triggerLog = webhookTriggerNode ? logs.find((l) => l.nodeId === webhookTriggerNode.id && l.status === 'success') : null;
		if (triggerLog) {
			const mode = webhookTriggerNode.params?.responseMode || 'Using Respond to Webhook Node';
			if (mode === 'Last Node Output' && logs.length > 0) {
				const lastSuccess = [...logs].reverse().find((l) => l.status === 'success');
				webhookResponse = {
					status: 200,
					headers: { 'Content-Type': 'application/json' },
					body: lastSuccess ? lastSuccess.output : triggerLog.output,
				};
			} else {
				webhookResponse = {
					status: 200,
					headers: { 'Content-Type': 'application/json' },
					body: {
						ok: true,
						message: 'Workflow was started via Webhook',
						requestId: triggerLog.output?.requestId,
						webhookPath: triggerLog.output?._webhookPath,
					},
				};
			}
		}
	}

	return { results, logs, webhookResponse };
}

export function normalizeImportedWorkflow(raw) {
	if (Array.isArray(raw.nodes) && Array.isArray(raw.connections)) {
		return {
			name: raw.name || 'Imported Workflow',
			nodes: raw.nodes,
			connections: raw.connections,
			notes: Array.isArray(raw.notes) ? raw.notes : [],
		};
	}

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
			else if (t.includes('whatsapp')) mappedType = 'whatsapp-send';
			else if (t.includes('gmail') || t.includes('email')) mappedType = 'email-send';
			else if (t.includes('googlesheets')) mappedType = 'google-sheets';
			else if (t.includes('agent') || t.includes('openai') || t.includes('langchain')) mappedType = 'ai-agent';
			else if (t.includes('postgres')) mappedType = 'database-automation';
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
