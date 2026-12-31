<?php
define('ADMIN_ONLY', true);
define('SCANS', true);
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
require_once __DIR__ . '/../layout.php';

$error = '';
$isbn = '';
$memberId = 0;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $isbn = strtoupper(preg_replace('/[\s-]/', '', field('isbn', 20)) ?? '');
    $memberId = int_field('member_id');
    [$ok, $said] = match (true) {
        isset($_POST['lend']) => lend($conn, $isbn, $memberId),
        isset($_POST['reserve']) => reserve($conn, $isbn, $memberId),
        isset($_POST['return']) => give_back($conn, int_field('return')),
        isset($_POST['renew']) => renew($conn, int_field('renew')),
        isset($_POST['cancel']) => (function () use ($conn) {
            rows($conn, 'DELETE FROM Reservations WHERE ReservationID = ?', [int_field('cancel')]);
            return [true, 'Reservation cancelled.'];
        })(),
        default => [false, 'Nothing was changed.'],
    };
    if ($ok) {
        done($said, 'manage_borrowings.php');
    }
    $error = $said;
}

$today = date('Y-m-d');
$open = rows($conn, 'SELECT b.BorrowingID, b.DueDate, b.Renewed, k.Title, k.ISBN, m.Name,
        EXISTS (SELECT 1 FROM Reservations r WHERE r.BookID = b.BookID) AS Wanted
   FROM Borrowings b JOIN Books k ON k.BookID = b.BookID JOIN Members m ON m.MemberID = b.MemberID
  WHERE b.ReturnDate IS NULL ORDER BY b.DueDate, b.BorrowingID LIMIT 500');
$holds = rows($conn, 'SELECT r.ReservationID, r.ReservationDate, k.Title, k.AvailableCopies, m.Name,
        (SELECT COUNT(*) FROM Reservations q WHERE q.BookID = r.BookID AND q.ReservationID < r.ReservationID) AS Ahead
   FROM Reservations r JOIN Books k ON k.BookID = r.BookID JOIN Members m ON m.MemberID = r.MemberID
  ORDER BY r.ReservationID LIMIT 200');
$back = rows($conn, 'SELECT b.ReturnDate, b.OverdueFee, k.Title, m.Name
   FROM Borrowings b JOIN Books k ON k.BookID = b.BookID JOIN Members m ON m.MemberID = b.MemberID
  WHERE b.ReturnDate IS NOT NULL ORDER BY b.ReturnDate DESC, b.BorrowingID DESC LIMIT 10');
$books = rows($conn, 'SELECT ISBN, Title FROM Books ORDER BY Title LIMIT 500');
$members = rows($conn, 'SELECT MemberID, Name FROM Members ORDER BY Name LIMIT 500');
$late = count(array_filter($open, fn($l) => $l['DueDate'] < $today));

page_top('Loans', 'Loans');
page_head('Loans', count($open) . ' out, ' . $late . ' overdue', $error);
?>
<div class="cols">
    <div>
        <h2>Out now</h2>
        <?php if ($open): ?>
        <table class="stack">
            <thead><tr><th scope="col">Book</th><th scope="col">Member</th><th scope="col">Due</th><th scope="col" class="num">Late fee</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
            <tbody>
            <?php foreach ($open as $l): $fee = late_fee($l['DueDate'], $today); ?>
                <tr data-isbn="<?= h($l['ISBN']) ?>">
                    <th scope="row"><?= h($l['Title']) ?></th>
                    <td><?= h($l['Name']) ?></td>
                    <td<?= $l['DueDate'] < $today ? ' class="gone"' : '' ?>><?= h(day($l['DueDate'])) ?></td>
                    <td class="num"><?= $fee > 0 ? h(money($fee)) : '' ?></td>
                    <td class="act"><?php
                        row_button('renew', (int)$l['BorrowingID'], 'Renew', '', why_no_renewal($l, (bool)$l['Wanted']) ?? '');
                        row_button('return', (int)$l['BorrowingID'], 'Bring back');
                    ?></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <?php else: ?><p class="none">Every book is on the shelf.</p><?php endif; ?>

        <h2 class="gap">Reserved</h2>
        <?php if ($holds): ?>
        <table class="stack">
            <thead><tr><th scope="col">Book</th><th scope="col">Member</th><th scope="col">State</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
            <tbody>
            <?php foreach ($holds as $r): $ready = $r['AvailableCopies'] > $r['Ahead']; ?>
                <tr>
                    <th scope="row"><?= h($r['Title']) ?></th>
                    <td><?= h($r['Name']) ?></td>
                    <td<?= $ready ? ' class="in"' : '' ?>><?= $ready ? 'Ready to collect' : 'Waiting since ' . h(day($r['ReservationDate'])) ?></td>
                    <td class="act"><?php row_button('cancel', (int)$r['ReservationID'], 'Cancel', 'Cancel this reservation?'); ?></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <?php else: ?><p class="none">Nobody is waiting for a book.</p><?php endif; ?>

        <?php if ($back): ?>
        <h2 class="gap">Last returned</h2>
        <table class="stack">
            <thead><tr><th scope="col">Book</th><th scope="col">Member</th><th scope="col">Returned</th><th scope="col" class="num">Late fee</th></tr></thead>
            <tbody>
            <?php foreach ($back as $l): ?>
                <tr><th scope="row"><?= h($l['Title']) ?></th><td><?= h($l['Name']) ?></td><td><?= h(day($l['ReturnDate'])) ?></td><td class="num"><?= $l['OverdueFee'] > 0 ? h(money((float)$l['OverdueFee'])) : '' ?></td></tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <?php endif; ?>
    </div>
    <form method="post" class="form soon" id="lend">
        <h2>Lend a book</h2>
        <?= csrf_field() ?>
        <div id="cam" hidden></div>
        <?php input('ISBN', 'isbn', $isbn, 'maxlength="20" list="books" required') ?>
        <div class="scan-ways" hidden></div>
        <p id="scan-note" class="hint" role="status"></p>
        <?php input('Member number', 'member_id', $memberId ?: '', 'type="number" min="1" list="members" required') ?>
        <datalist id="members"><?php foreach ($members as $m): ?><option value="<?= (int)$m['MemberID'] ?>"><?= h($m['Name']) ?></option><?php endforeach; ?></datalist>
        <datalist id="books"><?php foreach ($books as $b): ?><option value="<?= h($b['ISBN']) ?>"><?= h($b['Title']) ?></option><?php endforeach; ?></datalist>
        <button class="btn go" name="lend" value="1">Lend for two weeks</button>
        <button class="btn" name="reserve" value="1">Reserve instead</button>
        <p>You can also type part of a name or title and pick from the list.</p>
    </form>
</div>
<?php page_end();
