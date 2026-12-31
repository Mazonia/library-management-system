<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
require_once __DIR__ . '/../layout.php';

$error = '';
$typed = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if (isset($_POST['add_member'])) {
        $typed = ['Name' => field('name'), 'GradeClass' => field('grade_class', 50), 'ContactInfo' => field('contact_info'), 'MemberType' => member_type(field('member_type', 10))];
        if ($typed['Name'] === '' || $typed['ContactInfo'] === '') {
            $error = 'Enter a name and contact details.';
        } else {
            rows($conn, 'INSERT INTO Members (Name, GradeClass, ContactInfo, MemberType) VALUES (?, ?, ?, ?)', array_values($typed));
            done($typed['Name'] . ' added. Their member number is ' . $conn->insert_id . '.', 'manage_members.php');
        }
    } elseif (isset($_POST['delete'])) {
        try {
            rows($conn, 'DELETE FROM Members WHERE MemberID = ?', [int_field('delete')]);
            done('Member removed.', 'manage_members.php');
        } catch (mysqli_sql_exception $e) {
            if ($e->getCode() !== 1451) {
                throw $e;
            }
            $error = 'This member has loans, reservations or reviews on record, so they cannot be removed.';
        }
    }
}

$q = query('q');
$like = like($q);
$members = rows($conn, 'SELECT m.*, (SELECT COUNT(*) FROM Borrowings b WHERE b.MemberID = m.MemberID AND b.ReturnDate IS NULL) AS OutNow
   FROM Members m WHERE m.Name LIKE ? OR m.GradeClass LIKE ? OR m.ContactInfo LIKE ? ORDER BY m.Name LIMIT 200', [$like, $like, $like]);
$total = (int)$conn->query('SELECT COUNT(*) FROM Members')->fetch_row()[0];

page_top('Members', 'Members');
page_head('Members', number_format($total) . ($total === 1 ? ' member' : ' members'), $error);
?>
<div class="cols">
    <div>
        <a class="btn jump" href="#add">Add a member</a>
        <form method="get" class="find" role="search">
            <label class="sr" for="q">Find a member</label>
            <input id="q" type="search" name="q" maxlength="100" value="<?= h($q) ?>" placeholder="Name, class or contact"><button class="btn">Find</button>
        </form>
        <?php if ($members): ?>
        <table class="stack">
            <thead><tr><th scope="col">Name</th><th scope="col" class="num">Number</th><th scope="col">Type</th><th scope="col">Contact</th><th scope="col" class="num">Books out</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
            <tbody>
            <?php foreach ($members as $m): ?>
                <tr>
                    <th scope="row"><?= h($m['Name']) ?></th>
                    <td class="num wide"><?= (int)$m['MemberID'] ?></td>
                    <td><?= h($m['MemberType'] . ($m['GradeClass'] ? ', ' . $m['GradeClass'] : '')) ?></td>
                    <td><?= h($m['ContactInfo']) ?></td>
                    <td class="num wide"><?= (int)$m['OutNow'] ?></td>
                    <td class="act"><a class="btn small" href="edit_member.php?id=<?= (int)$m['MemberID'] ?>">Edit</a><?php row_button('delete', (int)$m['MemberID'], 'Remove', 'Remove ' . $m['Name'] . '?'); ?></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <?php if (count($members) === 200): ?><p class="none">These are the first 200. Search to find the rest.</p><?php endif; ?>
        <?php else: ?><p class="none">No member matches that.</p><?php endif; ?>
    </div>
    <form method="post" action="manage_members.php" class="form" id="add">
        <h2>Add a member</h2>
        <?= csrf_field() ?>
        <?php member_fields($typed) ?>
        <button class="btn go" name="add_member" value="1">Add</button>
    </form>
</div>
<?php page_end();
