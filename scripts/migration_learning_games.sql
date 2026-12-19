-- CBS Interactive Learning Games
-- Jalankan setelah migration_finance_multi_role.sql pada Supabase SQL Editor.
-- File HTML disimpan di bucket privat dan hanya ditayangkan melalui route terautentikasi.

CREATE TABLE IF NOT EXISTS public.learning_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 120),
  description text,
  subject text,
  class_level text,
  storage_path text NOT NULL UNIQUE,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learning_games_published_created
  ON public.learning_games (is_published, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_learning_games_uploader
  ON public.learning_games (uploaded_by, created_at DESC);

CREATE TABLE IF NOT EXISTS public.learning_game_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.learning_games(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.siswa(id) ON DELETE CASCADE,
  score integer,
  duration_seconds integer,
  total_questions integer,
  wrong_count integer,
  mistakes jsonb,
  status text NOT NULL DEFAULT 'started'
    CHECK (status IN ('started', 'completed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CONSTRAINT learning_game_score_nonnegative CHECK (score IS NULL OR score BETWEEN 0 AND 100000),
  CONSTRAINT learning_game_duration_nonnegative CHECK (duration_seconds IS NULL OR duration_seconds BETWEEN 0 AND 43200)
);

CREATE INDEX IF NOT EXISTS idx_learning_game_attempts_leaderboard
  ON public.learning_game_attempts (game_id, status, score DESC, duration_seconds ASC);

CREATE INDEX IF NOT EXISTS idx_learning_game_attempts_student
  ON public.learning_game_attempts (student_id, status, finished_at DESC);

ALTER TABLE public.learning_game_attempts
  ADD COLUMN IF NOT EXISTS total_questions integer,
  ADD COLUMN IF NOT EXISTS wrong_count integer,
  ADD COLUMN IF NOT EXISTS mistakes jsonb;

ALTER TABLE public.learning_game_attempts
  DROP CONSTRAINT IF EXISTS learning_game_attempt_status_fields_check;
ALTER TABLE public.learning_game_attempts
  ADD CONSTRAINT learning_game_attempt_status_fields_check
  CHECK (
    (status = 'started' AND score IS NULL AND duration_seconds IS NULL AND finished_at IS NULL)
    OR
    (status = 'completed' AND score IS NOT NULL AND duration_seconds IS NOT NULL AND finished_at IS NOT NULL)
  );

CREATE OR REPLACE FUNCTION public.protect_learning_game_attempt_identity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status <> 'started'
     OR NEW.status <> 'completed'
     OR NEW.id <> OLD.id
     OR NEW.game_id <> OLD.game_id
     OR NEW.account_id <> OLD.account_id
     OR NEW.student_id <> OLD.student_id
     OR NEW.started_at <> OLD.started_at THEN
    RAISE EXCEPTION 'Sesi game hanya dapat diselesaikan satu kali tanpa mengubah identitasnya.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_learning_game_attempt_identity
  ON public.learning_game_attempts;
CREATE TRIGGER trg_protect_learning_game_attempt_identity
BEFORE UPDATE ON public.learning_game_attempts
FOR EACH ROW
EXECUTE FUNCTION public.protect_learning_game_attempt_identity();

ALTER TABLE public.learning_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_game_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "learning_games_read_published_or_owner" ON public.learning_games;
CREATE POLICY "learning_games_read_published_or_owner"
ON public.learning_games FOR SELECT TO authenticated
USING (
  is_published = true
  OR uploaded_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role IN ('admin', 'superadmin')
  )
);

DROP POLICY IF EXISTS "learning_games_tentor_insert" ON public.learning_games;
CREATE POLICY "learning_games_tentor_insert"
ON public.learning_games FOR INSERT TO authenticated
WITH CHECK (
  uploaded_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'tentor'
  )
);

DROP POLICY IF EXISTS "learning_games_tentor_update_own" ON public.learning_games;
CREATE POLICY "learning_games_tentor_update_own"
ON public.learning_games FOR UPDATE TO authenticated
USING (
  uploaded_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'tentor'
  )
)
WITH CHECK (
  uploaded_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'tentor'
  )
);

DROP POLICY IF EXISTS "learning_games_tentor_delete_own" ON public.learning_games;
CREATE POLICY "learning_games_tentor_delete_own"
ON public.learning_games FOR DELETE TO authenticated
USING (
  uploaded_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'tentor'
  )
);

DROP POLICY IF EXISTS "learning_attempts_read_own_or_completed" ON public.learning_game_attempts;
CREATE POLICY "learning_attempts_read_own_or_completed"
ON public.learning_game_attempts FOR SELECT TO authenticated
USING (
  account_id = auth.uid()
  OR (
    status = 'completed'
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role IN ('ortu', 'tentor', 'admin', 'superadmin')
    )
  )
);

DROP POLICY IF EXISTS "learning_attempts_student_start" ON public.learning_game_attempts;
CREATE POLICY "learning_attempts_student_start"
ON public.learning_game_attempts FOR INSERT TO authenticated
WITH CHECK (
  account_id = auth.uid()
  AND status = 'started'
  AND score IS NULL
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'ortu'
  )
  AND EXISTS (
    SELECT 1 FROM public.siswa s
    WHERE s.id = student_id AND s.ortu_id = auth.uid() AND coalesce(s.aktif, true) = true
  )
  AND EXISTS (
    SELECT 1 FROM public.learning_games g
    WHERE g.id = game_id AND g.is_published = true
  )
);

DROP POLICY IF EXISTS "learning_attempts_student_finish" ON public.learning_game_attempts;
CREATE POLICY "learning_attempts_student_finish"
ON public.learning_game_attempts FOR UPDATE TO authenticated
USING (
  account_id = auth.uid()
  AND status = 'started'
)
WITH CHECK (
  account_id = auth.uid()
  AND status = 'completed'
  AND score IS NOT NULL
  AND duration_seconds IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.siswa s
    WHERE s.id = student_id AND s.ortu_id = auth.uid() AND coalesce(s.aktif, true) = true
  )
);

-- Fungsi leaderboard hanya mengembalikan nama, kelas, skor, jumlah salah, dan waktu.
-- Setiap siswa dihitung berdasarkan skor terbaiknya pada setiap Quiz & TO.
DROP FUNCTION IF EXISTS public.get_learning_game_leaderboard(uuid);
CREATE OR REPLACE FUNCTION public.get_learning_game_leaderboard(p_game_id uuid DEFAULT NULL)
RETURNS TABLE (
  student_id uuid,
  student_name text,
  class_name text,
  game_id uuid,
  game_title text,
  score bigint,
  duration_seconds bigint,
  wrong_count bigint,
  total_questions bigint,
  finished_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR (
    NOT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('ortu', 'tentor', 'admin', 'superadmin')
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('ortu', 'tentor', 'admin', 'superadmin')
    )
  ) THEN
    RAISE EXCEPTION 'Akses leaderboard tidak diizinkan.';
  END IF;

  RETURN QUERY
  WITH ranked_attempts AS (
    SELECT
      a.student_id,
      a.game_id,
      a.score,
      a.duration_seconds,
      a.wrong_count,
      a.total_questions,
      a.finished_at,
      row_number() OVER (
        PARTITION BY a.student_id, a.game_id
        ORDER BY a.score DESC, a.duration_seconds ASC, a.finished_at ASC
      ) AS row_num
    FROM public.learning_game_attempts a
    WHERE a.status = 'completed'
      AND a.score IS NOT NULL
      AND (p_game_id IS NULL OR a.game_id = p_game_id)
  ),
  best_attempts AS (
    SELECT *
    FROM ranked_attempts
    WHERE row_num = 1
  )
  SELECT
    b.student_id,
    s.nama::text,
    coalesce(s.kelas, '-')::text,
    b.game_id,
    g.title::text,
    b.score::bigint,
    coalesce(b.duration_seconds, 0)::bigint,
    b.wrong_count::bigint,
    b.total_questions::bigint,
    b.finished_at
  FROM best_attempts b
  JOIN public.siswa s ON s.id = b.student_id
  JOIN public.learning_games g ON g.id = b.game_id
  WHERE p_game_id IS NOT NULL

  UNION ALL

  SELECT
    b.student_id,
    s.nama::text,
    coalesce(s.kelas, '-')::text,
    NULL::uuid,
    'Semua Quiz & TO'::text,
    sum(b.score)::bigint,
    sum(coalesce(b.duration_seconds, 0))::bigint,
    sum(coalesce(b.wrong_count, 0))::bigint,
    sum(coalesce(b.total_questions, 0))::bigint,
    max(b.finished_at)
  FROM best_attempts b
  JOIN public.siswa s ON s.id = b.student_id
  WHERE p_game_id IS NULL
  GROUP BY b.student_id, s.nama, s.kelas

  ORDER BY 6 DESC, 7 ASC, 2 ASC
  LIMIT 100;
END;
$$;

REVOKE ALL ON FUNCTION public.get_learning_game_leaderboard(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_learning_game_leaderboard(uuid) TO authenticated;

-- Bucket privat. Jangan ubah menjadi public.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('learning-games', 'learning-games', false, 2097152, ARRAY['text/html'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['text/html'];

DROP POLICY IF EXISTS "learning_games_storage_read" ON storage.objects;
CREATE POLICY "learning_games_storage_read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'learning-games'
  AND EXISTS (
    SELECT 1 FROM public.learning_games g
    WHERE g.storage_path = name
      AND (g.is_published = true OR g.uploaded_by = auth.uid())
  )
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('ortu', 'tentor', 'admin', 'superadmin')
  )
);

DROP POLICY IF EXISTS "learning_games_storage_upload_tentor" ON storage.objects;
CREATE POLICY "learning_games_storage_upload_tentor"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'learning-games'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'tentor'
  )
);

DROP POLICY IF EXISTS "learning_games_storage_delete_tentor" ON storage.objects;
CREATE POLICY "learning_games_storage_delete_tentor"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'learning-games'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'tentor'
  )
);
