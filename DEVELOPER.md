# Developer Documentation

Welcome to ImprovedTube! This guide explains how to set up the project, understand its structure, run tests, build the extension, and troubleshoot common development issues.

## 1. Project Overview

ImprovedTube is a browser extension that enhances the YouTube experience with customization, productivity features, and additional controls.

## 2. Requirements

Before starting development, install:

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/)
- npm (included with Node.js)
- Python 3 (for extension packaging)
- A supported browser for testing

## 3. Clone the Repository

```bash
git clone https://github.com/code-charity/youtube.git
cd youtube
```

## 4. Install Dependencies

```bash
npm install
```

## 5. Project Structure

| Path | Description |
|---|---|
| `background.js` | Background extension functionality |
| `manifest.json` | Browser extension configuration |
| `build/` | Browser-specific build and packaging scripts |
| `menu/` | Extension menu and interface |
| `js&css/` | JavaScript and CSS resources |
| `_locales/` | Localization and translation files |
| `tests/` | Automated tests |
| `package.json` | Project scripts and dependencies |

## 6. Development Workflow

1. Check existing issues before starting work.
2. Create a separate branch for your changes.
3. Make focused changes that address the issue.
4. Follow the existing coding style.
5. Run relevant tests and lint checks.
6. Submit a pull request with a clear description.

Example:

```bash
git switch -c feature/my-change
```

## 7. Testing

The project uses Jest for automated tests.

```bash
npm test
```

## 8. Linting

The project uses ESLint.

```bash
npm run lint
```

Resolve lint errors introduced by your changes before submitting a pull request.

## 9. Building the Extension

The Python build script is located at `build/build.py`.

Run commands from the repository root.

Examples:

```bash
python3 build/build.py -chromium-stable
python3 build/build.py -chromium-beta
python3 build/build.py -chromium-edge
python3 build/build.py -chromium-whale
python3 build/build.py -firefox
python3 build/build.py -safari
```

These commands package the extension for the selected browser.

## 10. Environment Variables

A repository search for common environment-variable references, including `process.env`, `import.meta.env`, `os.environ`, and `getenv()`, did not find any matches.

No environment variables are currently documented as required for the standard development workflow.

## 11. Browser Testing and Debugging

After making changes, test the extension in the browser you are targeting.

For Chromium-based browsers:

1. Open the browser's extensions page.
2. Enable Developer mode.
3. Select the option to load an unpacked extension.
4. Select the repository root directory containing `manifest.json`, or extract a generated browser package and select its extracted directory.
5. Reload the extension after making changes.
6. Open YouTube and verify the affected functionality.

For debugging:

- Open the browser's Developer Tools.
- Check the Console for JavaScript errors.
- Check the Network panel for failed requests.
- Inspect the extension's background service worker when investigating background functionality.
- Check the browser's extension page for manifest and loading errors.
- Try reproducing the issue in a clean browser session.

Firefox and Safari have their own extension-loading and debugging workflows. Refer to their official documentation when testing those targets.

## 12. Troubleshooting

**Dependencies are missing**

```bash
npm install
```

**Tests fail**

```bash
npm test
```

Review the failing test output and check whether your changes caused the failure.

**Lint checks fail**

```bash
npm run lint
```

Review the reported file and line numbers.

**Python is not found**

```bash
python3 --version
```

**The extension does not load**

- Check the browser's extension error messages.
- Verify that the selected directory contains a valid `manifest.json`.
- Check the browser console for JavaScript errors.
- Confirm that you selected the correct extension directory.

## 13. Useful Resources

- [Contribution Guidelines](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Project Wiki](https://github.com/ImprovedTube/YouTube/wiki)
- [Open Issues](https://github.com/code-charity/youtube/issues)

Thank you for helping improve ImprovedTube!
