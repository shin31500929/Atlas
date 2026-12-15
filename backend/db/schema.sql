-- Atlas のテーブル定義。
-- サーバー起動時に DatabaseService が自動で実行する（何度実行しても安全）。
-- Supabase の SQL Editor に貼り付けて手動で実行してもよい。

CREATE TABLE IF NOT EXISTS records (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       TEXT        NOT NULL,
  started_at  TIMESTAMPTZ NOT NULL,
  ended_at    TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  story       TEXT,
  tags        TEXT[]      NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS record_locations (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  record_id   BIGINT           NOT NULL REFERENCES records (id) ON DELETE CASCADE,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  recorded_at TIMESTAMPTZ      NOT NULL
);

CREATE INDEX IF NOT EXISTS record_locations_record_id_recorded_at_idx
  ON record_locations (record_id, recorded_at);

CREATE TABLE IF NOT EXISTS posts (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  content     TEXT        NOT NULL,
  image_path  TEXT,
  like_count  INTEGER     NOT NULL DEFAULT 0 CHECK (like_count >= 0),
  liked       BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- 移動記録から投稿されたものだけ入る（PostTrip の JSON）
  trip        JSONB
);

CREATE INDEX IF NOT EXISTS posts_created_at_idx ON posts (created_at DESC);
