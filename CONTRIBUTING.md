# Contributing to Library Management System

Thank you for contributing!

## Code Guidelines
- **PHP**: Use prepared statements for every query that carries input (`rows($conn, $sql, $args)` in `lending.php` does this). Escape output with `h()`. Forms that change data need `csrf_field()` and `csrf_check()`.
- **Pages**: No inline styles, scripts or event handlers. The Content-Security-Policy blocks them.
- **House rules**: Loan length, fees and limits are in `lending.php` and `web/src/store.js`. Change both together.
- **Browser demo**: Edit `web/src/`, then run `npm test` and `npm run build` in `web/` and commit the result. Do not edit `index.html` or `assets/app.*` by hand.
