# Learning Progress

## Chrome Extension Architecture (MV3)
- Introduced:
  - `manifest.json` as the entry config declaring `background.service_worker`, `action.default_popup` / `options_page`, `content_scripts`, `permissions`, and `web_accessible_resources`.
  - The three extension execution contexts in this repo: background service worker (`background.js`), extension UI (`menu/index.html`), and content scripts (`js&css/extension/*`) vs injected page-world scripts (`js&css/web-accessible/*`).
  - Why content scripts need `web_accessible_resources` + `CustomEvent` / DOM bridging (`js&css/extension/core.js`) to interact with YouTube's JS globals.
- Demonstrated understanding:
  - None recorded yet.
- Needs reinforcement:
  - How `chrome.storage.local` syncs between `menu/index.html`, `background.js`, and YouTube tabs.
