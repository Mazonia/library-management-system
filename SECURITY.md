# Security Policy

## What the PHP app does
- Every database query is a prepared statement with bound parameters.
- All database values are HTML-escaped on output.
- Admin pages, and adding books through the API, need an admin session. Sign-in checks a password hash from the `ADMIN_PASSWORD_HASH` environment variable; with no hash set, admin sign-in is switched off.
- After 5 failed sign-ins from one address, sign-in is refused for 15 minutes. Sign-ins and failures go to the PHP error log.
- Every form that changes data carries a per-session CSRF token. Deletes are POST requests, never links.
- Session cookies are HttpOnly and SameSite=Strict, and Secure when served over HTTPS. Admin sessions expire after 30 minutes without activity.
- Database credentials come from environment variables. Error messages shown to visitors do not include database details.

## What the operator still needs to do
- Serve the app over HTTPS only.
- Give the app its own database user with rights on this schema only.
- The GitHub Pages site runs only the static demo. It cannot run PHP and shows the `.php` files as plain text, which is the same code as this repository.

## Reporting
Report vulnerabilities privately through GitHub's "Report a vulnerability" button on this repository.
