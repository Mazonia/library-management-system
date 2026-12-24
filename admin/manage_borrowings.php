<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';

$result = $conn->query(
    'SELECT b.BorrowingID, m.Name AS MemberName, k.Title AS BookTitle, b.BorrowDate, b.DueDate, b.ReturnDate
       FROM Borrowings b
       JOIN Members m ON b.MemberID = m.MemberID
       JOIN Books k ON b.BookID = k.BookID
   ORDER BY b.BorrowDate DESC
      LIMIT 500'
);
$pageTitle = 'Borrowings';
include __DIR__ . '/_header.php';
?>
    <main class="container">
        <div class="card">
            <?php if ($result->num_rows > 0): ?>
            <table>
                <thead><tr><th>ID</th><th>Member</th><th>Book</th><th>Borrowed</th><th>Due</th><th>Returned</th><th>Status</th></tr></thead>
                <tbody>
                <?php while ($row = $result->fetch_assoc()): ?>
                    <tr>
                        <td><?= (int)$row['BorrowingID'] ?></td>
                        <td><?= h($row['MemberName']) ?></td>
                        <td><?= h($row['BookTitle']) ?></td>
                        <td><?= h($row['BorrowDate']) ?></td>
                        <td><?= h($row['DueDate']) ?></td>
                        <td><?= $row['ReturnDate'] ? h($row['ReturnDate']) : 'Not yet' ?></td>
                        <td><?= $row['ReturnDate'] ? 'Returned' : 'Out' ?></td>
                    </tr>
                <?php endwhile; ?>
                </tbody>
            </table>
            <?php else: ?>
                <p>No borrowings on record.</p>
            <?php endif; ?>
        </div>
    </main>
</body>
</html>
