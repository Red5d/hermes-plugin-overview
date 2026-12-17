# Plugin Overview for Hermes

A Hermes Desktop + Dashboard plugin that adds a full-page **Plugin Overview** view (accessible from the left sidebar and `⌘K` command palette) for viewing and managing plugins across all of your Hermes profiles in one place.

## Features

- **Cross-profile inventory**: Lists every non-bundled plugin installed in any Hermes profile, along with its version, source, description, and active profile badges.
- **Search & profile filtering**: Filter the list by plugin name/description or by profile.
- **Multi-select profile dropdown**: Each plugin row has a right-side profile multi-select popover showing which profiles have the plugin installed/enabled.
- **Confirm-before-apply**: Changing selections and clicking outside the dropdown opens a confirmation dialog summarizing what will be installed/enabled or disabled/removed. Clicking **Cancel** reverts the dropdown; clicking **Apply** applies the changes across the selected profiles.
- **Responsive layout**: Adapts cleanly between desktop and mobile viewports.

## Installation

```bash
hermes plugins install Red5d/hermes-plugin-overview
hermes plugins enable plugin-overview
```

Then restart the Hermes dashboard (if running) so the backend API routes mount, and run **Reload desktop plugins** from `⌘K` in Hermes Desktop.

## Structure

- `plugin.yaml` — Hermes plugin manifest
- `__init__.py` — Root plugin entry point (no-op; surface lives in `dashboard/` and `desktop/`)
- `dashboard/manifest.json` & `dashboard/plugin_api.py` — FastAPI routes mounted at `/api/plugins/plugin-overview/`
- `desktop/src/plugin.tsx` & `desktop/plugin.js` — Hermes Desktop UI bundle
- `tests/test_plugin_api.py` — Unit tests for the backend API logic

## Development

Rebuild the desktop bundle after editing `desktop/src/plugin.tsx`:

```bash
cd desktop
npm run build
```

Run the backend unit tests:

```bash
python -m unittest tests/test_plugin_api.py -v
```

## License

MIT
