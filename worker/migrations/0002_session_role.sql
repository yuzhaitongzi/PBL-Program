ALTER TABLE session ADD COLUMN loginRole TEXT NOT NULL DEFAULT 'student'
  CHECK (loginRole IN ('student', 'teacher'));
