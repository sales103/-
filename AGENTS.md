# AGENTS.md

## Cursor Cloud specific instructions

This is a purely static (HTML/CSS/JS) Arabic farm management dashboard with no build step, no package manager, and no backend. All data is stored in the browser's `localStorage`.

### Running the app

Serve the workspace root with any static file server, e.g.:

```
python3 -m http.server 8080
```

Then open `http://localhost:8080/index.html` in a browser. The app seeds demo data on first load.

### Key caveats

- **`assets/logo.png`**: The logo referenced in `index.html` lives inside `farm-pro-dashboard.zip` but is not committed as a standalone file. If the `assets/` directory is missing, extract it: `unzip -o farm-pro-dashboard.zip assets/logo.png`.
- **CDN dependencies**: Chart.js, Font Awesome, and Google Fonts are loaded from CDNs. The app functions without internet but charts and icons will not render.
- **No lint/test/build tooling**: There is no `package.json`, no ESLint, no test framework, and no build system configured in this repository.
- **RTL layout**: The app is fully Arabic (right-to-left). Browser locale does not matter; directionality is set in the HTML `dir="rtl"` attribute.
