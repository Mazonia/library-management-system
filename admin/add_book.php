<?php
define('ADMIN_ONLY', true);
define('SCANS', true);
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
require_once __DIR__ . '/../layout.php';

$error = '';
$b = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    // The form may have been filled in from a lookup, so it is checked like anything a visitor types.
    [$b, $bad] = check_book($_POST);
    $error = $bad ?? '';
    if ($error === '') {
        try {
            rows($conn, 'INSERT INTO Books (Title, Author, PublicationYear, Genre, ISBN, AvailableCopies) VALUES (?, ?, ?, ?, ?, ?)', array_values($b));
            done($b['Title'] . ' added.', 'add_book.php');
        } catch (mysqli_sql_exception $e) {
            if ($e->getCode() !== 1062) {
                throw $e;
            }
            $error = 'A book with that ISBN is already in the catalogue.';
        }
    }
}
$subjects = rows($conn, "SELECT DISTINCT Genre FROM Books WHERE Genre <> '' ORDER BY Genre LIMIT 100");

page_top('Add a book', 'Books');
echo '<a class="back" href="manage_books.php">Books</a>';
page_head('Add a book', '', $error);
?>
<form method="post" class="add" id="add-book">
    <?= csrf_field() ?>
    <div class="add-scan" hidden>
        <div id="cam" hidden></div>
        <div id="pic">
            <p>Scan the barcode on the back cover. The title, author, year, subject and cover are looked up for you.</p>
            <div class="scan-ways"></div>
        </div>
    </div>
    <div class="add-form">
        <label>ISBN<span class="with"><input name="isbn" value="<?= h($b['ISBN'] ?? '') ?>" maxlength="20" autocomplete="off" required><button type="button" class="btn" id="look-up" hidden>Look up</button></span></label>
        <p id="scan-note" class="hint" role="status">The 10 or 13 digits under the stripes.</p>
        <?php
        input('Title', 'title', $b['Title'] ?? '', 'maxlength="255" required');
        input('Author', 'author', $b['Author'] ?? '', 'maxlength="255" required');
        input('Subject', 'genre', $b['Genre'] ?? '', 'maxlength="100" list="subjects"');
        ?>
        <div class="pair">
            <?php
            input('Published', 'publication_year', $b['PublicationYear'] ?? '', 'type="number" min="1" max="' . ((int)date('Y') + 1) . '" required');
            input('Copies', 'available_copies', $b['AvailableCopies'] ?? 1, 'type="number" min="0" max="10000" required');
            ?>
        </div>
        <datalist id="subjects"><?php foreach ($subjects as $s): ?><option><?= h($s['Genre']) ?></option><?php endforeach; ?></datalist>
        <button class="btn go" name="add_book" value="1">Add to the catalogue</button>
    </div>
</form>
<?php page_end();
