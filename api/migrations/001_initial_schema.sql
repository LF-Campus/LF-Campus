CREATE TABLE users (
  id UUID PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  faculty VARCHAR(60) NOT NULL,
  level VARCHAR(2) NOT NULL CHECK (level IN ('L1', 'L2', 'L3', 'M1', 'M2')),
  role VARCHAR(16) NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX sessions_expiry_idx ON sessions(expires_at);

CREATE TABLE resources (
  id TEXT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  subject VARCHAR(60) NOT NULL,
  faculty VARCHAR(60) NOT NULL,
  level VARCHAR(2) NOT NULL CHECK (level IN ('L1', 'L2', 'L3', 'M1', 'M2')),
  year SMALLINT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  type VARCHAR(20) NOT NULL CHECK (type IN ('Examen', 'Devoir', 'TD', 'TP', 'Rattrapage', 'Corrigé')),
  object_key TEXT NOT NULL UNIQUE,
  original_filename VARCHAR(255) NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  download_count BIGINT NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX resources_listing_idx ON resources(deleted_at, added_at DESC);
CREATE INDEX resources_faculty_level_idx ON resources(faculty, level);

CREATE TABLE favorites (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_id TEXT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, resource_id)
);

CREATE TABLE download_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_id TEXT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX download_events_user_date_idx ON download_events(user_id, created_at DESC);
