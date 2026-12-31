<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
require_once __DIR__ . '/../layout.php';

$since = (new DateTimeImmutable('-12 months'))->format('Y-m-d');
$loans = rows($conn, 'SELECT COUNT(*) AS n, COALESCE(SUM(COALESCE(ReturnDate, CURDATE()) > DueDate), 0) AS late, COALESCE(SUM(OverdueFee), 0) AS fees FROM Borrowings WHERE BorrowDate >= ?', [$since])[0];
$titles = rows($conn, 'SELECT k.Title AS name, k.Author AS more, COUNT(*) AS n FROM Borrowings b JOIN Books k ON k.BookID = b.BookID WHERE b.BorrowDate >= ? GROUP BY k.BookID, k.Title, k.Author ORDER BY n DESC, k.Title LIMIT 10', [$since]);
$subjects = rows($conn, "SELECT COALESCE(NULLIF(k.Genre, ''), 'No subject') AS name, '' AS more, COUNT(*) AS n FROM Borrowings b JOIN Books k ON k.BookID = b.BookID WHERE b.BorrowDate >= ? GROUP BY name ORDER BY n DESC, name LIMIT 20", [$since]);
$idle = rows($conn, 'SELECT k.Title FROM Books k WHERE NOT EXISTS (SELECT 1 FROM Borrowings b WHERE b.BookID = k.BookID AND b.BorrowDate >= ?) ORDER BY k.Title LIMIT 200', [$since]);

/** A table with a bar for each row. All bars in a table share one scale and the number stands beside each. */
function bars(string $what, array $rows): void
{
    if (!$rows) {
        echo '<p class="none">No loans in this period.</p>';
        return;
    }
    $top = max(array_column($rows, 'n'));
    echo '<table class="bars"><thead class="sr"><tr><th scope="col">' . h($what) . '</th><td></td><th scope="col">Loans</th></tr></thead><tbody>';
    foreach ($rows as $r) {
        echo '<tr><th scope="row">' . h($r['name']) . ($r['more'] !== '' ? '<small>' . h($r['more']) . '</small>' : '') . '</th>'
            . '<td><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect width="' . round($r['n'] / $top * 100, 1) . '" height="10"/></svg></td>'
            . '<td class="num">' . (int)$r['n'] . '</td></tr>';
    }
    echo '</tbody></table>';
}

page_top('Report', 'Report');
page_head('Report', number_format((int)$loans['n']) . ((int)$loans['n'] === 1 ? ' loan' : ' loans') . ' in the last twelve months. ' . number_format((int)$loans['late']) . ' came back late or are late now, ' . money((float)$loans['fees']) . ' charged in late fees.');
?>
<div class="two">
    <section><h2>Most borrowed</h2><?php bars('Book', $titles) ?></section>
    <section><h2>Loans by subject</h2><?php bars('Subject', $subjects) ?></section>
</div>
<?php if ($idle): ?>
<h2 class="gap">Not borrowed in that time</h2>
<p class="idle"><?= h(implode('; ', array_column($idle, 'Title'))) ?>.<?= count($idle) === 200 ? ' These are the first 200.' : '' ?></p>
<?php endif;
page_end();
