import { renderBrandIconHtml } from './brand-icons.js';
import { executeSingleNode, normalizeImportedWorkflow, runWorkflow } from './engine.js';
import { runKeylessAiAgent } from './free-ai-agent.js';
import { getNodeDef, INTEGRATION_CATEGORIES, INTEGRATION_DIRECTORY, NODE_CATALOG, SERVICE_DIRECTORY, TEMPLATES } from './nodes.js';

const STORAGE_KEYS = {
	workflows: 'ah_workflows_v2',
	executions: 'ah_executions_v2',
	credentials: 'ah_credentials_v2',
	variables: 'ah_variables_v2',
	agents: 'ah_custom_agents_v1',
	theme: 'ah_theme_v1',
	users: 'ah_users_v1',
	session: 'ah_session_v1',
	googleAccount: 'ah_google_account_v1',
	aiAccount: 'ah_ai_account_v1',
};

const state = {
	workflows: [],
	currentWorkflowId: null,
	executions: [],
	credentials: [],
	variables: [],
	users: [],
	currentUser: null,
	googleAccount: null,
	aiAccount: null,
	nodeRunData: {},
	selectedNodeId: null,
	inspectingNodeId: null,
	undoStack: [],
	redoStack: [],
	zoom: 1,
	panX: 40,
	panY: 40,
	isPanning: false,
	panStart: { x: 0, y: 0 },
	draggingNode: null,
	draggingNote: null,
	connectingFrom: null,
	tempMouse: { x: 0, y: 0 },
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function uid(prefix = 'id') {
	return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function toast(message, type = 'info') {
	const container = $('#toast-container');
	const el = document.createElement('div');
	el.className = `ah-toast ${type}`;
	el.textContent = message;
	container.appendChild(el);
	setTimeout(() => el.remove(), 3200);
}

function currentWorkflow() {
	return state.workflows.find((w) => w.id === state.currentWorkflowId) || state.workflows[0];
}

function getVarsMap() {
	const map = {};
	for (const v of state.variables) {
		if (v.key) map[v.key] = v.value;
	}
	return map;
}

function pushUndoSnapshot() {
	const wf = currentWorkflow();
	if (!wf) return;
	state.undoStack.push(JSON.stringify({ nodes: wf.nodes, connections: wf.connections, notes: wf.notes || [] }));
	if (state.undoStack.length > 35) state.undoStack.shift();
	state.redoStack = [];
}

function undo() {
	if (state.undoStack.length === 0) return toast('Nothing to undo', 'info');
	const wf = currentWorkflow();
	state.redoStack.push(JSON.stringify({ nodes: wf.nodes, connections: wf.connections, notes: wf.notes || [] }));
	const snap = JSON.parse(state.undoStack.pop());
	wf.nodes = snap.nodes;
	wf.connections = snap.connections;
	wf.notes = snap.notes || [];
	saveToStorage();
	renderNodes();
	toast('Undid last change', 'info');
}

function redo() {
	if (state.redoStack.length === 0) return toast('Nothing to redo', 'info');
	const wf = currentWorkflow();
	state.undoStack.push(JSON.stringify({ nodes: wf.nodes, connections: wf.connections, notes: wf.notes || [] }));
	const snap = JSON.parse(state.redoStack.pop());
	wf.nodes = snap.nodes;
	wf.connections = snap.connections;
	wf.notes = snap.notes || [];
	saveToStorage();
	renderNodes();
	toast('Redid change', 'info');
}

function saveToStorage() {
	localStorage.setItem(STORAGE_KEYS.workflows, JSON.stringify(state.workflows));
	localStorage.setItem(STORAGE_KEYS.executions, JSON.stringify(state.executions.slice(0, 60)));
	localStorage.setItem(STORAGE_KEYS.credentials, JSON.stringify(state.credentials));
	localStorage.setItem(STORAGE_KEYS.variables, JSON.stringify(state.variables));
	if (state.googleAccount) {
		localStorage.setItem(STORAGE_KEYS.googleAccount, JSON.stringify(state.googleAccount));
	} else {
		localStorage.removeItem(STORAGE_KEYS.googleAccount);
	}
	if (state.aiAccount) {
		localStorage.setItem(STORAGE_KEYS.aiAccount, JSON.stringify(state.aiAccount));
	} else {
		localStorage.removeItem(STORAGE_KEYS.aiAccount);
	}
	$('#save-status').textContent = 'Saved';
	updateBadges();
}

function loadFromStorage() {
	try {
		state.workflows = JSON.parse(localStorage.getItem(STORAGE_KEYS.workflows) || '[]');
		state.executions = JSON.parse(localStorage.getItem(STORAGE_KEYS.executions) || '[]');
		state.credentials = JSON.parse(localStorage.getItem(STORAGE_KEYS.credentials) || '[]');
		state.variables = JSON.parse(localStorage.getItem(STORAGE_KEYS.variables) || '[]');
		state.users = JSON.parse(localStorage.getItem(STORAGE_KEYS.users) || '[]');
		state.currentUser = JSON.parse(localStorage.getItem(STORAGE_KEYS.session) || 'null');
		state.googleAccount = JSON.parse(localStorage.getItem(STORAGE_KEYS.googleAccount) || 'null');
		state.aiAccount = JSON.parse(localStorage.getItem(STORAGE_KEYS.aiAccount) || 'null');
	} catch {
		state.workflows = [];
		state.executions = [];
		state.credentials = [];
		state.variables = [];
		state.users = [];
		state.currentUser = null;
		state.googleAccount = null;
		state.aiAccount = null;
	}

	if (state.variables.length === 0) {
		state.variables = [
			{ id: uid('var'), key: 'APP_NAME', value: 'Automation Helper' },
			{ id: uid('var'), key: 'DEFAULT_ENV', value: 'production' },
		];
	}

	if (state.workflows.length === 0) {
		const starter = TEMPLATES[0];
		state.workflows.push({
			id: uid('wf'),
			name: starter.name,
			active: true,
			updatedAt: new Date().toISOString(),
			nodes: structuredClone(starter.nodes),
			connections: structuredClone(starter.connections),
			notes: structuredClone(starter.notes || []),
		});
		saveToStorage();
	}

	state.currentWorkflowId = state.workflows[0].id;
}

function updateBadges() {
	$('#badge-workflows').textContent = String(state.workflows.length);
	$('#badge-executions').textContent = String(state.executions.length);
	if ($('#badge-integrations')) {
		$('#badge-integrations').textContent = String(INTEGRATION_DIRECTORY.length);
	}
}

/* ==================== DAY / NIGHT THEME & AUTH ==================== */
function applyTheme(theme) {
	const resolved = theme === 'light' ? 'light' : 'dark';
	document.documentElement.setAttribute('data-theme', resolved);
	localStorage.setItem(STORAGE_KEYS.theme, resolved);

	$('#btn-theme-day')?.classList.toggle('active', resolved === 'light');
	$('#btn-theme-night')?.classList.toggle('active', resolved === 'dark');

	const topbarBtn = $('#btn-topbar-theme');
	if (topbarBtn) {
		topbarBtn.textContent = resolved === 'light' ? '☀️ Day' : '🌙 Night';
	}
	const mobileThemeBtn = $('#btn-mobile-theme');
	if (mobileThemeBtn) {
		mobileThemeBtn.textContent = resolved === 'light' ? '☀️' : '🌙';
	}
}

async function hashPassword(password) {
	const bytes = new TextEncoder().encode(String(password));
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	return Array.from(new Uint8Array(digest))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

function setAuthTab(mode = 'signin') {
	const isSignup = mode === 'signup';
	$('#tab-signin')?.classList.toggle('active', !isSignup);
	$('#tab-signup')?.classList.toggle('active', isSignup);
	$('#signin-form')?.classList.toggle('hidden', isSignup);
	$('#signup-form')?.classList.toggle('hidden', !isSignup);
	$('#signin-error')?.classList.add('hidden');
	$('#signup-error')?.classList.add('hidden');
}

function openAuthModal(mode = 'signin') {
	setAuthTab(mode);
	$('#auth-modal-backdrop')?.classList.remove('hidden');
	const targetInput = mode === 'signup' ? $('#signup-name') : $('#signin-email');
	setTimeout(() => targetInput?.focus(), 40);
}

function closeAuthModal() {
	$('#auth-modal-backdrop')?.classList.add('hidden');
}

function signOutUser() {
	state.currentUser = null;
	localStorage.removeItem(STORAGE_KEYS.session);
	renderAuthState();
	toast('Signed out successfully', 'info');
}

function renderAuthState() {
	const user = state.currentUser;
	const initial = user ? (user.name || user.email || 'U').trim().charAt(0).toUpperCase() : 'G';

	// Sidebar
	if ($('#sidebar-user-avatar')) $('#sidebar-user-avatar').textContent = initial;
	if ($('#sidebar-user-name')) $('#sidebar-user-name').textContent = user ? user.name : 'Guest Mode';
	if ($('#sidebar-user-sub')) $('#sidebar-user-sub').textContent = user ? user.email : 'Click to Sign In / Up';
	$('#sidebar-auth-actions')?.classList.toggle('hidden', Boolean(user));
	$('#btn-sidebar-signout')?.classList.toggle('hidden', !user);

	// Topbar & Mobile Bar
	$('#topbar-auth-group')?.classList.toggle('hidden', Boolean(user));
	$('#topbar-user-badge')?.classList.toggle('hidden', !user);
	if ($('#topbar-user-avatar')) $('#topbar-user-avatar').textContent = initial;
	if ($('#topbar-user-name')) $('#topbar-user-name').textContent = user ? user.name : 'Guest';

	const mobileAuthBtn = $('#btn-mobile-auth');
	if (mobileAuthBtn) {
		mobileAuthBtn.textContent = user ? user.name.split(' ')[0] : 'Sign In';
	}

	// Settings view
	const summary = $('#settings-account-summary');
	if (summary) {
		summary.innerHTML = user
			? `<strong>Signed in as:</strong> ${escapeHtml(user.name)} (${escapeHtml(user.email)})`
			: 'Currently browsing in <strong>Guest mode</strong>. Sign up or sign in to save your personal profile.';
	}
	$('#btn-settings-signin')?.classList.toggle('hidden', Boolean(user));
	$('#btn-settings-signup')?.classList.toggle('hidden', Boolean(user));
	$('#btn-settings-signout')?.classList.toggle('hidden', !user);
}

/* ==================== MOBILE SIDEBAR & VIEW NAVIGATION ==================== */
function openMobileSidebar() {
	$('#sidebar')?.classList.add('mobile-open');
	$('#sidebar-backdrop')?.classList.remove('hidden');
}

function closeMobileSidebar() {
	$('#sidebar')?.classList.remove('mobile-open');
	$('#sidebar-backdrop')?.classList.add('hidden');
}

function switchView(viewName) {
	$$('.ah-nav-item[data-view]').forEach((btn) => {
		btn.classList.toggle('active', btn.dataset.view === viewName);
	});
	$$('.ah-view').forEach((v) => v.classList.remove('active'));
	$(`#view-${viewName}`)?.classList.add('active');
	$('#editor-header').style.display = viewName === 'editor' ? 'flex' : 'none';
	$('#mobile-page-bar')?.classList.toggle('visible-on-page', viewName !== 'editor');
	closeMobileSidebar();

	if (viewName === 'ai-agent') renderAiAgentStudio();
	if (viewName === 'services') renderServicesHub();
	if (viewName === 'integrations') renderIntegrationsHub();
	if (viewName === 'workflows') renderWorkflowsView();
	if (viewName === 'executions') renderExecutionsView();
	if (viewName === 'credentials') renderCredentialsView();
	if (viewName === 'variables') renderVariablesView();
	if (viewName === 'templates') renderTemplatesView();
}

/* ==================== CANVAS RENDERING ==================== */
function applyCanvasTransform() {
	$('#canvas-world').style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
	$('#zoom-level').textContent = `${Math.round(state.zoom * 100)}%`;
}

function fitCanvasToDisplay() {
	const viewport = $('#canvas-viewport');
	const wf = currentWorkflow();
	if (!viewport || !wf || wf.nodes.length === 0) {
		state.zoom = 1;
		state.panX = 24;
		state.panY = 40;
		return applyCanvasTransform();
	}

	const rect = viewport.getBoundingClientRect();
	const vw = rect.width || window.innerWidth;
	const vh = rect.height || window.innerHeight - 120;

	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const n of wf.nodes) {
		minX = Math.min(minX, n.x);
		minY = Math.min(minY, n.y);
		maxX = Math.max(maxX, n.x + 210);
		maxY = Math.max(maxY, n.y + 72);
	}

	const contentW = Math.max(maxX - minX, 240);
	const contentH = Math.max(maxY - minY, 120);
	const pad = vw < 640 ? 28 : 64;
	const fitScale = Math.min((vw - pad * 2) / contentW, (vh - pad * 2 - 48) / contentH, 1.0);
	state.zoom = Math.max(0.45, Math.min(1.15, Number(fitScale.toFixed(2))));
	state.panX = Math.round((vw - contentW * state.zoom) / 2 - minX * state.zoom);
	state.panY = Math.round(Math.max(48, (vh - contentH * state.zoom) / 2 - minY * state.zoom - 20));
	applyCanvasTransform();
}

function getPortPosition(node, side, portName = 'main') {
	const width = 210;
	const height = 68;
	if (side === 'in') return { x: node.x, y: node.y + height / 2 };
	if (portName === 'true') return { x: node.x + width, y: node.y + height * 0.32 };
	if (portName === 'false') return { x: node.x + width, y: node.y + height * 0.68 };
	return { x: node.x + width, y: node.y + height / 2 };
}

function bezierPath(x1, y1, x2, y2) {
	const dx = Math.max(Math.abs(x2 - x1) * 0.55, 60);
	return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function renderNotes() {
	const wf = currentWorkflow();
	const layer = $('#notes-layer');
	if (!layer) return;
	layer.innerHTML = '';

	for (const note of wf.notes || []) {
		const el = document.createElement('div');
		el.className = 'ah-sticky-note';
		el.style.left = `${note.x}px`;
		el.style.top = `${note.y}px`;
		el.style.width = `${note.width || 260}px`;
		el.style.background = note.color || '#3b2f63';
		el.dataset.noteId = note.id;

		el.innerHTML = `
			<div class="ah-sticky-header">
				<span>Sticky Note</span>
				<button class="ah-sticky-del" title="Remove Note">✕</button>
			</div>
			<textarea class="ah-sticky-textarea" placeholder="Write workflow notes...">${escapeHtml(note.text)}</textarea>
		`;

		el.addEventListener('mousedown', (e) => {
			if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') return;
			e.stopPropagation();
			state.draggingNote = { note, startX: e.clientX, startY: e.clientY, origX: note.x, origY: note.y };
		});

		el.querySelector('.ah-sticky-textarea').addEventListener('input', (e) => {
			note.text = e.target.value;
			saveToStorage();
		});

		el.querySelector('.ah-sticky-del').addEventListener('click', (e) => {
			e.stopPropagation();
			pushUndoSnapshot();
			wf.notes = (wf.notes || []).filter((n) => n.id !== note.id);
			saveToStorage();
			renderNotes();
		});

		layer.appendChild(el);
	}
}

function renderConnections() {
	const wf = currentWorkflow();
	const svg = $('#connections-layer');
	svg.innerHTML = '';

	const nodesMap = new Map(wf.nodes.map((n) => [n.id, n]));

	for (const conn of wf.connections) {
		const fromNode = nodesMap.get(conn.from);
		const toNode = nodesMap.get(conn.to);
		if (!fromNode || !toNode) continue;

		const p1 = getPortPosition(fromNode, 'out', conn.fromPort || 'main');
		const p2 = getPortPosition(toNode, 'in');

		const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		path.setAttribute('d', bezierPath(p1.x, p1.y, p2.x, p2.y));
		path.setAttribute('class', 'ah-wire-path');
		path.dataset.connId = conn.id;
		path.title = 'Click to remove connection';
		path.addEventListener('click', (e) => {
			e.stopPropagation();
			pushUndoSnapshot();
			wf.connections = wf.connections.filter((c) => c.id !== conn.id);
			wf.updatedAt = new Date().toISOString();
			saveToStorage();
			renderConnections();
			toast('Connection removed', 'info');
		});
		svg.appendChild(path);
	}

	if (state.connectingFrom) {
		const fromNode = nodesMap.get(state.connectingFrom.nodeId);
		if (fromNode) {
			const p1 = getPortPosition(fromNode, 'out', state.connectingFrom.port);
			const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
			path.setAttribute('d', bezierPath(p1.x, p1.y, state.tempMouse.x, state.tempMouse.y));
			path.setAttribute('class', 'ah-wire-path temp-wire');
			svg.appendChild(path);
		}
	}
}

function renderNodes() {
	const wf = currentWorkflow();
	const layer = $('#nodes-layer');
	layer.innerHTML = '';

	$('#workflow-name-input').value = wf.name;
	$('#workflow-active-toggle').checked = Boolean(wf.active);
	$('#active-label').textContent = wf.active ? 'Active' : 'Inactive';

	for (const node of wf.nodes) {
		const def = getNodeDef(node.type);
		const runInfo = state.nodeRunData[node.id];

		const el = document.createElement('div');
		el.className = 'ah-node';
		if (state.selectedNodeId === node.id) el.classList.add('selected');
		if (node.disabled) el.classList.add('disabled-node');
		if (runInfo?.status === 'success') el.classList.add('success');
		if (runInfo?.status === 'error') el.classList.add('error');
		if (runInfo?.status === 'running') el.classList.add('running');
		el.style.left = `${node.x}px`;
		el.style.top = `${node.y}px`;
		el.dataset.nodeId = node.id;

		const statusLabel =
			runInfo?.status === 'running'
				? 'Running...'
				: runInfo?.status === 'success'
					? `✓ ${runInfo.durationMs}ms`
					: runInfo?.status === 'error'
						? '✕ Error'
						: '';

		el.innerHTML = `
			<div class="ah-node-toolbar">
				<button class="ah-node-tool-btn btn-run-one" title="Execute Step">▶</button>
				<button class="ah-node-tool-btn btn-toggle-mute" title="${node.disabled ? 'Enable Node' : 'Disable Node'}">${node.disabled ? '👁' : '⏸'}</button>
				<button class="ah-node-tool-btn btn-dup-node" title="Duplicate Node">⧉</button>
				<button class="ah-node-tool-btn danger btn-del-one" title="Delete Node">🗑</button>
			</div>
			<div class="ah-node-status">${statusLabel}</div>
			${!def.isTrigger ? '<div class="ah-port ah-port-in" data-port="in" title="Input"></div>' : ''}
			<div class="ah-node-icon" style="background:${def.color}">${renderBrandIconHtml(def, 21)}</div>
			<div class="ah-node-info">
				<div class="ah-node-title">${escapeHtml(node.name)}</div>
				<div class="ah-node-sub">${node.disabled ? 'Disabled' : escapeHtml(def.name)}</div>
			</div>
			${
				def.outputs?.length === 2
					? `<div class="ah-port ah-port-out port-true" data-port="true" title="True output"><span class="ah-port-label">TRUE</span></div>
					   <div class="ah-port ah-port-out port-false" data-port="false" title="False output"><span class="ah-port-label">FALSE</span></div>`
					: '<div class="ah-port ah-port-out" data-port="main" title="Drag to connect"></div>'
			}
		`;

		// Hover toolbar actions
		el.querySelector('.btn-run-one').addEventListener('click', async (e) => {
			e.stopPropagation();
			await runSingleNodeById(node.id);
		});
		el.querySelector('.btn-toggle-mute').addEventListener('click', (e) => {
			e.stopPropagation();
			pushUndoSnapshot();
			node.disabled = !node.disabled;
			saveToStorage();
			renderNodes();
			toast(node.disabled ? `Disabled "${node.name}"` : `Enabled "${node.name}"`, 'info');
		});
		el.querySelector('.btn-dup-node').addEventListener('click', (e) => {
			e.stopPropagation();
			pushUndoSnapshot();
			const copy = structuredClone(node);
			copy.id = uid('node');
			copy.name = `${node.name} Copy`;
			copy.x += 40;
			copy.y += 95;
			wf.nodes.push(copy);
			saveToStorage();
			renderNodes();
			toast(`Duplicated "${node.name}"`, 'success');
		});
		el.querySelector('.btn-del-one').addEventListener('click', (e) => {
			e.stopPropagation();
			deleteNodeById(node.id);
		});

		// Select & drag node (mouse + touch)
		el.addEventListener('mousedown', (e) => {
			if (e.target.classList.contains('ah-port') || e.target.closest('.ah-node-toolbar')) return;
			e.stopPropagation();
			state.selectedNodeId = node.id;
			$$('.ah-node').forEach((n) => n.classList.toggle('selected', n.dataset.nodeId === node.id));
			state.draggingNode = { node, startX: e.clientX, startY: e.clientY, origX: node.x, origY: node.y, moved: false };
		});

		let lastTapTime = 0;
		el.addEventListener('touchstart', (e) => {
			if (e.target.classList.contains('ah-port') || e.target.closest('.ah-node-toolbar')) return;
			if (e.touches.length !== 1) return;
			e.stopPropagation();
			const now = Date.now();
			if (now - lastTapTime < 300) {
				openNodeModal(node.id);
				lastTapTime = 0;
				return;
			}
			lastTapTime = now;
			const t = e.touches[0];
			state.selectedNodeId = node.id;
			$$('.ah-node').forEach((n) => n.classList.toggle('selected', n.dataset.nodeId === node.id));
			state.draggingNode = { node, startX: t.clientX, startY: t.clientY, origX: node.x, origY: node.y, moved: false };
		}, { passive: true });

		// Double-click to open 3-column n8n Inspector
		el.addEventListener('dblclick', (e) => {
			if (e.target.closest('.ah-node-toolbar')) return;
			e.stopPropagation();
			openNodeModal(node.id);
		});

		// Output port drag start
		el.querySelectorAll('.ah-port-out').forEach((portEl) => {
			portEl.addEventListener('mousedown', (e) => {
				e.stopPropagation();
				const rect = $('#canvas-viewport').getBoundingClientRect();
				state.connectingFrom = { nodeId: node.id, port: portEl.dataset.port || 'main' };
				state.tempMouse = {
					x: (e.clientX - rect.left - state.panX) / state.zoom,
					y: (e.clientY - rect.top - state.panY) / state.zoom,
				};
				renderConnections();
			});
		});

		// Input port drop
		el.querySelectorAll('.ah-port-in').forEach((portEl) => {
			portEl.addEventListener('mouseup', (e) => {
				e.stopPropagation();
				if (state.connectingFrom && state.connectingFrom.nodeId !== node.id) {
					const exists = wf.connections.some(
						(c) =>
							c.from === state.connectingFrom.nodeId &&
							c.fromPort === state.connectingFrom.port &&
							c.to === node.id,
					);
					if (!exists) {
						pushUndoSnapshot();
						wf.connections.push({
							id: uid('conn'),
							from: state.connectingFrom.nodeId,
							fromPort: state.connectingFrom.port,
							to: node.id,
						});
						wf.updatedAt = new Date().toISOString();
						saveToStorage();
						toast('Nodes connected!', 'success');
					}
				}
				state.connectingFrom = null;
				renderConnections();
			});
		});

		layer.appendChild(el);
	}

	renderNotes();
	renderConnections();
}

function deleteNodeById(id) {
	const wf = currentWorkflow();
	pushUndoSnapshot();
	wf.nodes = wf.nodes.filter((n) => n.id !== id);
	wf.connections = wf.connections.filter((c) => c.from !== id && c.to !== id);
	if (state.selectedNodeId === id) state.selectedNodeId = null;
	saveToStorage();
	renderNodes();
	toast('Node deleted', 'info');
}

function updateModalPdfDownload(output) {
	const dlBtn = $('#modal-pdf-download');
	if (!dlBtn) return;
	if (output?.downloadDataUri) {
		dlBtn.href = output.downloadDataUri;
		dlBtn.download = output.fileName || 'automation-report.pdf';
		dlBtn.classList.remove('hidden');
	} else {
		dlBtn.classList.add('hidden');
	}
}

let webhookListenerTimer = null;

function stopWebhookListener() {
	if (webhookListenerTimer) {
		clearInterval(webhookListenerTimer);
		webhookListenerTimer = null;
	}
}

function getLiveWebhookUrl(path) {
	const raw = String(path || '/webhook/incoming-event').trim();
	const clean = raw.startsWith('/') ? raw : `/${raw}`;
	const origin = window.location?.origin?.startsWith('http') ? window.location.origin : 'https://automation-helper.vercel.app';
	if (clean.startsWith('/webhook/')) return `${origin}${clean}`;
	return `${origin}/api/webhook?path=${encodeURIComponent(clean)}`;
}

function buildWebhookCurlCommand(node) {
	const p = node.params || {};
	const method = (p.method === 'ANY' ? 'POST' : p.method || 'POST').toUpperCase();
	const url = getLiveWebhookUrl(p.path);
	let queryObj = {};
	let headersObj = {};
	try { queryObj = JSON.parse(p.queryParamsJson || '{}'); } catch { /* ignore */ }
	try { headersObj = JSON.parse(p.headersJson || '{}'); } catch { /* ignore */ }
	const qs = new URLSearchParams(queryObj).toString();
	const fullUrl = qs ? `${url}${url.includes('?') ? '&' : '?'}${qs}` : url;
	const headerFlags = Object.entries(headersObj).map(([k, v]) => `-H "${k}: ${String(v)}"`);
	if (p.authType === 'Bearer Token' && p.authToken) {
		headerFlags.push(`-H "Authorization: Bearer ${p.authToken}"`);
	} else if (p.authType === 'Header Auth' && p.authToken) {
		headerFlags.push(`-H "${p.authHeaderName || 'x-webhook-secret'}: ${p.authToken}"`);
	}
	if (!headerFlags.some((h) => /content-type/i.test(h))) {
		headerFlags.unshift('-H "Content-Type: application/json"');
	}
	const bodyCompact = (p.sampleBody || '{}').replace(/\s+/g, ' ').trim();
	const dataFlag = method === 'GET' ? '' : ` -d '${bodyCompact.replace(/'/g, "\\'")}'`;
	return `curl -X ${method} "${fullUrl}" ${headerFlags.join(' ')}${dataFlag}`;
}

function renderModalIoMeta(inputData, outputData, def) {
	const inMeta = $('#modal-input-meta');
	const outMeta = $('#modal-output-meta');
	if (inMeta) {
		const pills = [];
		if (inputData && typeof inputData === 'object') {
			if (inputData._method || inputData.method) pills.push(`<span class="ah-io-pill method">${escapeHtml(inputData._method || inputData.method)}</span>`);
			if (inputData._webhookPath || inputData.params?.path) pills.push(`<span class="ah-io-pill">${escapeHtml(inputData._webhookPath || inputData.params?.path)}</span>`);
			if (inputData.query && Object.keys(inputData.query).length) pills.push(`<span class="ah-io-pill">Query: ${Object.keys(inputData.query).length}</span>`);
			if (inputData.headers && Object.keys(inputData.headers).length) pills.push(`<span class="ah-io-pill">Headers: ${Object.keys(inputData.headers).length}</span>`);
			if (inputData.authVerified !== undefined) {
				pills.push(`<span class="ah-io-pill ${inputData.authVerified ? 'ok' : ''}">Auth: ${inputData.authVerified ? 'Verified' : 'Failed'}</span>`);
			}
		}
		if (pills.length) {
			inMeta.innerHTML = pills.join('');
			inMeta.classList.remove('hidden');
		} else {
			inMeta.classList.add('hidden');
			inMeta.innerHTML = '';
		}
	}
	if (outMeta) {
		const pills = [];
		if (outputData && typeof outputData === 'object') {
			if (outputData._method || outputData.method) pills.push(`<span class="ah-io-pill method">${escapeHtml(outputData._method || outputData.method)}</span>`);
			if (outputData.statusCode) pills.push(`<span class="ah-io-pill ok">HTTP ${escapeHtml(outputData.statusCode)}</span>`);
			if (outputData.contentType) pills.push(`<span class="ah-io-pill">${escapeHtml(outputData.contentType)}</span>`);
			if (outputData._liveEvent) pills.push('<span class="ah-io-pill ok">Live HTTP Event</span>');
			if (outputData.query && Object.keys(outputData.query).length) pills.push(`<span class="ah-io-pill">Query: ${Object.keys(outputData.query).length}</span>`);
			if (outputData.headers && Object.keys(outputData.headers).length) pills.push(`<span class="ah-io-pill">Headers: ${Object.keys(outputData.headers).length}</span>`);
			if (def?.type === 'webhook-trigger' && outputData.requestId) pills.push(`<span class="ah-io-pill">${escapeHtml(outputData.requestId)}</span>`);
		}
		if (pills.length) {
			outMeta.innerHTML = pills.join('');
			outMeta.classList.remove('hidden');
		} else {
			outMeta.classList.add('hidden');
			outMeta.innerHTML = '';
		}
	}
}

async function runSingleNodeById(nodeId, webhookInput = null) {
	const wf = currentWorkflow();
	const node = wf.nodes.find((n) => n.id === nodeId);
	if (!node) return;
	const inConn = wf.connections.find((c) => c.to === node.id);
	const prevOutput = webhookInput || (inConn ? state.nodeRunData[inConn.from]?.output || {} : {});
	state.nodeRunData[node.id] = { status: 'running' };
	renderNodes();
	try {
		const res = await executeSingleNode(node, prevOutput, {
			vars: getVarsMap(),
			credentials: state.credentials,
			googleAccount: state.googleAccount,
			aiAccount: state.aiAccount,
			webhookInput,
		});
		state.nodeRunData[node.id] = { status: 'success', input: prevOutput, output: res.output, durationMs: res.durationMs };
		renderNodes();
		if (state.inspectingNodeId === node.id) {
			$('#modal-input-json').textContent = prevOutput && Object.keys(prevOutput).length
				? JSON.stringify(prevOutput, null, 2)
				: 'No input data yet.\nRun the workflow or previous node first.';
			$('#modal-output-json').textContent = JSON.stringify(res.output, null, 2);
			updateModalPdfDownload(res.output);
			renderModalIoMeta(prevOutput, res.output, getNodeDef(node.type));
		}
		toast(`"${node.name}" succeeded in ${res.durationMs}ms`, 'success');
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		state.nodeRunData[node.id] = { status: 'error', input: prevOutput, output: { error: msg }, durationMs: 0 };
		renderNodes();
		if (state.inspectingNodeId === node.id) {
			$('#modal-output-json').textContent = JSON.stringify({ error: msg }, null, 2);
			updateModalPdfDownload(null);
			renderModalIoMeta(prevOutput, { error: msg }, getNodeDef(node.type));
		}
		toast(`"${node.name}" failed: ${msg}`, 'error');
	}
}

function escapeHtml(str) {
	return String(str ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/* ==================== NODE LIBRARY DRAWER ==================== */
function renderNodeCatalog(filter = '') {
	const container = $('#node-catalog-list');
	const q = filter.trim().toLowerCase();
	const filtered = NODE_CATALOG.filter(
		(n) =>
			!q ||
			n.name.toLowerCase().includes(q) ||
			n.category.toLowerCase().includes(q) ||
			n.subtitle.toLowerCase().includes(q),
	);

	const grouped = {};
	for (const item of filtered) {
		if (!grouped[item.category]) grouped[item.category] = [];
		grouped[item.category].push(item);
	}

	container.innerHTML = '';
	for (const [category, items] of Object.entries(grouped)) {
		const header = document.createElement('div');
		header.className = 'ah-cat-title';
		header.textContent = `${category} (${items.length})`;
		container.appendChild(header);

		for (const def of items) {
			const row = document.createElement('div');
			row.className = 'ah-catalog-item';
			row.innerHTML = `
				<div class="ah-catalog-icon" style="background:${def.color}">${renderBrandIconHtml(def, 19)}</div>
				<div>
					<div class="ah-catalog-name">${escapeHtml(def.name)}</div>
					<div class="ah-catalog-desc">${escapeHtml(def.subtitle)}</div>
				</div>
			`;
			row.addEventListener('click', () => addNodeToCanvas(def));
			container.appendChild(row);
		}
	}
}

function addNodeToCanvas(def) {
	const wf = currentWorkflow();
	pushUndoSnapshot();
	const lastNode = wf.nodes[wf.nodes.length - 1];
	const x = lastNode ? lastNode.x + 270 : 100;
	const y = lastNode ? lastNode.y : 185;

	const newNode = {
		id: uid('node'),
		type: def.type,
		name: def.name,
		x,
		y,
		params: structuredClone(def.defaultParams || {}),
	};

	wf.nodes.push(newNode);
	if (lastNode && !def.isTrigger) {
		wf.connections.push({
			id: uid('conn'),
			from: lastNode.id,
			fromPort: getNodeDef(lastNode.type).outputs ? 'true' : 'main',
			to: newNode.id,
		});
	}
	wf.updatedAt = new Date().toISOString();
	state.selectedNodeId = newNode.id;
	saveToStorage();
	renderNodes();
	toast(`Added "${def.name}" node`, 'success');
}

/* ==================== 3-COLUMN NODE INSPECTOR MODAL ==================== */
function createWebhookInspectorPanel(node) {
	const panel = document.createElement('div');
	panel.className = 'ah-webhook-panel';
	const p = node.params || {};

	if (node.type === 'respond-webhook') {
		panel.innerHTML = `
			<div class="ah-webhook-panel-head">
				<span>↩️ HTTP Webhook Response Preview</span>
				<span class="ah-pill success">HTTP ${escapeHtml(p.statusCode || '200')}</span>
			</div>
			<div style="font-size:11.5px;color:var(--text-secondary);">
				Content-Type: <code>${escapeHtml(p.contentType || 'application/json')}</code> • Mode: <strong>${escapeHtml(p.respondWith || 'JSON')}</strong>
			</div>
			<div class="ah-webhook-actions">
				<button type="button" class="ah-btn-primary ah-xs-btn btn-preview-wh-resp">▶ Preview Response Output</button>
			</div>
		`;
		panel.querySelector('.btn-preview-wh-resp').addEventListener('click', () => runSingleNodeById(node.id));
		return panel;
	}

	const liveUrl = getLiveWebhookUrl(p.path);
	panel.innerHTML = `
		<div class="ah-webhook-panel-head">
			<span>🔗 Live Webhook Endpoint URL</span>
			<span class="ah-pill neutral wh-listen-status">Ready</span>
		</div>
		<div class="ah-webhook-url-box">${escapeHtml(liveUrl)}</div>
		<div class="ah-webhook-actions">
			<button type="button" class="ah-btn-secondary ah-xs-btn btn-copy-wh-url">📋 Copy URL</button>
			<button type="button" class="ah-btn-secondary ah-xs-btn btn-copy-wh-curl">⌨ Copy cURL</button>
			<button type="button" class="ah-btn-primary ah-xs-btn btn-send-wh-test">⚡ Live HTTP Test</button>
			<button type="button" class="ah-btn-secondary ah-xs-btn btn-listen-wh-event">👂 Listen Event</button>
		</div>
	`;

	const urlBox = panel.querySelector('.ah-webhook-url-box');
	const statusPill = panel.querySelector('.wh-listen-status');
	panel._refreshUrl = () => {
		urlBox.textContent = getLiveWebhookUrl(node.params?.path);
	};

	panel.querySelector('.btn-copy-wh-url').addEventListener('click', async () => {
		await navigator.clipboard?.writeText(getLiveWebhookUrl(node.params?.path));
		toast('Webhook URL copied!', 'success');
	});

	panel.querySelector('.btn-copy-wh-curl').addEventListener('click', async () => {
		await navigator.clipboard?.writeText(buildWebhookCurlCommand(node));
		toast('cURL command copied!', 'success');
	});

	panel.querySelector('.btn-send-wh-test').addEventListener('click', async () => {
		const btn = panel.querySelector('.btn-send-wh-test');
		btn.disabled = true;
		btn.textContent = 'Sending...';
		try {
			const np = node.params || {};
			const method = (np.method === 'ANY' ? 'POST' : np.method || 'POST').toUpperCase();
			let queryObj = {};
			let headersObj = {};
			let bodyData = {};
			try { queryObj = JSON.parse(np.queryParamsJson || '{}'); } catch { /* ignore */ }
			try { headersObj = JSON.parse(np.headersJson || '{}'); } catch { /* ignore */ }
			try { bodyData = JSON.parse(np.sampleBody || '{}'); } catch { bodyData = { raw: np.sampleBody || '' }; }

			if (np.authType === 'Bearer Token' && np.authToken) {
				headersObj.Authorization = `Bearer ${np.authToken}`;
			} else if (np.authType === 'Header Auth' && np.authToken) {
				headersObj[np.authHeaderName || 'x-webhook-secret'] = np.authToken;
			}
			if (!headersObj['Content-Type'] && !headersObj['content-type']) {
				headersObj['Content-Type'] = 'application/json';
			}

			const qs = new URLSearchParams({ path: np.path || '/webhook/incoming-event', ...queryObj }).toString();
			const resp = await fetch(`/api/webhook?${qs}`, {
				method,
				headers: headersObj,
				body: method === 'GET' ? undefined : JSON.stringify(bodyData),
			});
			const respJson = await resp.json().catch(() => ({}));
			if (!resp.ok) {
				throw new Error(respJson.error || `HTTP ${resp.status}`);
			}
			const liveEvent = {
				requestId: respJson.requestId || `wh_${Date.now().toString(36)}`,
				method,
				query: respJson.query || queryObj,
				headers: respJson.headers || headersObj,
				body: respJson.body || bodyData,
				receivedAt: respJson.receivedAt || new Date().toISOString(),
			};
			statusPill.className = 'ah-pill success wh-listen-status';
			statusPill.textContent = `✓ HTTP ${resp.status}`;
			await runSingleNodeById(node.id, liveEvent);
		} catch (err) {
			statusPill.className = 'ah-pill error wh-listen-status';
			statusPill.textContent = '✕ Error';
			toast(`Webhook HTTP Test failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
		} finally {
			btn.disabled = false;
			btn.textContent = '⚡ Live HTTP Test';
		}
	});

	panel.querySelector('.btn-listen-wh-event').addEventListener('click', async () => {
		const listenBtn = panel.querySelector('.btn-listen-wh-event');
		if (webhookListenerTimer) {
			stopWebhookListener();
			listenBtn.textContent = '👂 Listen Event';
			statusPill.className = 'ah-pill neutral wh-listen-status';
			statusPill.textContent = 'Stopped';
			return;
		}
		const np = node.params || {};
		const whPath = np.path || '/webhook/incoming-event';
		const startedIso = new Date().toISOString();
		listenBtn.textContent = '⏹ Stop Listening';
		statusPill.className = 'ah-pill success wh-listen-status';
		statusPill.textContent = 'Listening (30s)...';

		await fetch(`/api/webhook?path=${encodeURIComponent(whPath)}&mode=register`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				method: np.method || 'POST',
				authType: np.authType || 'None',
				authHeaderName: np.authHeaderName || 'x-webhook-secret',
				authToken: np.authToken || '',
			}),
		}).catch(() => {});

		let ticks = 0;
		webhookListenerTimer = setInterval(async () => {
			ticks += 1;
			if (ticks > 20) {
				stopWebhookListener();
				listenBtn.textContent = '👂 Listen Event';
				statusPill.className = 'ah-pill neutral wh-listen-status';
				statusPill.textContent = 'Timed out';
				return;
			}
			try {
				const pollRes = await fetch(`/api/webhook?path=${encodeURIComponent(whPath)}&mode=poll&since=${encodeURIComponent(startedIso)}`);
				const pollJson = await pollRes.json();
				if (pollJson.latest) {
					stopWebhookListener();
					listenBtn.textContent = '👂 Listen Event';
					statusPill.className = 'ah-pill success wh-listen-status';
					statusPill.textContent = '✓ Captured!';
					await runSingleNodeById(node.id, pollJson.latest);
					toast('Live incoming webhook captured!', 'success');
				}
			} catch {
				// retry on next tick
			}
		}, 1500);
	});

	return panel;
}

function openNodeModal(nodeId) {
	stopWebhookListener();
	const wf = currentWorkflow();
	const node = wf.nodes.find((n) => n.id === nodeId);
	if (!node) return;
	const def = getNodeDef(node.type);

	state.inspectingNodeId = nodeId;
	$('#modal-node-icon').style.background = def.color;
	$('#modal-node-icon').innerHTML = renderBrandIconHtml(def, 22);
	$('#modal-node-name').value = node.name;
	$('#modal-node-type').textContent = `${def.category} • ${def.name}`;

	const inConn = wf.connections.find((c) => c.to === nodeId);
	const prevOutput = inConn ? state.nodeRunData[inConn.from]?.output : state.nodeRunData[nodeId]?.input;
	$('#modal-input-json').textContent = prevOutput
		? JSON.stringify(prevOutput, null, 2)
		: 'No input data yet.\nRun the workflow or previous node first.';

	const currOutput = state.nodeRunData[nodeId]?.output;
	$('#modal-output-json').textContent = currOutput
		? JSON.stringify(currOutput, null, 2)
		: 'Click "Test Step" to execute this node and inspect live JSON output.';
	updateModalPdfDownload(currOutput);
	renderModalIoMeta(prevOutput, currOutput, def);

	const form = $('#modal-params-form');
	form.innerHTML = '';
	let webhookPanel = null;
	if (def.type === 'webhook-trigger' || def.type === 'respond-webhook') {
		webhookPanel = createWebhookInspectorPanel(node);
		form.appendChild(webhookPanel);
	}
	const isGoogleNode = def.type === 'google-sheets' || def.type === 'gmail' || def.type.startsWith('int-google');
	const isAiNode = def.type === 'ai-agent' || def.category === 'AI & Artificial Intelligence';
	if (isGoogleNode) {
		form.appendChild(createAccountConnectBanner('google'));
	}
	if (isAiNode) {
		form.appendChild(createAccountConnectBanner('ai'));
	}
	for (const field of def.fields || []) {
		const wrap = document.createElement('label');
		wrap.className = 'ah-field';
		const labelSpan = document.createElement('span');
		labelSpan.textContent = field.label;
		wrap.appendChild(labelSpan);

		let inputEl;
		if (field.type === 'select') {
			inputEl = document.createElement('select');
			for (const opt of field.options || []) {
				const o = document.createElement('option');
				o.value = opt;
				o.textContent = opt;
				if ((node.params?.[field.key] ?? '') === opt) o.selected = true;
				inputEl.appendChild(o);
			}
		} else if (field.type === 'textarea' || field.type === 'code') {
			inputEl = document.createElement('textarea');
			if (field.type === 'code') inputEl.className = 'code-input';
			inputEl.value = node.params?.[field.key] ?? '';
		} else {
			inputEl = document.createElement('input');
			inputEl.type = 'text';
			inputEl.value = node.params?.[field.key] ?? '';
		}

		inputEl.addEventListener('input', () => {
			if (!node.params) node.params = {};
			node.params[field.key] = inputEl.value;
			wf.updatedAt = new Date().toISOString();
			webhookPanel?._refreshUrl?.();
			saveToStorage();
		});

		wrap.appendChild(inputEl);
		form.appendChild(wrap);
	}

	$('#node-modal-backdrop').classList.remove('hidden');
}

function closeNodeModal() {
	stopWebhookListener();
	state.inspectingNodeId = null;
	$('#node-modal-backdrop').classList.add('hidden');
	renderNodes();
}

/* ==================== WORKFLOW EXECUTION ==================== */
async function executeCurrentWorkflow() {
	const wf = currentWorkflow();
	if (wf.nodes.length === 0) return toast('Add at least one node first!', 'error');

	const btn = $('#btn-execute-workflow');
	btn.disabled = true;
	state.nodeRunData = {};
	renderNodes();

	const drawer = $('#execution-drawer');
	drawer.classList.remove('collapsed');
	$('#exec-status-dot').className = 'ah-dot running';
	$('#exec-summary-text').textContent = 'Running workflow...';
	$('#exec-drawer-body').innerHTML = '';

	const startedAt = Date.now();
	let hasError = false;

	const { logs, webhookResponse } = await runWorkflow(
		wf,
		{
			onNodeStart(node) {
				state.nodeRunData[node.id] = { status: 'running' };
				renderNodes();
			},
			onNodeComplete(node, res) {
				state.nodeRunData[node.id] = { status: 'success', output: res.output, durationMs: res.durationMs };
				renderNodes();
				appendExecLog(node.name, 'success', res.durationMs, res.output);
			},
			onNodeError(node, message) {
				hasError = true;
				state.nodeRunData[node.id] = { status: 'error', output: { error: message }, durationMs: 0 };
				renderNodes();
				appendExecLog(node.name, 'error', 0, { error: message });
			},
			onWireActive(connId) {
				const wire = $(`path[data-conn-id="${connId}"]`);
				if (wire) {
					wire.classList.add('active-flow');
					setTimeout(() => wire.classList.remove('active-flow'), 1200);
				}
			},
		},
		{
			vars: getVarsMap(),
			credentials: state.credentials,
			googleAccount: state.googleAccount,
			aiAccount: state.aiAccount,
		},
	);

	if (webhookResponse) {
		const whItem = document.createElement('div');
		whItem.className = 'ah-exec-log-item ah-exec-webhook-card';
		whItem.innerHTML = `
			<div class="ah-exec-log-head">
				<span>↩️ Webhook HTTP Response (Status ${escapeHtml(webhookResponse.status)})</span>
				<span style="color:var(--text-muted)">${escapeHtml(webhookResponse.headers?.['Content-Type'] || 'application/json')}</span>
			</div>
			<div class="ah-exec-log-json">${escapeHtml(JSON.stringify(webhookResponse, null, 2))}</div>
		`;
		$('#exec-drawer-body').appendChild(whItem);
		$('#exec-drawer-body').scrollTop = $('#exec-drawer-body').scrollHeight;
	}

	const totalMs = Date.now() - startedAt;
	$('#exec-status-dot').className = `ah-dot ${hasError ? 'error' : 'success'}`;
	$('#exec-summary-text').textContent = hasError
		? `Completed with errors in ${totalMs}ms`
		: webhookResponse
			? `Succeeded (${logs.length} nodes • Webhook HTTP ${webhookResponse.status}) in ${totalMs}ms`
			: `Succeeded (${logs.length} nodes) in ${totalMs}ms`;

	state.executions.unshift({
		id: uid('exec'),
		workflowId: wf.id,
		workflowName: wf.name,
		status: hasError ? 'error' : 'success',
		durationMs: totalMs,
		nodeCount: logs.length,
		logs,
		timestamp: new Date().toISOString(),
	});
	saveToStorage();

	btn.disabled = false;
	toast(hasError ? 'Workflow finished with an error' : `Workflow executed in ${totalMs}ms!`, hasError ? 'error' : 'success');
}

function appendExecLog(name, status, durationMs, output) {
	const body = $('#exec-drawer-body');
	const item = document.createElement('div');
	item.className = 'ah-exec-log-item';
	item.innerHTML = `
		<div class="ah-exec-log-head">
			<span>${status === 'success' ? '✅' : '❌'} ${escapeHtml(name)}</span>
			<span style="color:var(--text-muted)">${durationMs}ms</span>
		</div>
		<div class="ah-exec-log-json">${escapeHtml(JSON.stringify(output, null, 2))}</div>
	`;
	body.appendChild(item);
	body.scrollTop = body.scrollHeight;
}

/* ==================== FREE KEYLESS AI AGENT STUDIO ==================== */
const DEFAULT_AGENTS = [
	{
		id: 'agent_personal',
		name: 'Sazib Personal AI Agent',
		role: 'Workflow Architect & Automation Assistant',
		language: 'auto',
		tools: ['Web Search', 'URL Scraper', 'Calculator', 'Workflow Builder', 'Content Writer', 'Data Analyzer'],
	},
	{
		id: 'agent_business',
		name: 'Lead & Business Strategist',
		role: 'CRM, Email & Social Growth Specialist',
		language: 'auto',
		tools: ['Workflow Builder', 'Content Writer', 'Calculator', 'Data Analyzer'],
	},
	{
		id: 'agent_research',
		name: 'Live Web Researcher',
		role: 'Web Knowledge & URL Extraction Agent',
		language: 'auto',
		tools: ['Web Search', 'URL Scraper', 'Data Analyzer'],
	},
];

let customAgents = [];
let agentChatHistory = [];

function loadCustomAgents() {
	try {
		customAgents = JSON.parse(localStorage.getItem(STORAGE_KEYS.agents) || '[]');
	} catch {
		customAgents = [];
	}
	if (!Array.isArray(customAgents) || customAgents.length === 0) {
		customAgents = structuredClone(DEFAULT_AGENTS);
		localStorage.setItem(STORAGE_KEYS.agents, JSON.stringify(customAgents));
	}
}

function getCurrentStudioAgentConfig() {
	const tools = Array.from(document.querySelectorAll('#studio-agent-tools input[type="checkbox"]:checked')).map((c) => c.value);
	return {
		agentName: ($('#studio-agent-name')?.value || 'Sazib Personal AI Agent').trim(),
		role: ($('#studio-agent-role')?.value || 'Autonomous Keyless Assistant').trim(),
		language: $('#studio-agent-lang')?.value || 'auto',
		tools,
	};
}

function renderSavedAgentsList() {
	const container = $('#studio-saved-agents');
	if (!container) return;
	loadCustomAgents();
	container.innerHTML = '';

	for (const ag of customAgents) {
		const row = document.createElement('div');
		row.className = 'ah-saved-agent-item';
		row.innerHTML = `
			<div>
				<strong>${escapeHtml(ag.name)}</strong>
				<div style="font-size:11px;color:var(--text-muted)">${escapeHtml(ag.role)}</div>
			</div>
			<span class="ah-pill neutral">${ag.tools.length} tools</span>
		`;
		row.addEventListener('click', () => {
			$('#studio-agent-name').value = ag.name;
			$('#studio-agent-role').value = ag.role;
			$('#studio-agent-lang').value = ag.language || 'auto';
			document.querySelectorAll('#studio-agent-tools input[type="checkbox"]').forEach((cb) => {
				cb.checked = ag.tools.includes(cb.value);
			});
			$('#chat-active-agent-name').textContent = ag.name;
			$('#chat-active-agent-role').textContent = ag.role;
			toast(`Loaded agent "${ag.name}"`, 'info');
		});
		container.appendChild(row);
	}
}

function renderStudioChat() {
	const box = $('#studio-chat-messages');
	if (!box) return;
	if (agentChatHistory.length === 0) {
		agentChatHistory.push({
			sender: 'agent',
			text: 'স্বাগতম! আমি **Automation Helper Free AI Agent** — কোনো API Key ছাড়াই কাজ করি।\n\nআপনি আমাকে:\n• যেকোনো বিষয়ে প্রশ্ন/রিসার্চ করতে পারেন\n• যেকোনো ওয়েবসাইট URL দিয়ে স্ক্র্যাপ করতে বলতে পারেন\n• অঙ্ক বা ROI হিসাব করাতে পারেন\n• নতুন Automation Workflow বানাতে বললে আমি ১ ক্লিকে ক্যানভাসে সেট করে দেব!',
			toolsUsed: ['Ready (Zero API Key)'],
			trace: [],
		});
	}

	box.innerHTML = '';
	for (const msg of agentChatHistory) {
		const el = document.createElement('div');
		el.className = `ah-chat-msg ${msg.sender}`;

		if (msg.sender === 'agent') {
			let html = '';
			if (msg.toolsUsed?.length) {
				html += `<div class="ah-chat-tools-row">${msg.toolsUsed.map((t) => `<span class="ah-pill success">${escapeHtml(t)}</span>`).join('')}</div>`;
			}
			html += `<div>${escapeHtml(msg.text)}</div>`;
			el.innerHTML = html;

			if (msg.generatedWorkflow) {
				const btn = document.createElement('button');
				btn.type = 'button';
				btn.className = 'ah-btn-primary ah-xs-btn';
				btn.style.marginTop = '10px';
				btn.textContent = '🚀 Load Workflow on Canvas';
				btn.addEventListener('click', () => {
					const wf = {
						id: uid('wf'),
						name: msg.generatedWorkflow.name,
						active: false,
						updatedAt: new Date().toISOString(),
						nodes: structuredClone(msg.generatedWorkflow.nodes),
						connections: structuredClone(msg.generatedWorkflow.connections),
						notes: structuredClone(msg.generatedWorkflow.notes || []),
					};
					state.workflows.unshift(wf);
					state.currentWorkflowId = wf.id;
					state.nodeRunData = {};
					saveToStorage();
					renderNodes();
					switchView('editor');
					fitCanvasToDisplay();
					toast(`Loaded "${wf.name}" onto Canvas!`, 'success');
				});
				el.appendChild(btn);
			}

			if (msg.trace?.length) {
				const traceDiv = document.createElement('div');
				traceDiv.className = 'ah-chat-trace';
				traceDiv.textContent = msg.trace.join('\n');
				el.appendChild(traceDiv);
			}
		} else {
			el.textContent = msg.text;
		}
		box.appendChild(el);
	}
	box.scrollTop = box.scrollHeight;
}

function renderAiAgentStudio() {
	renderSavedAgentsList();
	renderStudioChat();
	renderAiStudioLoginState();
}

async function sendAgentStudioMessage(promptText) {
	const text = String(promptText || '').trim();
	if (!text) return;

	const cfg = getCurrentStudioAgentConfig();
	$('#chat-active-agent-name').textContent = cfg.agentName;
	$('#chat-active-agent-role').textContent = cfg.role;

	agentChatHistory.push({ sender: 'user', text });
	renderStudioChat();

	const sendBtn = $('#btn-studio-send');
	if (sendBtn) {
		sendBtn.disabled = true;
		sendBtn.textContent = 'Thinking...';
	}

	let res;
	try {
		const apiRes = await fetch('/api/free-ai-agent', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ ...cfg, prompt: text }),
		});
		if (apiRes.ok) {
			res = await apiRes.json();
		}
	} catch {
		// fallback to client-side keyless engine below
	}

	if (!res) {
		res = await runKeylessAiAgent({ ...cfg, prompt: text });
	}

	agentChatHistory.push({
		sender: 'agent',
		text: res.reply,
		toolsUsed: res.toolsUsed || ['Free Keyless AI'],
		trace: res.reasoningTrace || [],
		generatedWorkflow: res.generatedWorkflow || null,
	});
	renderStudioChat();

	if (sendBtn) {
		sendBtn.disabled = false;
		sendBtn.textContent = 'Send ▶';
	}
}

/* ==================== SERVICES HUB (15 CORE SERVICES) ==================== */
const serviceTestCache = {};

async function testSingleService(svc) {
	const def = getNodeDef(svc.nodeType);
	const sampleInput = {
		user: 'Sazib',
		name: 'Tariq Hasan',
		email: 'tariq@business.io',
		topic: 'Monthly Automation Report',
		message: 'Great service! I want to track my order #ORD-5021.',
		priority: 'high',
		items: [120, 45, 300, 120, 85],
	};
	const testNode = {
		id: `test_${svc.id}`,
		type: def.type,
		name: svc.title,
		params: structuredClone(def.defaultParams || {}),
	};
	const res = await executeSingleNode(testNode, sampleInput, {
		vars: getVarsMap(),
		credentials: state.credentials,
		googleAccount: state.googleAccount,
		aiAccount: state.aiAccount,
	});
	serviceTestCache[svc.id] = { status: 'PASS', durationMs: res.durationMs, output: res.output };
	return serviceTestCache[svc.id];
}

function renderServicesHub() {
	const grid = $('#services-hub-grid');
	if (!grid) return;
	grid.innerHTML = '';

	for (const svc of SERVICE_DIRECTORY) {
		const cached = serviceTestCache[svc.id];
		const card = document.createElement('div');
		card.className = 'ah-card';
		card.innerHTML = `
			<div class="ah-card-top">
				<div style="display:flex;align-items:center;gap:10px;">
					<div class="ah-catalog-icon" style="background:${svc.color}">${renderBrandIconHtml(getNodeDef(svc.nodeType), 19)}</div>
					<div>
						<div class="ah-card-title">${escapeHtml(svc.title)}</div>
						<div style="font-size:12px;color:#22d3ee;font-weight:600">${escapeHtml(svc.bnTitle)}</div>
					</div>
				</div>
				<span class="ah-pill ${cached ? (cached.status === 'PASS' ? 'success' : 'error') : 'neutral'}">
					${cached ? (cached.status === 'PASS' ? `✓ ${cached.durationMs}ms` : '✕ FAIL') : 'Ready'}
				</span>
			</div>
			<div class="ah-card-meta">${escapeHtml(svc.description)}</div>
			${cached ? `<pre class="ah-json-viewer" style="max-height:95px;padding:8px;border-radius:8px;background:var(--bg-input);font-size:11px;">${escapeHtml(JSON.stringify(cached.output, null, 2).slice(0, 320))}</pre>` : ''}
			<div class="ah-card-actions">
				<button class="ah-btn-primary btn-add-svc">+ Add to Canvas</button>
				<button class="ah-btn-secondary btn-test-svc">▶ Test Service</button>
			</div>
		`;

		card.querySelector('.btn-add-svc').addEventListener('click', () => {
			const def = getNodeDef(svc.nodeType);
			addNodeToCanvas(def);
			switchView('editor');
		});

		card.querySelector('.btn-test-svc').addEventListener('click', async () => {
			try {
				await testSingleService(svc);
				toast(`${svc.title} passed!`, 'success');
			} catch (err) {
				serviceTestCache[svc.id] = { status: 'FAIL', durationMs: 0, output: { error: err instanceof Error ? err.message : String(err) } };
				toast(`${svc.title} failed!`, 'error');
			}
			renderServicesHub();
		});

		grid.appendChild(card);
	}
}

/* ==================== INTEGRATIONS DIRECTORY (9 CATEGORIES) ==================== */
let selectedIntCategory = 'ALL';
const integrationTestCache = {};

async function testSingleIntegration(entry) {
	const def = getNodeDef(entry.type);
	const sampleInput = { user: 'Sazib', topic: `${entry.name} Test`, name: 'Tariq Hasan', email: 'tariq@business.io' };
	const testNode = {
		id: `test_${entry.type}`,
		type: def.type,
		name: entry.name,
		params: structuredClone(def.defaultParams || {}),
	};
	const res = await executeSingleNode(testNode, sampleInput, {
		vars: getVarsMap(),
		credentials: state.credentials,
		googleAccount: state.googleAccount,
		aiAccount: state.aiAccount,
	});
	integrationTestCache[entry.type] = { status: 'PASS', durationMs: res.durationMs, output: res.output };
	return integrationTestCache[entry.type];
}

function renderIntegrationsHub() {
	const tabs = $('#integrations-category-tabs');
	const grid = $('#integrations-hub-grid');
	if (!tabs || !grid) return;

	if ($('#badge-integrations')) {
		$('#badge-integrations').textContent = String(INTEGRATION_DIRECTORY.length);
	}

	const q = ($('#integrations-search')?.value || '').trim().toLowerCase();

	tabs.innerHTML = '';
	const allBtn = document.createElement('button');
	allBtn.className = `ah-cat-tab ${selectedIntCategory === 'ALL' ? 'active' : ''}`;
	allBtn.textContent = `All (${INTEGRATION_DIRECTORY.length})`;
	allBtn.addEventListener('click', () => { selectedIntCategory = 'ALL'; renderIntegrationsHub(); });
	tabs.appendChild(allBtn);

	for (const cat of INTEGRATION_CATEGORIES) {
		const count = INTEGRATION_DIRECTORY.filter((i) => i.category === cat).length;
		const btn = document.createElement('button');
		btn.className = `ah-cat-tab ${selectedIntCategory === cat ? 'active' : ''}`;
		btn.textContent = `${cat} (${count})`;
		btn.addEventListener('click', () => { selectedIntCategory = cat; renderIntegrationsHub(); });
		tabs.appendChild(btn);
	}

	const visible = INTEGRATION_DIRECTORY.filter((item) => {
		const catOk = selectedIntCategory === 'ALL' || item.category === selectedIntCategory;
		const qOk = !q || item.name.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
		return catOk && qOk;
	});

	grid.innerHTML = '';
	for (const entry of visible) {
		const cached = integrationTestCache[entry.type];
		const card = document.createElement('div');
		card.className = 'ah-card';
		card.innerHTML = `
			<div class="ah-card-top">
				<div style="display:flex;align-items:center;gap:10px;">
					<div class="ah-catalog-icon" style="background:${entry.color}">${renderBrandIconHtml(entry, 19)}</div>
					<div>
						<div class="ah-card-title">${escapeHtml(entry.name)}</div>
						<div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(entry.subtitle)}</div>
					</div>
				</div>
				<span class="ah-pill ${cached ? (cached.status === 'PASS' ? 'success' : 'error') : 'neutral'}">
					${cached ? (cached.status === 'PASS' ? `✓ ${cached.durationMs}ms` : '✕ FAIL') : 'Ready'}
				</span>
			</div>
			<div style="font-size:11px;color:#22d3ee;font-weight:600">${escapeHtml(entry.category)}</div>
			${cached ? `<pre class="ah-json-viewer" style="max-height:85px;padding:8px;border-radius:8px;background:var(--bg-input);font-size:11px;">${escapeHtml(JSON.stringify(cached.output, null, 2).slice(0, 260))}</pre>` : ''}
			<div class="ah-card-actions">
				<button class="ah-btn-primary btn-add-int">+ Add to Canvas</button>
				<button class="ah-btn-secondary btn-test-int">▶ Test</button>
			</div>
		`;
		card.querySelector('.btn-add-int').addEventListener('click', () => {
			addNodeToCanvas(getNodeDef(entry.type));
			switchView('editor');
		});
		card.querySelector('.btn-test-int').addEventListener('click', async () => {
			try {
				await testSingleIntegration(entry);
				toast(`${entry.name} passed!`, 'success');
			} catch {
				integrationTestCache[entry.type] = { status: 'FAIL', durationMs: 0, output: { error: 'Failed' } };
				toast(`${entry.name} failed!`, 'error');
			}
			renderIntegrationsHub();
		});
		grid.appendChild(card);
	}
}

/* ==================== LIVE WORKFLOW SCHEDULER ==================== */
const activeTimers = new Map();

function syncSchedulers() {
	for (const timerId of activeTimers.values()) clearInterval(timerId);
	activeTimers.clear();

	for (const wf of state.workflows) {
		if (!wf.active) continue;
		const schedNode = wf.nodes.find((n) => n.type === 'schedule-trigger' && n.params?.autoRunEnabled !== 'false');
		if (!schedNode) continue;

		const secs = Math.max(10, Number(schedNode.params?.intervalSeconds) || 30);
		const timerId = setInterval(async () => {
			const { logs } = await runWorkflow(wf, {}, {
				vars: getVarsMap(),
				credentials: state.credentials,
				googleAccount: state.googleAccount,
				aiAccount: state.aiAccount,
			});
			state.executions.unshift({
				id: uid('exec'),
				workflowId: wf.id,
				workflowName: `${wf.name} (Scheduled)`,
				status: logs.some((l) => l.status === 'error') ? 'error' : 'success',
				durationMs: logs.reduce((s, l) => s + l.durationMs, 0),
				nodeCount: logs.length,
				logs,
				timestamp: new Date().toISOString(),
			});
			saveToStorage();
			toast(`Scheduled run completed for "${wf.name}"`, 'info');
		}, secs * 1000);
		activeTimers.set(wf.id, timerId);
	}
}

/* ==================== SECONDARY VIEWS ==================== */
function renderWorkflowsView() {
	const grid = $('#workflows-grid');
	grid.innerHTML = '';
	for (const wf of state.workflows) {
		const card = document.createElement('div');
		card.className = 'ah-card';
		card.innerHTML = `
			<div class="ah-card-top">
				<div class="ah-card-title">${escapeHtml(wf.name)}</div>
				<span class="ah-pill ${wf.active ? 'success' : 'neutral'}">${wf.active ? 'Active' : 'Inactive'}</span>
			</div>
			<div class="ah-card-meta">
				${wf.nodes.length} nodes • ${wf.connections.length} connections<br/>
				Updated ${new Date(wf.updatedAt).toLocaleString()}
			</div>
			<div class="ah-card-actions">
				<button class="ah-btn-primary btn-open-wf">Open Editor</button>
				<button class="ah-btn-ghost btn-del-wf">Delete</button>
			</div>
		`;
		card.querySelector('.btn-open-wf').addEventListener('click', () => {
			state.currentWorkflowId = wf.id;
			state.nodeRunData = {};
			state.undoStack = [];
			state.redoStack = [];
			renderNodes();
			switchView('editor');
		});
		card.querySelector('.btn-del-wf').addEventListener('click', () => {
			if (state.workflows.length <= 1) return toast('At least one workflow must remain.', 'error');
			state.workflows = state.workflows.filter((w) => w.id !== wf.id);
			if (state.currentWorkflowId === wf.id) state.currentWorkflowId = state.workflows[0].id;
			saveToStorage();
			renderWorkflowsView();
			renderNodes();
			toast('Workflow deleted', 'info');
		});
		grid.appendChild(card);
	}
}

function renderExecutionsView() {
	const list = $('#executions-list');
	if (state.executions.length === 0) {
		list.innerHTML = '<div style="padding:28px;text-align:center;color:var(--text-muted)">No executions recorded yet. Run a workflow from the Canvas Editor!</div>';
		return;
	}
	list.innerHTML = '';
	for (const ex of state.executions) {
		const wrap = document.createElement('div');
		wrap.style.borderBottom = '1px solid var(--border-subtle)';
		const row = document.createElement('div');
		row.className = 'ah-exec-row';
		row.style.cursor = 'pointer';
		row.innerHTML = `
			<div>
				<strong>${escapeHtml(ex.workflowName)}</strong>
				<div style="font-size:12px;color:var(--text-muted)">${new Date(ex.timestamp).toLocaleString()} • ${ex.nodeCount} nodes • Click to inspect JSON</div>
			</div>
			<div style="display:flex;align-items:center;gap:12px">
				<span style="font-size:12.5px;color:var(--text-secondary)">${ex.durationMs}ms</span>
				<span class="ah-pill ${ex.status === 'success' ? 'success' : 'error'}">${ex.status.toUpperCase()}</span>
			</div>
		`;
		const details = document.createElement('pre');
		details.className = 'ah-json-viewer';
		details.style.display = 'none';
		details.style.background = 'var(--bg-input)';
		details.style.maxHeight = '240px';
		details.textContent = JSON.stringify(ex.logs || [], null, 2);

		row.addEventListener('click', () => {
			details.style.display = details.style.display === 'none' ? 'block' : 'none';
		});

		wrap.appendChild(row);
		wrap.appendChild(details);
		list.appendChild(wrap);
	}
}

function renderAiStudioLoginState() {
	const pill = $('#ai-studio-login-pill');
	const btn = $('#btn-ai-studio-login');
	if (!pill) return;
	if (state.aiAccount) {
		const modeLabel = state.aiAccount.provider === 'keyless' ? 'Keyless Free' : state.aiAccount.provider.toUpperCase();
		pill.className = 'ah-pill success';
		pill.textContent = `✓ ${state.aiAccount.email} (${modeLabel})`;
		if (btn) btn.textContent = '⚙ AI Account';
	} else {
		pill.className = 'ah-pill neutral';
		pill.textContent = 'Keyless Mode (Guest)';
		if (btn) btn.textContent = '🤖 Sign in AI Agent';
	}
}

function createAccountConnectBanner(kind) {
	const banner = document.createElement('div');
	banner.className = 'ah-account-connect-banner';
	if (kind === 'google') {
		const connected = Boolean(state.googleAccount);
		const iconHtml = renderBrandIconHtml({ type: 'int-google-sheets', category: 'Google Workspace', name: 'Google' }, 18);
		banner.innerHTML = `
			<div style="display:flex;align-items:center;gap:10px;min-width:0;">
				<div class="ah-catalog-icon" style="background:#ffffff;border:1px solid var(--border);">${iconHtml}</div>
				<div style="min-width:0;">
					<div style="font-size:12.5px;font-weight:700;color:var(--text-primary);">${connected ? 'Google Account Connected' : 'Google Account Login'}</div>
					<div style="font-size:11.5px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${connected ? escapeHtml(`${state.googleAccount.email}${state.googleAccount.appsScriptUrl ? ' • Live Apps Script' : state.googleAccount.oauthToken ? ' • OAuth Token' : ' • Workspace Sync'}`) : 'Google Sheets ও Workspace চালাতে লগইন করুন'}</div>
				</div>
			</div>
			<button type="button" class="ah-btn-secondary ah-xs-btn">${connected ? 'Manage' : 'Sign in Google'}</button>
		`;
		banner.querySelector('button').addEventListener('click', () => openGoogleLoginModal());
		return banner;
	}

	const connected = Boolean(state.aiAccount);
	const iconHtml = renderBrandIconHtml({ type: 'ai-agent', category: 'AI', name: 'AI Agent' }, 18);
	const modeLabel = connected
		? (state.aiAccount.provider === 'keyless' ? 'Free Keyless AI (No API Key)' : `${state.aiAccount.provider.toUpperCase()} Connected`)
		: 'Free Keyless AI অথবা API Provider লগইন করুন';
	banner.innerHTML = `
		<div style="display:flex;align-items:center;gap:10px;min-width:0;">
			<div class="ah-catalog-icon" style="background:linear-gradient(135deg,#0891b2,#6366f1);">${iconHtml}</div>
			<div style="min-width:0;">
				<div style="font-size:12.5px;font-weight:700;color:var(--text-primary);">${connected ? `AI Agent: ${escapeHtml(state.aiAccount.email)}` : 'AI Agent Account Login'}</div>
				<div style="font-size:11.5px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(modeLabel)}</div>
			</div>
		</div>
		<button type="button" class="ah-btn-secondary ah-xs-btn">${connected ? 'Manage' : 'Sign in AI Agent'}</button>
	`;
	banner.querySelector('button').addEventListener('click', () => openAiLoginModal());
	return banner;
}

function toggleAiKeyField() {
	const prov = $('#ai-login-provider')?.value || 'keyless';
	const wrap = $('#ai-login-key-wrap');
	if (wrap) {
		wrap.style.display = prov === 'keyless' ? 'none' : 'flex';
	}
}

function openGoogleLoginModal() {
	const emailEl = $('#google-login-email');
	const nameEl = $('#google-login-name');
	const tokenEl = $('#google-login-token');
	const scriptEl = $('#google-login-script-url');
	const disBtn = $('#btn-google-disconnect');
	if (emailEl) emailEl.value = state.googleAccount?.email || state.currentUser?.email || '';
	if (nameEl) nameEl.value = state.googleAccount?.name || state.currentUser?.name || '';
	if (tokenEl) tokenEl.value = state.googleAccount?.oauthToken || '';
	if (scriptEl) scriptEl.value = state.googleAccount?.appsScriptUrl || '';
	if (disBtn) disBtn.classList.toggle('hidden', !state.googleAccount);
	$('#google-auth-modal-backdrop')?.classList.remove('hidden');
}

function closeGoogleLoginModal() {
	$('#google-auth-modal-backdrop')?.classList.add('hidden');
}

function openAiLoginModal() {
	const emailEl = $('#ai-login-email');
	const provEl = $('#ai-login-provider');
	const keyEl = $('#ai-login-apikey');
	const disBtn = $('#btn-ai-disconnect');
	if (emailEl) emailEl.value = state.aiAccount?.email || state.currentUser?.email || 'personal-agent@automation-helper.app';
	if (provEl) provEl.value = state.aiAccount?.provider || 'keyless';
	if (keyEl) keyEl.value = state.aiAccount?.apiKey || '';
	if (disBtn) disBtn.classList.toggle('hidden', !state.aiAccount);
	toggleAiKeyField();
	$('#ai-auth-modal-backdrop')?.classList.remove('hidden');
}

function closeAiLoginModal() {
	$('#ai-auth-modal-backdrop')?.classList.add('hidden');
}

function renderConnectedAccountsBar() {
	const bar = $('#connected-accounts-bar');
	if (!bar) return;
	bar.innerHTML = '';

	const gWrap = document.createElement('div');
	gWrap.className = 'ah-card';
	const gConnected = Boolean(state.googleAccount);
	gWrap.innerHTML = `
		<div class="ah-card-top">
			<div style="display:flex;align-items:center;gap:10px;">
				<div class="ah-catalog-icon" style="background:#ffffff;border:1px solid var(--border);">${renderBrandIconHtml({ type: 'int-google-sheets', name: 'Google' }, 19)}</div>
				<div>
					<div class="ah-card-title">Google Account (Sheets & Workspace)</div>
					<div style="font-size:12px;color:var(--text-muted)">${gConnected ? escapeHtml(state.googleAccount.email) : 'Not connected yet'}</div>
				</div>
			</div>
			<span class="ah-pill ${gConnected ? 'success' : 'neutral'}">${gConnected ? '✓ Connected' : 'Guest'}</span>
		</div>
		<div class="ah-card-actions" style="margin-top:10px;">
			<button type="button" class="ah-btn-primary ah-xs-btn btn-manage-google">${gConnected ? 'Update / Switch' : 'Sign in with Google'}</button>
			${gConnected ? '<button type="button" class="ah-btn-danger ah-xs-btn btn-logout-google">Disconnect</button>' : ''}
		</div>
	`;
	gWrap.querySelector('.btn-manage-google').addEventListener('click', openGoogleLoginModal);
	gWrap.querySelector('.btn-logout-google')?.addEventListener('click', () => {
		state.googleAccount = null;
		saveToStorage();
		renderConnectedAccountsBar();
		toast('Google Account disconnected', 'info');
	});
	bar.appendChild(gWrap);

	const aWrap = document.createElement('div');
	aWrap.className = 'ah-card';
	const aConnected = Boolean(state.aiAccount);
	aWrap.innerHTML = `
		<div class="ah-card-top">
			<div style="display:flex;align-items:center;gap:10px;">
				<div class="ah-catalog-icon" style="background:linear-gradient(135deg,#0891b2,#6366f1);">${renderBrandIconHtml({ type: 'ai-agent', name: 'AI Agent' }, 19)}</div>
				<div>
					<div class="ah-card-title">AI Agent Account</div>
					<div style="font-size:12px;color:var(--text-muted)">${aConnected ? escapeHtml(`${state.aiAccount.email} • ${state.aiAccount.provider}`) : 'Free Keyless Guest Mode'}</div>
				</div>
			</div>
			<span class="ah-pill ${aConnected ? 'success' : 'neutral'}">${aConnected ? '✓ Active' : 'Guest'}</span>
		</div>
		<div class="ah-card-actions" style="margin-top:10px;">
			<button type="button" class="ah-btn-primary ah-xs-btn btn-manage-ai">${aConnected ? 'Manage AI Login' : 'Sign in AI Agent'}</button>
			${aConnected ? '<button type="button" class="ah-btn-danger ah-xs-btn btn-logout-ai">Disconnect</button>' : ''}
		</div>
	`;
	aWrap.querySelector('.btn-manage-ai').addEventListener('click', openAiLoginModal);
	aWrap.querySelector('.btn-logout-ai')?.addEventListener('click', () => {
		state.aiAccount = null;
		saveToStorage();
		renderConnectedAccountsBar();
		renderAiStudioLoginState();
		toast('AI Agent account disconnected', 'info');
	});
	bar.appendChild(aWrap);
}

function renderCredentialsView() {
	renderConnectedAccountsBar();
	const grid = $('#credentials-list');
	if (state.credentials.length === 0) {
		grid.innerHTML = '<div class="ah-card"><div class="ah-card-meta">No credentials saved yet. Click <strong>+ Add Credential</strong> to store an OpenAI, Gemini, Telegram, or HTTP Bearer key locally.</div></div>';
		return;
	}
	grid.innerHTML = '';
	for (const cred of state.credentials) {
		const card = document.createElement('div');
		card.className = 'ah-card';
		card.innerHTML = `
			<div class="ah-card-top">
				<div class="ah-card-title">🔑 ${escapeHtml(cred.name)}</div>
				<span class="ah-pill neutral">${escapeHtml(cred.type)}</span>
			</div>
			<div class="ah-card-meta">Token: ••••••••••••${escapeHtml(cred.value.slice(-4))}</div>
			<div class="ah-card-actions">
				<button class="ah-btn-danger btn-del-cred">Remove</button>
			</div>
		`;
		card.querySelector('.btn-del-cred').addEventListener('click', () => {
			state.credentials = state.credentials.filter((c) => c.id !== cred.id);
			saveToStorage();
			renderCredentialsView();
			toast('Credential removed', 'info');
		});
		grid.appendChild(card);
	}
}

function renderVariablesView() {
	const list = $('#variables-list');
	if (!list) return;
	if (state.variables.length === 0) {
		list.innerHTML = '<div style="padding:24px;text-align:center;color:var(--text-muted)">No global variables yet.</div>';
		return;
	}
	list.innerHTML = '';
	for (const v of state.variables) {
		const row = document.createElement('div');
		row.className = 'ah-exec-row';
		row.innerHTML = `
			<div style="font-family:'JetBrains Mono',monospace;font-size:13px">
				<strong style="color:#a78bfa">{{ $vars.${escapeHtml(v.key)} }}</strong>
				<span style="margin-left:14px;color:var(--text-secondary)">= ${escapeHtml(v.value)}</span>
			</div>
			<button class="ah-btn-danger btn-del-var">Delete</button>
		`;
		row.querySelector('.btn-del-var').addEventListener('click', () => {
			state.variables = state.variables.filter((x) => x.id !== v.id);
			saveToStorage();
			renderVariablesView();
			toast('Variable deleted', 'info');
		});
		list.appendChild(row);
	}
}

function renderTemplatesView() {
	const grid = $('#templates-grid');
	grid.innerHTML = '';
	for (const tpl of TEMPLATES) {
		const card = document.createElement('div');
		card.className = 'ah-card';
		card.innerHTML = `
			<div class="ah-card-top">
				<div class="ah-card-title">${escapeHtml(tpl.name)}</div>
				<span class="ah-pill success">${escapeHtml(tpl.category)}</span>
			</div>
			<div class="ah-card-meta">${escapeHtml(tpl.description)}</div>
			<div class="ah-card-actions">
				<button class="ah-btn-primary btn-use-tpl">Use Template</button>
			</div>
		`;
		card.querySelector('.btn-use-tpl').addEventListener('click', () => {
			const wf = {
				id: uid('wf'),
				name: tpl.name,
				active: false,
				updatedAt: new Date().toISOString(),
				nodes: structuredClone(tpl.nodes),
				connections: structuredClone(tpl.connections),
				notes: structuredClone(tpl.notes || []),
			};
			state.workflows.unshift(wf);
			state.currentWorkflowId = wf.id;
			state.nodeRunData = {};
			saveToStorage();
			renderNodes();
			switchView('editor');
			toast(`Loaded template "${tpl.name}"`, 'success');
		});
		grid.appendChild(card);
	}
}

/* ==================== INITIALIZATION & EVENTS ==================== */
function createNewWorkflow() {
	const wf = {
		id: uid('wf'),
		name: `Untitled Automation ${state.workflows.length + 1}`,
		active: false,
		updatedAt: new Date().toISOString(),
		nodes: [
			{
				id: uid('node'),
				type: 'manual-trigger',
				name: 'Manual Trigger',
				x: 120,
				y: 190,
				params: structuredClone(getNodeDef('manual-trigger').defaultParams),
			},
		],
		connections: [],
		notes: [],
	};
	state.workflows.unshift(wf);
	state.currentWorkflowId = wf.id;
	state.nodeRunData = {};
	saveToStorage();
	renderNodes();
	switchView('editor');
	$('#node-drawer').classList.remove('closed');
	toast('New workflow created!', 'success');
}

function setupEvents() {
	$('#btn-collapse-sidebar').addEventListener('click', () => $('#sidebar').classList.toggle('collapsed'));
	$('#btn-mobile-menu')?.addEventListener('click', openMobileSidebar);
	$('#btn-mobile-menu-page')?.addEventListener('click', openMobileSidebar);
	$('#sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);
	$$('.ah-nav-item[data-view]').forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));

	// Day / Night Mode controls
	applyTheme(localStorage.getItem(STORAGE_KEYS.theme) || 'dark');
	$('#btn-theme-day')?.addEventListener('click', () => {
		applyTheme('light');
		toast('Switched to Day Mode ☀️', 'info');
	});
	$('#btn-theme-night')?.addEventListener('click', () => {
		applyTheme('dark');
		toast('Switched to Night Mode 🌙', 'info');
	});
	const toggleDayNight = () => {
		const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
		applyTheme(next);
		toast(next === 'light' ? 'Switched to Day Mode ☀️' : 'Switched to Night Mode 🌙', 'info');
	};
	$('#btn-topbar-theme')?.addEventListener('click', toggleDayNight);
	$('#btn-mobile-theme')?.addEventListener('click', toggleDayNight);
	$('#btn-settings-theme')?.addEventListener('click', toggleDayNight);

	// Sign In / Sign Up Modal controls
	$('#btn-open-signin')?.addEventListener('click', () => openAuthModal('signin'));
	$('#btn-open-signup')?.addEventListener('click', () => openAuthModal('signup'));
	$('#btn-mobile-auth')?.addEventListener('click', () => {
		if (!state.currentUser) openAuthModal('signin');
		else switchView('settings');
	});
	$('#btn-sidebar-signin')?.addEventListener('click', () => openAuthModal('signin'));
	$('#btn-sidebar-signup')?.addEventListener('click', () => openAuthModal('signup'));
	$('#btn-settings-signin')?.addEventListener('click', () => openAuthModal('signin'));
	$('#btn-settings-signup')?.addEventListener('click', () => openAuthModal('signup'));
	$('#sidebar-user-card')?.addEventListener('click', () => {
		if (!state.currentUser) openAuthModal('signin');
		else switchView('settings');
	});

	$('#btn-topbar-signout')?.addEventListener('click', signOutUser);
	$('#btn-sidebar-signout')?.addEventListener('click', signOutUser);
	$('#btn-settings-signout')?.addEventListener('click', signOutUser);

	$('#btn-close-auth-modal')?.addEventListener('click', closeAuthModal);
	$('#auth-modal-backdrop')?.addEventListener('click', (e) => {
		if (e.target.id === 'auth-modal-backdrop') closeAuthModal();
	});
	$('#tab-signin')?.addEventListener('click', () => setAuthTab('signin'));
	$('#tab-signup')?.addEventListener('click', () => setAuthTab('signup'));
	$('#link-to-signup')?.addEventListener('click', () => setAuthTab('signup'));
	$('#link-to-signin')?.addEventListener('click', () => setAuthTab('signin'));

	// Handle Sign Up submission
	$('#signup-form')?.addEventListener('submit', async (e) => {
		e.preventDefault();
		const errEl = $('#signup-error');
		errEl.classList.add('hidden');

		const name = $('#signup-name').value.trim();
		const email = $('#signup-email').value.trim().toLowerCase();
		const password = $('#signup-password').value;
		const confirm = $('#signup-confirm').value;

		if (!name) {
			errEl.textContent = 'Please enter your full name.';
			return errEl.classList.remove('hidden');
		}
		if (password.length < 6) {
			errEl.textContent = 'Password must be at least 6 characters.';
			return errEl.classList.remove('hidden');
		}
		if (password !== confirm) {
			errEl.textContent = 'Passwords do not match.';
			return errEl.classList.remove('hidden');
		}
		if (state.users.some((u) => u.email === email)) {
			errEl.textContent = 'An account with this email already exists. Please Sign In.';
			return errEl.classList.remove('hidden');
		}

		const passwordHash = await hashPassword(password);
		const newUser = { id: uid('usr'), name, email, passwordHash, createdAt: new Date().toISOString() };
		state.users.push(newUser);
		localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(state.users));

		state.currentUser = { id: newUser.id, name: newUser.name, email: newUser.email };
		localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(state.currentUser));

		$('#signup-form').reset();
		closeAuthModal();
		renderAuthState();
		toast(`Welcome to Automation Helper, ${name}!`, 'success');
	});

	// Handle Sign In submission
	$('#signin-form')?.addEventListener('submit', async (e) => {
		e.preventDefault();
		const errEl = $('#signin-error');
		errEl.classList.add('hidden');

		const email = $('#signin-email').value.trim().toLowerCase();
		const password = $('#signin-password').value;
		const passwordHash = await hashPassword(password);

		const matched = state.users.find((u) => u.email === email && u.passwordHash === passwordHash);
		if (!matched) {
			errEl.textContent = 'Invalid email or password. Please check your credentials or Sign Up.';
			return errEl.classList.remove('hidden');
		}

		state.currentUser = { id: matched.id, name: matched.name, email: matched.email };
		localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(state.currentUser));

		$('#signin-form').reset();
		closeAuthModal();
		renderAuthState();
		toast(`Welcome back, ${matched.name}!`, 'success');
	});

	$('#btn-new-workflow').addEventListener('click', createNewWorkflow);
	$('#btn-new-workflow-page').addEventListener('click', createNewWorkflow);

	$('#workflow-name-input').addEventListener('input', (e) => {
		const wf = currentWorkflow();
		wf.name = e.target.value;
		wf.updatedAt = new Date().toISOString();
		saveToStorage();
	});

	$('#workflow-active-toggle').addEventListener('change', (e) => {
		const wf = currentWorkflow();
		wf.active = e.target.checked;
		$('#active-label').textContent = wf.active ? 'Active' : 'Inactive';
		saveToStorage();
		syncSchedulers();
		toast(wf.active ? 'Workflow Activated' : 'Workflow Deactivated', 'info');
	});

	$('#btn-save-workflow').addEventListener('click', () => {
		saveToStorage();
		toast('Workflow saved!', 'success');
	});

	$('#btn-add-node').addEventListener('click', () => $('#node-drawer').classList.toggle('closed'));
	$('#btn-close-node-drawer').addEventListener('click', () => $('#node-drawer').classList.add('closed'));
	$('#node-search-input').addEventListener('input', (e) => renderNodeCatalog(e.target.value));
	$('#btn-execute-workflow').addEventListener('click', executeCurrentWorkflow);
	$('#exec-drawer-toggle').addEventListener('click', () => $('#execution-drawer').classList.toggle('collapsed'));

	// Sticky Note button
	$('#btn-add-note')?.addEventListener('click', () => {
		const wf = currentWorkflow();
		pushUndoSnapshot();
		if (!wf.notes) wf.notes = [];
		wf.notes.push({
			id: uid('note'),
			x: 120 + wf.notes.length * 30,
			y: 45 + wf.notes.length * 25,
			width: 260,
			color: '#3b2f63',
			text: 'Add workflow note here...',
		});
		saveToStorage();
		renderNotes();
		toast('Sticky Note added!', 'info');
	});

	// Undo / Redo buttons & keyboard shortcuts
	$('#btn-undo')?.addEventListener('click', undo);
	$('#btn-redo')?.addEventListener('click', redo);

	window.addEventListener('keydown', (e) => {
		const tag = document.activeElement?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
			e.preventDefault();
			undo();
		} else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
			e.preventDefault();
			redo();
		} else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
			e.preventDefault();
			saveToStorage();
			toast('Workflow saved!', 'success');
		} else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedNodeId) {
			deleteNodeById(state.selectedNodeId);
		}
	});

	// Export / Import JSON (supports both Automation Helper & real n8n JSON!)
	$('#btn-export-json').addEventListener('click', () => {
		const wf = currentWorkflow();
		const blob = new Blob([JSON.stringify(wf, null, 2)], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `${wf.name.toLowerCase().replace(/\s+/g, '-')}.json`;
		a.click();
		toast('Workflow JSON exported!', 'success');
	});

	$('#btn-import-json').addEventListener('click', () => $('#import-file-input').click());
	$('#import-file-input').addEventListener('change', async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		try {
			const normalized = normalizeImportedWorkflow(JSON.parse(await file.text()));
			const wf = {
				id: uid('wf'),
				name: normalized.name,
				active: false,
				updatedAt: new Date().toISOString(),
				nodes: normalized.nodes,
				connections: normalized.connections,
				notes: normalized.notes || [],
			};
			state.workflows.unshift(wf);
			state.currentWorkflowId = wf.id;
			saveToStorage();
			renderNodes();
			toast(`Imported "${wf.name}"!`, 'success');
		} catch (err) {
			toast(`Import failed: ${err instanceof Error ? err.message : 'Invalid JSON'}`, 'error');
		}
		e.target.value = '';
	});

	// Canvas Pan & Zoom (Mouse + Touch)
	const viewport = $('#canvas-viewport');
	const handlePanOrDragMove = (clientX, clientY) => {
		if (state.isPanning) {
			state.panX = clientX - state.panStart.x;
			state.panY = clientY - state.panStart.y;
			applyCanvasTransform();
		} else if (state.draggingNode) {
			if (!state.draggingNode.moved) {
				pushUndoSnapshot();
				state.draggingNode.moved = true;
			}
			const dx = (clientX - state.draggingNode.startX) / state.zoom;
			const dy = (clientY - state.draggingNode.startY) / state.zoom;
			state.draggingNode.node.x = Math.round(state.draggingNode.origX + dx);
			state.draggingNode.node.y = Math.round(state.draggingNode.origY + dy);
			const nodeEl = $(`.ah-node[data-node-id="${state.draggingNode.node.id}"]`);
			if (nodeEl) {
				nodeEl.style.left = `${state.draggingNode.node.x}px`;
				nodeEl.style.top = `${state.draggingNode.node.y}px`;
			}
			renderConnections();
		} else if (state.draggingNote) {
			const dx = (clientX - state.draggingNote.startX) / state.zoom;
			const dy = (clientY - state.draggingNote.startY) / state.zoom;
			state.draggingNote.note.x = Math.round(state.draggingNote.origX + dx);
			state.draggingNote.note.y = Math.round(state.draggingNote.origY + dy);
			const noteEl = $(`.ah-sticky-note[data-note-id="${state.draggingNote.note.id}"]`);
			if (noteEl) {
				noteEl.style.left = `${state.draggingNote.note.x}px`;
				noteEl.style.top = `${state.draggingNote.note.y}px`;
			}
		} else if (state.connectingFrom) {
			const rect = viewport.getBoundingClientRect();
			state.tempMouse = {
				x: (clientX - rect.left - state.panX) / state.zoom,
				y: (clientY - rect.top - state.panY) / state.zoom,
			};
			renderConnections();
		}
	};

	const handlePanOrDragEnd = () => {
		if (state.isPanning) {
			state.isPanning = false;
			viewport.classList.remove('panning');
		}
		if (state.draggingNode) {
			state.draggingNode = null;
			saveToStorage();
		}
		if (state.draggingNote) {
			state.draggingNote = null;
			saveToStorage();
		}
		if (state.connectingFrom) {
			state.connectingFrom = null;
			renderConnections();
		}
	};

	viewport.addEventListener('mousedown', (e) => {
		if (e.target === viewport || e.target.id === 'canvas-world' || e.target.id === 'connections-layer') {
			state.selectedNodeId = null;
			$$('.ah-node.selected').forEach((n) => n.classList.remove('selected'));
			state.isPanning = true;
			viewport.classList.add('panning');
			state.panStart = { x: e.clientX - state.panX, y: e.clientY - state.panY };
		}
	});

	viewport.addEventListener('touchstart', (e) => {
		if (e.touches.length !== 1) return;
		if (e.target === viewport || e.target.id === 'canvas-world' || e.target.id === 'connections-layer') {
			const t = e.touches[0];
			state.selectedNodeId = null;
			$$('.ah-node.selected').forEach((n) => n.classList.remove('selected'));
			state.isPanning = true;
			state.panStart = { x: t.clientX - state.panX, y: t.clientY - state.panY };
		}
	}, { passive: true });

	window.addEventListener('mousemove', (e) => handlePanOrDragMove(e.clientX, e.clientY));
	window.addEventListener('touchmove', (e) => {
		if (e.touches.length === 1 && (state.isPanning || state.draggingNode || state.draggingNote)) {
			const t = e.touches[0];
			handlePanOrDragMove(t.clientX, t.clientY);
		}
	}, { passive: true });

	window.addEventListener('mouseup', handlePanOrDragEnd);
	window.addEventListener('touchend', handlePanOrDragEnd);

	viewport.addEventListener(
		'wheel',
		(e) => {
			e.preventDefault();
			const delta = e.deltaY < 0 ? 0.08 : -0.08;
			state.zoom = Math.min(Math.max(state.zoom + delta, 0.45), 1.8);
			applyCanvasTransform();
		},
		{ passive: false },
	);

	$('#btn-zoom-in').addEventListener('click', () => { state.zoom = Math.min(state.zoom + 0.15, 1.8); applyCanvasTransform(); });
	$('#btn-zoom-out').addEventListener('click', () => { state.zoom = Math.max(state.zoom - 0.15, 0.45); applyCanvasTransform(); });
	$('#btn-zoom-fit').addEventListener('click', fitCanvasToDisplay);
	$('#btn-tidy-canvas').addEventListener('click', () => {
		const wf = currentWorkflow();
		pushUndoSnapshot();
		wf.nodes.forEach((n, idx) => { n.x = 80 + idx * 270; n.y = 185; });
		saveToStorage();
		renderNodes();
		toast('Canvas tidied!', 'info');
	});

	// Node Inspector Modal
	$('#btn-close-node-modal').addEventListener('click', closeNodeModal);
	$('#node-modal-backdrop').addEventListener('click', (e) => { if (e.target.id === 'node-modal-backdrop') closeNodeModal(); });
	$('#modal-node-name').addEventListener('input', (e) => {
		const wf = currentWorkflow();
		const node = wf.nodes.find((n) => n.id === state.inspectingNodeId);
		if (node) { node.name = e.target.value; saveToStorage(); renderNodes(); }
	});
	$('#btn-delete-node').addEventListener('click', () => {
		const id = state.inspectingNodeId;
		closeNodeModal();
		deleteNodeById(id);
	});
	$('#btn-test-node').addEventListener('click', () => runSingleNodeById(state.inspectingNodeId));
	$('#btn-copy-input-json')?.addEventListener('click', async () => {
		const txt = $('#modal-input-json')?.textContent || '';
		await navigator.clipboard?.writeText(txt);
		toast('Input JSON copied!', 'success');
	});
	$('#btn-copy-output-json')?.addEventListener('click', async () => {
		const txt = $('#modal-output-json')?.textContent || '';
		await navigator.clipboard?.writeText(txt);
		toast('Output JSON copied!', 'success');
	});

	// Credentials Modal
	$('#btn-add-credential').addEventListener('click', () => $('#cred-modal-backdrop').classList.remove('hidden'));
	$('#btn-close-cred-modal').addEventListener('click', () => $('#cred-modal-backdrop').classList.add('hidden'));
	$('#cred-form').addEventListener('submit', (e) => {
		e.preventDefault();
		state.credentials.push({
			id: uid('cred'),
			name: $('#cred-name').value.trim(),
			type: $('#cred-type').value,
			value: $('#cred-value').value.trim(),
		});
		saveToStorage();
		renderCredentialsView();
		$('#cred-form').reset();
		$('#cred-modal-backdrop').classList.add('hidden');
		toast('Credential saved!', 'success');
	});

	// Add Variable button
	$('#btn-add-variable')?.addEventListener('click', () => {
		const key = prompt('Enter Variable Key (e.g., API_BASE_URL):');
		if (!key) return;
		const value = prompt(`Enter Value for ${key}:`) ?? '';
		state.variables.push({ id: uid('var'), key: key.trim().replace(/\s+/g, '_'), value });
		saveToStorage();
		renderVariablesView();
		toast(`Variable "${key}" added!`, 'success');
	});

	// Settings Backup & Reset
	$('#btn-backup-all')?.addEventListener('click', () => {
		const dump = {
			exportedAt: new Date().toISOString(),
			workflows: state.workflows,
			variables: state.variables,
			executions: state.executions,
		};
		const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = 'automation-helper-backup.json';
		a.click();
		toast('Full workspace backup downloaded!', 'success');
	});
	$('#btn-reset-workspace')?.addEventListener('click', () => {
		if (!confirm('Reset Automation Helper workspace to starter defaults?')) return;
		Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
		location.reload();
	});

	$('#btn-clear-executions').addEventListener('click', () => {
		state.executions = [];
		saveToStorage();
		renderExecutionsView();
		toast('Execution history cleared', 'info');
	});

	$('#btn-test-all-services')?.addEventListener('click', async () => {
		const btn = $('#btn-test-all-services');
		btn.disabled = true;
		btn.textContent = 'Testing all 15 services...';
		let passed = 0;
		for (const svc of SERVICE_DIRECTORY) {
			try {
				await testSingleService(svc);
				passed += 1;
			} catch (err) {
				serviceTestCache[svc.id] = { status: 'FAIL', durationMs: 0, output: { error: err instanceof Error ? err.message : String(err) } };
			}
			renderServicesHub();
		}
		btn.disabled = false;
		btn.textContent = '▶ Test All 15 Services';
		toast(`Verified ${passed}/${SERVICE_DIRECTORY.length} automation services!`, passed === SERVICE_DIRECTORY.length ? 'success' : 'error');
	});

	$('#integrations-search')?.addEventListener('input', renderIntegrationsHub);

	// Free Keyless AI Agent Studio Events
	$('#studio-chat-form')?.addEventListener('submit', async (e) => {
		e.preventDefault();
		const input = $('#studio-chat-input');
		const val = input.value.trim();
		if (!val) return;
		input.value = '';
		await sendAgentStudioMessage(val);
	});
	$$('.ah-prompt-chip').forEach((chip) => {
		chip.addEventListener('click', () => sendAgentStudioMessage(chip.dataset.prompt || chip.textContent));
	});
	$('#btn-save-custom-agent')?.addEventListener('click', () => {
		const cfg = getCurrentStudioAgentConfig();
		loadCustomAgents();
		const existingIdx = customAgents.findIndex((a) => a.name.toLowerCase() === cfg.agentName.toLowerCase());
		const record = { id: uid('agent'), name: cfg.agentName, role: cfg.role, language: cfg.language, tools: cfg.tools };
		if (existingIdx >= 0) customAgents[existingIdx] = record;
		else customAgents.unshift(record);
		localStorage.setItem(STORAGE_KEYS.agents, JSON.stringify(customAgents));
		$('#chat-active-agent-name').textContent = cfg.agentName;
		$('#chat-active-agent-role').textContent = cfg.role;
		renderSavedAgentsList();
		toast(`Saved custom AI Agent "${cfg.agentName}"!`, 'success');
	});
	$('#btn-clear-agent-chat')?.addEventListener('click', () => {
		agentChatHistory = [];
		renderStudioChat();
		toast('Chat cleared', 'info');
	});
	$('#btn-add-agent-node')?.addEventListener('click', () => {
		const cfg = getCurrentStudioAgentConfig();
		const baseDef = getNodeDef('ai-agent');
		const wf = currentWorkflow();
		pushUndoSnapshot();
		const lastNode = wf.nodes[wf.nodes.length - 1];
		const newNode = {
			id: uid('node'),
			type: 'ai-agent',
			name: cfg.agentName,
			x: lastNode ? lastNode.x + 270 : 100,
			y: lastNode ? lastNode.y : 185,
			params: {
				...structuredClone(baseDef.defaultParams),
				agentName: cfg.agentName,
				role: cfg.role,
				model: 'Free Keyless AI Agent (No API Key Required)',
				tools: cfg.tools.join(', '),
			},
		};
		wf.nodes.push(newNode);
		if (lastNode) {
			wf.connections.push({ id: uid('conn'), from: lastNode.id, fromPort: 'main', to: newNode.id });
		}
		saveToStorage();
		renderNodes();
		switchView('editor');
		fitCanvasToDisplay();
		toast(`Added "${cfg.agentName}" to Canvas!`, 'success');
	});
	$('#btn-test-all-integrations')?.addEventListener('click', async () => {
		const btn = $('#btn-test-all-integrations');
		btn.disabled = true;
		btn.textContent = `Testing ${INTEGRATION_DIRECTORY.length} integrations...`;
		let passed = 0;
		for (const entry of INTEGRATION_DIRECTORY) {
			try {
				await testSingleIntegration(entry);
				passed += 1;
			} catch {
				integrationTestCache[entry.type] = { status: 'FAIL', durationMs: 0, output: { error: 'Failed' } };
			}
		}
		renderIntegrationsHub();
		btn.disabled = false;
		btn.textContent = '▶ Test All Integrations';
		toast(`Verified ${passed}/${INTEGRATION_DIRECTORY.length} integrations!`, passed === INTEGRATION_DIRECTORY.length ? 'success' : 'error');
	});

	// Google Account Login & AI Agent Account Login modals
	$('#btn-open-google-login')?.addEventListener('click', openGoogleLoginModal);
	$('#btn-open-ai-login')?.addEventListener('click', openAiLoginModal);
	$('#btn-ai-studio-login')?.addEventListener('click', openAiLoginModal);
	$('#btn-auth-google-quick')?.addEventListener('click', () => {
		$('#auth-modal-backdrop')?.classList.add('hidden');
		openGoogleLoginModal();
	});
	$('#btn-close-google-modal')?.addEventListener('click', closeGoogleLoginModal);
	$('#google-auth-modal-backdrop')?.addEventListener('click', (e) => {
		if (e.target === $('#google-auth-modal-backdrop')) closeGoogleLoginModal();
	});
	$('#google-auth-form')?.addEventListener('submit', (e) => {
		e.preventDefault();
		const email = ($('#google-login-email')?.value || '').trim();
		if (!email) return toast('Google email লিখুন', 'error');
		const name = ($('#google-login-name')?.value || '').trim() || email.split('@')[0];
		const oauthToken = ($('#google-login-token')?.value || '').trim();
		const appsScriptUrl = ($('#google-login-script-url')?.value || '').trim();
		state.googleAccount = {
			email,
			name,
			oauthToken,
			appsScriptUrl,
			connectedAt: new Date().toISOString(),
		};
		if (!state.currentUser) {
			state.currentUser = { id: uid('user'), name, email };
			localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(state.currentUser));
			renderAuthState();
		}
		saveToStorage();
		renderConnectedAccountsBar();
		if (state.inspectingNodeId && !$('#node-modal-backdrop')?.classList.contains('hidden')) {
			openNodeModal(state.inspectingNodeId);
		}
		closeGoogleLoginModal();
		toast(`Google Account connected: ${email}`, 'success');
	});
	$('#btn-google-disconnect')?.addEventListener('click', () => {
		state.googleAccount = null;
		saveToStorage();
		renderConnectedAccountsBar();
		if (state.inspectingNodeId && !$('#node-modal-backdrop')?.classList.contains('hidden')) {
			openNodeModal(state.inspectingNodeId);
		}
		closeGoogleLoginModal();
		toast('Google Account disconnected', 'info');
	});

	$('#btn-close-ai-modal')?.addEventListener('click', closeAiLoginModal);
	$('#ai-auth-modal-backdrop')?.addEventListener('click', (e) => {
		if (e.target === $('#ai-auth-modal-backdrop')) closeAiLoginModal();
	});
	$('#ai-login-provider')?.addEventListener('change', toggleAiKeyField);
	$('#ai-auth-form')?.addEventListener('submit', (e) => {
		e.preventDefault();
		const email = ($('#ai-login-email')?.value || '').trim();
		if (!email) return toast('Email অথবা Account ID দিন', 'error');
		const provider = $('#ai-login-provider')?.value || 'keyless';
		const apiKey = ($('#ai-login-apikey')?.value || '').trim();
		if (provider !== 'keyless' && !apiKey) {
			return toast(`${provider.toUpperCase()} API Key দিন অথবা Free Keyless বেছে নিন`, 'error');
		}
		state.aiAccount = {
			email,
			provider,
			apiKey: provider === 'keyless' ? '' : apiKey,
			connectedAt: new Date().toISOString(),
		};
		saveToStorage();
		renderConnectedAccountsBar();
		renderAiStudioLoginState();
		if (state.inspectingNodeId && !$('#node-modal-backdrop')?.classList.contains('hidden')) {
			openNodeModal(state.inspectingNodeId);
		}
		closeAiLoginModal();
		toast(`AI Agent signed in (${provider === 'keyless' ? 'Free Keyless' : provider.toUpperCase()})`, 'success');
	});
	$('#btn-ai-disconnect')?.addEventListener('click', () => {
		state.aiAccount = null;
		saveToStorage();
		renderConnectedAccountsBar();
		renderAiStudioLoginState();
		if (state.inspectingNodeId && !$('#node-modal-backdrop')?.classList.contains('hidden')) {
			openNodeModal(state.inspectingNodeId);
		}
		closeAiLoginModal();
		toast('AI Agent account disconnected', 'info');
	});
}

// Boot
loadFromStorage();
setupEvents();
renderAuthState();
renderAiStudioLoginState();
renderNodeCatalog();
renderNodes();
fitCanvasToDisplay();
updateBadges();
syncSchedulers();

window.addEventListener('resize', () => {
	if (window.innerWidth > 960) {
		closeMobileSidebar();
	}
});
