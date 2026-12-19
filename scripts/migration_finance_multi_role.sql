-- CBS: role Finance, role multi-akun, katalog paket, target, dan simulasi.
-- Jalankan melalui Supabase SQL Editor setelah membuat backup database.

-- 1. Pastikan tabel multi-role tersedia, lalu perluas daftar role.
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role);

ALTER TABLE public.user_roles
  DROP CONSTRAINT IF EXISTS user_roles_role_check;

ALTER TABLE public.user_roles
  ADD CONSTRAINT user_roles_role_check
  CHECK (role IN ('superadmin', 'admin', 'finance', 'tentor', 'ortu', 'siswa'));


-- profiles.role juga dapat menyimpan Finance sebagai role utama/fallback.
-- NOT VALID menjaga data lama tetap utuh sambil memvalidasi setiap nilai baru.
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IS NULL OR role IN ('superadmin', 'admin', 'finance', 'tentor', 'ortu', 'siswa'))
  NOT VALID;

-- 2. Role Superadmin hanya sah jika profiles.role memang superadmin.
DELETE FROM public.user_roles ur
USING public.profiles p
WHERE ur.user_id = p.id
  AND ur.role = 'superadmin'
  AND lower(coalesce(p.role, '')) <> 'superadmin';

-- Bersihkan role tambahan yang mungkin pernah melekat pada akun Superadmin.
DELETE FROM public.user_roles ur
USING public.profiles p
WHERE ur.user_id = p.id
  AND p.role = 'superadmin'
  AND ur.role <> 'superadmin';

-- Pastikan setiap role utama lama tetap tercatat setelah migrasi multi-role.
INSERT INTO public.user_roles (user_id, role)
SELECT p.id, lower(p.role)
FROM public.profiles p
WHERE lower(coalesce(p.role, '')) IN ('superadmin', 'admin', 'finance', 'tentor', 'ortu', 'siswa')
ON CONFLICT (user_id, role) DO NOTHING;

-- 3. Jaga Superadmin tetap eksklusif pada tingkat database.
CREATE OR REPLACE FUNCTION public.enforce_exclusive_superadmin_role()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  profile_role text;
BEGIN
  SELECT lower(coalesce(role, ''))
    INTO profile_role
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF profile_role = 'superadmin' AND NEW.role <> 'superadmin' THEN
    RAISE EXCEPTION 'Role Superadmin bersifat eksklusif.';
  END IF;

  IF NEW.role = 'superadmin' AND EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = NEW.user_id AND role <> 'superadmin'
  ) THEN
    RAISE EXCEPTION 'Superadmin tidak dapat digabung dengan role lain.';
  END IF;

  IF NEW.role <> 'superadmin' AND EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = NEW.user_id AND role = 'superadmin'
  ) THEN
    RAISE EXCEPTION 'Akun Superadmin tidak dapat memiliki role tambahan.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exclusive_superadmin_role ON public.user_roles;
CREATE TRIGGER trg_exclusive_superadmin_role
BEFORE INSERT OR UPDATE OF user_id, role
ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.enforce_exclusive_superadmin_role();



-- 3b. Jika Superadmin mengganti role utama akun, sinkronkan eksklusivitasnya.
-- Perubahan dari Superadmin ke role lain menghasilkan satu role baru, bukan gabungan.
CREATE OR REPLACE FUNCTION public.sync_profile_superadmin_role()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF lower(coalesce(NEW.role, '')) = 'superadmin' THEN
      DELETE FROM public.user_roles WHERE user_id = NEW.id;
      INSERT INTO public.user_roles (user_id, role)
      VALUES (NEW.id, 'superadmin')
      ON CONFLICT (user_id, role) DO NOTHING;
    ELSIF lower(coalesce(OLD.role, '')) = 'superadmin' THEN
      DELETE FROM public.user_roles WHERE user_id = NEW.id;
      IF lower(coalesce(NEW.role, '')) IN ('admin', 'finance', 'tentor', 'ortu', 'siswa') THEN
        INSERT INTO public.user_roles (user_id, role)
        VALUES (NEW.id, lower(NEW.role))
        ON CONFLICT (user_id, role) DO NOTHING;
      END IF;
    ELSIF lower(coalesce(NEW.role, '')) IN ('admin', 'finance', 'tentor', 'ortu', 'siswa') THEN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (NEW.id, lower(NEW.role))
      ON CONFLICT (user_id, role) DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_superadmin_role ON public.profiles;
CREATE TRIGGER trg_sync_profile_superadmin_role
AFTER UPDATE OF role ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.sync_profile_superadmin_role();

-- 4. Master paket. Admin menjadi satu-satunya pengelola melalui API server.
CREATE TABLE IF NOT EXISTS public.finance_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 100),
  description text,
  duration text,
  price bigint NOT NULL CHECK (price >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_finance_packages_active
  ON public.finance_packages (is_active, name);

-- 5. Target pendapatan bulanan.
CREATE TABLE IF NOT EXISTS public.finance_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month smallint NOT NULL CHECK (month BETWEEN 1 AND 12),
  year smallint NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  revenue_target bigint NOT NULL CHECK (revenue_target >= 0),
  profit_target bigint CHECK (profit_target IS NULL OR profit_target >= 0),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (month, year)
);

-- 6. Skenario dan detail simulasi. Harga disimpan sebagai snapshot,
-- sehingga perubahan harga master tidak mengubah skenario yang sudah dibuat.
CREATE TABLE IF NOT EXISTS public.finance_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id uuid REFERENCES public.finance_targets(id) ON DELETE SET NULL,
  scenario_name text NOT NULL CHECK (length(trim(scenario_name)) BETWEEN 2 AND 120),
  month smallint NOT NULL CHECK (month BETWEEN 1 AND 12),
  year smallint NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.finance_scenario_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL REFERENCES public.finance_scenarios(id) ON DELETE CASCADE,
  package_id uuid REFERENCES public.finance_packages(id) ON DELETE SET NULL,
  package_name text NOT NULL,
  simulated_price bigint NOT NULL CHECK (simulated_price >= 0),
  target_students integer NOT NULL CHECK (target_students >= 0),
  projected_revenue bigint NOT NULL CHECK (projected_revenue >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_finance_targets_period
  ON public.finance_targets (year, month);

CREATE INDEX IF NOT EXISTS idx_finance_scenarios_period
  ON public.finance_scenarios (year, month, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_finance_scenario_items_scenario
  ON public.finance_scenario_items (scenario_id);

-- API menggunakan server-side service key setelah memverifikasi sesi dan role.
-- Aktifkan RLS agar tabel tidak dapat diakses langsung oleh client anon/authenticated.
ALTER TABLE public.finance_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_scenario_items ENABLE ROW LEVEL SECURITY;
