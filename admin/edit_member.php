<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';

$message = '';
$msgType = 'success';
$memberID = filter_var($_GET['id'] ?? ($_POST['member_id'] ?? null), FILTER_VALIDATE_INT) ?: 0;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $name = field('name');
    $grade = field('grade_class', 50);
    $contact = field('contact_info');
    $type = member_type(field('member_type', 10));
    if ($name === '' || $contact === '') {
        $message = 'Name and contact details are required.';
        $msgType = 'danger';
    } else {
        $stmt = $conn->prepare('UPDATE Members SET Name = ?, GradeClass = ?, ContactInfo = ?, MemberType = ? WHERE MemberID = ?');
        $stmt->bind_param('ssssi', $name, $grade, $contact, $type, $memberID);
        $stmt->execute();
        $message = 'Member updated.';
    }
}

$stmt = $conn->prepare('SELECT * FROM Members WHERE MemberID = ?');
$stmt->bind_param('i', $memberID);
$stmt->execute();
$member = $stmt->get_result()->fetch_assoc();
if (!$member) {
    http_response_code(404);
}
$pageTitle = 'Edit member';
include __DIR__ . '/_header.php';
?>
    <main class="container">
        <?php if ($message): ?><div class="alert alert-<?= h($msgType) ?>"><?= h($message) ?></div><?php endif; ?>
        <?php if (!$member): ?>
            <div class="card"><p>No member with that ID. <a href="manage_members.php">Back to members</a></p></div>
        <?php else: ?>
        <div class="card">
            <form method="POST" action="edit_member.php?id=<?= (int)$member['MemberID'] ?>" class="form-grid">
                <?= csrf_field() ?>
                <input type="hidden" name="member_id" value="<?= (int)$member['MemberID'] ?>">
                <div class="form-group"><label>Name</label><input type="text" name="name" class="form-control" maxlength="255" value="<?= h($member['Name']) ?>" required></div>
                <div class="form-group"><label>Grade or class</label><input type="text" name="grade_class" class="form-control" maxlength="50" value="<?= h($member['GradeClass']) ?>"></div>
                <div class="form-group"><label>Contact details</label><input type="text" name="contact_info" class="form-control" maxlength="255" value="<?= h($member['ContactInfo']) ?>" required></div>
                <div class="form-group"><label>Member type</label>
                    <select name="member_type" class="form-control">
                        <?php foreach (['Student', 'Staff'] as $t): ?>
                            <option value="<?= $t ?>"<?= $member['MemberType'] === $t ? ' selected' : '' ?>><?= $t ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
                <button type="submit" class="btn btn-primary" style="grid-column: 1 / -1;">Save changes</button>
            </form>
        </div>
        <?php endif; ?>
    </main>
</body>
</html>
