<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';

$message = '';
$msg_type = 'success';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['add_book'])) {
    $title = field('title');
    $author = field('author');
    $publication_year = int_field('publication_year', 0, (int)date('Y') + 1);
    $genre = field('genre', 100);
    $isbn = field('isbn', 20);
    $available_copies = int_field('available_copies', 0, 100000);

    $stmt = $conn->prepare("INSERT INTO Books (Title, Author, PublicationYear, Genre, ISBN, AvailableCopies) VALUES (?, ?, ?, ?, ?, ?)");
    if ($stmt) {
        $stmt->bind_param("ssissi", $title, $author, $publication_year, $genre, $isbn, $available_copies);
        if ($stmt->execute()) {
            $message = "New book added successfully.";
        } else {
            $message = 'The book could not be added.';
            $msg_type = 'danger';
        }
        $stmt->close();
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['delete'])) {
    $bookID = int_field('delete', 1);
    $stmt = $conn->prepare("DELETE FROM Books WHERE BookID = ?");
    if ($stmt) {
        $stmt->bind_param("i", $bookID);
        try {
            $stmt->execute();
            $message = "Book deleted successfully.";
        } catch (mysqli_sql_exception $e) {
            $message = 'This book still has borrowings on record, so it cannot be deleted.';
            $msg_type = 'danger';
        }
        $stmt->close();
    }
}

$result = $conn->query("SELECT * FROM Books ORDER BY BookID DESC");
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex">
    <title>Manage Books | Library Portal</title>
    <link rel="stylesheet" href="../css/style.css">
</head>
<body>
    <header class="app-header">
        <h1>Book catalogue</h1>
        <nav>
            <a href="index.php" class="btn btn-secondary">Dashboard</a>
            <form method="POST" action="logout.php" style="display:inline"><?= csrf_field() ?><button class="btn btn-secondary" type="submit">Sign out</button></form>
        </nav>
    </header>

    <main class="container">
        <?php if ($message): ?>
            <div class="alert alert-<?= h($msg_type) ?>"><?= htmlspecialchars($message) ?></div>
        <?php endif; ?>

        <div class="card">
            <h2>Add New Book</h2>
            <form method="POST" action="" class="form-grid">
                <?= csrf_field() ?>
                <div class="form-group">
                    <label>Title</label>
                    <input type="text" name="title" class="form-control" required placeholder="e.g. To Kill a Mockingbird">
                </div>
                <div class="form-group">
                    <label>Author</label>
                    <input type="text" name="author" class="form-control" required placeholder="e.g. Harper Lee">
                </div>
                <div class="form-group">
                    <label>Publication Year</label>
                    <input type="number" name="publication_year" class="form-control" required placeholder="e.g. 1960">
                </div>
                <div class="form-group">
                    <label>Genre</label>
                    <input type="text" name="genre" class="form-control" placeholder="e.g. Fiction">
                </div>
                <div class="form-group">
                    <label>ISBN</label>
                    <input type="text" name="isbn" class="form-control" required placeholder="9780061120084">
                </div>
                <div class="form-group">
                    <label>Available Copies</label>
                    <input type="number" name="available_copies" class="form-control" required min="0" value="1">
                </div>
                <button type="submit" name="add_book" class="btn btn-primary" style="grid-column: 1 / -1;">+ Add Book to Inventory</button>
            </form>
        </div>

        <div class="card" style="margin-top: 2rem;">
            <h2>Existing Catalog</h2>
            <?php if ($result && $result->num_rows > 0): ?>
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Title</th>
                            <th>Author</th>
                            <th>Year</th>
                            <th>Genre</th>
                            <th>ISBN</th>
                            <th>Copies</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php while ($row = $result->fetch_assoc()): ?>
                            <tr>
                                <td><?= (int)$row['BookID'] ?></td>
                                <td><strong><?= htmlspecialchars($row['Title']) ?></strong></td>
                                <td><?= htmlspecialchars($row['Author']) ?></td>
                                <td><?= (int)$row['PublicationYear'] ?></td>
                                <td><span class="badge"><?= htmlspecialchars($row['Genre'] ?? 'Unassigned') ?></span></td>
                                <td><code><?= htmlspecialchars($row['ISBN']) ?></code></td>
                                <td><?= (int)$row['AvailableCopies'] ?></td>
                                <td>
                                    <a href="edit_book.php?id=<?= (int)$row['BookID'] ?>" class="btn btn-sm btn-primary">Edit</a>
                                    <form method="POST" action="" style="display:inline" onsubmit="return confirm('Delete this book?')">
                                        <?= csrf_field() ?>
                                        <button type="submit" name="delete" value="<?= (int)$row['BookID'] ?>" class="btn btn-sm btn-danger">Delete</button>
                                    </form>
                                </td>
                            </tr>
                        <?php endwhile; ?>
                    </tbody>
                </table>
            <?php else: ?>
                <p>No books currently in the catalog.</p>
            <?php endif; ?>
        </div>
    </main>
</body>
</html>
