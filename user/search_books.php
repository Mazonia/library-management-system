<?php
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
require_once __DIR__ . '/../layout.php';

$q = query('search');
$subject = query('subject');
$like = like($q);
$args = [$like, $like, $like];
$where = '(k.Title LIKE ? OR k.Author LIKE ? OR k.Genre LIKE ?)';
if ($subject !== '') {
    $where .= ' AND k.Genre = ?';
    $args[] = $subject;
}
$books = rows($conn, "SELECT k.Title, k.ISBN, k.Author, k.Genre, k.PublicationYear, k.AvailableCopies,
        (SELECT COUNT(*) FROM Reservations r WHERE r.BookID = k.BookID) AS Waiting,
        (SELECT MIN(b.DueDate) FROM Borrowings b WHERE b.BookID = k.BookID AND b.ReturnDate IS NULL) AS NextDue
   FROM Books k WHERE $where ORDER BY k.Title LIMIT 200", $args);
$subjects = rows($conn, "SELECT Genre, COUNT(*) AS n FROM Books WHERE Genre <> '' GROUP BY Genre ORDER BY Genre LIMIT 30");

/** What a visitor needs to know about the copies: [text, class]. */
function copies(array $b): array
{
    $free = $b['AvailableCopies'] - $b['Waiting'];
    return match (true) {
        $free > 0 => [$free . ' on the shelf', 'in'],
        $b['AvailableCopies'] > 0 => ['Held for a member', 'none'],
        $b['NextDue'] !== null => [$b['NextDue'] < date('Y-m-d') ? 'Out, overdue' : 'Due back ' . day($b['NextDue']), 'gone'],
        default => ['Not on the shelf', 'none'],
    };
}

page_top('Catalogue', 'catalogue');
$n = count($books);
page_head('Catalogue', $n === 200 ? 'The first 200 titles. Search to find the rest.' : $n . ($n === 1 ? ' title' : ' titles'));
?>
<form method="get" class="find" role="search">
    <label class="sr" for="q">Search the catalogue</label>
    <input id="q" type="search" name="search" maxlength="100" value="<?= h($q) ?>" placeholder="Title, author or subject"><button class="btn go">Find</button>
</form>
<nav class="subjects" aria-label="Subject">
    <a href="search_books.php"<?= $subject === '' ? ' aria-current="true"' : '' ?>>All</a>
    <?php foreach ($subjects as $s): ?>
    <a href="?<?= h(http_build_query(['subject' => $s['Genre']])) ?>"<?= $subject === $s['Genre'] ? ' aria-current="true"' : '' ?>><?= h($s['Genre']) ?> <span><?= (int)$s['n'] ?></span></a>
    <?php endforeach; ?>
</nav>
<?php if ($books): ?>
<table class="stack books">
    <thead><tr><th scope="col" class="pic"><span class="sr">Cover</span></th><th scope="col">Title</th><th scope="col">Author</th><th scope="col">Subject</th><th scope="col" class="num">Published</th><th scope="col">Copies</th></tr></thead>
    <tbody>
    <?php foreach ($books as $b): [$text, $class] = copies($b); ?>
        <tr><td class="pic"><?= cover($b['ISBN']) ?></td><th scope="row"><?= h($b['Title']) ?></th><td><?= h($b['Author']) ?></td><td class="wide"><?= h($b['Genre']) ?></td><td class="num wide"><?= (int)$b['PublicationYear'] ?></td><td class="<?= $class ?>"><?= h($text) ?></td></tr>
    <?php endforeach; ?>
    </tbody>
</table>
<?php else: ?>
<p class="none">No book matches that. <a href="search_books.php">See all books</a></p>
<?php endif;
page_end();
