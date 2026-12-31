# Security Policy

## What the PHP app does
- Every query that carries input is a prepared statement with bound parameters. Database values are HTML-escaped on output.
- The admin, and adding books through the API, need a signed-in session. Sign-in checks a password hash from the `ADMIN_PASSWORD_HASH` environment variable. With no hash set, sign-in is switched off.
- After 5 failed sign-ins from one address, sign-in is refused for 15 minutes. Attempts sent at the same moment are counted one by one. Sign-ins and failures go to the PHP error log.
- Every form that changes data carries a per-session CSRF token. Changes are POST requests, never links.
- Session cookies are HttpOnly and SameSite=Strict, and Secure over HTTPS. An admin session ends after 30 minutes without activity.
- Lending, returning and renewing run in a transaction that locks the book, so two people cannot lend the last copy twice.
- The Content-Security-Policy allows only the app's own files, plus pictures of book covers from Open Library (covers.openlibrary.org and archive.org), with no inline script or style. Only the loans page and the "Add a book" page may use the camera or ask openlibrary.org about an ISBN; for every other page both are switched off by header. Over HTTPS the app also sends HSTS.
- Barcodes are read inside the browser. No picture is uploaded or stored; only the ISBN goes to Open Library, without a referrer. The answer only fills in the form, and the server checks the form like any other input.
- Credentials come from environment variables. Error messages shown to visitors do not include database details.

## What the operator still needs to do
- Serve the app over HTTPS only, and set `display_errors` to off.
- Give the app its own database user with SELECT, INSERT, UPDATE and DELETE on this schema only.
- Keep `.git`, `web/`, `*.sql` and `*.md` out of reach. The included `.htaccess` does this on Apache when overrides are allowed. Nginx and PHP's built-in server ignore that file, so Nginx needs the same rules in its own configuration.
- If the app is behind a proxy or CDN, pass the visitor's real address to PHP. Otherwise all visitors share one sign-in limit.
- Limit the request rate on `user/search_books.php` and `api/books.php` at the web server or CDN. The app does not limit searches.
- The admin has one shared password, so the log shows an address and not a person.

## The browser demo
The GitHub Pages site runs only the static demo. It has no accounts, so its admin is open to everyone, and changes stay in the visitor's browser. It asks one other service for things: Open Library, for pictures of covers and, when a book is added, for the details of its ISBN. Open Library therefore sees the visitor's address and what was requested. No referrer is sent. The camera is used only after "Scan the barcode" is pressed, and its pictures never leave the browser. Pages cannot run PHP and shows the `.php` files as plain text, which is the same code as this repository.

## Reporting
Report vulnerabilities privately through GitHub's "Report a vulnerability" button on this repository.
