# Bibliotheca

A library management system in PHP and MySQL, with a browser demo where the catalogue is a bookcase you can take books from.

[Open the browser demo](https://mazonia.github.io/library-management-system/)

![The demo's bookcase, with cards standing where books are out on loan](.github/readme/screenshot.webp)

## The browser demo

The demo needs no server. It holds 74 real titles and keeps your changes in your own browser.

- The books stand in class order. A spine is as thick as the book's page count makes it, and every copy has its own.
- The books carry their real covers, and the spines take their colours from them. Four books that are in stand face out on top of the case.
- Choose a book to see its front cover, a line on what it is about and a portrait of its author. Open it to reach the date slip. Borrowing stamps the due date, and a dated card stays in the gap.
- "My loans" shows what you have out, with renewals, returns and reservations, and what you borrowed before.
- The admin is the librarian's side: loans and late fees, books, members, and a report of what has been borrowed.
- To add a book, open Admin, Books, Add a book and hold the barcode on the back cover up to the camera. A picture of the barcode or the typed number works too. The title, author, year, pages, class number and cover are looked up at Open Library, and the book then stands on the shelf with its real cover.
- The same scan on the loans page finds a book to lend, or offers to take it back from the member who has it.
- The clock on the wall shows your local time. When nothing moves, the picture is refined for a second or two, so shadows turn soft and edges clean.
- Every title is also in a plain list, which works with a keyboard, a screen reader or scripts switched off.

![Adding a book: the scanned barcode has filled in the form](.github/readme/add-book.webp)

![An open book with a newly stamped due date](.github/readme/date-slip.webp)

## The PHP app

![The loans page of the admin](.github/readme/admin.webp)

- A public catalogue with search and subjects. It shows which copies are in and when the next one is due.
- An admin behind a password: lend by member number and ISBN, bring back, renew, reserve.
- Barcodes are read with the camera of the computer or phone, from a picture, or with a hand-held scanner. On the "Add a book" page the title, author, year and subject are filled in from Open Library, and you check them before saving.
- A report for the last twelve months: the most borrowed books, loans by subject and titles nobody took.
- Add, edit and remove books and members. ISBN check digits are verified.
- A small JSON API (`api/books.php`) to search and, when signed in, to add books.

The database also has a table for reviews. No page uses it yet.

### House rules

The app and the demo follow the same rules. They are at the top of `lending.php` and `web/src/store.js`.

| Rule | Value |
| --- | --- |
| Loan | 14 days |
| Renewal | Once, for 14 more days, unless the book is overdue or someone is waiting |
| Late fee | GHS 0.50 a day, up to GHS 20 |
| Books at a time | 5 for students, 10 for staff |
| Reservations | First come, first served. A returned copy is held for the first in line |

A member with an overdue book has to bring it back before borrowing another.

### Run it

You need PHP 8.1 or newer with the mysqli and mbstring extensions, and MySQL 8 or MariaDB.

1. Create the database and its sample data.

   ```bash
   mysql -u root -p < "db of library.sql"
   ```

   If you have tables from an older version of this project, back them up and run `upgrade.sql` instead.

2. Create a database user for the app. It only needs to read and write rows. Do not use `root`.

   ```sql
   CREATE USER 'library_app'@'localhost' IDENTIFIED BY 'a-long-password';
   GRANT SELECT, INSERT, UPDATE, DELETE ON library_system.* TO 'library_app'@'localhost';
   ```

3. Set the connection and the admin password as environment variables. No secret is stored in the code.

   ```bash
   export DB_HOST=localhost DB_USER=library_app DB_PASS='a-long-password' DB_NAME=library_system
   export ADMIN_PASSWORD_HASH="$(php -r "echo password_hash('your-admin-password', PASSWORD_DEFAULT);")"
   ```

   The admin stays closed until `ADMIN_PASSWORD_HASH` is set.

4. Start it, then open http://localhost:8000/user/search_books.php. The admin is at http://localhost:8000/admin/login.php.

   ```bash
   php -S localhost:8000
   ```

   That server is for your own computer only. For anything else use Apache or Nginx over HTTPS, and read [SECURITY.md](SECURITY.md) first. Browsers give a page the live camera only over HTTPS or on `localhost`. Elsewhere the scan button opens the phone's own camera to take a picture of the barcode.

## Work on the demo

```bash
cd web
npm ci
npm test
npm run build
```

The build writes `index.html`, `assets/app.*` and `js/scan.js`, which is the scanner for the PHP app. The source is in `web/src/`: `barcode.js` reads the stripes, `isbn.js` asks Open Library and `scan.js` is the camera panel.

## Project layout

```
admin/                 The admin: sign-in, loans, books, add a book, members, report
user/                  Public catalogue
api/books.php          JSON search and add-book endpoint
db.php                 Connection, session, security headers, input checks
lending.php            House rules, lending, returns, renewals, reservations
layout.php             Page frame and form fields
covers.php             Open Library cover numbers for the sample books
css/, js/              Styles and script of the PHP pages
db of library.sql      Schema and sample data
upgrade.sql            Changes for a database made with the older schema
example queries.sql    Queries to try
index.html, assets/    Browser demo (built)
web/                   Source of the demo
```

## Where the pictures come from

The covers belong to their publishers and are not stored as files here. Your browser fetches them from [Open Library](https://openlibrary.org/dev/docs/api/covers) while the page is open; without that service the books show plain bindings. Screenshots in this repository show a few of them at small size. The portraits are free pictures from Wikimedia Commons, cropped to the face, each with its photographer and licence in [assets/CREDITS.md](assets/CREDITS.md).

## Licence

MIT. See [LICENSE](LICENSE). The typeface, portraits, models, textures and book facts have their own terms, listed in [assets/CREDITS.md](assets/CREDITS.md).
