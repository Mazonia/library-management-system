<?php /* Shared admin header. Expects $pageTitle. */
if (!function_exists('h')) {
    http_response_code(404);
    exit;
} ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex">
    <title><?= h($pageTitle) ?> | Library Portal</title>
    <link rel="stylesheet" href="../css/style.css">
</head>
<body>
    <header class="app-header">
        <h1><?= h($pageTitle) ?></h1>
        <nav>
            <a href="index.php" class="btn btn-secondary">Dashboard</a>
            <a href="manage_books.php" class="btn btn-secondary">Books</a>
            <a href="manage_members.php" class="btn btn-secondary">Members</a>
            <a href="manage_borrowings.php" class="btn btn-secondary">Borrowings</a>
            <form method="POST" action="logout.php" style="display:inline"><?= csrf_field() ?><button class="btn btn-secondary" type="submit">Sign out</button></form>
        </nav>
    </header>
