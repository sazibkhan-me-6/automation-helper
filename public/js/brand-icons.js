/**
 * Real recognizable brand & service SVG icons rendered inside Automation Helper's
 * distinctive squircle-glass badge style.
 */

const SVG_PATHS = {
	// AI & LLM Brands
	'int-openai': '<path d="M12 2.5a3.7 3.7 0 0 1 3.2 1.85 3.7 3.7 0 0 1 4.6 3.7A3.7 3.7 0 0 1 21 13.4a3.7 3.7 0 0 1-1.9 5.5 3.7 3.7 0 0 1-5.1 2.2A3.7 3.7 0 0 1 8.8 19.6a3.7 3.7 0 0 1-4.6-3.7A3.7 3.7 0 0 1 3 10.6a3.7 3.7 0 0 1 1.9-5.5A3.7 3.7 0 0 1 10 2.9 3.7 3.7 0 0 1 12 2.5Zm0 5.3-3.6 2.1v4.2L12 16.2l3.6-2.1V9.9L12 7.8Z" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
	'int-gemini': '<path d="M12 2C12.4 7.3 16.7 11.6 22 12c-5.3.4-9.6 4.7-10 10-.4-5.3-4.7-9.6-10-10 5.3-.4 9.6-4.7 10-10Z" fill="currentColor"/>',
	'int-claude': '<path d="M14.8 4h-2.5L6 20h2.8l1.4-3.8h6.6l1.4 3.8H21L14.8 4Zm-3.7 9.8L13.5 7l2.4 6.8h-4.8Z" fill="currentColor"/>',
	'int-groq': '<path d="M13 2 4 14h6.5L9 22l11-12h-6.5L13 2Z" fill="currentColor"/>',
	'int-deepseek': '<path d="M20 9c-1.8 0-3.2 1.2-4.2 2.5-1.5-3.2-4.5-5-8.2-4.5C4.4 7.4 2.5 9.8 2.5 13c0 3.3 2.7 5.5 6.8 5.5 3.7 0 6.7-1.9 8.2-4.8 1 .8 2.2 1.3 3.5 1.3-.7-1.5-1-3.4-1-6Z" fill="currentColor"/>',
	'int-huggingface': '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="9.2" cy="10.2" r="1.3" fill="currentColor"/><circle cx="14.8" cy="10.2" r="1.3" fill="currentColor"/><path d="M8.5 14c1 1.6 2.2 2.2 3.5 2.2s2.5-.6 3.5-2.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" fill="none"/>',
	'int-mistral': '<path d="M4 5h4v4h8V5h4v14h-4v-5h-3v5h-2v-5H8v5H4V5Z" fill="currentColor"/>',
	'int-perplexity': '<path d="M12 2v20M5 6l7 6 7-6M5 18l7-6 7 6M4 12h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
	'int-cohere': '<circle cx="9" cy="10" r="4" fill="currentColor"/><circle cx="16.5" cy="9.5" r="2.8" fill="currentColor" fill-opacity="0.85"/><path d="M6 17.5c0-2.2 2.4-3.5 5.5-3.5h4.2c1.8 0 3.3 1.4 3.3 3.2 0 1.4-1.1 2.3-2.5 2.3H8.5C7 19.5 6 18.7 6 17.5Z" fill="currentColor"/>',
	'int-ollama': '<path d="M8 4.5c0-1.2 1.2-1.8 2-.8l1.2 1.6h1.6L14 3.7c.8-1 2-.4 2 .8V9c1.5 1.1 2.2 2.8 2.2 5 0 3.5-2.7 6-6.2 6S5.8 17.5 5.8 14c0-2.2.7-3.9 2.2-5V4.5Z" stroke="currentColor" stroke-width="1.7" fill="none"/><circle cx="10" cy="12" r="1.1" fill="currentColor"/><circle cx="14" cy="12" r="1.1" fill="currentColor"/>',
	'int-pinecone': '<path d="M12 2 6 9h3l-3.5 5H9l-3 5h12l-3-5h3.5L15 9h3L12 2Zm0 17v3" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" fill="none"/>',
	'int-qdrant': '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Zm0 4.2-4.2 2.4v4.8L12 16.8l4.2-2.4V9.6L12 7.2Z" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="m14.5 14.5 4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
	'int-weaviate': '<path d="M4 7l3.5 10L12 9l4.5 8L20 7" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
	'int-langchain': '<path d="M8.5 14.5 5 18a3.2 3.2 0 0 1-4.5-4.5l3.5-3.5a3.2 3.2 0 0 1 4.5 0m7-1 3.5-3.5a3.2 3.2 0 0 1 4.5 4.5L20 13.5a3.2 3.2 0 0 1-4.5 0M9 15l6-6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
	'int-bedrock': '<path d="M6.5 18h11a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.6 8.3 4.2 4.2 0 0 0 6.5 18Z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 10v5m-2.5-2.5h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',

	// Google Workspace
	'google-sheets': '<rect x="5" y="3" width="14" height="18" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 9h8M8 13h8M8 17h8M12 9v8" stroke="currentColor" stroke-width="1.6"/>',
	'int-google-docs': '<rect x="5" y="3" width="14" height="18" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
	'int-google-drive': '<path d="M8.5 4h7L21 14l-3.5 6h-11L3 14 8.5 4Zm0 0 7 10M3 14h18" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"/>',
	'int-gmail': '<rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="m4 7 8 6 8-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
	'int-google-calendar': '<rect x="4" y="5" width="16" height="15" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 3v4M16 3v4M4 10h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><text x="12" y="17.2" text-anchor="middle" font-size="6.5" font-weight="800" fill="currentColor">31</text>',
	'int-google-forms': '<rect x="5" y="3" width="14" height="18" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="8.5" cy="9" r="1" fill="currentColor"/><path d="M11 9h5M11 12.5h5M11 16h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8.5" cy="12.5" r="1" fill="currentColor"/><circle cx="8.5" cy="16" r="1" fill="currentColor"/>',
	'int-google-slides': '<rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="6.5" y="8.5" width="11" height="7" rx="1" stroke="currentColor" stroke-width="1.5" fill="none"/>',
	'int-google-contacts': '<circle cx="12" cy="8.5" r="3.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M5 19.5c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
	'int-google-bigquery': '<circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 12.5V10m2.5 2.5V8m2.5 4.5V9.5M15 15l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
	'int-google-cloud-storage': '<path d="M7 17h10a3.5 3.5 0 0 0 .7-6.9A5 5 0 0 0 8 8.5 3.8 3.8 0 0 0 7 17Z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M9 12.5h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
	'int-google-analytics': '<rect x="4" y="13" width="3.5" height="7" rx="1.2" fill="currentColor"/><rect x="10.25" y="8.5" width="3.5" height="11.5" rx="1.2" fill="currentColor"/><rect x="16.5" y="4" width="3.5" height="16" rx="1.2" fill="currentColor"/>',
	'int-google-business': '<path d="M4 9V6h16v3l-1.5 3a2.2 2.2 0 0 1-4 0 2.2 2.2 0 0 1-4 0 2.2 2.2 0 0 1-4 0L4 9Zm1.5 4.5V19h13v-5.5" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"/>',

	// Microsoft Software
	'int-ms-outlook': '<rect x="3" y="6" width="10" height="12" rx="1.5" fill="currentColor"/><path d="M13 8h8v9a1.5 1.5 0 0 1-1.5 1.5H13M13 9l4 3.2L21 9" stroke="currentColor" stroke-width="1.6" fill="none"/>',
	'int-ms-excel': '<rect x="4" y="4" width="16" height="16" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="m8 9 5 6m0-6-5 6M15 4v16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
	'int-ms-onedrive': '<path d="M6.5 17.5h11a3.5 3.5 0 0 0 .5-6.9A5 5 0 0 0 8.2 9.2 4 4 0 0 0 6.5 17.5Z" fill="currentColor"/>',
	'int-ms-teams': '<circle cx="15" cy="7.5" r="2.2" fill="currentColor"/><circle cx="9.5" cy="8.5" r="2.6" fill="currentColor"/><path d="M5 18c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4v1H5v-1Zm9.5-3.5H18c1.5 0 2.5 1 2.5 2.5v1.5h-4.5" stroke="currentColor" stroke-width="1.5" fill="none"/>',
	'int-ms-sharepoint': '<circle cx="10.5" cy="9.5" r="4.5" fill="currentColor"/><circle cx="16.5" cy="14" r="3.5" fill="currentColor" fill-opacity="0.85"/><circle cx="9" cy="16.5" r="2.8" fill="currentColor" fill-opacity="0.7"/>',
	'int-ms-sqlserver': '<ellipse cx="12" cy="6.5" rx="7" ry="2.8" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M5 6.5v11c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-11M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8" stroke="currentColor" stroke-width="1.8" fill="none"/>',
	'int-ms-entra': '<path d="M12 3 4 7v5c0 4.8 3.4 8.5 8 9.8 4.6-1.3 8-5 8-9.8V7l-8-4Z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 8v8m-3-4h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
	'int-ms-graph': '<circle cx="12" cy="6" r="2.3" fill="currentColor"/><circle cx="6.5" cy="16.5" r="2.3" fill="currentColor"/><circle cx="17.5" cy="16.5" r="2.3" fill="currentColor"/><path d="M12 8.2 7.5 14.5m4.5-6.3 4.5 6.3M8.8 16.5h6.4" stroke="currentColor" stroke-width="1.7"/>',

	// Social Media & Communication
	'int-facebook': '<path d="M14.5 8H17V4.5h-2.8C11.3 4.5 10 6.2 10 9v2H7.5v3.2H10V20h3.5v-5.8h2.8l.5-3.2h-3.3V9.2c0-.8.3-1.2 1-1.2Z" fill="currentColor"/>',
	'int-instagram': '<rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="17.2" cy="6.8" r="1.2" fill="currentColor"/>',
	'int-linkedin': '<rect x="3.5" y="3.5" width="17" height="17" rx="3" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 10.5V16M8 7.5v.5m4 8v-5.5m0 2c0-1.5 1-2.5 2.4-2.5 1.3 0 2.1.9 2.1 2.4V16" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
	'int-x-twitter': '<path d="M4.5 4h3.8l4.1 5.6L17.3 4H20l-6.1 6.9L20.3 20h-3.8l-4.5-6.1L6.7 20H4l6.5-7.4L4.5 4Z" fill="currentColor"/>',
	'telegram-send': '<path d="M21 4 3.5 11l5.5 2.2L17.5 7l-6.2 7.5.4 4.8 3.2-3.1 4.2 3.1L21 4Z" fill="currentColor"/>',
	'whatsapp-send': '<path d="M12 3a8.8 8.8 0 0 0-7.6 13.2L3.2 21l4.9-1.2A8.8 8.8 0 1 0 12 3Zm4.4 12.2c-.3.7-1.4 1.3-2 1.4-.6.1-1.3.1-2.2-.2-1.8-.6-3.4-2-4.4-3.6-.5-.8-.8-1.6-.7-2.4.1-.7.5-1.3 1-1.6.3-.2.7-.2.9.2l.7 1.6c.1.3 0 .6-.2.8l-.4.5c.6 1.1 1.5 1.9 2.6 2.5l.6-.5c.2-.2.5-.2.8-.1l1.5.7c.3.2.4.4.4.7Z" fill="currentColor"/>',
	'discord-send': '<path d="M19.2 6.2A15 15 0 0 0 15.4 5l-.4.8a13.5 13.5 0 0 0-6 0L8.6 5a15 15 0 0 0-3.8 1.2C2.4 9.8 1.8 13.4 2.1 16.9a15.3 15.3 0 0 0 4.6 2.3l1-1.6a9.6 9.6 0 0 1-1.5-.7l.4-.3a10.8 10.8 0 0 0 10.8 0l.4.3a9.6 9.6 0 0 1-1.5.7l1 1.6a15.3 15.3 0 0 0 4.6-2.3c.3-4.1-.6-7.6-2.7-10.7ZM9.5 14.5c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8Zm5 0c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8Z" fill="currentColor"/>',
	'slack-send': '<path d="M9.5 4a1.5 1.5 0 1 0 0 3h1.5V5.5A1.5 1.5 0 0 0 9.5 4Zm-5 5.5a1.5 1.5 0 1 0 3 0V8H6a1.5 1.5 0 0 0-1.5 1.5Zm10-5.5A1.5 1.5 0 0 0 13 5.5V7h1.5a1.5 1.5 0 1 0 0-3Zm5 5.5A1.5 1.5 0 0 0 18 8h-1.5v1.5a1.5 1.5 0 1 0 3 0Zm-10 10.5A1.5 1.5 0 0 0 11 18.5V17H9.5a1.5 1.5 0 1 0 0 3Zm-5-5.5A1.5 1.5 0 0 0 6 16h1.5v-1.5a1.5 1.5 0 1 0-3 0Zm10 5.5a1.5 1.5 0 1 0 0-3H13v1.5a1.5 1.5 0 0 0 1.5 1.5Zm5-5.5a1.5 1.5 0 1 0-3 0V16H18a1.5 1.5 0 0 0 1.5-1.5Z" fill="currentColor"/>',
	'int-reddit': '<circle cx="12" cy="13.5" r="7" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M12 6.5 14 3l3 .8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/><circle cx="18" cy="4" r="1.3" fill="currentColor"/><circle cx="9.5" cy="12.5" r="1.1" fill="currentColor"/><circle cx="14.5" cy="12.5" r="1.1" fill="currentColor"/><path d="M9.5 16c1.4 1 3.6 1 5 0" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/>',
	'int-youtube': '<rect x="2.5" y="5.5" width="19" height="13" rx="3.5" stroke="currentColor" stroke-width="1.8" fill="none"/><polygon points="10,9 16,12 10,15" fill="currentColor"/>',
	'int-twitch': '<path d="M4 3h16v11l-4 4h-3l-2.5 2.5V18H6V6L4 3Zm12 4v4m-4-4v4" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>',
	'int-mattermost': '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.9" fill="none"/><path d="m14.5 6.5-3 6 3 2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

	// CRM & Marketing
	'int-hubspot': '<circle cx="14" cy="12" r="3.5" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="14" cy="4.8" r="1.5" fill="currentColor"/><circle cx="6" cy="12" r="1.8" fill="currentColor"/><circle cx="18.5" cy="18" r="1.5" fill="currentColor"/><path d="M14 6.3v2.2M7.8 12h2.7M16.5 14.5l1.3 2.2" stroke="currentColor" stroke-width="1.8"/>',
	'int-salesforce': '<path d="M6.5 17.5h11a3.5 3.5 0 0 0 .8-6.9 4.5 4.5 0 0 0-7.8-2.4A4.2 4.2 0 0 0 4 11.8a3.8 3.8 0 0 0 2.5 5.7Z" fill="currentColor"/>',
	'int-stripe': '<path d="M13.6 10.6c-1.8-.6-2.7-1-2.7-1.7 0-.6.6-1 1.6-1 1.4 0 2.8.5 3.8 1l.6-3.1c-1-.5-2.5-.9-4.3-.9-3.3 0-5.4 1.7-5.4 4.3 0 2.9 2.6 3.7 4.4 4.3 1.8.6 2.5 1 2.5 1.8 0 .8-.7 1.2-1.9 1.2-1.5 0-3.2-.6-4.4-1.3L7.2 18.4c1.2.7 3.1 1.2 5.1 1.2 3.6 0 5.7-1.7 5.7-4.5 0-2.9-2.2-3.7-4.4-4.5Z" fill="currentColor"/>',
	'int-paypal': '<path d="M7.5 19H5l2.2-13h5.6c2.7 0 4.3 1.4 3.9 4-.5 3-2.6 4.4-5.5 4.4H9.3L8.5 19H7.5Zm4.8-7.5c1.3 0 2.2-.7 2.4-1.8.2-1-.4-1.6-1.7-1.6H9.8l-.6 3.4h3.1Z" fill="currentColor"/>',
	'int-shopify': '<path d="M16.5 6.5 15 4.5a3 3 0 0 0-6 0L7.5 6.5H5l-1.5 13h17L19 6.5h-2.5Zm-6.5-1a2 2 0 0 1 4 0v1h-4v-1Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"/><path d="M10.5 11.5s.5-1 1.8-1 1.7.7 1.7 1.4c0 1.4-2.8 1.2-2.8 2.7 0 .8.8 1.4 2 1.4 1 0 1.7-.4 1.7-.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/>',

	// Databases & Storage
	'postgres-sql': '<ellipse cx="12" cy="6.5" rx="6.5" ry="2.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M5.5 6.5v11c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-11M5.5 12c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5" stroke="currentColor" stroke-width="1.8" fill="none"/>',
	'int-mongodb': '<path d="M12 2.5c3.5 4.2 5 7.4 5 10.7 0 3-1.8 5.2-4.3 6.1L12 21.5l-.7-2.2C8.8 18.4 7 16.2 7 13.2 7 9.9 8.5 6.7 12 2.5Z" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M12 8v11" stroke="currentColor" stroke-width="1.5"/>',
	'int-supabase': '<path d="M13.5 2.5 4.5 13h7l-1 8.5 9-10.5h-7l1-8.5Z" fill="currentColor"/>',
	'int-firebase': '<path d="m6 17.5 2.2-13L12 10l3.5-5.5L18 17.5 12 21l-6-3.5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>',
	'int-redis': '<path d="m12 4 8 4-8 4-8-4 8-4Zm-8 8 8 4 8-4M4 16l8 4 8-4" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>',
	'int-airtable': '<path d="m12 3.5 8 3.5-8 3.5-8-3.5 8-3.5ZM4 9.5l7.2 3.2v7.8L4 17.2V9.5Zm16 0v7.7l-7.2 3.3v-7.8L20 9.5Z" fill="currentColor"/>',

	// Project Management & DevTools
	'notion-action': '<path d="M5 4.5 14.5 3.5 19 6v13l-9.5 1L5 17.5v-13Zm4 4.5v7l1.5-.2v-4l3.5 4.5 1.5-.2V9l-1.5.2v3.8L10.5 8.8 9 9Z" fill="currentColor"/>',
	'int-trello': '<rect x="3.5" y="3.5" width="17" height="17" rx="3" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="6.5" y="6.5" width="4.2" height="10" rx="1" fill="currentColor"/><rect x="13.3" y="6.5" width="4.2" height="6.5" rx="1" fill="currentColor"/>',
	'int-asana': '<circle cx="12" cy="7.5" r="3" fill="currentColor"/><circle cx="7" cy="15.5" r="3" fill="currentColor"/><circle cx="17" cy="15.5" r="3" fill="currentColor"/>',
	'int-jira': '<path d="M12 3 4.5 10.5l3 3L12 9l4.5 4.5 3-3L12 3Zm0 8-4 4 4 4 4-4-4-4Z" fill="currentColor"/>',
	'int-linear': '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M5.5 14.5 14.5 5.5M8 17.5l9.5-9.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
	'github-action': '<path d="M12 2.5a9.5 9.5 0 0 0-3 18.5c.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.3-3.4-1.3-.4-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.4 1.1 3 .8.1-.6.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.4 9.4 0 0 1 5 0c2-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.7.7 1 1.6 1 2.7 0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A9.5 9.5 0 0 0 12 2.5Z" fill="currentColor"/>',
	'int-gitlab': '<path d="m12 20.5 3.3-10H8.7l3.3 10Zm-3.3-10L5.5 3.5 3 10.5h5.7Zm6.6 0 3.2-7L21 10.5h-5.7Zm-12.3 0L12 20.5l-9-10Zm18 0-9 10 9-10Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" fill="none"/>',

	// Core Automation Helper Nodes & 15 Services
	'manual-trigger': '<path d="M13 2 4 14h6.5L9 22l11-12h-6.5L13 2Z" fill="currentColor"/>',
	'schedule-trigger': '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.9" fill="none"/><path d="M12 7v5l3.5 2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
	'webhook-trigger': '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.1 1.1M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.1-1.1" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
	'form-trigger': '<rect x="5" y="3" width="14" height="18" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
	'chat-trigger': '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H9l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5v-8Z" stroke="currentColor" stroke-width="1.8" fill="none"/>',
	'error-trigger': '<path d="M12 3 2.5 19.5h19L12 3Zm0 6.5v4.5m0 3h.01" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
	'ai-automation': '<path d="M9.5 4.5a3 3 0 0 1 5 0M6 8a3 3 0 0 0-2 5.2A3.5 3.5 0 0 0 7.5 19H12m0-14.5V19m0 0h4.5A3.5 3.5 0 0 0 20 13.2 3 3 0 0 0 18 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
	'ai-agent': '<rect x="4.5" y="6.5" width="15" height="12" rx="3" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="9.2" cy="12.2" r="1.4" fill="currentColor"/><circle cx="14.8" cy="12.2" r="1.4" fill="currentColor"/><path d="M12 3v3.5M8 21h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
	'lead-generation': '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="12" cy="12" r="4.5" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
	'email-send': '<rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="m3.5 6.5 8.5 6 8.5-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
	'social-media': '<path d="M4 11v2a2 2 0 0 0 2 2h2l7 4V5L8 9H6a2 2 0 0 0-2 2Zm14-2.5a5 5 0 0 1 0 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
	'customer-support': '<path d="M4 13v-1a8 8 0 0 1 16 0v1m-14 0h2v5H6a2 2 0 0 1-2-2v-3Zm12 0h2v3a2 2 0 0 1-2 2h-2v-5Z" stroke="currentColor" stroke-width="1.8" fill="none"/>',
	'crm-automation': '<circle cx="9" cy="8.5" r="3" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="16.5" cy="9.5" r="2.3" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M3.5 19c0-2.8 2.5-4.5 5.5-4.5s5.5 1.7 5.5 4.5m1.5-3.5c2 0 4 1.2 4 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
	'ecommerce-automation': '<path d="M3 4h2.5l2.2 10h10.5l2-7H7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="9" cy="18.5" r="1.5" fill="currentColor"/><circle cx="17" cy="18.5" r="1.5" fill="currentColor"/>',
	'data-scraping': '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M3.8 12h16.4M12 3.5a12 12 0 0 1 0 17M12 3.5a12 12 0 0 0 0 17" stroke="currentColor" stroke-width="1.6" fill="none"/>',
	'data-processing': '<path d="M5 19V11m5 8V6m5 13v-5m4 5V8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
	'document-automation': '<path d="M6 3h8l5 5v13H6V3Zm8 0v5h5M9 13h6M9 16.5h4" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"/>',
	'api-integration': '<path d="M9 7V3m6 4V3M7 7h10v4a5 5 0 0 1-10 0V7Zm5 9v5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
	'http-request': '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M4 9h16M4 15h16M12 3.5c2.5 2.5 2.5 14.5 0 17M12 3.5c-2.5 2.5-2.5 14.5 0 17" stroke="currentColor" stroke-width="1.6" fill="none"/>',
	'database-automation': '<ellipse cx="12" cy="6" rx="6.5" ry="2.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M5.5 6v12c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5V6M5.5 12c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5" stroke="currentColor" stroke-width="1.8" fill="none"/>',
	'code-js': '<path d="m8 8-4 4 4 4m8-8 4 4-4 4m-2.5-10-3 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
	'if-condition': '<path d="M6 5v6a3 3 0 0 0 3 3h6m0 0-3-3m3 3-3 3M6 19v-8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
	'switch-router': '<path d="M4 7h10m4 0h2M4 17h4m4 0h8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="16" cy="7" r="2.2" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="10" cy="17" r="2.2" stroke="currentColor" stroke-width="1.8" fill="none"/>',
};

const PROFILE_FALLBACK = {
	ai: SVG_PATHS['ai-agent'],
	vector: SVG_PATHS['int-pinecone'],
	database: SVG_PATHS['database-automation'],
	storage: SVG_PATHS['int-google-drive'],
	crm: SVG_PATHS['crm-automation'],
	ecommerce: SVG_PATHS['ecommerce-automation'],
	pm: SVG_PATHS['int-trello'],
	social: SVG_PATHS['social-media'],
	workspace: SVG_PATHS['int-google-docs'],
	devtools: SVG_PATHS['code-js'],
};

export function renderBrandIconHtml(def, size = 21) {
	const type = typeof def === 'string' ? def : def?.type || '';
	const profile = typeof def === 'object' ? def?.integrationProfile : '';
	const name = typeof def === 'object' ? def?.name || '' : '';

	const inner = SVG_PATHS[type] || PROFILE_FALLBACK[profile];
	if (inner) {
		return `<svg class="ah-real-svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
	}

	// Clean stylized monogram for specialized apps without custom path
	const initials = name
		.replace(/[^a-zA-Z0-9 ]/g, ' ')
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((w) => w[0]?.toUpperCase() || '')
		.join('') || 'AH';

	return `<span class="ah-real-monogram">${initials}</span>`;
}
