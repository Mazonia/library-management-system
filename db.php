<?php
/*
 * Shared bootstrap: database connection, session, security headers and helpers.
 * Credentials come from environment variables, never from this file.
 *
 *   DB_HOST, DB_USER, DB_PASS, DB_NAME   database connection (use a dedicated
 *                                        user with rights on this schema only)
 *   ADMIN_PASSWORD_HASH                  bcrypt/argon2 hash for the admin login,
 *                                        made with: php -r "echo password_hash('your-password', PASSWORD_DEFAULT);"
 */

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'");
header('X-Frame-Options: DENY');

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'httponly' => true,
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'samesite' => 'Strict',
        'path' => '/',
    ]);
    session_start();
}

/** Escape text for HTML output. */
function h($value): string
{
    return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . h(csrf_token()) . '">';
}

/** Reject a state-changing request that does not carry this session's token. */
function csrf_check(): void
{
    $sent = $_POST['csrf'] ?? ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    if (!is_string($sent) || empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $sent)) {
        http_response_code(403);
        exit('This form has expired. Go back, reload the page and try again.');
    }
}

function is_admin(): bool
{
    return !empty($_SESSION['admin']) && ($_SESSION['admin_until'] ?? 0) > time();
}

/** Admin pages are closed unless signed in. Sessions last 30 minutes from the last request. */
function require_admin(): void
{
    if (!is_admin()) {
        header('Location: login.php');
        exit;
    }
    $_SESSION['admin_until'] = time() + 1800;
}

/** Read a bounded string field from POST. */
function field(string $name, int $max = 255): string
{
    $v = $_POST[$name] ?? '';
    return is_string($v) ? mb_substr(trim($v), 0, $max) : '';
}

function int_field(string $name, int $min = 0, int $max = 1000000): int
{
    $v = filter_var($_POST[$name] ?? null, FILTER_VALIDATE_INT);
    return $v === false ? $min : max($min, min($max, $v));
}

function member_type(string $v): string
{
    return in_array($v, ['Student', 'Staff'], true) ? $v : 'Student';
}

// Admin pages check the session before touching the database.
if (defined('ADMIN_ONLY')) {
    require_admin();
}

if (!defined('SKIP_DB')) {
    try {
        mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
        $conn = new mysqli(
            getenv('DB_HOST') ?: 'localhost',
            getenv('DB_USER') ?: 'library_app',
            getenv('DB_PASS') ?: '',
            getenv('DB_NAME') ?: 'library_system'
        );
        $conn->set_charset('utf8mb4');
    } catch (Throwable $e) {
        error_log('Database connection failed: ' . $e->getMessage());
        http_response_code(503);
        exit('The library database is unavailable right now.');
    }
}
