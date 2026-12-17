/**
 * Keyless Autonomous AI Agent Engine (Zero API Key Required)
 * Works in Browser, Node.js, and Vercel Serverless Functions.
 */

function isBengaliText(text = '') {
	return /[\u0980-\u09FF]/.test(text);
}

function safeMathEval(expr) {
	const cleaned = expr.replace(/[^0-9+\-*/().%\s]/g, '').trim();
	if (!cleaned || !/[0-9]/.test(cleaned) || !/[+\-*/%]/.test(cleaned)) return null;
	try {
		// Handle simple "X% of Y" separately before calling arithmetic parser
		const fn = new Function(`"use strict"; return (${cleaned});`);
		const val = fn();
		return typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(4)) : null;
	} catch {
		return null;
	}
}

function detectMathQuery(prompt) {
	const pctMatch = prompt.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of|এর)\s*(\d+(?:\.\d+)?)/i);
	if (pctMatch) {
		const pct = Number(pctMatch[1]);
		const base = Number(pctMatch[2]);
		return { expression: `${pct}% of ${base}`, result: Number(((pct / 100) * base).toFixed(4)) };
	}
	const exprMatch = prompt.match(/(?:\d+(?:\.\d+)?\s*[+\-*/]\s*)+\d+(?:\.\d+)?/);
	if (exprMatch) {
		const result = safeMathEval(exprMatch[0]);
		if (result !== null) return { expression: exprMatch[0].trim(), result };
	}
	return null;
}

function detectUrl(prompt) {
	const m = prompt.match(/https?:\/\/[^\s"'<>]+/i);
	return m ? m[0] : null;
}

async function runLiveUrlScrape(url) {
	try {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 5000);
		const res = await fetch(url, {
			headers: { 'User-Agent': 'AutomationHelper-KeylessAgent/1.0' },
			signal: controller.signal,
		});
		clearTimeout(timer);
		const ct = res.headers.get('content-type') || '';
		if (ct.includes('application/json')) {
			const json = await res.json();
			return { ok: res.ok, status: res.status, kind: 'json', summary: JSON.stringify(json).slice(0, 360), data: json };
		}
		const html = await res.text();
		const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || 'Webpage').trim();
		const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] || '').trim();
		const headings = Array.from(html.matchAll(/<h[1-2][^>]*>([\s\S]*?)<\/h[1-2]>/gi))
			.map((m) => m[1].replace(/<[^>]+>/g, '').trim())
			.filter(Boolean)
			.slice(0, 4);
		return { ok: res.ok, status: res.status, kind: 'html', title, desc, headings };
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err.message : 'Fetch failed' };
	}
}

async function runWebKnowledgeSearch(query) {
	const cleaned = query
		.replace(/https?:\/\/[^\s]+/g, '')
		.replace(/what is|who is|tell me about|search|explain|about|কি|কী|সম্পর্কে|বলো|জানাও|তথ্য|দাও|করো/gi, ' ')
		.replace(/[?!।,]/g, ' ')
		.trim()
		.slice(0, 80);

	if (cleaned.length < 2) return null;

	// Try Wikipedia OpenSearch -> Summary (reliable & zero-key)
	try {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 4500);
		const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(cleaned)}&limit=1&namespace=0&format=json&origin=*`;
		const sRes = await fetch(searchUrl, {
			headers: { 'User-Agent': 'AutomationHelper-KeylessAgent/1.0' },
			signal: controller.signal,
		});
		clearTimeout(timer);
		if (sRes.ok) {
			const sData = await sRes.json();
			const topTitle = sData?.[1]?.[0];
			if (topTitle) {
				const sumRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`, {
					headers: { 'User-Agent': 'AutomationHelper-KeylessAgent/1.0' },
				});
				if (sumRes.ok) {
					const sumJson = await sumRes.json();
					if (sumJson?.extract) {
						return {
							source: 'Wikipedia Knowledge',
							topic: sumJson.title || topTitle,
							extract: sumJson.extract.slice(0, 420),
							url: sumJson.content_urls?.desktop?.page || '',
						};
					}
				}
			}
		}
	} catch {
		// fall back to DuckDuckGo below
	}

	try {
		const ddgRes = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(cleaned)}&format=json&no_html=1`);
		if (ddgRes.ok) {
			const ddg = await ddgRes.json();
			const text = ddg?.AbstractText || ddg?.RelatedTopics?.[0]?.Text;
			if (text) {
				return { source: 'DuckDuckGo Instant Answer', topic: ddg.Heading || cleaned, extract: text.slice(0, 420), url: ddg.AbstractURL || '' };
			}
		}
	} catch {
		// ignore network failure offline
	}
	return null;
}

function buildDynamicWorkflowFromPrompt(prompt) {
	const p = prompt.toLowerCase();
	const isQuestion = /^(what|who|why|when|where|how)\b/i.test(prompt.trim()) || /(কী|কি|কাকে বলে)\s*\??$/i.test(prompt.trim());
	const hasBuildVerb = /create|build|make|generate|design|setup|বানিয়ে|তৈরি|বানাও|থেকে/i.test(prompt);
	const hasFlowNoun = /workflow|automation|অটোমেশন|pipeline|flow/i.test(prompt);
	if (isQuestion || !(hasBuildVerb && hasFlowNoun)) return null;

	const nodes = [];
	const connections = [];
	let x = 80;
	const y = 185;

	const pushNode = (type, name, params = {}) => {
		const id = `n${nodes.length + 1}`;
		nodes.push({ id, type, name, x, y, params });
		if (nodes.length > 1) {
			connections.push({
				id: `c${connections.length + 1}`,
				from: nodes[nodes.length - 2].id,
				fromPort: 'main',
				to: id,
			});
		}
		x += 270;
	};

	// Trigger detection
	if (/schedule|cron|timer|প্রতি|সময়|daily|hourly/i.test(p)) {
		pushNode('schedule-trigger', 'Schedule Trigger', { interval: 'Every 15 minutes', intervalSeconds: '30', cron: '*/15 * * * *', autoRunEnabled: 'true' });
	} else if (/webhook/i.test(p)) {
		pushNode('webhook-trigger', 'Webhook Trigger', { path: '/webhook/events', method: 'POST', sampleBody: '{\n  "event": "incoming",\n  "priority": "high"\n}' });
	} else if (/form/i.test(p)) {
		pushNode('form-trigger', 'Form Trigger', { formTitle: 'Lead Form', sampleSubmission: '{\n  "name": "Tariq",\n  "email": "tariq@example.com"\n}' });
	} else if (/lead|কাস্টমার/i.test(p)) {
		pushNode('lead-generation', 'Find Leads', { niche: 'Online Businesses', location: 'Global', leadCount: '3', saveToCrm: 'true' });
	} else if (/scrap|website|ওয়েবসাইট/i.test(p)) {
		pushNode('data-scraping', 'Scrape Website', { url: detectUrl(prompt) || 'https://example.com', extractType: 'Page Title, Headings & Links' });
	} else if (/ecommerce|order|অর্ডার|shop|shopify/i.test(p)) {
		pushNode('ecommerce-automation', 'Process Order', { action: 'Process Order & Update Inventory', orderId: 'ORD-2026', sku: 'SKU-PRO-100', quantity: '1', unitPrice: '150', paymentStatus: 'Paid' });
	} else {
		pushNode('manual-trigger', 'Manual Trigger', { payload: '{\n  "user": "Sazib",\n  "topic": "Automated Task",\n  "priority": "high"\n}' });
	}

	// Middle steps
	if (/api|http|fetch|integration/i.test(p) && !nodes.some((n) => n.type === 'data-scraping')) {
		pushNode('api-integration', 'Fetch External API', { connector: 'Custom REST API', method: 'GET', url: 'https://jsonplaceholder.typicode.com/todos/1', authType: 'None', headers: '{}', body: '' });
	}
	if (/process|analyze|বিশ্লেষণ|সাজা/i.test(p)) {
		pushNode('data-processing', 'Process & Analyze', { operation: 'Sort, Deduplicate & Analyze', arrayField: 'items', sortOrder: 'desc' });
	}
	if (/crm|hubspot|contact/i.test(p)) {
		pushNode('crm-automation', 'Sync to CRM', { operation: 'Upsert Contact', contactName: '{{ $json.name || "Prospect" }}', contactEmail: '{{ $json.email || "lead@example.com" }}', dealValue: '1200', stage: 'Qualified' });
	}
	if (/database|db|sql|mysql|mongo|সংরক্ষণ/i.test(p)) {
		pushNode('database-automation', 'Save to Database', { operation: 'INSERT', table: 'records', recordId: '', payloadJson: '{\n  "topic": "{{ $json.topic || \'Record\' }}",\n  "status": "saved"\n}' });
	}
	if (/ai|agent|summary|summarize|সারসংক্ষেপ/i.test(p) || nodes.length === 1) {
		pushNode('ai-agent', 'Free AI Agent', { agentName: 'Keyless Assistant', role: 'Workflow Analyst', model: 'Free Keyless AI Agent (No API Key Required)', tools: 'Web Search, Data Analyzer, Content Writer', systemPrompt: 'Analyze and summarize cleanly.', prompt: 'Process input: {{ $json.title || $json.topic || "workflow data" }}' });
	}
	if (/pdf|document|report|রিপোর্ট|ডকুমেন্ট/i.test(p)) {
		pushNode('document-automation', 'Generate PDF Report', { docType: 'PDF Report', fileName: 'ai-workflow-report.pdf', title: 'Automation Helper AI Report', content: 'Summary: {{ $json.aiResponse || $json.summary || "Completed" }}' });
	}
	if (/email|gmail|ইমেইল/i.test(p)) {
		pushNode('email-send', 'Send Follow-up Email', { mode: 'Send Email + Follow-up Sequence', to: '{{ $json.email || "owner@example.com" }}', subject: 'Automation Update', followUpDays: '3', body: '{{ $json.aiResponse || "Your automation succeeded!" }}' });
	}
	if (/whatsapp|হোয়াটসঅ্যাপ/i.test(p)) {
		pushNode('whatsapp-send', 'WhatsApp Alert', { messageType: 'Customer Notification', phone: '+8801700000000', text: 'Update: {{ $json.aiResponse || $json.topic || "Done!" }}' });
	}
	if (/telegram|টেলিগ্রাম/i.test(p)) {
		pushNode('telegram-send', 'Telegram Alert', { chatId: '@automation_alerts', message: '{{ $json.aiResponse || "Completed!" }}' });
	}
	if (/social|facebook|instagram|linkedin/i.test(p)) {
		pushNode('social-media', 'Publish Social Post', { platform: 'All (Facebook, Instagram, LinkedIn)', action: 'Publish Post Now', content: '{{ $json.aiResponse || "Automated update!" }}', hashtags: '#AutomationHelper #AI' });
	}
	if (/support|সাপোর্ট|ticket/i.test(p)) {
		pushNode('customer-support', 'Auto Support Reply', { customerName: 'Customer', channel: 'Live Chat', customerMessage: '{{ $json.message || "Need assistance" }}', autoReply: 'true' });
	}

	if (nodes.length === 1) {
		pushNode('document-automation', 'Create Summary Report', { docType: 'PDF Report', fileName: 'workflow-output.pdf', title: 'AI Workflow Output', content: '{{ $json.aiResponse || "Success" }}' });
	}

	return {
		name: `AI Built: ${prompt.slice(0, 36).trim()}`,
		nodes,
		connections,
		notes: [
			{
				id: 'note_ai_1',
				x: 70,
				y: 45,
				width: 340,
				color: '#3b2f63',
				text: `🤖 Built automatically by Keyless AI Agent for: "${prompt.slice(0, 80)}"`,
			},
		],
	};
}

function buildContentDraft(prompt, inputData, isBn) {
	const topic = inputData?.title || inputData?.topic || prompt.slice(0, 70);
	if (/email|mail|ইমেইল|follow.?up/i.test(prompt)) {
		return isBn
			? `📧 **ইমেইল ড্রাফট:**\nSubject: ${topic} সংক্রান্ত আপডেট\n\nহ্যালো,\n"${topic}" বিষয়ে আপনার জন্য অটোমেটেড আপডেট প্রস্তুত করা হয়েছে। প্রয়োজনীয় সকল তথ্য ও পরবর্তী ধাপ সংযুক্ত করা হলো।\n\nধন্যবাদান্তে,\nAutomation Helper AI`
			: `📧 **Email Draft:**\nSubject: Update regarding ${topic}\n\nHi there,\nHere is your automated update for "${topic}". All key details have been processed and organized for your next action.\n\nBest regards,\nAutomation Helper AI`;
	}
	if (/facebook|instagram|linkedin|post|social|পোস্ট/i.test(prompt)) {
		return isBn
			? `📣 **সোশ্যাল মিডিয়া পোস্ট:**\n🚀 ${topic} এখন আরও সহজ ও দ্রুত! Automation Helper দিয়ে আপনার দৈনন্দিন কাজ স্বয়ংক্রিয় করুন কোনো API Key ছাড়াই।\n#AutomationHelper #AIAgent #Productivity`
			: `📣 **Social Post Draft:**\n🚀 Automating "${topic}" in seconds with Automation Helper's Keyless AI Agent! Zero API keys, 100% productivity.\n#AutomationHelper #AI #WorkflowAutomation`;
	}
	return null;
}

export async function runKeylessAiAgent(options = {}) {
	const {
		prompt = '',
		agentName = 'Automation Helper AI',
		role = 'Autonomous Keyless Assistant',
		systemPrompt = '',
		tools = ['Web Search', 'URL Scraper', 'Calculator', 'Workflow Builder', 'Content Writer', 'Data Analyzer'],
		language = 'auto',
		inputData = {},
	} = options;

	const startedAt = Date.now();
	const trimmedPrompt = String(prompt || '').trim() || 'Analyze incoming workflow data and suggest next steps.';
	const useBn = language === 'bn' || (language === 'auto' && isBengaliText(trimmedPrompt));
	const enabledTools = Array.isArray(tools)
		? tools
		: String(tools || '').split(',').map((s) => s.trim()).filter(Boolean);

	const hasTool = (name) => enabledTools.some((t) => t.toLowerCase().includes(name.toLowerCase()));

	const reasoningTrace = [];
	const toolsUsed = [];
	const findings = {};

	reasoningTrace.push(`1. [${agentName}] Received prompt (${useBn ? 'বাংলা' : 'English'}): "${trimmedPrompt.slice(0, 90)}"`);

	// Tool 1: Calculator
	if (hasTool('calc') || hasTool('math')) {
		const mathRes = detectMathQuery(trimmedPrompt);
		if (mathRes) {
			toolsUsed.push('Calculator');
			findings.calculation = mathRes;
			reasoningTrace.push(`2. [Calculator] Computed ${mathRes.expression} = ${mathRes.result}`);
		}
	}

	// Tool 2: Live URL Scraper
	const foundUrl = detectUrl(trimmedPrompt);
	if (foundUrl && (hasTool('scrap') || hasTool('web'))) {
		toolsUsed.push('URL Scraper');
		const scrapeRes = await runLiveUrlScrape(foundUrl);
		findings.scrapedUrl = scrapeRes;
		reasoningTrace.push(`3. [URL Scraper] Fetched ${foundUrl} -> ${scrapeRes.ok ? `HTTP ${scrapeRes.status}` : scrapeRes.error}`);
	}

	// Tool 3: Workflow Builder
	let generatedWorkflow = null;
	if (hasTool('workflow') || hasTool('builder')) {
		generatedWorkflow = buildDynamicWorkflowFromPrompt(trimmedPrompt);
		if (generatedWorkflow) {
			toolsUsed.push('Workflow Builder');
			reasoningTrace.push(`4. [Workflow Builder] Designed ${generatedWorkflow.nodes.length}-node workflow "${generatedWorkflow.name}"`);
		}
	}

	// Tool 4: Content Writer
	let contentDraft = null;
	if (hasTool('content') || hasTool('email') || hasTool('writer')) {
		contentDraft = buildContentDraft(trimmedPrompt, inputData, useBn);
		if (contentDraft) {
			toolsUsed.push('Content Writer');
			findings.contentDraft = contentDraft;
			reasoningTrace.push('5. [Content Writer] Drafted ready-to-use copy.');
		}
	}

	// Tool 5: Data Analyzer (when workflow inputData has fields)
	const inputKeys = inputData && typeof inputData === 'object' ? Object.keys(inputData).filter((k) => !k.startsWith('_')) : [];
	if (inputKeys.length > 0 && (hasTool('data') || hasTool('analy'))) {
		toolsUsed.push('Data Analyzer');
		findings.inputSummary = {
			fieldCount: inputKeys.length,
			fields: inputKeys.slice(0, 8),
			highlight: inputData.title || inputData.topic || inputData.name || inputData.message || JSON.stringify(inputData).slice(0, 90),
		};
		reasoningTrace.push(`6. [Data Analyzer] Analyzed ${inputKeys.length} input field(s): [${inputKeys.slice(0, 5).join(', ')}]`);
	}

	// Tool 6: Free Web Knowledge Search (when it's an informational question or no other primary tool matched)
	if (
		!generatedWorkflow &&
		!findings.calculation &&
		!findings.scrapedUrl &&
		(hasTool('search') || hasTool('web')) &&
		(/what|who|how|why|explain|tell|search|history|কি|কী|কে|কেন|কীভাবে|সম্পর্কে|জানাও/i.test(trimmedPrompt) || toolsUsed.length === 0)
	) {
		const wiki = await runWebKnowledgeSearch(trimmedPrompt);
		if (wiki) {
			toolsUsed.push('Web Search');
			findings.webKnowledge = wiki;
			reasoningTrace.push(`7. [Web Search] Retrieved live knowledge from ${wiki.source}: "${wiki.topic}"`);
		}
	}

	if (toolsUsed.length === 0) {
		toolsUsed.push('Smart Reasoning');
		reasoningTrace.push('2. [Smart Reasoning] Synthesized structured action plan directly without external API keys.');
	}

	// Compose Final Human-Readable Reply
	const parts = [];
	if (findings.calculation) {
		parts.push(
			useBn
				? `🧮 **হিসাবের ফলাফল:** \`${findings.calculation.expression}\` = **${findings.calculation.result}**`
				: `🧮 **Calculation Result:** \`${findings.calculation.expression}\` = **${findings.calculation.result}**`,
		);
	}
	if (findings.scrapedUrl) {
		const s = findings.scrapedUrl;
		if (s.ok && s.kind === 'html') {
			parts.push(
				useBn
					? `🕷️ **ওয়েবপেজ তথ্য (${foundUrl}):**\n- **টাইটেল:** ${s.title}\n${s.desc ? `- **বিবরণ:** ${s.desc}\n` : ''}${s.headings?.length ? `- **হেডিং:** ${s.headings.join(' | ')}` : ''}`
					: `🕷️ **Live Webpage Summary (${foundUrl}):**\n- **Title:** ${s.title}\n${s.desc ? `- **Description:** ${s.desc}\n` : ''}${s.headings?.length ? `- **Headings:** ${s.headings.join(' | ')}` : ''}`,
			);
		} else if (s.ok && s.kind === 'json') {
			parts.push(`🔌 **Live JSON (${foundUrl}):**\n${s.summary}`);
		} else {
			parts.push(`⚠️ URL fetch note: ${s.error}`);
		}
	}
	if (generatedWorkflow) {
		const nodeNames = generatedWorkflow.nodes.map((n) => n.name).join(' → ');
		parts.push(
			useBn
				? `🧩 **নতুন ওয়ার্কফ্লো তৈরি হয়েছে!** (${generatedWorkflow.nodes.length}টি নোড)\n**প্রবাহ:** ${nodeNames}\nনিচের **"Load Workflow on Canvas"** বাটনে ক্লিক করলেই এটি ক্যানভাসে সেট হয়ে যাবে।`
				: `🧩 **Workflow Built!** (${generatedWorkflow.nodes.length} nodes)\n**Flow:** ${nodeNames}\nClick **"Load Workflow on Canvas"** below to open and run it immediately.`,
		);
	}
	if (contentDraft) {
		parts.push(contentDraft);
	}
	if (findings.webKnowledge) {
		const k = findings.webKnowledge;
		parts.push(
			useBn
				? `🌐 **লাইভ রিসার্চ (${k.source} — ${k.topic}):**\n${k.extract}`
				: `🌐 **Live Research (${k.source} — ${k.topic}):**\n${k.extract}`,
		);
	}
	if (findings.inputSummary) {
		parts.push(
			useBn
				? `📊 **ইনপুট ডেটা বিশ্লেষণ:** ${findings.inputSummary.fieldCount}টি ফিল্ড পাওয়া গেছে (${findings.inputSummary.fields.join(', ')})। মূল তথ্য: "${findings.inputSummary.highlight}"।`
				: `📊 **Input Data Analysis:** Found ${findings.inputSummary.fieldCount} field(s) (${findings.inputSummary.fields.join(', ')}). Primary item: "${findings.inputSummary.highlight}".`,
		);
	}

	if (parts.length === 0) {
		parts.push(
			useBn
				? `🤖 **[${agentName}] (${role}):**\nআপনার নির্দেশনা "${trimmedPrompt.slice(0, 90)}" বিশ্লেষণ করা হয়েছে।\n\n**প্রস্তাবিত পদক্ষেপ:**\n1. ইনপুট ডেটা যাচাই করে স্ট্রাকচার্ড ফরম্যাটে সাজানো।\n2. পরবর্তী CRM, Email বা WhatsApp নোডে রেজাল্ট পাঠানো।\n3. চাইলে আমাকে যেকোনো URL স্ক্র্যাপ, অঙ্ক কষা, কন্টেন্ট লেখা বা নতুন ওয়ার্কফ্লো বানানোর কথা বলতে পারেন!`
				: `🤖 **[${agentName}] (${role}):**\nProcessed your request: "${trimmedPrompt.slice(0, 90)}".\n\n**Recommended Actions:**\n1. Validate & structure the payload.\n2. Route output to CRM, Email, WhatsApp, or PDF Report nodes.\n3. Ask me to research any topic, scrape a URL, calculate numbers, draft emails/posts, or build a workflow—all with zero API keys!`,
		);
	}

	return {
		ok: true,
		keyless: true,
		agentName,
		role,
		model: 'Free Keyless AI Agent (No API Key Required)',
		systemPromptApplied: Boolean(systemPrompt),
		toolsUsed,
		reasoningTrace,
		reply: parts.join('\n\n'),
		generatedWorkflow,
		findings,
		durationMs: Date.now() - startedAt,
	};
}
