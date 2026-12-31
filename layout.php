<?php
/* Page frame shared by the public catalogue and the admin. Include after db.php. */
const ADMIN_PAGES = ['Loans' => 'manage_borrowings.php', 'Books' => 'manage_books.php', 'Members' => 'manage_members.php', 'Report' => 'reports.php'];
if (!function_exists('h')) {
    http_response_code(404);
    exit;
}

/** Whether this page stands beside the admin menu. page_top() decides it and page_end() asks. */
function beside_menu(?bool $set = null): bool
{
    static $is = false;
    return $is = $set ?? $is;
}

function page_top(string $title, string $current = ''): void
{
    $inside = beside_menu(is_admin() && isset(ADMIN_PAGES[$current]));
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title><?= h($title) ?> | Bibliotheca</title>
    <link rel="icon" href="../assets/icon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="../css/style.css">
    <script src="../js/script.js" defer></script>
    <?php if (defined('SCANS')): ?><script src="../js/scan.js" defer></script>
    <?php endif; ?>
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="top">
    <a class="brand" href="../user/search_books.php"><img src="../assets/icon.svg" alt="" width="26" height="26">Bibliotheca</a>
    <nav aria-label="Main">
        <a href="../user/search_books.php"<?= $current === 'catalogue' ? ' aria-current="page"' : '' ?>>Catalogue</a>
        <a href="../admin/<?= is_admin() ? 'manage_borrowings.php' : 'login.php' ?>"<?= $inside || $current === 'admin' ? ' aria-current="true"' : '' ?>>Admin</a>
        <?php if (is_admin()): ?>
        <form method="post" action="../admin/logout.php"><?= csrf_field() ?><button type="submit">Sign out</button></form>
        <?php endif; ?>
    </nav>
</header>
<?php if ($inside): ?>
<div class="admin">
<nav class="menu" aria-label="Admin">
    <?php foreach (ADMIN_PAGES as $label => $file): ?>
    <a href="<?= $file ?>"<?= $current === $label ? ' aria-current="page"' : '' ?>><?= $label ?></a>
    <?php endforeach; ?>
</nav>
<?php endif; ?>
<main id="main" class="<?= $inside ? 'work' : 'wrap' ?>">
    <?php
}

/** Heading, then the message left by the last action or the error from this one. */
function page_head(string $title, string $sub = '', string $error = ''): void
{
    $flash = $_SESSION['flash'] ?? '';
    unset($_SESSION['flash']);
    echo '<div class="head"><h1>' . h($title) . '</h1>' . ($sub !== '' ? '<p class="sub">' . h($sub) . '</p>' : '') . '</div>';
    if ($error !== '') {
        echo '<p class="note bad" role="alert">' . h($error) . '</p>';
    } elseif ($flash !== '') {
        echo '<p class="note" role="status">' . h($flash) . '</p>';
    }
}

function page_end(): void
{
    echo "</main>\n" . (beside_menu() ? "</div>\n" : '') . "</body>\n</html>\n";
}

/** The front cover, fetched by the visitor's browser from Open Library. It is left out when there is none. */
function cover(string $isbn): string
{
    static $known = null;
    $known ??= require __DIR__ . '/covers.php';
    $isbn = preg_replace('/[^0-9X]/', '', $isbn) ?? '';
    $path = isset($known[$isbn]) ? 'id/' . $known[$isbn] : 'isbn/' . $isbn;
    return '<span class="cover">' . ($isbn === '' ? '' : '<img src="https://covers.openlibrary.org/b/' . $path . '-M.jpg?default=false" alt="" width="44" height="66" loading="lazy" decoding="async">') . '</span>';
}

/** One labelled input. $attrs are written by the code, never by a visitor. */
function input(string $label, string $name, $value = '', string $attrs = 'maxlength="255"'): void
{
    echo '<label>' . h($label) . '<input name="' . h($name) . '" value="' . h($value) . '" autocomplete="off" ' . $attrs . '></label>';
}

function book_fields(array $b = []): void
{
    input('Title', 'title', $b['Title'] ?? '', 'maxlength="255" required');
    input('Author', 'author', $b['Author'] ?? '', 'maxlength="255" required');
    input('Subject', 'genre', $b['Genre'] ?? '', 'maxlength="100" list="subjects"');
    echo '<div class="pair">';
    input('Published', 'publication_year', $b['PublicationYear'] ?? '', 'type="number" min="1" max="' . ((int)date('Y') + 1) . '" required');
    input('On the shelf', 'available_copies', $b['AvailableCopies'] ?? 1, 'type="number" min="0" max="10000" required');
    echo '</div>';
    input('ISBN', 'isbn', $b['ISBN'] ?? '', 'maxlength="20" required');
}

function member_fields(array $m = []): void
{
    input('Name', 'name', $m['Name'] ?? '', 'maxlength="255" required');
    echo '<label>Type<select name="member_type">';
    foreach (['Student', 'Staff'] as $t) {
        echo '<option' . (($m['MemberType'] ?? '') === $t ? ' selected' : '') . '>' . $t . '</option>';
    }
    echo '</select></label>';
    input('Class or department', 'grade_class', $m['GradeClass'] ?? '', 'maxlength="50"');
    input('Contact details', 'contact_info', $m['ContactInfo'] ?? '', 'maxlength="255" required');
}

/** A small form with one button, for an action on one row. */
function row_button(string $action, int $id, string $label, string $confirm = '', string $blocked = ''): void
{
    echo '<form method="post">' . csrf_field() . '<button class="btn small" name="' . h($action) . '" value="' . $id . '"'
        . ($confirm !== '' ? ' data-confirm="' . h($confirm) . '"' : '')
        . ($blocked !== '' ? ' disabled title="' . h($blocked) . '"' : '')
        . '>' . h($label) . '</button></form>';
}
