/*
# Create user_data table for chat & settings sync

1. New Tables
- `user_data`
  - `user_id` (uuid, primary key, references auth.users) — one row per account
  - `settings` (jsonb) — app settings (theme, answer complexity)
  - `conversations` (jsonb) — full chat history as JSON
  - `updated_at` (timestamptz) — last write time
2. Security
- Enable RLS on `user_data`.
- Policies for authenticated users: read, insert, update, delete own row only (user_id = auth.uid()).
- Grants: SELECT/INSERT/UPDATE/DELETE to authenticated; service_role for server code.
- No anon access: guests never touch the cloud.
*/

CREATE TABLE IF NOT EXISTS user_data (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  conversations jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_data ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON user_data TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_data TO service_role;

DROP POLICY IF EXISTS "Users can read own data" ON user_data;
CREATE POLICY "Users can read own data"
ON user_data FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own data" ON user_data;
CREATE POLICY "Users can insert own data"
ON user_data FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own data" ON user_data;
CREATE POLICY "Users can update own data"
ON user_data FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own data" ON user_data;
CREATE POLICY "Users can delete own data"
ON user_data FOR DELETE
TO authenticated
USING (auth.uid() = user_id);
