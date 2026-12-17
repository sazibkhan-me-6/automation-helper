import assert from 'node:assert/strict';
import { renderBrandIconHtml } from '../public/js/brand-icons.js';
import { executeSingleNode } from '../public/js/engine.js';
import { INTEGRATION_DIRECTORY, NODE_CATALOG, SERVICE_DIRECTORY, getNodeDef } from '../public/js/nodes.js';

console.log('=== Automation Helper: Testing Real Brand Icons + Google/AI Logins ===\n');

// 1. Every catalog node, service, and integration renders crisp SVG or clean monogram (never raw emoji fallback)
let checkedIcons = 0;
for (const def of NODE_CATALOG) {
	const html = renderBrandIconHtml(def, 21);
	assert.ok(html.includes('<svg') || html.includes('ah-real-monogram'), `Missing real icon for catalog node ${def.type}`);
	checkedIcons += 1;
}
for (const svc of SERVICE_DIRECTORY) {
	const def = getNodeDef(svc.nodeType);
	const html = renderBrandIconHtml(def, 19);
	assert.ok(html.includes('<svg') || html.includes('ah-real-monogram'), `Missing real icon for service ${svc.id}`);
	checkedIcons += 1;
}
for (const entry of INTEGRATION_DIRECTORY) {
	const html = renderBrandIconHtml(entry, 19);
	assert.ok(html.includes('<svg') || html.includes('ah-real-monogram'), `Missing real icon for integration ${entry.type}`);
	checkedIcons += 1;
}
console.log(`[PASS] 1. Real Brand Icons verified across ${checkedIcons} nodes/services/integrations`);

// 2. Google Sheets node executes Append Row, Read Rows, and Update Row using signed-in googleAccount
const googleAccount = { email: 'sazib@gmail.com', name: 'Sazib' };
const appendRes = await executeSingleNode(
	{
		id: 'gs_1',
		type: 'google-sheets',
		name: 'Google Sheets',
		params: {
			operation: 'Append Row',
			sheetName: 'Leads',
			columns: 'name,email,status',
			rowValuesJson: '{"name":"Tariq","email":"tariq@example.com","status":"Active"}',
		},
	},
	{},
	{ credentials: [], googleAccount },
);
assert.equal(appendRes.output.service, 'Google Sheets');
assert.equal(appendRes.output.connectedGoogleAccount, 'sazib@gmail.com');
assert.equal(appendRes.output.operation, 'Append Row');
assert.ok(appendRes.output.totalRows >= 1);

const readRes = await executeSingleNode(
	{
		id: 'gs_2',
		type: 'google-sheets',
		name: 'Google Sheets',
		params: { operation: 'Read Rows', sheetName: 'Leads' },
	},
	{},
	{ credentials: [], googleAccount },
);
assert.equal(readRes.output.service, 'Google Sheets');
assert.equal(readRes.output.connectedGoogleAccount, 'sazib@gmail.com');
assert.ok(Array.isArray(readRes.output.rows) && readRes.output.rows.length >= 1);
assert.equal(readRes.output.rows[readRes.output.rows.length - 1].email, 'tariq@example.com');

const updateRes = await executeSingleNode(
	{
		id: 'gs_3',
		type: 'google-sheets',
		name: 'Google Sheets',
		params: {
			operation: 'Update Row',
			sheetName: 'Leads',
			rowValuesJson: '{"email":"tariq@example.com","status":"VIP"}',
		},
	},
	{},
	{ credentials: [], googleAccount },
);
assert.equal(updateRes.output.service, 'Google Sheets');
assert.equal(updateRes.output.operation, 'Update Row');
assert.equal(updateRes.output.updatedRow.status, 'VIP');
console.log('[PASS] 2. Google Sheets Append/Read/Update works with signed-in Google account');

// 3. AI Agent node runs smoothly with signed-in AI Account (Free Keyless mode)
const aiAccount = { email: 'sazib@automation-helper.app', provider: 'keyless', apiKey: '' };
const aiRes = await executeSingleNode(
	{
		id: 'ai_1',
		type: 'ai-agent',
		name: 'AI Agent',
		params: {
			agentName: 'Sazib Agent',
			role: 'Automation Expert',
			model: 'Free Keyless AI Agent (No API Key Required)',
			tools: 'Content Writer, Calculator',
			prompt: 'Calculate 20% of 500 and summarize for {{ $json.user }}',
		},
	},
	{ user: 'Sazib' },
	{ credentials: [], aiAccount },
);
assert.equal(aiRes.output.keyless, true);
assert.equal(aiRes.output.aiAccount, 'sazib@automation-helper.app');
assert.ok(aiRes.output.aiResponse.length > 10);
console.log('[PASS] 3. AI Agent node works with signed-in AI account (Free Keyless mode)');

console.log('\nSummary: 3/3 Brand Icon & Google/AI Login tests passed!');
