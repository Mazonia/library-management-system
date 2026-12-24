<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../db.php';

$method = $_SERVER['REQUEST_METHOD'];

try {
    if ($method === 'GET') {
        $q = isset($_GET['q']) && is_string($_GET['q']) ? mb_substr(trim($_GET['q']), 0, 100) : '';
        $search = '%' . addcslashes($q, '%_\\') . '%';
        $stmt = $conn->prepare("SELECT BookID, Title, Author, PublicationYear, Genre, ISBN, AvailableCopies FROM Books WHERE Title LIKE ? OR Author LIKE ? OR Genre LIKE ? ORDER BY BookID DESC LIMIT 200");
        $stmt->bind_param("sss", $search, $search, $search);
        $stmt->execute();
        $res = $stmt->get_result();
        $books = $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
        echo json_encode(["status" => "success", "data" => $books]);
    } elseif ($method === 'POST') {
        // Adding books is an admin action: signed-in session plus the session's CSRF token in X-CSRF-Token.
        if (!is_admin()) {
            http_response_code(401);
            echo json_encode(["status" => "error", "message" => "Sign in as an admin first."]);
            exit;
        }
        csrf_check();
        $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
        $title = mb_substr(trim((string)($input['title'] ?? '')), 0, 255);
        $author = mb_substr(trim((string)($input['author'] ?? '')), 0, 255);
        $publication_year = (int)($input['publication_year'] ?? date('Y'));
        $genre = mb_substr(trim((string)($input['genre'] ?? 'General')), 0, 100);
        $isbn = mb_substr(trim((string)($input['isbn'] ?? '')), 0, 20);
        $available_copies = max(0, min(100000, (int)($input['available_copies'] ?? 1)));

        if (empty($title) || empty($author) || empty($isbn)) {
            echo json_encode(["status" => "error", "message" => "Title, Author, and ISBN are required."]);
            exit;
        }

        $stmt = $conn->prepare("INSERT INTO Books (Title, Author, PublicationYear, Genre, ISBN, AvailableCopies) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("ssissi", $title, $author, $publication_year, $genre, $isbn, $available_copies);
        if ($stmt->execute()) {
            echo json_encode(["status" => "success", "message" => "Book created successfully.", "id" => $stmt->insert_id]);
        } else {
            http_response_code(500);
            echo json_encode(["status" => "error", "message" => "The book could not be saved."]);
        }
    } else {
        http_response_code(405);
        echo json_encode(["status" => "error", "message" => "Method not allowed."]);
    }
} catch (Exception $e) {
    error_log('books API: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Something went wrong."]);
}
