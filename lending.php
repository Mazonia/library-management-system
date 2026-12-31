<?php
/*
 * House rules for loans. The browser demo uses the same ones (web/src/store.js).
 * Every change locks the book's row first, so two desks cannot lend the last copy twice.
 */
const LOAN_DAYS = 14;
const FEE_PER_DAY = 0.5;
const FEE_MAX = 20;
const LOAN_LIMIT = ['Student' => 5, 'Staff' => 10];

function late_fee(string $due, string $back): float
{
    $days = (int)(new DateTimeImmutable($due))->diff(new DateTimeImmutable($back))->format('%r%a');
    return min(FEE_MAX, max(0, $days) * FEE_PER_DAY);
}

function money(float $v): string
{
    return 'GHS ' . number_format($v, 2);
}

function day(string $date): string
{
    return (new DateTimeImmutable($date))->format('D j M Y');
}

/** Run a prepared statement and return its rows, or an empty array for a write. */
function rows(mysqli $db, string $sql, array $args = []): array
{
    $stmt = $db->prepare($sql);
    $stmt->execute($args);
    $res = $stmt->get_result();
    return $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
}

/** Do $work inside a transaction. $work returns [ok, message]; nothing is saved unless ok is true. */
function in_transaction(mysqli $db, callable $work): array
{
    $db->begin_transaction();
    try {
        $result = $work();
        $result[0] ? $db->commit() : $db->rollback();
        return $result;
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}

/** Why a member cannot take this book now: [code, sentence], or null when they can. */
function why_not(mysqli $db, array $book, array $member): ?array
{
    $mine = rows($db, 'SELECT BookID, DueDate FROM Borrowings WHERE MemberID = ? AND ReturnDate IS NULL', [$member['MemberID']]);
    if (in_array($book['BookID'], array_column($mine, 'BookID'))) {
        return ['have', $member['Name'] . ' already has this book.'];
    }
    $free = (int)$book['AvailableCopies'];
    if ($free < 1) {
        return ['out', 'Every copy is out.'];
    }
    $queue = rows($db, 'SELECT r.MemberID, m.Name FROM Reservations r JOIN Members m ON m.MemberID = r.MemberID WHERE r.BookID = ? ORDER BY r.ReservationID', [$book['BookID']]);
    $place = array_search($member['MemberID'], array_column($queue, 'MemberID'));
    if ($free <= ($place === false ? count($queue) : $place)) {
        return ['held', 'The copy on the shelf is held for ' . $queue[0]['Name'] . '.'];
    }
    if ($mine && min(array_column($mine, 'DueDate')) < date('Y-m-d')) {
        return ['late', $member['Name'] . ' has a book overdue. It has to come back first.'];
    }
    if (count($mine) >= LOAN_LIMIT[$member['MemberType']]) {
        return ['limit', $member['Name'] . ' has ' . count($mine) . ' books out, which is the limit.'];
    }
    return null;
}

/** Lock a book and a member, always in that order. */
function lock_pair(mysqli $db, string $isbn, int $memberId): array
{
    $book = rows($db, 'SELECT * FROM Books WHERE ISBN = ? FOR UPDATE', [$isbn])[0] ?? null;
    $member = $book ? (rows($db, 'SELECT * FROM Members WHERE MemberID = ? FOR UPDATE', [$memberId])[0] ?? null) : null;
    return [$book, $member, $book ? 'There is no member with that number.' : 'No book in the catalogue has that ISBN.'];
}

function lend(mysqli $db, string $isbn, int $memberId): array
{
    return in_transaction($db, function () use ($db, $isbn, $memberId) {
        [$book, $member, $missing] = lock_pair($db, $isbn, $memberId);
        if (!$book || !$member) {
            return [false, $missing];
        }
        if ($no = why_not($db, $book, $member)) {
            return [false, $no[1] . (in_array($no[0], ['out', 'held'], true) ? ' You can reserve it instead.' : '')];
        }
        $due = date('Y-m-d', strtotime('+' . LOAN_DAYS . ' days'));
        rows($db, 'INSERT INTO Borrowings (BookID, MemberID, BorrowDate, DueDate) VALUES (?, ?, ?, ?)', [$book['BookID'], $memberId, date('Y-m-d'), $due]);
        rows($db, 'UPDATE Books SET AvailableCopies = AvailableCopies - 1 WHERE BookID = ?', [$book['BookID']]);
        rows($db, 'DELETE FROM Reservations WHERE BookID = ? AND MemberID = ?', [$book['BookID'], $memberId]);
        return [true, $book['Title'] . ' lent to ' . $member['Name'] . '. Due back ' . day($due) . '.'];
    });
}

function reserve(mysqli $db, string $isbn, int $memberId): array
{
    return in_transaction($db, function () use ($db, $isbn, $memberId) {
        [$book, $member, $missing] = lock_pair($db, $isbn, $memberId);
        if (!$book || !$member) {
            return [false, $missing];
        }
        $no = why_not($db, $book, $member);
        if (!$no) {
            return [false, 'A copy is on the shelf. Lend it instead.'];
        }
        if ($no[0] === 'have') {
            return [false, $no[1]];
        }
        if (rows($db, 'SELECT 1 FROM Reservations WHERE BookID = ? AND MemberID = ?', [$book['BookID'], $memberId])) {
            return [false, $member['Name'] . ' has already reserved this book.'];
        }
        rows($db, 'INSERT INTO Reservations (BookID, MemberID, ReservationDate) VALUES (?, ?, ?)', [$book['BookID'], $memberId, date('Y-m-d')]);
        return [true, $book['Title'] . ' reserved for ' . $member['Name'] . '.'];
    });
}

/** Lock an open loan together with its book. */
function lock_loan(mysqli $db, int $id): ?array
{
    $bookId = rows($db, 'SELECT BookID FROM Borrowings WHERE BorrowingID = ?', [$id])[0]['BookID'] ?? 0;
    $book = rows($db, 'SELECT BookID, Title FROM Books WHERE BookID = ? FOR UPDATE', [$bookId])[0] ?? null;
    $loan = rows($db, 'SELECT * FROM Borrowings WHERE BorrowingID = ? AND ReturnDate IS NULL FOR UPDATE', [$id])[0] ?? null;
    return $book && $loan ? $loan + $book : null;
}

function give_back(mysqli $db, int $id): array
{
    return in_transaction($db, function () use ($db, $id) {
        if (!$loan = lock_loan($db, $id)) {
            return [false, 'That loan is already closed.'];
        }
        $fee = late_fee($loan['DueDate'], date('Y-m-d'));
        rows($db, 'UPDATE Borrowings SET ReturnDate = ?, OverdueFee = ? WHERE BorrowingID = ?', [date('Y-m-d'), $fee, $id]);
        rows($db, 'UPDATE Books SET AvailableCopies = AvailableCopies + 1 WHERE BookID = ?', [$loan['BookID']]);
        $next = rows($db, 'SELECT m.Name FROM Reservations r JOIN Members m ON m.MemberID = r.MemberID WHERE r.BookID = ? ORDER BY r.ReservationID LIMIT 1', [$loan['BookID']])[0]['Name'] ?? null;
        return [true, $loan['Title'] . ' is back.' . ($fee > 0 ? ' Late fee: ' . money($fee) . '.' : '') . ($next ? " Keep it aside for $next." : '')];
    });
}

/** Why a loan cannot be renewed, or null when it can. */
function why_no_renewal(array $loan, bool $wanted): ?string
{
    return match (true) {
        (bool)$loan['Renewed'] => 'Renewed once already',
        $loan['DueDate'] < date('Y-m-d') => 'Overdue, so it cannot be renewed',
        $wanted => 'Someone is waiting for it',
        default => null,
    };
}

function renew(mysqli $db, int $id): array
{
    return in_transaction($db, function () use ($db, $id) {
        if (!$loan = lock_loan($db, $id)) {
            return [false, 'That loan is already closed.'];
        }
        $wanted = (bool)rows($db, 'SELECT 1 FROM Reservations WHERE BookID = ? LIMIT 1', [$loan['BookID']]);
        if ($no = why_no_renewal($loan, $wanted)) {
            return [false, $no . '.'];
        }
        $due = date('Y-m-d', strtotime($loan['DueDate'] . ' +' . LOAN_DAYS . ' days'));
        rows($db, 'UPDATE Borrowings SET DueDate = ?, Renewed = 1 WHERE BorrowingID = ?', [$due, $id]);
        return [true, $loan['Title'] . ' renewed. Due back ' . day($due) . '.'];
    });
}
