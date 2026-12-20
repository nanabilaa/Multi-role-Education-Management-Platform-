-- Tabel modul pembelajaran berbasis HTML yang diunggah oleh tentor.
CREATE TABLE IF NOT EXISTS public.learning_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  subject text,
  class_level text,
  storage_path text NOT NULL,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learning_modules_created_at
  ON public.learning_modules (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_learning_modules_class_subject
  ON public.learning_modules (class_level, subject);

ALTER TABLE public.learning_modules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tentor can manage own learning modules" ON public.learning_modules;
CREATE POLICY "Tentor can manage own learning modules"
  ON public.learning_modules
  FOR ALL
  TO authenticated
  USING (
    uploaded_by = auth.uid()
    OR is_published = true
  )
  WITH CHECK (uploaded_by = auth.uid());
