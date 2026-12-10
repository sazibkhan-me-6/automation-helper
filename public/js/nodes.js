export const NODE_CATALOG = [
	// TRIGGERS
	{
		type: 'manual-trigger',
		name: 'Manual Trigger',
		category: 'Triggers',
		icon: '⚡',
		color: 'linear-gradient(135deg,#7c3aed,#4f46e5)',
		subtitle: 'Start workflow on click',
		isTrigger: true,
		defaultParams: {
			payload: '{\n  "user": "Sazib",\n  "topic": "Workflow Automation",\n  "priority": "high"\n}',
		},
		fields: [
			{ key: 'payload', label: 'Initial JSON Payload', type: 'code' },
		],
	},
	{
		type: 'webhook-trigger',
		name: 'Webhook Trigger',
		category: 'Triggers',
		icon: '🔗',
		color: 'linear-gradient(135deg,#0ea5e9,#06b6d4)',
		subtitle: 'Receive HTTP webhook events',
		isTrigger: true,
		defaultParams: {
			path: '/webhook/incoming-lead',
			method: 'POST',
			sampleBody: '{\n  "event": "new_order",\n  "amount": 125,\n  "customer": "Acme Studio"\n}',
		},
		fields: [
			{ key: 'path', label: 'Webhook Path', type: 'text' },
			{ key: 'method', label: 'HTTP Method', type: 'select', options: ['POST', 'GET', 'PUT'] },
			{ key: 'sampleBody', label: 'Test Event Body (JSON)', type: 'code' },
		],
	},
	{
		type: 'schedule-trigger',
		name: 'Schedule Trigger',
		category: 'Triggers',
		icon: '⏱️',
		color: 'linear-gradient(135deg,#8b5cf6,#ec4899)',
		subtitle: 'Run on a recurring interval',
		isTrigger: true,
		defaultParams: {
			interval: 'Every 15 minutes',
			cron: '*/15 * * * *',
		},
		fields: [
			{
				key: 'interval',
				label: 'Schedule Interval',
				type: 'select',
				options: ['Every 5 minutes', 'Every 15 minutes', 'Every hour', 'Every day at 9:00 AM'],
			},
			{ key: 'cron', label: 'Cron Expression', type: 'text' },
		],
	},

	// CORE / FLOW
	{
		type: 'if-condition',
		name: 'IF Condition',
		category: 'Flow Control',
		icon: '🔀',
		color: 'linear-gradient(135deg,#f59e0b,#ea580c)',
		subtitle: 'Route items by condition',
		outputs: ['true', 'false'],
		defaultParams: {
			field: 'priority',
			operator: 'equals',
			value: 'high',
		},
		fields: [
			{ key: 'field', label: 'Field Name (from input JSON)', type: 'text' },
			{
				key: 'operator',
				label: 'Operator',
				type: 'select',
				options: ['equals', 'not_equals', 'contains', 'greater_than', 'less_than', 'exists'],
			},
			{ key: 'value', label: 'Compare Value', type: 'text' },
		],
	},
	{
		type: 'set-fields',
		name: 'Edit Fields (Set)',
		category: 'Flow Control',
		icon: '✏️',
		color: 'linear-gradient(135deg,#6366f1,#3b82f6)',
		subtitle: 'Add or modify JSON fields',
		defaultParams: {
			fieldsJson: '{\n  "processedBy": "Automation Helper",\n  "status": "enriched",\n  "greeting": "Hello {{ $json.user }}"\n}',
		},
		fields: [
			{ key: 'fieldsJson', label: 'Fields to Set (JSON, supports {{ $json.key }})', type: 'code' },
		],
	},
	{
		type: 'wait-delay',
		name: 'Wait / Delay',
		category: 'Flow Control',
		icon: '⏳',
		color: 'linear-gradient(135deg,#64748b,#475569)',
		subtitle: 'Pause execution briefly',
		defaultParams: {
			seconds: '1',
		},
		fields: [
			{ key: 'seconds', label: 'Delay (seconds, max 10)', type: 'text' },
		],
	},

	// ACTIONS & INTEGRATIONS
	{
		type: 'http-request',
		name: 'HTTP Request',
		category: 'Actions & APIs',
		icon: '🌐',
		color: 'linear-gradient(135deg,#06b6d4,#0284c7)',
		subtitle: 'Call any REST API endpoint',
		defaultParams: {
			method: 'GET',
			url: 'https://jsonplaceholder.typicode.com/todos/1',
			headers: '{\n  "Accept": "application/json"\n}',
			body: '',
		},
		fields: [
			{ key: 'method', label: 'HTTP Method', type: 'select', options: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
			{ key: 'url', label: 'URL (supports {{ $json.field }})', type: 'text' },
			{ key: 'headers', label: 'Headers (JSON)', type: 'code' },
			{ key: 'body', label: 'Request Body (JSON)', type: 'code' },
		],
	},
	{
		type: 'code-js',
		name: 'Code (JavaScript)',
		category: 'Actions & APIs',
		icon: '💻',
		color: 'linear-gradient(135deg,#10b981,#059669)',
		subtitle: 'Run custom JS on input data',
		defaultParams: {
			code: '// Access previous node output via `input`\nreturn {\n  ...input,\n  transformedAt: new Date().toISOString(),\n  engine: "Automation Helper JS Runner"\n};',
		},
		fields: [
			{ key: 'code', label: 'JavaScript Code (return an object)', type: 'code' },
		],
	},
	{
		type: 'telegram-send',
		name: 'Telegram Message',
		category: 'Actions & APIs',
		icon: '✈️',
		color: 'linear-gradient(135deg,#229ed9,#0284c7)',
		subtitle: 'Send alert to Telegram chat',
		defaultParams: {
			chatId: '@my_automation_channel',
			message: 'Automation Alert: {{ $json.title || $json.topic || "Task completed!" }}',
		},
		fields: [
			{ key: 'chatId', label: 'Chat ID / Channel', type: 'text' },
			{ key: 'message', label: 'Message Template', type: 'textarea' },
		],
	},
	{
		type: 'slack-send',
		name: 'Slack Notification',
		category: 'Actions & APIs',
		icon: '💬',
		color: 'linear-gradient(135deg,#e11d48,#9333ea)',
		subtitle: 'Post message to Slack channel',
		defaultParams: {
			channel: '#automations',
			message: 'Workflow succeeded with status: {{ $json.status || "OK" }}',
		},
		fields: [
			{ key: 'channel', label: 'Slack Channel', type: 'text' },
			{ key: 'message', label: 'Message Text', type: 'textarea' },
		],
	},
	{
		type: 'email-send',
		name: 'Send Email',
		category: 'Actions & APIs',
		icon: '📧',
		color: 'linear-gradient(135deg,#f97316,#ea580c)',
		subtitle: 'Send automated email report',
		defaultParams: {
			to: 'owner@example.com',
			subject: 'Automation Helper Report',
			body: 'Summary: {{ $json.summary || "Your automation completed successfully." }}',
		},
		fields: [
			{ key: 'to', label: 'Recipient Email', type: 'text' },
			{ key: 'subject', label: 'Subject', type: 'text' },
			{ key: 'body', label: 'Email Body', type: 'textarea' },
		],
	},

	// AI & AGENTS
	{
		type: 'ai-agent',
		name: 'AI Agent / LLM',
		category: 'AI & Agents',
		icon: '🤖',
		color: 'linear-gradient(135deg,#7c3aed,#06b6d4)',
		subtitle: 'Generate smart AI responses',
		defaultParams: {
			model: 'Smart Built-in Simulator (No Key Needed)',
			prompt: 'Summarize the incoming data and suggest next action for: {{ $json.title || $json.topic || "workflow item" }}',
		},
		fields: [
			{
				key: 'model',
				label: 'AI Model',
				type: 'select',
				options: ['Smart Built-in Simulator (No Key Needed)', 'GPT-4o (via Saved Credential)', 'Gemini 2.5 Flash (via Saved Credential)'],
			},
			{ key: 'prompt', label: 'System / User Prompt', type: 'textarea' },
		],
	},
	{
		type: 'ai-summarizer',
		name: 'Text Summarizer',
		category: 'AI & Agents',
		icon: '✨',
		color: 'linear-gradient(135deg,#a855f7,#6366f1)',
		subtitle: 'Extract key bullet points',
		defaultParams: {
			style: 'Concise Bullets',
			sourceField: 'title',
		},
		fields: [
			{ key: 'style', label: 'Summary Style', type: 'select', options: ['Concise Bullets', 'One Sentence', 'Executive Brief'] },
			{ key: 'sourceField', label: 'Input Field to Summarize', type: 'text' },
		],
	},
];

export function getNodeDef(type) {
	return NODE_CATALOG.find((n) => n.type === type) || NODE_CATALOG[0];
}

export const TEMPLATES = [
	{
		id: 'tpl-api-ai-telegram',
		name: 'Live API → AI Summary → Telegram Alert',
		description: 'Fetches real JSON data from an API, transforms it with JavaScript, generates an AI summary, and sends a Telegram notification.',
		category: 'AI & API',
		nodes: [
			{ id: 'n1', type: 'manual-trigger', name: 'Manual Trigger', x: 80, y: 180, params: { payload: '{\n  "user": "Sazib",\n  "topic": "Daily Tech Briefing",\n  "priority": "high"\n}' } },
			{ id: 'n2', type: 'http-request', name: 'Fetch Live Todo API', x: 350, y: 180, params: { method: 'GET', url: 'https://jsonplaceholder.typicode.com/todos/1', headers: '{}', body: '' } },
			{ id: 'n3', type: 'ai-agent', name: 'AI Insight Agent', x: 630, y: 180, params: { model: 'Smart Built-in Simulator (No Key Needed)', prompt: 'Analyze task: {{ $json.title }}' } },
			{ id: 'n4', type: 'telegram-send', name: 'Notify Telegram', x: 910, y: 180, params: { chatId: '@sazib_automations', message: 'AI Report Ready: {{ $json.aiResponse }}' } },
		],
		connections: [
			{ id: 'c1', from: 'n1', fromPort: 'main', to: 'n2' },
			{ id: 'c2', from: 'n2', fromPort: 'main', to: 'n3' },
			{ id: 'c3', from: 'n3', fromPort: 'main', to: 'n4' },
		],
	},
	{
		id: 'tpl-webhook-branch',
		name: 'Webhook Priority Router (IF Branching)',
		description: 'Receives a webhook order event, checks if priority is high, and routes to Slack (True) or Email (False).',
		category: 'Flow Control',
		nodes: [
			{ id: 'n1', type: 'webhook-trigger', name: 'Order Webhook', x: 80, y: 200, params: { path: '/webhook/orders', method: 'POST', sampleBody: '{\n  "orderId": "ORD-9042",\n  "priority": "high",\n  "amount": 499\n}' } },
			{ id: 'n2', type: 'if-condition', name: 'Is High Priority?', x: 360, y: 200, params: { field: 'priority', operator: 'equals', value: 'high' } },
			{ id: 'n3', type: 'slack-send', name: 'Urgent Slack Alert', x: 670, y: 100, params: { channel: '#urgent-orders', message: 'High-priority order {{ $json.orderId }} ($ {{ $json.amount }})!' } },
			{ id: 'n4', type: 'email-send', name: 'Standard Email Log', x: 670, y: 300, params: { to: 'ops@example.com', subject: 'Order Logged', body: 'Standard order {{ $json.orderId }} received.' } },
		],
		connections: [
			{ id: 'c1', from: 'n1', fromPort: 'main', to: 'n2' },
			{ id: 'c2', from: 'n2', fromPort: 'true', to: 'n3' },
			{ id: 'c3', from: 'n2', fromPort: 'false', to: 'n4' },
		],
	},
	{
		id: 'tpl-schedule-health',
		name: 'Scheduled Website Health Monitor',
		description: 'Runs on a schedule, pings an HTTP endpoint, formats the latency via JavaScript, and sends an alert.',
		category: 'DevOps',
		nodes: [
			{ id: 'n1', type: 'schedule-trigger', name: 'Every 15 Mins', x: 80, y: 180, params: { interval: 'Every 15 minutes', cron: '*/15 * * * *' } },
			{ id: 'n2', type: 'http-request', name: 'Check GitHub Status', x: 360, y: 180, params: { method: 'GET', url: 'https://api.github.com/zen', headers: '{}', body: '' } },
			{ id: 'n3', type: 'code-js', name: 'Format Report', x: 640, y: 180, params: { code: 'return {\n  healthy: true,\n  quote: input.data || input,\n  checkedAt: new Date().toLocaleTimeString()\n};' } },
		],
		connections: [
			{ id: 'c1', from: 'n1', fromPort: 'main', to: 'n2' },
			{ id: 'c2', from: 'n2', fromPort: 'main', to: 'n3' },
		],
	},
];
