-- CBS Learning Games: Dukungan Soal Uraian Panjang (Koreksi Manual Tentor)
-- Jalankan di Supabase SQL Editor setelah scripts/migration_learning_games.sql

ALTER TABLE public.learning_game_attempts
  ADD COLUMN IF NOT EXISTS essay_answers jsonb,
  ADD COLUMN IF NOT EXISTS review_notes text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE public.learning_game_attempts
  DROP CONSTRAINT IF EXISTS learning_game_attempts_status_check;

ALTER TABLE public.learning_game_attempts
  ADD CONSTRAINT learning_game_attempts_status_check
  CHECK (status IN ('started', 'pending_review', 'completed'));

ALTER TABLE public.learning_game_attempts
  DROP CONSTRAINT IF EXISTS learning_game_attempt_status_fields_check;

ALTER TABLE public.learning_game_attempts
  ADD CONSTRAINT learning_game_attempt_status_fields_check
  CHECK (
    (status = 'started' AND score IS NULL AND duration_seconds IS NULL AND finished_at IS NULL)
    OR
    (status = 'pending_review' AND score IS NULL AND duration_seconds IS NOT NULL AND finished_at IS NOT NULL)
    OR
    (status = 'completed' AND score IS NOT NULL AND duration_seconds IS NOT NULL AND finished_at IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS idx_learning_game_attempts_pending_review
  ON public.learning_game_attempts (status, finished_at DESC)
  WHERE status = 'pending_review';
