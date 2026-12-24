# Bibliotheca

A library management system in PHP and MySQL. Librarians manage books, members and borrowings from an admin area; members search the catalogue. A browser demo shows the interface without a server.

[Open the browser demo](https://mazonia.github.io/library-management-system/)

![Bibliotheca browser demo](.github/readme/screenshot.webp)

## What it does

- Catalogue of books with author, year, genre, ISBN and available copies.
- Members (students and staff), borrowings with due dates, return dates and overdue fees, reservations and reviews.
- Admin pages to add, edit and remove books and members and to record borrowings and returns.
- A member search page and a small JSON API (`api/books.php`) for searching and, for admins, adding books.
- Example SQL queries in the schema file, such as listing overdue books.

The browser demo (`index.html`) works on its own with sample data. It does not need PHP or a database.

## Run it with PHP and MySQL

Requirements: PHP 8.0 or newer with the mysqli extension, and MySQL or MariaDB.

1. Create the database and sample data.

   ```bash
   mysql -u root -p < "db of library.sql"
   ```

2. Create a database user with rights on `library_system` only. Do not use `root` for the app.

3. Set the connection and the admin password hash as environment variables. No secret is stored in the code.

   ```bash
   export DB_HOST=localhost DB_USER=library_app DB_PASS='a-long-password' DB_NAME=library_system
   export ADMIN_PASSWORD_HASH="$(php -r "echo password_hash('your-admin-password', PASSWORD_DEFAULT);")"
   ```

   The admin pages stay locked until `ADMIN_PASSWORD_HASH` is set.

4. Start the server and sign in at http://localhost:8000/admin/login.php.

   ```bash
   php -S localhost:8000
   ```

   For anything beyond local use, serve it with Apache or Nginx over HTTPS.

## Security

- Every query uses prepared statements.
- Output is escaped for HTML.
- Admin actions need a signed-in session and a CSRF token.
- Session cookies are HttpOnly and SameSite=Strict, and Secure over HTTPS.
- Pages send a Content-Security-Policy, `nosniff` and frame blocking headers.

See [SECURITY.md](SECURITY.md) to report a problem.

## Project layout

```
admin/                 Admin sign-in and management pages
user/                  Member pages and catalogue search
api/books.php          JSON search and add-book endpoint
db.php                 Connection, session, security headers and helpers
db of library.sql      Schema, sample data and example queries
index.html, css/, js/  Browser demo
```

## Licence

MIT. See [LICENSE](LICENSE).
