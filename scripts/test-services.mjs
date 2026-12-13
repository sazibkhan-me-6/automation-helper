import assert from 'node:assert/strict';
import { executeSingleNode, getDatabaseStore } from '../public/js/engine.js';
import { getNodeDef, SERVICE_DIRECTORY } from '../public/js/nodes.js';

const sampleInput = {
	user: 'Sazib',
	name: 'Tariq Hasan',
	email: 'tariq@business.io',
	topic: 'Urgent Monthly Automation Report',
	message: 'Great service! Please check my order #ORD-5021.',
	priority: 'high',
	items: [120, 45, 300, 120, 85],
};

const assertionsByType = {
	'ai-automation': (out) => {
		assert.equal(out.service, 'AI Automation');
		assert.ok(out.automatedDecision?.actionItems?.length >= 2);
	},
	'ai-agent': (out) => {
		assert.equal(out.service, 'AI Agents');
		assert.ok(out.aiResponse && out.toolsEquipped?.length >= 1);
	},
	'lead-generation': (out) => {
		assert.equal(out.service, 'Lead Generation');
		assert.equal(out.leadsFound, 3);
		assert.ok(out.topLead?.email?.includes('@'));
	},
	'email-send': (out) => {
		assert.equal(out.service, 'Email Automation');
		assert.equal(out.delivered, true);
		assert.equal(out.followUpScheduled, true);
	},
	'social-media': (out) => {
		assert.equal(out.service, 'Social Media Automation');
		assert.deepEqual(out.platformsTargeted, ['Facebook', 'Instagram', 'LinkedIn']);
	},
	'customer-support': (out) => {
		assert.equal(out.service, 'Customer Support');
		assert.equal(out.detectedIntent, 'Order Tracking');
		assert.equal(out.autoReplySent, true);
	},
	'crm-automation': (out) => {
		assert.equal(out.service, 'CRM Automation');
		assert.ok(out.contact?.email);
		assert.ok(getDatabaseStore().crm_contacts.length >= 1);
	},
	'ecommerce-automation': (out) => {
		assert.equal(out.service, 'E-commerce Automation');
		assert.equal(out.totalAmount, 240);
		assert.equal(out.remainingStock, 48);
	},
	'data-scraping': (out) => {
		assert.equal(out.service, 'Data Scraping');
		assert.equal(out.httpStatus, 200);
		assert.ok(out.pageTitle?.length > 0);
	},
	'data-processing': (out) => {
		assert.equal(out.service, 'Data Processing');
		assert.equal(out.processedCount, 4); // deduplicated [120, 45, 300, 85]
		assert.equal(out.analytics?.max, 300);
	},
	'document-automation': (out) => {
		assert.equal(out.service, 'Document Automation');
		assert.ok(out.downloadDataUri?.startsWith('data:application/pdf;base64,'));
		const decoded = Buffer.from(out.downloadDataUri.split(',')[1], 'base64').toString('utf8');
		assert.ok(decoded.startsWith('%PDF-1.4'));
	},
	'api-integration': (out) => {
		assert.equal(out.service, 'API Integration');
		assert.equal(out._httpStatus, 200);
		assert.ok(out.apiResponse?.id === 1);
	},
	'database-automation': (out) => {
		assert.equal(out.service, 'Database Automation');
		assert.equal(out.operation, 'INSERT');
		assert.ok(out.insertedRow?.id && getDatabaseStore().records.length >= 1);
	},
	'whatsapp-send': (out) => {
		assert.equal(out.service, 'WhatsApp Automation');
		assert.equal(out.delivered, true);
		assert.ok(out.receiptId?.startsWith('wa_'));
	},
	'schedule-trigger': (out) => {
		assert.equal(out.service, 'Workflow Scheduling');
		assert.equal(out.scheduled, true);
		assert.ok(out.nextScheduledRun);
	},
};

console.log('=== Automation Helper: Testing All 15 Services ===\n');
let passed = 0;

for (let i = 0; i < SERVICE_DIRECTORY.length; i++) {
	const svc = SERVICE_DIRECTORY[i];
	const def = getNodeDef(svc.nodeType);
	const node = {
		id: `test_${i + 1}`,
		type: def.type,
		name: svc.title,
		params: structuredClone(def.defaultParams || {}),
	};

	try {
		const res = await executeSingleNode(node, sampleInput, { vars: { APP_NAME: 'Automation Helper' }, credentials: [] });
		const check = assertionsByType[def.type];
		assert.ok(check, `Missing assertion for ${def.type}`);
		check(res.output);
		passed += 1;
		console.log(`[PASS] ${i + 1}. ${svc.title} (${svc.bnTitle}) -> ${res.durationMs}ms`);
	} catch (err) {
		console.error(`[FAIL] ${i + 1}. ${svc.title} (${svc.bnTitle}):`, err);
		process.exitCode = 1;
	}
}

console.log(`\nSummary: ${passed}/${SERVICE_DIRECTORY.length} services passed.`);
