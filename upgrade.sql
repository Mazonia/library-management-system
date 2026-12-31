-- Brings tables made with the older schema up to date. Take a backup first, then run it once:
--   mysql -u root -p library_system < upgrade.sql

ALTER TABLE Books MODIFY PublicationYear SMALLINT UNSIGNED NOT NULL;
ALTER TABLE Borrowings ADD COLUMN Renewed BOOLEAN NOT NULL DEFAULT FALSE;
