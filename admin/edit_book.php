<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';

$message = '';
$msgType = 'success';
$bookID = filter_var($_GET['id'] ?? ($_POST['book_id'] ?? null), FILTER_VALIDATE_INT) ?: 0;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $title = field('title');
    $author = field('author');
    $year = int_field('publication_year', 0, (int)date('Y') + 1);
    $genre = field('genre', 100);
    $isbn = field('isbn', 20);
    $copies = int_field('available_copies', 0, 100000);
    if ($title === '' || $author === '' || $isbn === '') {
        $message = 'Title, author and ISBN are required.';
        $msgType = 'danger';
    } else {
        $stmt = $conn->prepare('UPDATE Books SET Title = ?, Author = ?, PublicationYear = ?, Genre = ?, ISBN = ?, AvailableCopies = ? WHERE BookID = ?');
        $stmt->bind_param('ssissii', $title, $author, $year, $genre, $isbn, $copies, $bookID);
        $stmt->execute();
        $message = 'Book updated.';
    }
}

$stmt = $conn->prepare('SELECT * FROM Books WHERE BookID = ?');
$stmt->bind_param('i', $bookID);
$stmt->execute();
$book = $stmt->get_result()->fetch_assoc();
if (!$book) {
    http_response_code(404);
}
$pageTitle = 'Edit book';
include __DIR__ . '/_header.php';
?>
    <main class="container">
        <?php if ($message): ?><div class="alert alert-<?= h($msgType) ?>"><?= h($message) ?></div><?php endif; ?>
        <?php if (!$book): ?>
            <div class="card"><p>No book with that ID. <a href="manage_books.php">Back to the catalogue</a></p></div>
        <?php else: ?>
        <div class="card">
            <form method="POST" action="edit_book.php?id=<?= (int)$book['BookID'] ?>" class="form-grid">
                <?= csrf_field() ?>
                <input type="hidden" name="book_id" value="<?= (int)$book['BookID'] ?>">
                <div class="form-group"><label>Title</label><input type="text" name="title" class="form-control" maxlength="255" value="<?= h($book['Title']) ?>" required></div>
                <div class="form-group"><label>Author</label><input type="text" name="author" class="form-control" maxlength="255" value="<?= h($book['Author']) ?>" required></div>
                <div class="form-group"><label>Publication year</label><input type="number" name="publication_year" class="form-control" value="<?= (int)$book['PublicationYear'] ?>" required></div>
                <div class="form-group"><label>Genre</label><input type="text" name="genre" class="form-control" maxlength="100" value="<?= h($book['Genre']) ?>"></div>
                <div class="form-group"><label>ISBN</label><input type="text" name="isbn" class="form-control" maxlength="20" value="<?= h($book['ISBN']) ?>" required></div>
                <div class="form-group"><label>Available copies</label><input type="number" name="available_copies" class="form-control" min="0" value="<?= (int)$book['AvailableCopies'] ?>" required></div>
                <button type="submit" class="btn btn-primary" style="grid-column: 1 / -1;">Save changes</button>
            </form>
        </div>
        <?php endif; ?>
    </main>
</body>
</html>
