# Project Map

## Purpose
ImprovedTube ('Improve YouTube!') — browser extension (Manifest V3, cross-browser with Firefox Gecko settings and Safari handling) that customizes YouTube's player, layout, shortcuts, themes, playlists, and channels.

## Requirements
- Runs on `https://www.youtube.com/*` (excluding `/audiolibrary/*` and `/tv*`).
- Learning goal: understand how Chrome extensions work using this repository.

## Components
- `manifest.json`: Manifest V3 extension manifest declaring background service worker, popup/options page (`menu/index.html`), content scripts, permissions, and `web_accessible_resources`.
- `background.js`: Background service worker handling `chrome.runtime.onInstalled` migrations/defaults and runtime listeners (context menu, tab/message handling — details beyond line 120 not yet inspected).
- `menu/index.html`, `menu/index.js`, `menu/satus.js`, `menu/skeleton.js`, `menu/skeleton-parts/*`: Extension popup and options UI.
- `js&css/extension/*`: Content scripts and CSS injected into YouTube pages at `document_start` (isolated extension world); `js&css/extension/core.js` sets up `extension` state/events/messages/storage; `js&css/extension/init.js` loads storage, triggers features, and injects page-world scripts.
- `js&css/web-accessible/*`: Page-world scripts and CSS exposed via `web_accessible_resources` and injected into `https://www.youtube.com/*` so they can interact directly with YouTube's page/player globals.
- `build/`: Store packaging/locale scripts (`build/build.py`, `build/locale.py`, `build/manifest2.json`, `build/manifest3Firefox.json`).
- `tests/`: Jest unit test suite (`npm test` -> `jest tests`).

## Main Flow
```
manifest.json (extension entry config)
  ├── background.js (service worker: install/update migrations, browser-wide events/messages)
  ├── menu/index.html (popup & options UI -> reads/writes settings? [not yet verified])
  └── content_scripts (js&css/extension/* on youtube.com at document_start)
        ├── loads extension.storage + connects to background.js via chrome.runtime.sendMessage
        └── injects web_accessible_resources (js&css/web-accessible/*) into YouTube page world
              <-- DOM + CustomEvent bridge ('it-messages-from-extension' in js&css/extension/core.js)
```

## Data and Trust Boundaries
- Browser permissions (`manifest.json`): `contextMenus`, `storage`, `unlimitedStorage`; `host_permissions`: `https://www.youtube.com/*`; optional: `downloads`, `https://returnyoutubedislikeapi.com/*`.
- Settings/state stored in `chrome.storage.local` (observed in `background.js`).
- Trust boundary between isolated content script (`js&css/extension/*`, has `chrome.*` APIs) and YouTube's MAIN page world (`js&css/web-accessible/*`, shares `window` with YouTube, passes JSON over `#it-messages-from-extension` + `CustomEvent`).

## Build and Deployment
- Tests: `npm test` (`jest tests`)
- Lint: `npm run lint` (`eslint --ignore-path tests/.gitignore`)
- Store builds/manifests: `build/build.py`, `.github/workflows/` (not yet inspected)

## Unknowns
- How `menu/index.js` reads/writes `chrome.storage.local` and notifies open tabs.
- Specific responsibilities in `background.js` lines 121–403 (context menus, tab focus/blur, message actions like `tab-connected` and `inject-main-world`).
- Exact build/CI steps in `build/build.py` and `.github/workflows/`.
