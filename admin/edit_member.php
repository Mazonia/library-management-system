<?php
define('ADMIN_ONLY', true);
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
require_once __DIR__ . '/../layout.php';

$id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT) ?: 0;
$member = rows($conn, 'SELECT * FROM Members WHERE MemberID = ?', [$id])[0] ?? null;
$error = '';

if ($member && $_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $member = ['Name' => field('name'), 'GradeClass' => field('grade_class', 50), 'ContactInfo' => field('contact_info'), 'MemberType' => member_type(field('member_type', 10))];
    if ($member['Name'] === '' || $member['ContactInfo'] === '') {
        $error = 'Enter a name and contact details.';
    } else {
        rows($conn, 'UPDATE Members SET Name = ?, GradeClass = ?, ContactInfo = ?, MemberType = ? WHERE MemberID = ?', [...array_values($member), $id]);
        done($member['Name'] . ' saved.', 'manage_members.php');
    }
}
if (!$member) {
    http_response_code(404);
}
page_top('Edit member', 'Members');
page_head($member ? 'Edit member' : 'Member not found', '', $error);
if ($member): ?>
<form method="post" class="form single">
    <?= csrf_field() ?>
    <?php member_fields($member) ?>
    <button class="btn go">Save</button>
    <a class="btn" href="manage_members.php">Cancel</a>
</form>
<?php else: ?>
<p><a href="manage_members.php">Back to the members</a></p>
<?php endif;
page_end();
