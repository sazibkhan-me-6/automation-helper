(function () {
	'use strict';

	const BRAND_NAME = 'Automation Helper';
	const ICON_URL = '/static/ah-logo-icon.svg';

	const AH_ICON_SVG = `<svg class="ah-brand-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" aria-label="Automation Helper">
		<defs>
			<linearGradient id="ah-g-bg" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
				<stop offset="0%" stop-color="#7C3AED"/>
				<stop offset="52%" stop-color="#4F46E5"/>
				<stop offset="100%" stop-color="#06B6D4"/>
			</linearGradient>
			<linearGradient id="ah-g-spark" x1="30" y1="16" x2="40" y2="48" gradientUnits="userSpaceOnUse">
				<stop offset="0%" stop-color="#67E8F9"/>
				<stop offset="100%" stop-color="#F5F3FF"/>
			</linearGradient>
		</defs>
		<rect x="4" y="4" width="56" height="56" rx="16" fill="url(#ah-g-bg)"/>
		<rect x="4.75" y="4.75" width="54.5" height="54.5" rx="15.25" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.5"/>
		<path d="M19 32H28C31.5 32 33 29.5 34.5 26L36 22.5C37 20.5 38.5 19.5 41 19.5H45" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
		<path d="M28 32C31.5 32 33 34.5 34.5 38L36 41.5C37 43.5 38.5 44.5 41 44.5H45" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
		<circle cx="16.5" cy="32" r="5" fill="#FFFFFF"/>
		<circle cx="16.5" cy="32" r="2.2" fill="#7C3AED"/>
		<circle cx="47.5" cy="19.5" r="4.8" fill="#FFFFFF"/>
		<circle cx="47.5" cy="19.5" r="2.1" fill="#06B6D4"/>
		<circle cx="47.5" cy="44.5" r="4.8" fill="#FFFFFF"/>
		<circle cx="47.5" cy="44.5" r="2.1" fill="#4F46E5"/>
		<path d="M31.5 24.5L33.1 29.9L38.5 31.5L33.1 33.1L31.5 38.5L29.9 33.1L24.5 31.5L29.9 29.9L31.5 24.5Z" fill="url(#ah-g-spark)"/>
	</svg>`;

	// Regex matching standalone "n8n" or "n8n.io" without touching URLs, npm packages, or ENV vars
	const BRAND_REGEX = /(?<![/@.\-_a-zA-Z0-9])(n8n\.io|n8n|N8n)(?![/\-_a-zA-Z0-9])/g;

	const SKIP_TAGS = new Set([
		'SCRIPT',
		'STYLE',
		'TEXTAREA',
		'INPUT',
		'CODE',
		'PRE',
		'NOSCRIPT',
		'SVG',
		'PATH',
	]);

	function isInsideEditableOrCode(node) {
		let el = node.nodeType === 1 ? node : node.parentElement;
		while (el) {
			if (SKIP_TAGS.has(el.tagName)) return true;
			if (el.isContentEditable) return true;
			if (
				el.classList &&
				(el.classList.contains('cm-editor') ||
					el.classList.contains('monaco-editor') ||
					el.classList.contains('ah-brand-wrapper'))
			) {
				return true;
			}
			el = el.parentElement;
		}
		return false;
	}

	function updateTitle() {
		if (document.title && BRAND_REGEX.test(document.title)) {
			BRAND_REGEX.lastIndex = 0;
			document.title = document.title.replace(BRAND_REGEX, BRAND_NAME);
		}
	}

	function lockFavicon() {
		const links = document.querySelectorAll("link[rel*='icon']");
		let hasAhIcon = false;
		links.forEach((link) => {
			const href = link.getAttribute('href') || '';
			if (href.includes('ah-logo-icon.svg')) {
				hasAhIcon = true;
			} else if (href.startsWith('blob:') || href.includes('favicon.ico')) {
				link.setAttribute('type', 'image/svg+xml');
				link.setAttribute('href', ICON_URL);
				hasAhIcon = true;
			}
		});
		if (!hasAhIcon && document.head) {
			const link = document.createElement('link');
			link.rel = 'icon';
			link.type = 'image/svg+xml';
			link.href = ICON_URL;
			document.head.appendChild(link);
		}
	}

	function upgradeLogoContainer(container) {
		const cls = container.className || '';
		const isLarge = /\blarge\b|large_/i.test(cls);
		const isCollapsed = /collapsed/i.test(cls);

		if (isLarge) {
			container.classList.add('ah-is-large');
		} else {
			container.classList.remove('ah-is-large');
		}

		// Hide original n8n SVGs safely without removing Vue-managed DOM nodes
		Array.from(container.children).forEach((child) => {
			if (child.tagName && child.tagName.toLowerCase() === 'svg' && !child.classList.contains('ah-brand-icon')) {
				child.style.display = 'none';
			}
		});

		let wrapper = container.querySelector(':scope > .ah-brand-wrapper');
		if (!wrapper) {
			wrapper = document.createElement('div');
			wrapper.className = 'ah-brand-wrapper';
			wrapper.innerHTML =
				AH_ICON_SVG +
				'<div class="ah-brand-text">' +
				'<span class="ah-brand-title">Automation</span>' +
				'<span class="ah-brand-subtitle">Helper</span>' +
				'</div>';
			container.insertBefore(wrapper, container.firstChild);
		}

		wrapper.classList.toggle('ah-large', isLarge);
		wrapper.classList.toggle('ah-collapsed', isCollapsed && !isLarge);
	}

	function upgradeStandaloneLogos(root) {
		if (!root || root.nodeType !== 1) return;

		// 1. Main logo containers
		if (root.matches && root.matches('[data-test-id="n8n-logo"]')) {
			upgradeLogoContainer(root);
		}
		const logoContainers = root.querySelectorAll('[data-test-id="n8n-logo"]');
		logoContainers.forEach(upgradeLogoContainer);

		// 2. Any other standalone n8n iconic SVG (signature pink #EA4B71 or node path)
		const svgs = root.querySelectorAll('svg');
		svgs.forEach((svg) => {
			if (
				svg.dataset.ahReplaced === '1' ||
				svg.closest('.ah-brand-wrapper') ||
				svg.closest('[data-test-id="n8n-logo"]')
			) {
				return;
			}
			const html = svg.innerHTML || '';
			if (html.includes('#EA4B71') || html.includes('#ea4b71') || html.includes('M27.2 11.3955')) {
				svg.dataset.ahReplaced = '1';
				const w = svg.getAttribute('width') || '28';
				const h = svg.getAttribute('height') || '28';
				svg.setAttribute('viewBox', '0 0 64 64');
				svg.setAttribute('width', w);
				svg.setAttribute('height', h);
				svg.innerHTML =
					'<defs><linearGradient id="ah-s-bg" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">' +
					'<stop offset="0%" stop-color="#7C3AED"/><stop offset="52%" stop-color="#4F46E5"/><stop offset="100%" stop-color="#06B6D4"/>' +
					'</linearGradient></defs>' +
					'<rect x="4" y="4" width="56" height="56" rx="16" fill="url(#ah-s-bg)"/>' +
					'<path d="M19 32H28C31.5 32 33 29.5 34.5 26L36 22.5C37 20.5 38.5 19.5 41 19.5H45" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>' +
					'<path d="M28 32C31.5 32 33 34.5 34.5 38L36 41.5C37 43.5 38.5 44.5 41 44.5H45" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>' +
					'<circle cx="16.5" cy="32" r="5" fill="#FFFFFF"/><circle cx="16.5" cy="32" r="2.2" fill="#7C3AED"/>' +
					'<circle cx="47.5" cy="19.5" r="4.8" fill="#FFFFFF"/><circle cx="47.5" cy="19.5" r="2.1" fill="#06B6D4"/>' +
					'<circle cx="47.5" cy="44.5" r="4.8" fill="#FFFFFF"/><circle cx="47.5" cy="44.5" r="2.1" fill="#4F46E5"/>' +
					'<path d="M31.5 24.5L33.1 29.9L38.5 31.5L33.1 33.1L31.5 38.5L29.9 33.1L24.5 31.5L29.9 29.9L31.5 24.5Z" fill="#A5F3FC"/>';
			}
		});

		// 3. Any img referencing n8n-logo
		const imgs = root.querySelectorAll('img[src*="n8n-logo"]');
		imgs.forEach((img) => {
			if (!img.src.includes('ah-logo-icon.svg')) {
				img.src = ICON_URL;
				img.alt = BRAND_NAME;
			}
		});
	}

	function replaceBrandText(root) {
		if (!root) return;
		if (root.nodeType === 3) {
			if (root.nodeValue && !isInsideEditableOrCode(root)) {
				BRAND_REGEX.lastIndex = 0;
				if (BRAND_REGEX.test(root.nodeValue)) {
					BRAND_REGEX.lastIndex = 0;
					root.nodeValue = root.nodeValue.replace(BRAND_REGEX, BRAND_NAME);
				}
			}
			return;
		}
		if (root.nodeType !== 1 || isInsideEditableOrCode(root)) return;

		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
		let node;
		while ((node = walker.nextNode())) {
			if (node.nodeValue && !isInsideEditableOrCode(node)) {
				BRAND_REGEX.lastIndex = 0;
				if (BRAND_REGEX.test(node.nodeValue)) {
					BRAND_REGEX.lastIndex = 0;
					node.nodeValue = node.nodeValue.replace(BRAND_REGEX, BRAND_NAME);
				}
			}
		}
	}

	function applyAll(root) {
		updateTitle();
		lockFavicon();
		upgradeStandaloneLogos(root || document.body);
		replaceBrandText(root || document.body);
	}

	function init() {
		applyAll(document.body);

		// Observe DOM updates from Vue SPA
		const observer = new MutationObserver((mutations) => {
			let shouldCheckTitle = false;
			for (const m of mutations) {
				if (m.type === 'childList') {
					m.addedNodes.forEach((n) => {
						if (n.nodeType === 1) {
							upgradeStandaloneLogos(n);
							replaceBrandText(n);
						} else if (n.nodeType === 3) {
							replaceBrandText(n);
						}
					});
					if (m.target && m.target.tagName === 'TITLE') {
						shouldCheckTitle = true;
					}
				} else if (m.type === 'attributes') {
					if (m.target && m.target.matches && m.target.matches('[data-test-id="n8n-logo"]')) {
						upgradeLogoContainer(m.target);
					}
				} else if (m.type === 'characterData') {
					replaceBrandText(m.target);
				}
			}
			if (shouldCheckTitle) updateTitle();
		});

		if (document.documentElement) {
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true,
				characterData: true,
				attributes: true,
				attributeFilter: ['class'],
			});
		}

		// Periodically guard title & favicon for VueUse/Router transitions
		setInterval(() => {
			updateTitle();
			lockFavicon();
		}, 1200);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
