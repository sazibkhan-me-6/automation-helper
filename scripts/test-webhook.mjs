import assert from 'node:assert/strict';
import webhookHandler from '../api/webhook.js';
import { executeSingleNode, runWorkflow } from '../public/js/engine.js';
import { TEMPLATES } from '../public/js/nodes.js';

console.log('=== Automation Helper: Testing Enhanced Webhook Input & Output ===\n');

// 1. Webhook Trigger outputs structured headers, query, params, body, and flattened fields
const trigRes = await executeSingleNode({
	id: 'wh_1',
	type: 'webhook-trigger',
	name: 'Webhook Trigger',
	params: {
		path: '/webhook/orders',
		method: 'POST',
		authType: 'Bearer Token',
		authToken: 'secret-token-2026',
		responseMode: 'Using Respond to Webhook Node',
		queryParamsJson: '{"source":"shopify","env":"prod"}',
		headersJson: '{"content-type":"application/json","authorization":"Bearer secret-token-2026"}',
		sampleBody: '{"event":"order.paid","orderId":"ORD-777","amount":450,"priority":"high"}',
	},
});
assert.equal(trigRes.output.orderId, 'ORD-777');
assert.equal(trigRes.output.body.amount, 450);
assert.equal(trigRes.output.query.source, 'shopify');
assert.equal(trigRes.output.params.path, '/webhook/orders');
assert.equal(trigRes.output.authVerified, true);
assert.ok(trigRes.output.requestId.startsWith('wh_'));
console.log('[PASS] 1. Webhook Trigger structured input/output (headers, query, body, authVerified)');

// 2. Webhook Trigger rejects invalid Bearer Token on incoming live webhookInput
await assert.rejects(
	executeSingleNode(
		{
			id: 'wh_auth',
			type: 'webhook-trigger',
			name: 'Auth Webhook',
			params: {
				path: '/webhook/secure',
				method: 'POST',
				authType: 'Bearer Token',
				authToken: 'top-secret',
			},
		},
		{},
		{
			webhookInput: {
				requestId: 'wh_bad_1',
				method: 'POST',
				headers: { authorization: 'Bearer wrong-token' },
				query: {},
				body: { test: true },
			},
		},
	),
	/401 Unauthorized/,
);
console.log('[PASS] 2. Webhook Trigger rejects unauthorized incoming requests (401)');

// 3. Respond to Webhook builds templated JSON, custom status code, and custom headers
const respRes = await executeSingleNode(
	{
		id: 'wh_resp',
		type: 'respond-webhook',
		name: 'Respond 201',
		params: {
			respondWith: 'JSON',
			statusCode: '201',
			contentType: 'application/json',
			responseHeaders: '{"X-Request-Id":"{{ $json.requestId }}","X-Env":"{{ $json.query.env }}"}',
			responseBody: '{"ok":true,"orderId":"{{ $json.orderId }}","total":{{ $json.amount }}}',
			passthroughInput: 'true',
		},
	},
	trigRes.output,
);
assert.equal(respRes.output.statusCode, 201);
assert.equal(respRes.output.httpResponse.status, 201);
assert.equal(respRes.output.httpResponse.headers['X-Env'], 'prod');
assert.equal(respRes.output.responseBody.orderId, 'ORD-777');
assert.equal(respRes.output.responseBody.total, 450);
console.log('[PASS] 3. Respond to Webhook templated JSON, statusCode 201, and custom headers');

// 4. End-to-end Webhook Workflow Template execution produces webhookResponse
const whTemplate = TEMPLATES.find((t) => t.id === 'tpl-webhook-process-respond');
assert.ok(whTemplate, 'Missing tpl-webhook-process-respond template');
const wfRun = await runWorkflow(whTemplate, {}, {
	webhookInput: {
		requestId: 'wh_live_9042',
		method: 'POST',
		query: { source: 'live-api' },
		headers: { 'content-type': 'application/json' },
		body: { event: 'order.created', orderId: 'ORD-LIVE-99', customerName: 'Sazib', amount: 599, priority: 'high' },
		receivedAt: new Date().toISOString(),
	},
});
assert.ok(wfRun.webhookResponse, 'runWorkflow must return webhookResponse');
assert.equal(wfRun.webhookResponse.status, 200);
assert.equal(wfRun.webhookResponse.body.orderId, 'ORD-LIVE-99');
assert.equal(wfRun.webhookResponse.body.source, 'live-api');
console.log('[PASS] 4. End-to-end Webhook template execution returned HTTP 200 response');

// 5. Serverless api/webhook.js handler captures live POST and returns it in poll mode
function makeMockRes() {
	const out = { statusCode: 200, headers: {}, body: null };
	return {
		out,
		setHeader(k, v) { out.headers[k] = v; },
		status(code) { out.statusCode = code; return this; },
		json(obj) { out.body = obj; return this; },
		end() { return this; },
	};
}
const postRes = makeMockRes();
await webhookHandler(
	{
		method: 'POST',
		url: '/api/webhook?path=/webhook/test-pipe&tag=vip',
		headers: { 'content-type': 'application/json', authorization: 'Bearer super-secret', 'x-vercel-oidc-token': 'internal-token' },
		body: { customer: 'Sazib', plan: 'Pro' },
	},
	postRes,
);
assert.equal(postRes.out.statusCode, 200);
assert.equal(postRes.out.body.ok, true);
assert.equal(postRes.out.body.query.tag, 'vip');
assert.equal(postRes.out.body.body.customer, 'Sazib');
assert.ok(!String(postRes.out.body.headers.authorization || '').includes('super-secret'));
assert.equal(postRes.out.body.headers['x-vercel-oidc-token'], undefined);

const pollRes = makeMockRes();
await webhookHandler({ method: 'GET', url: '/api/webhook?path=/webhook/test-pipe&mode=poll', headers: {} }, pollRes);
assert.equal(pollRes.out.statusCode, 200);
assert.equal(pollRes.out.body.latest.body.plan, 'Pro');
console.log('[PASS] 5. Serverless /api/webhook POST capture + header redaction + poll retrieval');

console.log('\nSummary: 5/5 Webhook Input/Output tests passed!');
