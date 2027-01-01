-- Atlas のテーブル定義。
-- サーバー起動時に DatabaseService が自動で実行する（何度実行しても安全）。
-- Supabase の SQL Editor に貼り付けて手動で実行してもよい。

-- Atlas より前から同じ DB に同じ名前の別のテーブル（users / records / posts など）があると、
-- 下の CREATE TABLE IF NOT EXISTS が飛ばされて起動に失敗する（column "email" does not exist など）。
-- Atlas のテーブルが必ず持つ列が揃っていない（id が bigint でない場合も含む）テーブルは別物とみなし、
-- 中身を残したまま <名前>_legacy に名前を変えてから Atlas のテーブルを作る。
-- そのテーブルのインデックスも名前がぶつからないよう legacy_ を頭に付ける。
DO $$
DECLARE
  t RECORD;
  idx RECORD;
  legacy TEXT;
BEGIN
  FOR t IN
    SELECT * FROM (VALUES
      ('users',            ARRAY['id', 'email', 'username', 'name', 'password_hash', 'created_at']),
      ('records',          ARRAY['id', 'title', 'started_at', 'ended_at', 'created_at', 'story', 'tags']),
      ('record_locations', ARRAY['id', 'record_id', 'latitude', 'longitude', 'recorded_at']),
      ('posts',            ARRAY['id', 'content', 'image_path', 'like_count', 'liked', 'created_at', 'trip']),
      ('favorites',        ARRAY['id', 'user_id', 'post_id', 'created_at']),
      ('record_moments',   ARRAY['id', 'record_id', 'client_id', 'comment', 'media_path', 'media_type', 'recorded_at'])
    ) AS v(name, required_columns)
  LOOP
    CONTINUE WHEN to_regclass('public.' || t.name) IS NULL;
    CONTINUE WHEN
      (SELECT count(*) FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = t.name
          AND column_name = ANY (t.required_columns)) = cardinality(t.required_columns)
      AND EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = t.name
          AND column_name = 'id' AND data_type = 'bigint');

    legacy := t.name || '_legacy';
    IF to_regclass('public.' || legacy) IS NOT NULL THEN
      RAISE EXCEPTION '% テーブルが Atlas のものではありません。% も既にあるため自動で退避できません。Supabase で中身を確認してください', t.name, legacy;
    END IF;

    FOR idx IN
      SELECT c.relname FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
      WHERE i.indrelid = ('public.' || t.name)::regclass
    LOOP
      EXECUTE format('ALTER INDEX public.%I RENAME TO %I', idx.relname, left('legacy_' || idx.relname, 63));
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I RENAME TO %I', t.name, legacy);
    RAISE NOTICE '既存の % テーブルを % に名前を変えました', t.name, legacy;
  END LOOP;
END $$;

-- ログインするユーザー（issue #25 / #31）。
-- パスワードは scrypt でハッシュ化した文字列だけを保存する（平文は保存しない）。
CREATE TABLE IF NOT EXISTS users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         TEXT        NOT NULL,
  username      TEXT        NOT NULL,
  name          TEXT        NOT NULL,
  avatar_url    TEXT,
  password_hash TEXT        NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 大文字・小文字の違いだけのメールアドレス / ユーザー名は同じものとみなす
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username));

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

-- 記録・投稿を作ったユーザー。
-- ログイン機能より前に作られた行は持ち主がいないので NULL のまま残す
-- （記録は誰の一覧にも出ない。投稿はタイムラインに作者なしで出る）。
ALTER TABLE records ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE posts   ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users (id) ON DELETE CASCADE;

-- 記録中の投稿（写真・動画・コメント）。移動ログと一緒に見られる。
-- client_id は端末で振った ID。オフラインでためた投稿を再送しても二重に入らないようにする。
CREATE TABLE IF NOT EXISTS record_moments (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  record_id   BIGINT           NOT NULL REFERENCES records (id) ON DELETE CASCADE,
  user_id     BIGINT           REFERENCES users (id) ON DELETE CASCADE,
  client_id   TEXT,
  comment     TEXT             NOT NULL DEFAULT '',
  media_path  TEXT,
  media_type  TEXT             CHECK (media_type IN ('image', 'video')),
  latitude    DOUBLE PRECISION,
  longitude   DOUBLE PRECISION,
  recorded_at TIMESTAMPTZ      NOT NULL,
  created_at  TIMESTAMPTZ      NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS record_moments_record_id_client_id_idx
  ON record_moments (record_id, client_id);
CREATE INDEX IF NOT EXISTS record_moments_record_id_recorded_at_idx
  ON record_moments (record_id, recorded_at);

CREATE INDEX IF NOT EXISTS records_user_id_started_at_idx ON records (user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS posts_user_id_created_at_idx ON posts (user_id, created_at DESC);

-- お気に入り（issue #29）。ユーザーと投稿の多対多。
-- user_id は users(id) を指す。ログイン機能が入るまでは仮のID 0 が入る。
CREATE TABLE IF NOT EXISTS favorites (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT      NOT NULL,
  post_id     BIGINT      NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- 同じ投稿を何度もお気に入りできないようにする
  UNIQUE (user_id, post_id)
);

CREATE INDEX IF NOT EXISTS favorites_user_id_created_at_idx
  ON favorites (user_id, created_at DESC);

-- users テーブルがあれば favorites.user_id に外部キーを張る（ログイン機能の後から入っても動くように）。
-- 仮ユーザー(0)など、存在しないユーザーのお気に入りは先に消しておく。
DO $$
BEGIN
  IF to_regclass('users') IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'favorites_user_id_fkey' AND conrelid = 'favorites'::regclass
  ) THEN
    DELETE FROM favorites f
      WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = f.user_id);
    ALTER TABLE favorites
      ADD CONSTRAINT favorites_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
  END IF;
END $$;
