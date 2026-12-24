<?php
require_once __DIR__ . '/../db.php';

$search = isset($_GET['search']) && is_string($_GET['search']) ? mb_substr(trim($_GET['search']), 0, 100) : '';
$like = '%' . addcslashes($search, '%_\\') . '%';
$stmt = $conn->prepare('SELECT Title, Author, Genre, AvailableCopies FROM Books WHERE Title LIKE ? OR Author LIKE ? OR Genre LIKE ? ORDER BY Title LIMIT 200');
$stmt->bind_param('sss', $like, $like, $like);
$stmt->execute();
$result = $stmt->get_result();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Search books | Library Portal</title>
    <link rel="stylesheet" href="../css/style.css">
</head>
<body>
    <header class="app-header">
        <h1>Search books</h1>
        <nav><a href="index.php" class="btn btn-secondary">Home</a></nav>
    </header>
    <main class="container">
        <div class="card">
            <form method="GET" action="">
                <input type="search" name="search" class="form-control" maxlength="100" value="<?= h($search) ?>" placeholder="Search by title, author or genre">
                <button type="submit" class="btn btn-primary">Search</button>
            </form>
        </div>
        <div class="card" style="margin-top: 2rem;">
            <?php if ($result->num_rows > 0): ?>
            <table>
                <thead><tr><th>Title</th><th>Author</th><th>Genre</th><th>Available</th></tr></thead>
                <tbody>
                <?php while ($row = $result->fetch_assoc()): ?>
                    <tr><td><?= h($row['Title']) ?></td><td><?= h($row['Author']) ?></td><td><?= h($row['Genre']) ?></td><td><?= (int)$row['AvailableCopies'] ?></td></tr>
                <?php endwhile; ?>
                </tbody>
            </table>
            <?php else: ?>
                <p>No books match that search.</p>
            <?php endif; ?>
        </div>
    </main>
</body>
</html>
