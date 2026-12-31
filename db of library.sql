-- Creates the library_system database with sample data.
-- Import with:  mysql -u root -p < "db of library.sql"
-- If you already have the older tables, run "upgrade.sql" instead.

CREATE DATABASE IF NOT EXISTS library_system CHARACTER SET utf8mb4;
USE library_system;
SET NAMES utf8mb4;

CREATE TABLE Books (
    BookID INT PRIMARY KEY AUTO_INCREMENT,
    Title VARCHAR(255) NOT NULL,
    Author VARCHAR(255) NOT NULL,
    PublicationYear SMALLINT UNSIGNED NOT NULL,  -- the YEAR type stops at 1901
    Genre VARCHAR(100),
    ISBN VARCHAR(13) UNIQUE NOT NULL,            -- digits only, no hyphens
    AvailableCopies INT NOT NULL CHECK (AvailableCopies >= 0)  -- copies on the shelf now
);

CREATE TABLE Members (
    MemberID INT PRIMARY KEY AUTO_INCREMENT,
    Name VARCHAR(255) NOT NULL,
    GradeClass VARCHAR(50),  -- class for students, department for staff
    ContactInfo VARCHAR(255),
    MemberType ENUM('Student', 'Staff') NOT NULL
);

CREATE TABLE Borrowings (
    BorrowingID INT PRIMARY KEY AUTO_INCREMENT,
    BookID INT NOT NULL,
    MemberID INT NOT NULL,
    BorrowDate DATE NOT NULL,
    DueDate DATE NOT NULL,
    ReturnDate DATE,         -- NULL while the book is out
    OverdueFee DECIMAL(10, 2),
    Renewed BOOLEAN NOT NULL DEFAULT FALSE,
    FOREIGN KEY (BookID) REFERENCES Books(BookID),
    FOREIGN KEY (MemberID) REFERENCES Members(MemberID)
);

CREATE TABLE Reservations (
    ReservationID INT PRIMARY KEY AUTO_INCREMENT,
    BookID INT NOT NULL,
    MemberID INT NOT NULL,
    ReservationDate DATE NOT NULL,
    NotificationSent BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (BookID) REFERENCES Books(BookID),
    FOREIGN KEY (MemberID) REFERENCES Members(MemberID)
);

CREATE TABLE Reviews (
    ReviewID INT PRIMARY KEY AUTO_INCREMENT,
    BookID INT,
    MemberID INT,
    ReviewText TEXT,
    Rating INT CHECK (Rating BETWEEN 1 AND 5),
    FOREIGN KEY (BookID) REFERENCES Books(BookID),
    FOREIGN KEY (MemberID) REFERENCES Members(MemberID)
);

-- Sample books: the same titles as the browser demo. Facts from Open Library.
INSERT INTO Books (Title, Author, PublicationYear, Genre, ISBN, AvailableCopies) VALUES
('Clean Code', 'Robert C. Martin', 2008, 'Computing and general', '9780136083252', 1),
('Designing Data-Intensive Applications', 'Martin Kleppmann', 2017, 'Computing and general', '9781449373320', 1),
('The C Programming Language', 'Brian Kernighan', 1978, 'Computing and general', '9780133086232', 1),
('Code: The Hidden Language of Computer Hardware and Software', 'Charles Petzold', 1999, 'Computing and general', '9780735611313', 1),
('The Pragmatic Programmer', 'Andrew Hunt', 1999, 'Computing and general', '9780135956915', 2),
('Introduction to Algorithms', 'Thomas H. Cormen', 1990, 'Computing and general', '9780262533058', 2),
('The Mythical Man-Month', 'Frederick P. Brooks', 1975, 'Computing and general', '9780201835953', 1),
('Meditations', 'Marcus Aurelius', 180, 'Philosophy and psychology', '9781974693412', 1),
('Thinking, Fast and Slow', 'Daniel Kahneman', 2011, 'Philosophy and psychology', '9780374533557', 1),
('Man''s Search for Meaning', 'Viktor E. Frankl', 1946, 'Philosophy and psychology', '9781684117390', 1),
('The Wretched of the Earth', 'Frantz Fanon', 1961, 'Social sciences', '9780140026740', 1),
('Why Nations Fail', 'Daron Acemoglu', 2012, 'Social sciences', '9781846684296', 2),
('Dead Aid', 'Dambisa Moyo', 2009, 'Social sciences', '9781429954259', 1),
('The Wealth of Nations', 'Adam Smith', 1776, 'Social sciences', '9780226763743', 1),
('Pedagogy of the Oppressed', 'Paulo Freire', 1968, 'Social sciences', '9781501314131', 0),
('A Brief History of Time', 'Stephen Hawking', 1988, 'Science', '9780553175219', 1),
('The Selfish Gene', 'Richard Dawkins', 1976, 'Science', '9780192860927', 1),
('On the Origin of Species', 'Charles Darwin', 1859, 'Science', '9781576461297', 1),
('Silent Spring', 'Rachel Carson', 1962, 'Science', '9780140022681', 1),
('Cosmos', 'Carl Sagan', 1980, 'Science', '9781559603065', 1),
('The Double Helix', 'James D. Watson', 1968, 'Science', '9780451627872', 1),
('The Elegant Universe', 'Brian Greene', 1999, 'Science', '9781446477779', 0),
('The Emperor of All Maladies', 'Siddhartha Mukherjee', 2010, 'Technology and medicine', '9781508279327', 1),
('The Boy Who Harnessed the Wind', 'William Kamkwamba', 2009, 'Technology and medicine', '9780545946032', 2),
('The Design of Everyday Things', 'Don Norman', 1988, 'Technology and medicine', '9780465072996', 1),
('Being Mortal', 'Atul Gawande', 2014, 'Technology and medicine', '9781846685828', 1),
('The Story of Art', 'E. H. Gombrich', 1950, 'Arts', '9780714822778', 1),
('Ways of Seeing', 'John Berger', 1972, 'Arts', '9780141917986', 1),
('Understanding Comics', 'Scott McCloud', 1993, 'Arts', '9781563897597', 1),
('To Kill a Mockingbird', 'Harper Lee', 1960, 'Literature', '9780060888701', 3),
('The Great Gatsby', 'F. Scott Fitzgerald', 1925, 'Literature', '9781515447276', 1),
('Homegoing', 'Yaa Gyasi', 2016, 'Literature', '9780735208193', 1),
('Ghana Must Go', 'Taiye Selasi', 2013, 'Literature', '9780670065707', 1),
('Beloved', 'Toni Morrison', 1987, 'Literature', '9780812472134', 1),
('Invisible Man', 'Ralph Ellison', 1952, 'Literature', '9781436104456', 1),
('The Old Man and the Sea', 'Ernest Hemingway', 1952, 'Literature', '9780684801223', 1),
('Fahrenheit 451', 'Ray Bradbury', 1953, 'Literature', '9781973404439', 2),
('Dune', 'Frank Herbert', 1965, 'Literature', '9780425071601', 1),
('Pride and Prejudice', 'Jane Austen', 1813, 'Literature', '9781980970200', 2),
('Jane Eyre', 'Charlotte Brontë', 1847, 'Literature', '9781616416911', 1),
('Frankenstein', 'Mary Shelley', 1818, 'Literature', '9781482599138', 1),
('1984', 'George Orwell', 1949, 'Literature', '9781537215884', 1),
('Animal Farm', 'George Orwell', 1945, 'Literature', '9780582530089', 2),
('Brave New World', 'Aldous Huxley', 1932, 'Literature', '9780007175529', 1),
('The Hobbit', 'J. R. R. Tolkien', 1937, 'Literature', '9780395454022', 2),
('Lord of the Flies', 'William Golding', 1954, 'Literature', '9780812416114', 1),
('Things Fall Apart', 'Chinua Achebe', 1958, 'Literature', '9780141023380', 1),
('Arrow of God', 'Chinua Achebe', 1964, 'Literature', '9780141393988', 1),
('The Beautyful Ones Are Not Yet Born', 'Ayi Kwei Armah', 1968, 'Literature', '9780435900434', 3),
('Our Sister Killjoy', 'Ama Ata Aidoo', 1977, 'Literature', '9780582308459', 1),
('Changes: A Love Story', 'Ama Ata Aidoo', 1991, 'Literature', '9781558610651', 1),
('Weep Not, Child', 'Ngugi wa Thiong''o', 1964, 'Literature', '9780435908034', 1),
('A Grain of Wheat', 'Ngugi wa Thiong''o', 1967, 'Literature', '9780949932754', 1),
('Nervous Conditions', 'Tsitsi Dangarembga', 1988, 'Literature', '9780571368136', 2),
('Half of a Yellow Sun', 'Chimamanda Ngozi Adichie', 2006, 'Literature', '9780007789955', 1),
('Americanah', 'Chimamanda Ngozi Adichie', 2013, 'Literature', '9780007356492', 2),
('Purple Hibiscus', 'Chimamanda Ngozi Adichie', 2003, 'Literature', '9780008610012', 1),
('The God of Small Things', 'Arundhati Roy', 1997, 'Literature', '9780007174485', 1),
('Midnight''s Children', 'Salman Rushdie', 1981, 'Literature', '9781436170116', 1),
('The Lion and the Jewel', 'Wole Soyinka', 1963, 'Literature', '9780199110834', 1),
('Death and the King''s Horseman', 'Wole Soyinka', 1975, 'Literature', '9780413695505', 1),
('So Long a Letter', 'Mariama Bâ', 1979, 'Literature', '9781803289120', 2),
('One Hundred Years of Solitude', 'Gabriel García Márquez', 1967, 'Literature', '9781857152234', 1),
('Crime and Punishment', 'Fyodor Dostoevsky', 1866, 'Literature', '9781537345857', 1),
('Season of Migration to the North', 'Tayeb Salih', 1966, 'Literature', '9780894101991', 1),
('Sapiens', 'Yuval Noah Harari', 2011, 'History and biography', '9780771038501', 2),
('Guns, Germs, and Steel', 'Jared Diamond', 1997, 'History and biography', '9780736656665', 1),
('Night', 'Elie Wiesel', 1956, 'History and biography', '9781466805361', 2),
('The Diary of a Young Girl', 'Anne Frank', 1947, 'History and biography', '9780553577129', 1),
('How Europe Underdeveloped Africa', 'Walter Rodney', 1972, 'History and biography', '9780950154640', 1),
('King Leopold''s Ghost', 'Adam Hochschild', 1998, 'History and biography', '9781447211358', 1),
('Ghana: The Autobiography of Kwame Nkrumah', 'Kwame Nkrumah', 1957, 'History and biography', '9780901787606', 1),
('Long Walk to Freedom', 'Nelson Mandela', 1994, 'History and biography', '9780030565816', 2),
('Born a Crime', 'Trevor Noah', 2016, 'History and biography', '9780399588198', 0);

-- Sample members (invented)
INSERT INTO Members (Name, GradeClass, ContactInfo, MemberType) VALUES
('Akosua Owusu', 'Form 3 Science', 'akosua.owusu@example.com', 'Student'),
('Kwabena Ofori', 'Form 2 Arts', 'kwabena.ofori@example.com', 'Student'),
('Efua Sarpong', 'English department', 'efua.sarpong@example.com', 'Staff'),
('Yaw Boakye', 'Form 1 Business', 'yaw.boakye@example.com', 'Student'),
('Adjoa Mensah', 'Physics department', 'adjoa.mensah@example.com', 'Staff');

-- Sample loans, dated from the day of the import
INSERT INTO Borrowings (BookID, MemberID, BorrowDate, DueDate, ReturnDate, OverdueFee) VALUES
(57, 1, CURDATE() - INTERVAL 35 DAY, CURDATE() - INTERVAL 21 DAY, CURDATE() - INTERVAL 25 DAY, 0),
(4, 4, CURDATE() - INTERVAL 39 DAY, CURDATE() - INTERVAL 25 DAY, CURDATE() - INTERVAL 24 DAY, 0.50),
(17, 5, CURDATE() - INTERVAL 40 DAY, CURDATE() - INTERVAL 26 DAY, CURDATE() - INTERVAL 24 DAY, 1.00),
(47, 5, CURDATE() - INTERVAL 34 DAY, CURDATE() - INTERVAL 20 DAY, CURDATE() - INTERVAL 24 DAY, 0),
(65, 5, CURDATE() - INTERVAL 37 DAY, CURDATE() - INTERVAL 23 DAY, CURDATE() - INTERVAL 24 DAY, 0),
(73, 1, CURDATE() - INTERVAL 38 DAY, CURDATE() - INTERVAL 24 DAY, CURDATE() - INTERVAL 23 DAY, 0.50),
(47, 1, CURDATE() - INTERVAL 9 DAY, CURDATE() + INTERVAL 5 DAY, NULL, NULL),
(16, 1, CURDATE() - INTERVAL 13 DAY, CURDATE() + INTERVAL 1 DAY, NULL, NULL),
(42, 2, CURDATE() - INTERVAL 17 DAY, CURDATE() - INTERVAL 3 DAY, NULL, NULL),
(32, 2, CURDATE() - INTERVAL 4 DAY, CURDATE() + INTERVAL 10 DAY, NULL, NULL),
(38, 4, CURDATE() - INTERVAL 20 DAY, CURDATE() - INTERVAL 6 DAY, NULL, NULL),
(55, 3, CURDATE() - INTERVAL 6 DAY, CURDATE() + INTERVAL 8 DAY, NULL, NULL),
(15, 3, CURDATE() - INTERVAL 11 DAY, CURDATE() + INTERVAL 3 DAY, NULL, NULL),
(22, 5, CURDATE() - INTERVAL 2 DAY, CURDATE() + INTERVAL 12 DAY, NULL, NULL),
(1, 4, CURDATE() - INTERVAL 1 DAY, CURDATE() + INTERVAL 13 DAY, NULL, NULL),
(74, 3, CURDATE() - INTERVAL 8 DAY, CURDATE() + INTERVAL 6 DAY, NULL, NULL),
(74, 2, CURDATE() - INTERVAL 3 DAY, CURDATE() + INTERVAL 11 DAY, NULL, NULL);

-- Sample reservations
INSERT INTO Reservations (BookID, MemberID, ReservationDate) VALUES
(74, 5, CURDATE() - INTERVAL 2 DAY);
