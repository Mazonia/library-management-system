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

$https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
header_remove('X-Powered-By');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self' https://covers.openlibrary.org https://archive.org https://*.archive.org; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"
    . (defined('SCANS') ? "; connect-src 'self' https://openlibrary.org" : '')); // only the pages that look up a barcode may ask Open Library
header('Permissions-Policy: camera=' . (defined('SCANS') ? '(self)' : '()') . ', microphone=(), geolocation=()');
header('X-Frame-Options: DENY');
if ($https) {
    header('Strict-Transport-Security: max-age=31536000');
}

if (session_status() === PHP_SESSION_NONE) {
    ini_set('session.use_strict_mode', '1');
    session_set_cookie_params([
        'httponly' => true,
        'secure' => $https,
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

/** Read a search term from the address. */
function query(string $name, int $max = 100): string
{
    $v = $_GET[$name] ?? '';
    return is_string($v) ? mb_substr(trim($v), 0, $max) : '';
}

/** Turn a search term into a LIKE pattern with its own wildcards made harmless. */
function like(string $v): string
{
    return '%' . addcslashes($v, '%_\\') . '%';
}

function member_type(string $v): string
{
    return in_array($v, ['Student', 'Staff'], true) ? $v : 'Student';
}

/** True when the check digit of an ISBN-10 or ISBN-13 (digits only) adds up. */
function isbn_ok(string $d): bool
{
    $sum = 0;
    if (preg_match('/^\d{13}$/D', $d)) {
        for ($i = 0; $i < 13; $i++) {
            $sum += (int)$d[$i] * ($i % 2 ? 3 : 1);
        }
        return $sum % 10 === 0;
    }
    if (preg_match('/^\d{9}[\dX]$/D', $d)) {
        for ($i = 0; $i < 10; $i++) {
            $sum += ($d[$i] === 'X' ? 10 : (int)$d[$i]) * (10 - $i);
        }
        return $sum % 11 === 0;
    }
    return false;
}

/** Check the fields of a book from a form or the API. Returns [book, error]; error is null when it is fine. */
function check_book(array $in): array
{
    $text = fn(string $k, int $max): string => is_scalar($in[$k] ?? null) ? mb_substr(trim((string)$in[$k]), 0, $max) : '';
    $book = [
        'Title' => $text('title', 255),
        'Author' => $text('author', 255),
        'PublicationYear' => filter_var($text('publication_year', 6), FILTER_VALIDATE_INT),
        'Genre' => $text('genre', 100),
        'ISBN' => strtoupper(preg_replace('/[\s-]/', '', $text('isbn', 20)) ?? ''),
        'AvailableCopies' => filter_var($text('available_copies', 6), FILTER_VALIDATE_INT),
    ];
    $error = null;
    if ($book['Title'] === '' || $book['Author'] === '') {
        $error = 'Enter a title and an author.';
    } elseif ($book['PublicationYear'] === false || $book['PublicationYear'] < 1 || $book['PublicationYear'] > (int)date('Y') + 1) {
        $error = 'Enter the year it was published.';
    } elseif (!isbn_ok($book['ISBN'])) {
        $error = 'That ISBN does not add up. Check the digits.';
    } elseif ($book['AvailableCopies'] === false || $book['AvailableCopies'] < 0 || $book['AvailableCopies'] > 10000) {
        $error = 'Copies on the shelf must be from 0 to 10,000.';
    }
    return [$book, $error];
}

/** Keep a message for the next page, then go there, so that reloading does not send a form twice. */
function done(string $message, string $to): never
{
    $_SESSION['flash'] = $message;
    header('Location: ' . $to, true, 303);
    exit;
}

// Admin pages check the session before touching the database, and are never kept in a cache.
if (defined('ADMIN_ONLY')) {
    header('Cache-Control: no-store');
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
