<?php
define('SKIP_DB', true);
require_once __DIR__ . '/../db.php';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $_SESSION = [];
    session_destroy();
}
header('Location: login.php');
