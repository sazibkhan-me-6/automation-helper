import assert from 'node:assert/strict';
import { executeSingleNode } from '../public/js/engine.js';
import { getNodeDef, INTEGRATION_CATEGORIES, INTEGRATION_DIRECTORY } from '../public/js/nodes.js';

const sampleInput = {
	user: 'Sazib',
	name: 'Tariq Hasan',
	email: 'tariq@business.io',
	topic: 'Integration Verification Test',
	priority: 'high',
};

let total = 0;
let passed = 0;
const summaryByCat = {};

console.log('=== Automation Helper: Testing All Integration Nodes ===\n');

for (const cat of INTEGRATION_CATEGORIES) {
	const items = INTEGRATION_DIRECTORY.filter((i) => i.category === cat);
	summaryByCat[cat] = { total: items.length, passed: 0, items: [] };
	console.log(`\n--- ${cat} (${items.length}) ---`);

	for (const entry of items) {
		total += 1;
		const def = getNodeDef(entry.type);
		assert.ok(def, `Missing definition for ${entry.type}`);

		const testNode = {
			id: `int_test_${total}`,
			type: def.type,
			name: entry.name,
			params: structuredClone(def.defaultParams || {}),
		};

		try {
			const res = await executeSingleNode(testNode, sampleInput, { vars: { APP_NAME: 'Automation Helper' }, credentials: [] });
			assert.ok(res && res.output && typeof res.output === 'object', `No output for ${entry.name}`);
			assert.ok(res.output.executedAt || res.output.publishedAt || res.output.processedAt || res.output.delivered || res.output.integration, `Missing execution marker for ${entry.name}`);
			passed += 1;
			summaryByCat[cat].passed += 1;
			summaryByCat[cat].items.push({ name: entry.name, type: def.type, ms: res.durationMs, ok: true });
			console.log(`  [PASS] ${entry.name} (${def.type}) -> ${res.durationMs}ms`);
		} catch (err) {
			summaryByCat[cat].items.push({ name: entry.name, type: def.type, ok: false, error: err.message });
			console.error(`  [FAIL] ${entry.name} (${def.type}):`, err);
			process.exitCode = 1;
		}
	}
}

console.log('\n=== Category Summary ===');
for (const [cat, info] of Object.entries(summaryByCat)) {
	console.log(`${cat}: ${info.passed}/${info.total} PASSED`);
}
console.log(`\nTOTAL INTEGRATIONS VERIFIED: ${passed}/${total} PASSED`);
