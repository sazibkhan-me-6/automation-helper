import assert from 'node:assert/strict';
import { executeSingleNode } from '../public/js/engine.js';
import { runKeylessAiAgent } from '../public/js/free-ai-agent.js';

console.log('=== Automation Helper: Testing Free Keyless AI Agent (No API Key) ===\n');

// 1. Bengali Workflow Builder
const wfRes = await runKeylessAiAgent({
	prompt: 'Lead generation থেকে email ও whatsapp অটোমেশন বানাও',
	agentName: 'Sazib Personal AI Agent',
});
assert.equal(wfRes.ok, true);
assert.equal(wfRes.keyless, true);
assert.ok(wfRes.toolsUsed.includes('Workflow Builder'));
assert.ok(wfRes.generatedWorkflow?.nodes?.length >= 3);
console.log(`[PASS] 1. Bengali Workflow Builder -> built ${wfRes.generatedWorkflow.nodes.length} nodes (${wfRes.durationMs}ms)`);

// 2. Live URL Scraper
const urlRes = await runKeylessAiAgent({
	prompt: 'https://example.com স্ক্র্যাপ করে তথ্য দেখাও',
});
assert.equal(urlRes.ok, true);
assert.ok(urlRes.toolsUsed.includes('URL Scraper'));
assert.equal(urlRes.findings?.scrapedUrl?.httpStatus || urlRes.findings?.scrapedUrl?.status, 200);
assert.ok(urlRes.reply.includes('Example Domain'));
console.log(`[PASS] 2. Live URL Scraper Tool -> extracted Example Domain (${urlRes.durationMs}ms)`);

// 3. Calculator / Percentage Math
const mathRes = await runKeylessAiAgent({
	prompt: '15% of 2000 কত হয়?',
});
assert.equal(mathRes.ok, true);
assert.ok(mathRes.toolsUsed.includes('Calculator'));
assert.equal(mathRes.findings?.calculation?.result, 300);
console.log(`[PASS] 3. Calculator Tool -> 15% of 2000 = ${mathRes.findings.calculation.result} (${mathRes.durationMs}ms)`);

// 4. Live Web Knowledge Search
const searchRes = await runKeylessAiAgent({
	prompt: 'What is workflow automation?',
});
assert.equal(searchRes.ok, true);
assert.ok(searchRes.toolsUsed.includes('Web Search'));
assert.ok(searchRes.findings?.webKnowledge?.extract?.length > 20);
console.log(`[PASS] 4. Live Web Research Tool -> fetched "${searchRes.findings.webKnowledge.topic}" (${searchRes.durationMs}ms)`);

// 5. Workflow Node Execution (`ai-agent` with zero API keys)
const nodeRes = await executeSingleNode(
	{
		id: 'n_agent',
		type: 'ai-agent',
		name: 'Free AI Agent',
		params: {
			agentName: 'Sazib Keyless Agent',
			role: 'Automation Specialist',
			model: 'Free Keyless AI Agent (No API Key Required)',
			tools: 'Web Search, Content Writer, Data Analyzer',
			prompt: 'Draft an email update for {{ $json.topic }}',
		},
	},
	{ user: 'Sazib', topic: 'Q4 Automation Launch' },
	{ credentials: [] },
);
assert.equal(nodeRes.output.keyless, true);
assert.ok(nodeRes.output.aiResponse.length > 20);
assert.ok(nodeRes.output.toolsUsed.includes('Content Writer'));
console.log(`[PASS] 5. Workflow Node Execution (Zero API Keys) -> ${nodeRes.durationMs}ms`);

console.log('\nSummary: 5/5 Keyless AI Agent tests passed!');
