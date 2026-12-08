ALTER TABLE users ALTER COLUMN level DROP NOT NULL;
ALTER TABLE users DROP CONSTRAINT users_level_check;

UPDATE users
SET level = NULL
WHERE role = 'admin';

ALTER TABLE users
  ADD CONSTRAINT users_level_role_check CHECK (
    (role = 'student' AND level IS NOT NULL AND level IN ('L1', 'L2', 'L3', 'M1', 'M2'))
    OR (role = 'admin' AND level IS NULL)
  );
