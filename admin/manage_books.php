<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
require_once __DIR__ . '/../layout.php';

$error = '';
$typed = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if (isset($_POST['add_book'])) {
        [$typed, $bad] = check_book($_POST);
        $error = $bad ?? '';
        if ($error === '') {
            try {
                rows($conn, 'INSERT INTO Books (Title, Author, PublicationYear, Genre, ISBN, AvailableCopies) VALUES (?, ?, ?, ?, ?, ?)', array_values($typed));
                done($typed['Title'] . ' added.', 'manage_books.php');
            } catch (mysqli_sql_exception $e) {
                if ($e->getCode() !== 1062) {
                    throw $e;
                }
                $error = 'A book with that ISBN is already in the catalogue.';
            }
        }
    } elseif (isset($_POST['delete'])) {
        try {
            rows($conn, 'DELETE FROM Books WHERE BookID = ?', [int_field('delete')]);
            done('Book removed.', 'manage_books.php');
        } catch (mysqli_sql_exception $e) {
            if ($e->getCode() !== 1451) {
                throw $e;
            }
            $error = 'This book has loans, reservations or reviews on record, so it cannot be removed.';
        }
    }
}

$q = query('q');
$like = like($q);
$books = rows($conn, 'SELECT k.*, (SELECT COUNT(*) FROM Borrowings b WHERE b.BookID = k.BookID AND b.ReturnDate IS NULL) AS OutNow
   FROM Books k WHERE k.Title LIKE ? OR k.Author LIKE ? OR k.ISBN LIKE ? ORDER BY k.Title LIMIT 200', [$like, $like, $like]);
$total = (int)$conn->query('SELECT COUNT(*) FROM Books')->fetch_row()[0];
$subjects = rows($conn, "SELECT DISTINCT Genre FROM Books WHERE Genre <> '' ORDER BY Genre LIMIT 100");

page_top('Books', 'Books');
page_head('Books', number_format($total) . ($total === 1 ? ' title' : ' titles') . ' in the catalogue', $error);
?>
<div class="cols">
    <div>
        <a class="btn jump" href="#add">Add a book</a>
        <form method="get" class="find" role="search">
            <label class="sr" for="q">Find a book</label>
            <input id="q" type="search" name="q" maxlength="100" value="<?= h($q) ?>" placeholder="Title, author or ISBN"><button class="btn">Find</button>
        </form>
        <?php if ($books): ?>
        <table class="stack">
            <thead><tr><th scope="col">Title</th><th scope="col">Author</th><th scope="col" class="num">Published</th><th scope="col">ISBN</th><th scope="col">Copies</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
            <tbody>
            <?php foreach ($books as $b): ?>
                <tr>
                    <th scope="row"><?= h($b['Title']) ?></th>
                    <td><?= h($b['Author']) ?></td>
                    <td class="num wide"><?= (int)$b['PublicationYear'] ?></td>
                    <td class="wide keep"><?= h($b['ISBN']) ?></td>
                    <td class="keep"><?= (int)$b['AvailableCopies'] ?> in<?= $b['OutNow'] ? ', ' . (int)$b['OutNow'] . ' out' : '' ?></td>
                    <td class="act"><a class="btn small" href="edit_book.php?id=<?= (int)$b['BookID'] ?>">Edit</a><?php row_button('delete', (int)$b['BookID'], 'Remove', 'Remove ' . $b['Title'] . ' from the catalogue?'); ?></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <?php if (count($books) === 200): ?><p class="none">These are the first 200. Search to find the rest.</p><?php endif; ?>
        <?php else: ?><p class="none">No book matches that.</p><?php endif; ?>
    </div>
    <form method="post" action="manage_books.php" class="form" id="add">
        <h2>Add a book</h2>
        <?= csrf_field() ?>
        <?php book_fields($typed) ?>
        <datalist id="subjects"><?php foreach ($subjects as $s): ?><option><?= h($s['Genre']) ?></option><?php endforeach; ?></datalist>
        <button class="btn go" name="add_book" value="1">Add to the catalogue</button>
    </form>
</div>
<?php page_end();
