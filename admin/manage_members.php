<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';

$message = '';
$msgType = 'success';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if (isset($_POST['add_member'])) {
        $name = field('name');
        $grade = field('grade_class', 50);
        $contact = field('contact_info');
        $type = member_type(field('member_type', 10));
        if ($name === '' || $contact === '') {
            $message = 'Name and contact details are required.';
            $msgType = 'danger';
        } else {
            $stmt = $conn->prepare('INSERT INTO Members (Name, GradeClass, ContactInfo, MemberType) VALUES (?, ?, ?, ?)');
            $stmt->bind_param('ssss', $name, $grade, $contact, $type);
            $stmt->execute();
            $message = 'Member added.';
        }
    } elseif (isset($_POST['delete'])) {
        $id = int_field('delete', 1);
        $stmt = $conn->prepare('DELETE FROM Members WHERE MemberID = ?');
        $stmt->bind_param('i', $id);
        try {
            $stmt->execute();
            $message = 'Member deleted.';
        } catch (mysqli_sql_exception $e) {
            $message = 'This member still has borrowings on record, so they cannot be deleted.';
            $msgType = 'danger';
        }
    }
}

$result = $conn->query('SELECT * FROM Members ORDER BY MemberID DESC');
$pageTitle = 'Members';
include __DIR__ . '/_header.php';
?>
    <main class="container">
        <?php if ($message): ?><div class="alert alert-<?= h($msgType) ?>"><?= h($message) ?></div><?php endif; ?>
        <div class="card">
            <h2>Add a member</h2>
            <form method="POST" action="" class="form-grid">
                <?= csrf_field() ?>
                <div class="form-group"><label>Name</label><input type="text" name="name" class="form-control" maxlength="255" required></div>
                <div class="form-group"><label>Grade or class</label><input type="text" name="grade_class" class="form-control" maxlength="50" placeholder="Leave empty for staff"></div>
                <div class="form-group"><label>Contact details</label><input type="text" name="contact_info" class="form-control" maxlength="255" required></div>
                <div class="form-group"><label>Member type</label>
                    <select name="member_type" class="form-control"><option value="Student">Student</option><option value="Staff">Staff</option></select>
                </div>
                <button type="submit" name="add_member" value="1" class="btn btn-primary" style="grid-column: 1 / -1;">Add member</button>
            </form>
        </div>
        <div class="card" style="margin-top: 2rem;">
            <h2>All members</h2>
            <?php if ($result->num_rows > 0): ?>
            <table>
                <thead><tr><th>ID</th><th>Name</th><th>Grade or class</th><th>Contact</th><th>Type</th><th>Actions</th></tr></thead>
                <tbody>
                <?php while ($row = $result->fetch_assoc()): ?>
                    <tr>
                        <td><?= (int)$row['MemberID'] ?></td>
                        <td><?= h($row['Name']) ?></td>
                        <td><?= h($row['GradeClass']) ?></td>
                        <td><?= h($row['ContactInfo']) ?></td>
                        <td><?= h($row['MemberType']) ?></td>
                        <td>
                            <a href="edit_member.php?id=<?= (int)$row['MemberID'] ?>" class="btn btn-sm btn-primary">Edit</a>
                            <form method="POST" action="" style="display:inline" onsubmit="return confirm('Delete this member?')">
                                <?= csrf_field() ?>
                                <button type="submit" name="delete" value="<?= (int)$row['MemberID'] ?>" class="btn btn-sm btn-danger">Delete</button>
                            </form>
                        </td>
                    </tr>
                <?php endwhile; ?>
                </tbody>
            </table>
            <?php else: ?>
                <p>No members yet.</p>
            <?php endif; ?>
        </div>
    </main>
</body>
</html>
