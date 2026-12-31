<?php
require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../lending.php';
header('Content-Type: application/json; charset=utf-8');

function reply(int $code, array $body): never
{
    http_response_code($code);
    exit(json_encode($body, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
}

try {
    $method = $_SERVER['REQUEST_METHOD'];
    if ($method === 'GET') {
        $like = like(query('q'));
        reply(200, ['status' => 'success', 'data' => rows($conn, 'SELECT BookID, Title, Author, PublicationYear, Genre, ISBN, AvailableCopies FROM Books WHERE Title LIKE ? OR Author LIKE ? OR Genre LIKE ? OR ISBN LIKE ? ORDER BY BookID DESC LIMIT 200', [$like, $like, $like, $like])]);
    }
    if ($method !== 'POST') {
        header('Allow: GET, POST');
        reply(405, ['status' => 'error', 'message' => 'Method not allowed.']);
    }
    // Adding books is for the admin: a signed-in session plus the session's CSRF token in X-CSRF-Token.
    if (!is_admin()) {
        reply(401, ['status' => 'error', 'message' => 'Sign in to the admin first.']);
    }
    csrf_check();
    $input = json_decode((string)file_get_contents('php://input', false, null, 0, 20000), true);
    [$book, $error] = check_book((is_array($input) ? $input : $_POST) + ['available_copies' => 1]);
    if ($error) {
        reply(422, ['status' => 'error', 'message' => $error]);
    }
    rows($conn, 'INSERT INTO Books (Title, Author, PublicationYear, Genre, ISBN, AvailableCopies) VALUES (?, ?, ?, ?, ?, ?)', array_values($book));
    reply(201, ['status' => 'success', 'message' => 'Book added.', 'id' => $conn->insert_id]);
} catch (Throwable $e) {
    if ($e instanceof mysqli_sql_exception && $e->getCode() === 1062) {
        reply(409, ['status' => 'error', 'message' => 'A book with that ISBN is already in the catalogue.']);
    }
    error_log('books API: ' . $e->getMessage());
    reply(500, ['status' => 'error', 'message' => 'Something went wrong.']);
}
