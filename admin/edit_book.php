<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
require_once __DIR__ . '/../layout.php';

$id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT) ?: 0;
$book = rows($conn, 'SELECT * FROM Books WHERE BookID = ?', [$id])[0] ?? null;
$error = '';
$was = $book['AvailableCopies'] ?? 0;

if ($book && $_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    [$typed, $bad] = check_book($_POST);
    $was = int_field('was', 0, 10000);
    $error = $bad ?? '';
    if ($error === '') {
        try {
            // Apply the difference, so a loan made while this form was open is not undone.
            rows($conn, 'UPDATE Books SET Title = ?, Author = ?, PublicationYear = ?, Genre = ?, ISBN = ?, AvailableCopies = GREATEST(0, AvailableCopies + ?) WHERE BookID = ?', [
                $typed['Title'], $typed['Author'], $typed['PublicationYear'], $typed['Genre'], $typed['ISBN'], $typed['AvailableCopies'] - $was, $id,
            ]);
            done($typed['Title'] . ' saved.', 'manage_books.php');
        } catch (mysqli_sql_exception $e) {
            if ($e->getCode() !== 1062) {
                throw $e;
            }
            $error = 'Another book in the catalogue has that ISBN.';
        }
    }
    $book = $typed;
}
if (!$book) {
    http_response_code(404);
}
page_top('Edit book', 'Books');
page_head($book ? 'Edit book' : 'Book not found', '', $error);
if ($book): ?>
<form method="post" class="form single">
    <?= csrf_field() ?>
    <input type="hidden" name="was" value="<?= (int)$was ?>">
    <?php book_fields($book) ?>
    <button class="btn go">Save</button>
    <a class="btn" href="manage_books.php">Cancel</a>
</form>
<?php else: ?>
<p><a href="manage_books.php">Back to the books</a></p>
<?php endif;
page_end();
