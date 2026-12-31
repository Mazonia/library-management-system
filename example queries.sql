-- Queries to try against library_system. All of them only read.

-- Books with a word in the title
SELECT * FROM Books WHERE Title LIKE '%1984%';

-- Every book a member has borrowed
SELECT k.Title, b.BorrowDate, b.DueDate, b.ReturnDate
FROM Borrowings b
JOIN Books k ON b.BookID = k.BookID
WHERE b.MemberID = 1;

-- Books that are overdue, latest first
SELECT k.Title, b.DueDate, DATEDIFF(CURDATE(), b.DueDate) AS DaysOverdue
FROM Borrowings b
JOIN Books k ON b.BookID = k.BookID
WHERE b.ReturnDate IS NULL AND b.DueDate < CURDATE()
ORDER BY b.DueDate;

-- Who is waiting for which book, first in line first
SELECT k.Title, m.Name, r.ReservationDate
FROM Reservations r
JOIN Books k ON r.BookID = k.BookID
JOIN Members m ON r.MemberID = m.MemberID
ORDER BY k.Title, r.ReservationID;
