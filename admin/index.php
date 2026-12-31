<?php
define('ADMIN_ONLY', true);
define('SKIP_DB', true);
require_once __DIR__ . '/../db.php';
header('Location: manage_borrowings.php');
