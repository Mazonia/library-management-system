<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';
$counts = [];
foreach (['Books', 'Members', 'Borrowings'] as $t) {
    $counts[$t] = (int)$conn->query("SELECT COUNT(*) FROM `$t`")->fetch_row()[0];
}
$pageTitle = 'Admin dashboard';
include __DIR__ . '/_header.php';
?>
    <main class="container">
        <div class="card">
            <h2>Overview</h2>
            <p><?= $counts['Books'] ?> books · <?= $counts['Members'] ?> members · <?= $counts['Borrowings'] ?> borrowings on record</p>
        </div>
    </main>
</body>
</html>
