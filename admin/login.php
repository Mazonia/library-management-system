<?php
define('SKIP_DB', true);
require_once __DIR__ . '/../db.php';

$hash = getenv('ADMIN_PASSWORD_HASH') ?: '';
$error = '';

// Slow down guessing: after 5 failures from one address, wait 15 minutes.
$ipKey = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|library-admin');
$lockFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'library-login-' . $ipKey;
$state = is_file($lockFile) ? (json_decode((string)file_get_contents($lockFile), true) ?: []) : [];
$fails = (int)($state['fails'] ?? 0);
$since = (int)($state['since'] ?? 0);
if ($since && time() - $since > 900) {
    $fails = 0;
}
$locked = $fails >= 5;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    if ($hash === '') {
        $error = 'Admin sign-in is switched off until ADMIN_PASSWORD_HASH is set on the server.';
    } elseif ($locked) {
        $error = 'Too many attempts. Try again in 15 minutes.';
    } elseif (password_verify((string)($_POST['password'] ?? ''), $hash)) {
        @unlink($lockFile);
        session_regenerate_id(true);
        $_SESSION['admin'] = true;
        $_SESSION['admin_until'] = time() + 1800;
        error_log('Library admin signed in from ' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
        header('Location: index.php');
        exit;
    } else {
        $fails++;
        file_put_contents($lockFile, json_encode(['fails' => $fails, 'since' => $since && $fails > 1 ? $since : time()]), LOCK_EX);
        error_log('Library admin sign-in failed from ' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
        usleep(400000);
        $error = 'That password is not right.';
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin sign-in | Library Portal</title>
    <link rel="stylesheet" href="../css/style.css">
</head>
<body>
    <header class="app-header"><h1>Library admin</h1></header>
    <main class="container">
        <div class="card" style="max-width:420px">
            <h2>Sign in</h2>
            <?php if ($error): ?><div class="alert alert-danger"><?= h($error) ?></div><?php endif; ?>
            <form method="POST" action="">
                <?= csrf_field() ?>
                <div class="form-group">
                    <label for="password">Admin password</label>
                    <input id="password" type="password" name="password" class="form-control" required autocomplete="current-password">
                </div>
                <button type="submit" class="btn btn-primary">Sign in</button>
            </form>
        </div>
    </main>
</body>
</html>
