<?php
define('SKIP_DB', true);
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../layout.php';

const TRIES = 5;
const WAIT = 900;

header('Cache-Control: no-store');
if (is_admin()) {
    header('Location: manage_borrowings.php');
    exit;
}
$hash = getenv('ADMIN_PASSWORD_HASH') ?: '';
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $from = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    if ($hash === '') {
        $error = 'Sign-in is switched off until a password is set on the server.';
    } else {
        // Slow down guessing: after 5 failures from one address, wait 15 minutes. The file stays locked
        // while a password is checked, so requests sent at the same time are counted one by one.
        $file = fopen(sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'library-login-' . hash('sha256', $from . '|library-admin'), 'c+');
        if (!$file || !flock($file, LOCK_EX)) {
            http_response_code(503);
            exit('Sign-in is unavailable right now.');
        }
        $state = json_decode((string)stream_get_contents($file), true) ?: [];
        $fails = (int)($state['fails'] ?? 0);
        $since = (int)($state['since'] ?? 0);
        if (time() - $since > WAIT) {
            $fails = 0;
        }
        $password = $_POST['password'] ?? '';
        if ($fails >= TRIES) {
            http_response_code(429);
            $error = 'Too many attempts. Try again in 15 minutes.';
        } elseif (is_string($password) && password_verify($password, $hash)) {
            ftruncate($file, 0);
            fclose($file);
            session_regenerate_id(true);
            unset($_SESSION['csrf']);
            $_SESSION['admin'] = true;
            $_SESSION['admin_until'] = time() + 1800;
            error_log("Library admin: signed in from $from");
            header('Location: manage_borrowings.php', true, 303);
            exit;
        } else {
            ftruncate($file, 0);
            rewind($file);
            fwrite($file, json_encode(['fails' => $fails + 1, 'since' => $fails ? $since : time()]));
            error_log("Library admin: sign-in failed from $from");
            $error = 'That password is not right.';
        }
        fclose($file);
    }
}
page_top('Sign in', 'admin');
page_head('Admin', 'For library staff', $error);
?>
<form method="post" class="form single">
    <?= csrf_field() ?>
    <label>Password<input type="password" name="password" required autocomplete="current-password" autofocus></label>
    <button class="btn go">Sign in</button>
</form>
<?php page_end();
