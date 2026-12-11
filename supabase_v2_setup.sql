-- ==============================================================================
-- Smart Attendance v3.2.0 — Unified Student, Faculty & Parent Portal Schema (v2)
-- Run ONCE in your Supabase Project -> SQL Editor (100% safe / idempotent).
-- Preserves all existing student custom passwords, PINs, and attendance logs!
-- ==============================================================================

-- 1. Extend existing portal_config
CREATE TABLE IF NOT EXISTS public.portal_config (
  id INTEGER PRIMARY KEY DEFAULT 1,
  org_short_name TEXT DEFAULT 'BAUST',
  org_full_name TEXT DEFAULT 'Bangladesh Army University of Science and Technology',
  org_department TEXT DEFAULT 'EEE',
  org_address TEXT DEFAULT '',
  web_portal_url TEXT DEFAULT '',
  active_session_name TEXT DEFAULT '',
  late_penalty_count INTEGER DEFAULT 2,
  collegiate_threshold INTEGER DEFAULT 75,
  non_collegiate_threshold INTEGER DEFAULT 60,
  last_synced_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.portal_config ADD COLUMN IF NOT EXISTS org_logo_url TEXT DEFAULT '';
ALTER TABLE public.portal_config ADD COLUMN IF NOT EXISTS override_lock_hours INTEGER DEFAULT 48;
ALTER TABLE public.portal_config ADD COLUMN IF NOT EXISTS routine_break_start TEXT DEFAULT '10:55';
ALTER TABLE public.portal_config ADD COLUMN IF NOT EXISTS routine_break_end TEXT DEFAULT '11:30';
ALTER TABLE public.portal_config ADD COLUMN IF NOT EXISTS routine_period_slots JSONB DEFAULT '[]'::jsonb;

-- 2. Semesters
CREATE TABLE IF NOT EXISTS public.portal_semesters (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  month_label TEXT DEFAULT '',
  is_active BOOLEAN DEFAULT FALSE,
  is_archived BOOLEAN DEFAULT FALSE
);

-- 3. Extend portal_students
CREATE TABLE IF NOT EXISTS public.portal_students (
  student_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  batch TEXT NOT NULL,
  portal_pin TEXT NOT NULL DEFAULT '000000',
  portal_password TEXT DEFAULT '',
  email TEXT DEFAULT '',
  password_updated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.portal_students ADD COLUMN IF NOT EXISTS section TEXT DEFAULT 'A';
ALTER TABLE public.portal_students ADD COLUMN IF NOT EXISTS level_term TEXT DEFAULT '';
ALTER TABLE public.portal_students ADD COLUMN IF NOT EXISTS student_type TEXT DEFAULT 'R';
ALTER TABLE public.portal_students ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE public.portal_students ADD COLUMN IF NOT EXISTS guardian_phone TEXT DEFAULT '';
ALTER TABLE public.portal_students ADD COLUMN IF NOT EXISTS reg_no TEXT DEFAULT '';
ALTER TABLE public.portal_students ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '';
ALTER TABLE public.portal_students ADD COLUMN IF NOT EXISTS password_updated_at TIMESTAMPTZ;

-- 4. Extend portal_attendance
CREATE TABLE IF NOT EXISTS public.portal_attendance (
  id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL,
  batch TEXT NOT NULL,
  course_code TEXT NOT NULL,
  room_name TEXT DEFAULT '',
  date TEXT NOT NULL,
  month_year TEXT NOT NULL,
  status TEXT NOT NULL,
  marked_time TEXT DEFAULT '',
  semester_id INTEGER,
  UNIQUE(student_id, date, course_code)
);

ALTER TABLE public.portal_attendance ADD COLUMN IF NOT EXISTS method TEXT DEFAULT 'AI';
ALTER TABLE public.portal_attendance ADD COLUMN IF NOT EXISTS remarks TEXT DEFAULT '';
ALTER TABLE public.portal_attendance ADD COLUMN IF NOT EXISTS modified_by TEXT DEFAULT '';
ALTER TABLE public.portal_attendance ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- 5. Faculty / Teachers Registry
CREATE TABLE IF NOT EXISTS public.portal_teachers (
  teacher_id TEXT PRIMARY KEY,
  short_code TEXT DEFAULT '',
  name TEXT NOT NULL,
  designation TEXT DEFAULT 'Lecturer',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  faculty_type TEXT DEFAULT 'Permanent',
  status TEXT DEFAULT 'ACTIVE',
  avatar_url TEXT DEFAULT '',
  portal_pin TEXT NOT NULL DEFAULT '000000',
  portal_password TEXT DEFAULT '',
  password_updated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 6. Course Catalog
CREATE TABLE IF NOT EXISTS public.portal_courses (
  course_code TEXT PRIMARY KEY,
  course_title TEXT DEFAULT '',
  course_type TEXT DEFAULT 'Theory',
  credit NUMERIC(4,2) DEFAULT 3.0,
  contact_hr NUMERIC(4,2) DEFAULT 3.0,
  level_term TEXT DEFAULT '',
  syllabus TEXT DEFAULT ''
);

-- 7. Batch Profiles & Course Advisors
CREATE TABLE IF NOT EXISTS public.portal_batches (
  batch TEXT PRIMARY KEY,
  level_term TEXT DEFAULT '',
  status TEXT DEFAULT 'ACTIVE',
  program TEXT DEFAULT '',
  syllabus TEXT DEFAULT '',
  advisor_teacher_id TEXT DEFAULT ''
);

-- 8. Smart Routine
CREATE TABLE IF NOT EXISTS public.portal_routine (
  id INTEGER PRIMARY KEY,
  batch TEXT NOT NULL,
  section TEXT DEFAULT 'A',
  day TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  course_code TEXT NOT NULL,
  room_name TEXT DEFAULT '',
  semester_id INTEGER,
  teacher_id TEXT DEFAULT '',
  co_teacher_id TEXT DEFAULT '',
  period_no INTEGER
);

-- 9. Temporary Auto-Expiring Substitutes (2-Way Desktop <-> Faculty Portal Sync)
CREATE TABLE IF NOT EXISTS public.portal_substitutes (
  id INTEGER PRIMARY KEY,
  routine_id INTEGER NOT NULL,
  sub_date TEXT NOT NULL,
  substitute_teacher_id TEXT NOT NULL,
  original_teacher_id TEXT DEFAULT '',
  reason TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.portal_substitutes ADD COLUMN IF NOT EXISTS created_by TEXT DEFAULT '';
ALTER TABLE public.portal_substitutes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE SEQUENCE IF NOT EXISTS public.portal_substitutes_id_seq;
ALTER TABLE public.portal_substitutes
  ALTER COLUMN id SET DEFAULT nextval('public.portal_substitutes_id_seq');
SELECT setval(
  'public.portal_substitutes_id_seq',
  GREATEST(COALESCE((SELECT MAX(id) FROM public.portal_substitutes), 0), 1000) + 1,
  false
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_portal_substitutes_routine_date'
  ) THEN
    DELETE FROM public.portal_substitutes a
    USING public.portal_substitutes b
    WHERE a.id < b.id AND a.routine_id = b.routine_id AND a.sub_date = b.sub_date;
    ALTER TABLE public.portal_substitutes
      ADD CONSTRAINT uq_portal_substitutes_routine_date UNIQUE (routine_id, sub_date);
  END IF;
END $$;

-- 10. Verified Class Sessions & Lecture Topics
CREATE TABLE IF NOT EXISTS public.portal_class_sessions (
  id BIGSERIAL PRIMARY KEY,
  semester_id INTEGER,
  batch TEXT NOT NULL,
  section TEXT DEFAULT 'A',
  course_code TEXT NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT DEFAULT '',
  room_name TEXT DEFAULT '',
  teacher_id TEXT DEFAULT '',
  expected_teacher_id TEXT DEFAULT '',
  is_substitute BOOLEAN DEFAULT FALSE,
  topic_covered TEXT DEFAULT '',
  ai_teacher_verified BOOLEAN DEFAULT FALSE,
  verified_time TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(batch, section, course_code, date, start_time)
);

-- 11. Holiday & Exam Skip Calendar
CREATE TABLE IF NOT EXISTS public.portal_holidays (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'HOLIDAY',
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  description TEXT DEFAULT ''
);

-- 12. 2-Way Student Leave & Attendance Dispute Requests (Used in Part 3)
CREATE TABLE IF NOT EXISTS public.portal_leave_disputes (
  id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL,
  batch TEXT NOT NULL,
  request_type TEXT NOT NULL DEFAULT 'LEAVE', -- 'LEAVE' | 'DISPUTE'
  course_code TEXT DEFAULT '',
  target_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',     -- 'PENDING' | 'APPROVED' | 'REJECTED'
  reviewed_by TEXT DEFAULT '',
  review_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 13. Exam Routine & Visual Seat Map (Used in Part 4)
CREATE TABLE IF NOT EXISTS public.portal_exams (
  id INTEGER PRIMARY KEY,
  exam_name TEXT NOT NULL,
  batch TEXT NOT NULL,
  section TEXT DEFAULT 'A',
  exam_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  course_code TEXT NOT NULL,
  slot TEXT DEFAULT 'Morning',
  room_name TEXT DEFAULT '',
  rows_count INTEGER DEFAULT 6,
  cols_count INTEGER DEFAULT 5
);

CREATE TABLE IF NOT EXISTS public.portal_exam_seats (
  id BIGSERIAL PRIMARY KEY,
  exam_id INTEGER NOT NULL,
  student_id TEXT NOT NULL,
  room_name TEXT DEFAULT '',
  seat_row INTEGER NOT NULL,
  seat_col INTEGER NOT NULL,
  eligible BOOLEAN DEFAULT TRUE,
  eligibility_label TEXT DEFAULT 'Collegiate',
  attendance_pct NUMERIC(5,1) DEFAULT 100.0,
  UNIQUE(exam_id, student_id)
);

ALTER TABLE public.portal_exam_seats ADD COLUMN IF NOT EXISTS eligibility_label TEXT DEFAULT 'Collegiate';
ALTER TABLE public.portal_exam_seats ADD COLUMN IF NOT EXISTS attendance_pct NUMERIC(5,1) DEFAULT 100.0;

-- Indexes for snappy mobile queries
CREATE INDEX IF NOT EXISTS idx_pa_student ON public.portal_attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_pa_batch_course ON public.portal_attendance(batch, course_code);
CREATE INDEX IF NOT EXISTS idx_pr_teacher ON public.portal_routine(teacher_id);
CREATE INDEX IF NOT EXISTS idx_pr_batch ON public.portal_routine(batch);
CREATE INDEX IF NOT EXISTS idx_ps_date ON public.portal_substitutes(sub_date);

-- ==============================================================================
-- PUBLIC AVATAR STORAGE BUCKET (portal-avatars)
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('portal-avatars', 'portal-avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read portal avatars" ON storage.objects;
CREATE POLICY "Public read portal avatars"
ON storage.objects FOR SELECT
USING (bucket_id = 'portal-avatars');

-- ==============================================================================
-- ROW LEVEL SECURITY (Strictly lock direct table access; expose only safe RPCs)
-- ==============================================================================
ALTER TABLE public.portal_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_routine ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_substitutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_class_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_leave_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_exam_seats ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- RPC 1: PUBLIC PORTAL BRANDING
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_portal_branding()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cfg RECORD;
BEGIN
  SELECT * INTO cfg FROM public.portal_config WHERE id = 1 LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'org_short_name', 'Smart Attendance',
      'org_full_name', 'Unified Attendance & Academic Portal',
      'org_department', '',
      'org_logo_url', '',
      'active_session_name', '',
      'override_lock_hours', 48,
      'last_synced_at', NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'org_short_name', COALESCE(cfg.org_short_name, 'Smart Attendance'),
    'org_full_name', COALESCE(cfg.org_full_name, ''),
    'org_department', COALESCE(cfg.org_department, ''),
    'org_address', COALESCE(cfg.org_address, ''),
    'org_logo_url', COALESCE(cfg.org_logo_url, ''),
    'web_portal_url', COALESCE(cfg.web_portal_url, ''),
    'active_session_name', COALESCE(cfg.active_session_name, ''),
    'override_lock_hours', COALESCE(cfg.override_lock_hours, 48),
    'routine_break_start', COALESCE(cfg.routine_break_start, '10:55'),
    'routine_break_end', COALESCE(cfg.routine_break_end, '11:30'),
    'routine_period_slots', COALESCE(cfg.routine_period_slots, '[]'::jsonb),
    'last_synced_at', cfg.last_synced_at
  );
END;
$$;

-- ==============================================================================
-- INTERNAL HELPER: BUILD STUDENT ANALYTICS PAYLOAD (Shared by Student & Parent)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public._build_student_payload(
  p_student_id TEXT,
  p_semester_id INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  st public.portal_students%ROWTYPE;
  cfg public.portal_config%ROWTYPE;
  adv RECORD;
  v_sem_id INTEGER := NULL;
  v_sem_start TEXT := NULL;
  v_sem_end TEXT := NULL;
  v_batch_lt TEXT := '';
  v_batch_program TEXT := '';
  v_late_pen INTEGER := 2;
  v_col_t INTEGER := 75;
  v_non_t INTEGER := 60;
  v_courses JSONB := '[]'::jsonb;
  v_logs JSONB := '[]'::jsonb;
  v_routine JSONB := '[]'::jsonb;
  v_semesters JSONB := '[]'::jsonb;
  v_holidays JSONB := '[]'::jsonb;
  v_disputes JSONB := '[]'::jsonb;
  v_exams JSONB := '[]'::jsonb;
  v_advisor JSONB := NULL;
  v_today TEXT := to_char((now() AT TIME ZONE 'Asia/Dhaka')::date, 'YYYY-MM-DD');
BEGIN
  SELECT * INTO st FROM public.portal_students WHERE student_id = p_student_id LIMIT 1;
  SELECT * INTO cfg FROM public.portal_config WHERE id = 1 LIMIT 1;
  IF FOUND THEN
    v_late_pen := COALESCE(cfg.late_penalty_count, 2);
    v_col_t := COALESCE(cfg.collegiate_threshold, 75);
    v_non_t := COALESCE(cfg.non_collegiate_threshold, 60);
  END IF;

  IF p_semester_id IS NOT NULL THEN
    SELECT id, start_date, end_date
    INTO v_sem_id, v_sem_start, v_sem_end
    FROM public.portal_semesters
    WHERE id = p_semester_id
    LIMIT 1;
  END IF;

  -- Course Advisor & Batch metadata joined from portal_batches + portal_teachers
  SELECT t.teacher_id, t.short_code, t.name, t.designation, t.email, t.phone, t.avatar_url,
         b.program, b.syllabus, b.level_term AS batch_lt
  INTO adv
  FROM public.portal_batches b
  LEFT JOIN public.portal_teachers t ON b.advisor_teacher_id = t.teacher_id
  WHERE b.batch = st.batch
  LIMIT 1;

  IF FOUND THEN
    v_batch_lt := COALESCE(adv.batch_lt, '');
    v_batch_program := COALESCE(adv.program, '');
    IF adv.teacher_id IS NOT NULL THEN
      v_advisor := jsonb_build_object(
        'teacher_id', adv.teacher_id,
        'short_code', COALESCE(adv.short_code, ''),
        'name', adv.name,
        'designation', COALESCE(adv.designation, ''),
        'email', COALESCE(adv.email, ''),
        'phone', COALESCE(adv.phone, ''),
        'avatar_url', COALESCE(adv.avatar_url, '')
      );
    END IF;
  END IF;

  -- Course-wise eligibility breakdown
  WITH held AS (
    SELECT a.course_code, COUNT(DISTINCT a.date) AS total_classes
    FROM public.portal_attendance a
    WHERE a.batch = st.batch
      AND (
        p_semester_id IS NULL
        OR a.semester_id = p_semester_id
        OR (v_sem_id IS NOT NULL AND a.date >= v_sem_start AND a.date <= v_sem_end)
      )
    GROUP BY a.course_code
  ),
  mine AS (
    SELECT a.course_code,
           COUNT(*) FILTER (WHERE a.status = 'P') AS present_cnt,
           COUNT(*) FILTER (WHERE a.status = 'L') AS late_cnt,
           COUNT(*) FILTER (WHERE a.status = 'LV') AS leave_cnt
    FROM public.portal_attendance a
    WHERE a.student_id = st.student_id
      AND (
        p_semester_id IS NULL
        OR a.semester_id = p_semester_id
        OR (v_sem_id IS NOT NULL AND a.date >= v_sem_start AND a.date <= v_sem_end)
      )
    GROUP BY a.course_code
  ),
  calc AS (
    SELECT h.course_code,
           COALESCE(c.course_title, '') AS course_title,
           COALESCE(c.course_type, 'Theory') AS course_type,
           COALESCE(c.credit, 3.0) AS credit,
           h.total_classes,
           COALESCE(m.present_cnt, 0) AS present_cnt,
           COALESCE(m.late_cnt, 0) AS late_cnt,
           COALESCE(m.leave_cnt, 0) AS leave_cnt,
           CASE WHEN v_late_pen > 0 THEN FLOOR(COALESCE(m.late_cnt, 0)::numeric / v_late_pen)::int ELSE 0 END AS penalty_abs
    FROM held h
    LEFT JOIN mine m ON h.course_code = m.course_code
    LEFT JOIN public.portal_courses c ON UPPER(TRIM(h.course_code)) = UPPER(TRIM(c.course_code))
  ),
  final_c AS (
    SELECT *,
           GREATEST(0, LEAST(total_classes, present_cnt + late_cnt + leave_cnt - penalty_abs)) AS eff_present
    FROM calc
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'course_code', course_code,
      'course_title', course_title,
      'course_type', course_type,
      'credit', credit,
      'total_classes', total_classes,
      'present', present_cnt,
      'late', late_cnt,
      'leave', leave_cnt,
      'late_penalty_absents', penalty_abs,
      'effective_present', eff_present,
      'absent', GREATEST(0, total_classes - eff_present),
      'percentage', CASE WHEN total_classes > 0 THEN ROUND((eff_present::numeric / total_classes::numeric) * 100.0, 1) ELSE 0 END,
      'eligibility', CASE
        WHEN total_classes = 0 THEN 'No Data'
        WHEN ROUND((eff_present::numeric / total_classes::numeric) * 100.0, 1) >= v_col_t THEN 'Collegiate'
        WHEN ROUND((eff_present::numeric / total_classes::numeric) * 100.0, 1) >= v_non_t THEN 'Non-Collegiate'
        ELSE 'Dis-Collegiate'
      END
    ) ORDER BY course_code ASC
  ), '[]'::jsonb)
  INTO v_courses
  FROM final_c;

  -- Recent Attendance Logs
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'date', a.date,
      'course_code', a.course_code,
      'course_title', COALESCE(c.course_title, ''),
      'room_name', COALESCE(a.room_name, ''),
      'marked_time', COALESCE(a.marked_time, ''),
      'status', a.status,
      'method', COALESCE(NULLIF(TRIM(a.method), ''), 'AI'),
      'remarks', COALESCE(a.remarks, '')
    ) ORDER BY a.date DESC, a.marked_time DESC
  ), '[]'::jsonb)
  INTO v_logs
  FROM (
    SELECT * FROM public.portal_attendance
    WHERE student_id = st.student_id
      AND (
        p_semester_id IS NULL
        OR semester_id = p_semester_id
        OR (v_sem_id IS NOT NULL AND date >= v_sem_start AND date <= v_sem_end)
      )
    ORDER BY date DESC, marked_time DESC
    LIMIT 250
  ) a
  LEFT JOIN public.portal_courses c ON UPPER(TRIM(a.course_code)) = UPPER(TRIM(c.course_code));

  -- Student Weekly Routine (with Teacher, Co-Teacher & Today's Substitute)
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'day', r.day,
      'start_time', r.start_time,
      'end_time', r.end_time,
      'period_no', r.period_no,
      'course_code', r.course_code,
      'course_title', COALESCE(c.course_title, ''),
      'course_type', COALESCE(c.course_type, 'Theory'),
      'room_name', COALESCE(r.room_name, ''),
      'section', COALESCE(NULLIF(TRIM(r.section), ''), 'A'),
      'teacher_name', COALESCE(t1.name, ''),
      'teacher_short_code', COALESCE(t1.short_code, ''),
      'co_teacher_short_code', COALESCE(t2.short_code, ''),
      'today_sub_name', COALESCE(tsub.name, ''),
      'today_sub_short_code', COALESCE(tsub.short_code, '')
    ) ORDER BY r.day ASC, r.start_time ASC
  ), '[]'::jsonb)
  INTO v_routine
  FROM public.portal_routine r
  LEFT JOIN public.portal_courses c ON UPPER(TRIM(r.course_code)) = UPPER(TRIM(c.course_code))
  LEFT JOIN public.portal_teachers t1 ON r.teacher_id = t1.teacher_id
  LEFT JOIN public.portal_teachers t2 ON r.co_teacher_id = t2.teacher_id
  LEFT JOIN public.portal_substitutes rs ON rs.routine_id = r.id AND rs.sub_date = v_today
  LEFT JOIN public.portal_teachers tsub ON rs.substitute_teacher_id = tsub.teacher_id
  WHERE r.batch = st.batch
    AND (
      COALESCE(NULLIF(TRIM(r.section), ''), 'A') = COALESCE(NULLIF(TRIM(st.section), ''), 'A')
      OR COALESCE(NULLIF(TRIM(r.section), ''), 'A') = 'ALL'
    );

  -- Semesters & Holidays
  SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.is_active DESC, s.start_date DESC), '[]'::jsonb)
  INTO v_semesters
  FROM public.portal_semesters s;

  SELECT COALESCE(jsonb_agg(to_jsonb(h) ORDER BY h.start_date ASC), '[]'::jsonb)
  INTO v_holidays
  FROM public.portal_holidays h;

  -- Student's Leave & Attendance Dispute Request History
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', ld.id,
      'request_type', ld.request_type,
      'course_code', COALESCE(ld.course_code, ''),
      'target_date', ld.target_date,
      'reason', ld.reason,
      'status', ld.status,
      'reviewed_by', COALESCE(ld.reviewed_by, ''),
      'review_note', COALESCE(ld.review_note, ''),
      'created_at', ld.created_at
    ) ORDER BY ld.id DESC
  ), '[]'::jsonb)
  INTO v_disputes
  FROM (
    SELECT * FROM public.portal_leave_disputes
    WHERE student_id = st.student_id
    ORDER BY id DESC
    LIMIT 50
  ) ld;

  -- Student's Scheduled Exams, Seat Assignment & Visual Hall Grid
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'exam_id', e.id,
      'exam_name', e.exam_name,
      'course_code', e.course_code,
      'course_title', COALESCE(c.course_title, ''),
      'exam_date', e.exam_date,
      'start_time', e.start_time,
      'end_time', e.end_time,
      'slot', COALESCE(e.slot, 'Morning'),
      'room_name', COALESCE(NULLIF(TRIM(my_seat.room_name), ''), e.room_name, ''),
      'rows_count', COALESCE(e.rows_count, 6),
      'cols_count', COALESCE(e.cols_count, 5),
      'seat_row', my_seat.seat_row,
      'seat_col', my_seat.seat_col,
      'eligible', COALESCE(my_seat.eligible, TRUE),
      'eligibility_label', COALESCE(my_seat.eligibility_label, 'Pending Seat'),
      'attendance_pct', COALESCE(my_seat.attendance_pct, 100.0),
      'room_seats', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'seat_row', rs.seat_row,
            'seat_col', rs.seat_col,
            'is_me', (rs.student_id = st.student_id),
            'batch', re.batch,
            'course_code', re.course_code,
            'seat_label', CASE WHEN rs.student_id = st.student_id THEN rs.student_id ELSE ('B-' || re.batch) END
          ) ORDER BY rs.seat_row ASC, rs.seat_col ASC
        )
        FROM public.portal_exam_seats rs
        JOIN public.portal_exams re ON rs.exam_id = re.id
        WHERE re.exam_date = e.exam_date
          AND LOWER(COALESCE(re.slot, 'Morning')) = LOWER(COALESCE(e.slot, 'Morning'))
          AND LOWER(TRIM(COALESCE(re.room_name, ''))) = LOWER(TRIM(COALESCE(e.room_name, '')))
      ), '[]'::jsonb)
    ) ORDER BY e.exam_date ASC, e.start_time ASC
  ), '[]'::jsonb)
  INTO v_exams
  FROM public.portal_exams e
  LEFT JOIN public.portal_courses c ON UPPER(TRIM(e.course_code)) = UPPER(TRIM(c.course_code))
  LEFT JOIN public.portal_exam_seats my_seat ON my_seat.exam_id = e.id AND my_seat.student_id = st.student_id
  WHERE e.batch = st.batch
    AND (
      COALESCE(NULLIF(TRIM(e.section), ''), 'A') = COALESCE(NULLIF(TRIM(st.section), ''), 'A')
      OR UPPER(COALESCE(NULLIF(TRIM(e.section), ''), 'A')) = 'ALL'
    );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'must_change_password', FALSE,
    'student', jsonb_build_object(
      'student_id', st.student_id,
      'name', st.name,
      'batch', st.batch,
      'section', COALESCE(NULLIF(TRIM(st.section), ''), 'A'),
      'level_term', COALESCE(NULLIF(TRIM(st.level_term), ''), v_batch_lt),
      'student_type', COALESCE(NULLIF(TRIM(st.student_type), ''), 'R'),
      'email', COALESCE(st.email, ''),
      'phone', COALESCE(st.phone, ''),
      'reg_no', COALESCE(st.reg_no, ''),
      'avatar_url', COALESCE(st.avatar_url, ''),
      'program', v_batch_program,
      'advisor', v_advisor
    ),
    'config', jsonb_build_object(
      'org_short_name', COALESCE(cfg.org_short_name, 'Smart Attendance'),
      'org_full_name', COALESCE(cfg.org_full_name, ''),
      'org_department', COALESCE(cfg.org_department, ''),
      'org_logo_url', COALESCE(cfg.org_logo_url, ''),
      'active_session_name', COALESCE(cfg.active_session_name, ''),
      'late_penalty_count', v_late_pen,
      'collegiate_threshold', v_col_t,
      'non_collegiate_threshold', v_non_t,
      'routine_break_start', COALESCE(cfg.routine_break_start, '10:55'),
      'routine_break_end', COALESCE(cfg.routine_break_end, '11:30'),
      'last_synced_at', cfg.last_synced_at
    ),
    'semesters', v_semesters,
    'courses', v_courses,
    'routine', v_routine,
    'holidays', v_holidays,
    'leave_disputes', v_disputes,
    'exams', v_exams,
    'recent_logs', v_logs
  );
END;
$$;

-- ==============================================================================
-- RPC 2: STUDENT PORTAL LOGIN & DATA
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_student_portal_data(
  p_student_id TEXT,
  p_pin TEXT,
  p_semester_id INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  st RECORD;
  v_sid TEXT := TRIM(COALESCE(p_student_id, ''));
  v_pin TEXT := TRIM(COALESCE(p_pin, ''));
  v_has_custom BOOLEAN;
BEGIN
  SELECT * INTO st FROM public.portal_students WHERE student_id = v_sid LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Student ID not found. Please check your ID.');
  END IF;

  v_has_custom := LENGTH(TRIM(COALESCE(st.portal_password, ''))) > 0;
  IF v_has_custom THEN
    IF TRIM(st.portal_password) <> v_pin THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Incorrect password. Use Forgot Password if you need recovery.');
    END IF;
  ELSE
    IF TRIM(COALESCE(st.portal_pin, '')) <> v_pin THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Invalid 6-digit default Portal PIN.');
    END IF;
    -- Enforce first-login custom password setup
    RETURN jsonb_build_object(
      'ok', TRUE,
      'must_change_password', TRUE,
      'student', jsonb_build_object(
        'student_id', st.student_id,
        'name', st.name,
        'batch', st.batch
      )
    );
  END IF;

  RETURN public._build_student_payload(st.student_id, p_semester_id);
END;
$$;

-- ==============================================================================
-- RPC 3: CHANGE STUDENT DEFAULT PASSWORD (FIRST-LOGIN)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.change_student_portal_password(
  p_student_id TEXT,
  p_current_pin TEXT,
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  st RECORD;
  v_sid TEXT := TRIM(COALESCE(p_student_id, ''));
  v_cur TEXT := TRIM(COALESCE(p_current_pin, ''));
  v_new TEXT := TRIM(COALESCE(p_new_password, ''));
BEGIN
  IF LENGTH(v_new) < 6 OR LENGTH(v_new) > 12 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Password must be between 6 and 12 characters.');
  END IF;

  SELECT * INTO st FROM public.portal_students WHERE student_id = v_sid LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Student ID not found.');
  END IF;

  IF TRIM(COALESCE(st.portal_password, '')) <> '' THEN
    IF TRIM(st.portal_password) <> v_cur THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Current password is incorrect.');
    END IF;
  ELSE
    IF TRIM(COALESCE(st.portal_pin, '')) <> v_cur THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Default 6-digit PIN is incorrect.');
    END IF;
  END IF;

  IF v_new = TRIM(COALESCE(st.portal_pin, '')) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'New password must be different from your default 6-digit PIN.');
  END IF;

  UPDATE public.portal_students
  SET portal_password = v_new,
      password_updated_at = now(),
      updated_at = now()
  WHERE student_id = v_sid;

  RETURN jsonb_build_object('ok', TRUE, 'message', 'Password updated successfully.');
END;
$$;

-- ==============================================================================
-- RPC 4: FACULTY PORTAL LOGIN & DATA (Accepts Teacher ID OR Short Code!)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_faculty_portal_data(
  p_teacher_id TEXT,
  p_pin TEXT,
  p_semester_id INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  cfg public.portal_config%ROWTYPE;
  v_ident TEXT := TRIM(COALESCE(p_teacher_id, ''));
  v_pin TEXT := TRIM(COALESCE(p_pin, ''));
  v_has_custom BOOLEAN;
  v_today TEXT := to_char((now() AT TIME ZONE 'Asia/Dhaka')::date, 'YYYY-MM-DD');
  v_advised JSONB := '[]'::jsonb;
  v_routine JSONB := '[]'::jsonb;
  v_subs JSONB := '[]'::jsonb;
  v_sessions JSONB := '[]'::jsonb;
  v_semesters JSONB := '[]'::jsonb;
  v_leave_disputes JSONB := '[]'::jsonb;
  v_fac_exams JSONB := '[]'::jsonb;
  v_outgoing_subs JSONB := '[]'::jsonb;
  v_colleagues JSONB := '[]'::jsonb;
BEGIN
  SELECT * INTO tr
  FROM public.portal_teachers
  WHERE UPPER(TRIM(teacher_id)) = UPPER(v_ident)
     OR (TRIM(COALESCE(short_code, '')) <> '' AND UPPER(TRIM(short_code)) = UPPER(v_ident))
  ORDER BY CASE WHEN UPPER(TRIM(teacher_id)) = UPPER(v_ident) THEN 0 ELSE 1 END
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Teacher ID or Short Code not found. Please check your credentials.');
  END IF;

  IF UPPER(COALESCE(tr.status, 'ACTIVE')) = 'ARCHIVED' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'This faculty account is archived. Contact the department admin.');
  END IF;

  v_has_custom := LENGTH(TRIM(COALESCE(tr.portal_password, ''))) > 0;
  IF v_has_custom THEN
    IF TRIM(tr.portal_password) <> v_pin THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Incorrect faculty password. Contact Admin to reset if forgotten.');
    END IF;
  ELSE
    IF TRIM(COALESCE(tr.portal_pin, '')) <> v_pin THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Invalid 6-digit default Faculty Portal PIN.');
    END IF;
    RETURN jsonb_build_object(
      'ok', TRUE,
      'must_change_password', TRUE,
      'teacher', jsonb_build_object(
        'teacher_id', tr.teacher_id,
        'short_code', COALESCE(tr.short_code, ''),
        'name', tr.name,
        'designation', COALESCE(tr.designation, 'Faculty')
      )
    );
  END IF;

  SELECT * INTO cfg FROM public.portal_config WHERE id = 1 LIMIT 1;

  -- Advised Batches
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'batch', b.batch,
      'level_term', COALESCE(b.level_term, ''),
      'program', COALESCE(b.program, ''),
      'syllabus', COALESCE(b.syllabus, ''),
      'student_count', (SELECT COUNT(*) FROM public.portal_students s WHERE s.batch = b.batch)
    ) ORDER BY b.batch DESC
  ), '[]'::jsonb)
  INTO v_advised
  FROM public.portal_batches b
  WHERE b.advisor_teacher_id = tr.teacher_id;

  -- Weekly Assigned Routine (Primary or Co-Teacher)
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'batch', r.batch,
      'section', COALESCE(NULLIF(TRIM(r.section), ''), 'A'),
      'day', r.day,
      'start_time', r.start_time,
      'end_time', r.end_time,
      'period_no', r.period_no,
      'course_code', r.course_code,
      'course_title', COALESCE(c.course_title, ''),
      'course_type', COALESCE(c.course_type, 'Theory'),
      'room_name', COALESCE(r.room_name, ''),
      'role', CASE WHEN r.teacher_id = tr.teacher_id THEN 'Primary' ELSE 'Co-Teacher' END,
      'co_teacher_name', COALESCE(t2.name, ''),
      'co_teacher_short_code', COALESCE(t2.short_code, ''),
      'student_count', (SELECT COUNT(*) FROM public.portal_students s WHERE s.batch = r.batch)
    ) ORDER BY r.day ASC, r.start_time ASC
  ), '[]'::jsonb)
  INTO v_routine
  FROM public.portal_routine r
  LEFT JOIN public.portal_courses c ON UPPER(TRIM(r.course_code)) = UPPER(TRIM(c.course_code))
  LEFT JOIN public.portal_teachers t2 ON r.co_teacher_id = t2.teacher_id
  WHERE r.teacher_id = tr.teacher_id OR r.co_teacher_id = tr.teacher_id;

  -- Active faculty colleagues sorted naturally by Teacher ID (for Substitute Picker)
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'teacher_id', t.teacher_id,
      'short_code', COALESCE(t.short_code, ''),
      'name', t.name,
      'designation', COALESCE(t.designation, 'Faculty')
    ) ORDER BY
      regexp_replace(t.teacher_id, '\d+$', '') ASC,
      CASE WHEN substring(t.teacher_id from '\d+$') ~ '^\d+$' THEN substring(t.teacher_id from '\d+$')::int ELSE 9999 END ASC,
      t.teacher_id ASC
  ), '[]'::jsonb)
  INTO v_colleagues
  FROM public.portal_teachers t
  WHERE UPPER(COALESCE(t.status, 'ACTIVE')) = 'ACTIVE';

  -- Substitutes arranged BY / FOR this teacher's own assigned classes (Outgoing Substitutes)
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', rs.id,
      'routine_id', rs.routine_id,
      'sub_date', rs.sub_date,
      'reason', COALESCE(rs.reason, ''),
      'created_by', COALESCE(rs.created_by, ''),
      'batch', r.batch,
      'section', COALESCE(NULLIF(TRIM(r.section), ''), 'A'),
      'day', r.day,
      'start_time', r.start_time,
      'end_time', r.end_time,
      'course_code', r.course_code,
      'course_title', COALESCE(c.course_title, ''),
      'room_name', COALESCE(r.room_name, ''),
      'substitute_teacher_id', rs.substitute_teacher_id,
      'substitute_teacher_name', COALESCE(tsub.name, rs.substitute_teacher_id),
      'substitute_short_code', COALESCE(tsub.short_code, '')
    ) ORDER BY rs.sub_date ASC, r.start_time ASC
  ), '[]'::jsonb)
  INTO v_outgoing_subs
  FROM public.portal_substitutes rs
  JOIN public.portal_routine r ON rs.routine_id = r.id
  LEFT JOIN public.portal_courses c ON UPPER(TRIM(r.course_code)) = UPPER(TRIM(c.course_code))
  LEFT JOIN public.portal_teachers tsub ON rs.substitute_teacher_id = tsub.teacher_id
  WHERE (r.teacher_id = tr.teacher_id OR r.co_teacher_id = tr.teacher_id OR rs.original_teacher_id = tr.teacher_id)
    AND rs.sub_date >= v_today;

  -- Upcoming / Today Temporary Substitutes assigned to this teacher
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', rs.id,
      'routine_id', rs.routine_id,
      'sub_date', rs.sub_date,
      'reason', COALESCE(rs.reason, ''),
      'batch', r.batch,
      'section', COALESCE(NULLIF(TRIM(r.section), ''), 'A'),
      'day', r.day,
      'start_time', r.start_time,
      'end_time', r.end_time,
      'course_code', r.course_code,
      'course_title', COALESCE(c.course_title, ''),
      'room_name', COALESCE(r.room_name, ''),
      'original_teacher_name', COALESCE(torig.name, '')
    ) ORDER BY rs.sub_date ASC, r.start_time ASC
  ), '[]'::jsonb)
  INTO v_subs
  FROM public.portal_substitutes rs
  JOIN public.portal_routine r ON rs.routine_id = r.id
  LEFT JOIN public.portal_courses c ON UPPER(TRIM(r.course_code)) = UPPER(TRIM(c.course_code))
  LEFT JOIN public.portal_teachers torig ON rs.original_teacher_id = torig.teacher_id
  WHERE rs.substitute_teacher_id = tr.teacher_id
    AND rs.sub_date >= v_today;

  -- Recent Verified Class Sessions
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', cs.id,
      'date', cs.date,
      'start_time', cs.start_time,
      'batch', cs.batch,
      'section', cs.section,
      'course_code', cs.course_code,
      'room_name', cs.room_name,
      'is_substitute', cs.is_substitute,
      'topic_covered', COALESCE(cs.topic_covered, ''),
      'ai_teacher_verified', cs.ai_teacher_verified,
      'verified_time', COALESCE(cs.verified_time, '')
    ) ORDER BY cs.date DESC, cs.start_time DESC
  ), '[]'::jsonb)
  INTO v_sessions
  FROM (
    SELECT * FROM public.portal_class_sessions
    WHERE teacher_id = tr.teacher_id
    ORDER BY date DESC, start_time DESC
    LIMIT 30
  ) cs;

  SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.is_active DESC, s.start_date DESC), '[]'::jsonb)
  INTO v_semesters
  FROM public.portal_semesters s;

  -- Student Leave & Attendance Dispute requests routed to this faculty member
  -- (Primary Teacher, Co-Teacher, Date Substitute for that course, OR Batch Course Advisor)
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', ld.id,
      'student_id', ld.student_id,
      'student_name', COALESCE(st.name, ld.student_id),
      'student_avatar', COALESCE(st.avatar_url, ''),
      'batch', ld.batch,
      'section', COALESCE(NULLIF(TRIM(st.section), ''), 'A'),
      'request_type', ld.request_type,
      'course_code', COALESCE(NULLIF(TRIM(ld.course_code), ''), 'ALL'),
      'target_date', ld.target_date,
      'reason', ld.reason,
      'status', ld.status,
      'reviewed_by', COALESCE(ld.reviewed_by, ''),
      'review_note', COALESCE(ld.review_note, ''),
      'created_at', ld.created_at
    ) ORDER BY
      CASE WHEN UPPER(ld.status) = 'PENDING' THEN 0 ELSE 1 END ASC,
      ld.id DESC
  ), '[]'::jsonb)
  INTO v_leave_disputes
  FROM (
    SELECT d.*
    FROM public.portal_leave_disputes d
    WHERE (
      -- Specific course requested: route to Primary/Co-Teacher, Date Substitute, or Batch Advisor
      (
        UPPER(COALESCE(NULLIF(TRIM(d.course_code), ''), 'ALL')) <> 'ALL'
        AND (
          EXISTS (
            SELECT 1 FROM public.portal_routine r
            WHERE r.batch = d.batch
              AND UPPER(TRIM(r.course_code)) = UPPER(TRIM(d.course_code))
              AND (r.teacher_id = tr.teacher_id OR r.co_teacher_id = tr.teacher_id)
          )
          OR EXISTS (
            SELECT 1
            FROM public.portal_substitutes rs
            JOIN public.portal_routine r ON rs.routine_id = r.id
            WHERE rs.substitute_teacher_id = tr.teacher_id
              AND r.batch = d.batch
              AND UPPER(TRIM(r.course_code)) = UPPER(TRIM(d.course_code))
              AND rs.sub_date = d.target_date
          )
          OR EXISTS (
            SELECT 1 FROM public.portal_batches b
            WHERE b.batch = d.batch AND b.advisor_teacher_id = tr.teacher_id
          )
        )
      )
      OR
      -- 'ALL' scheduled classes requested: route to Batch Advisor OR any teacher teaching that batch
      (
        UPPER(COALESCE(NULLIF(TRIM(d.course_code), ''), 'ALL')) = 'ALL'
        AND (
          EXISTS (
            SELECT 1 FROM public.portal_batches b
            WHERE b.batch = d.batch AND b.advisor_teacher_id = tr.teacher_id
          )
          OR EXISTS (
            SELECT 1 FROM public.portal_routine r
            WHERE r.batch = d.batch
              AND (r.teacher_id = tr.teacher_id OR r.co_teacher_id = tr.teacher_id)
          )
        )
      )
    )
    ORDER BY
      CASE WHEN UPPER(d.status) = 'PENDING' THEN 0 ELSE 1 END ASC,
      d.id DESC
    LIMIT 100
  ) ld
  LEFT JOIN public.portal_students st ON ld.student_id = st.student_id;

  -- Exam Hall Visual Seat Maps for Faculty / Invigilators
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'exam_id', e.id,
      'exam_name', e.exam_name,
      'batch', e.batch,
      'section', COALESCE(NULLIF(TRIM(e.section), ''), 'A'),
      'course_code', e.course_code,
      'course_title', COALESCE(c.course_title, ''),
      'exam_date', e.exam_date,
      'start_time', e.start_time,
      'end_time', e.end_time,
      'slot', COALESCE(e.slot, 'Morning'),
      'room_name', COALESCE(e.room_name, 'Exam Hall'),
      'rows_count', COALESCE(e.rows_count, 6),
      'cols_count', COALESCE(e.cols_count, 5),
      'seats', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'seat_row', rs.seat_row,
            'seat_col', rs.seat_col,
            'student_id', rs.student_id,
            'student_name', COALESCE(st.name, rs.student_id),
            'batch', re.batch,
            'course_code', re.course_code,
            'eligible', COALESCE(rs.eligible, TRUE),
            'eligibility_label', COALESCE(rs.eligibility_label, 'Collegiate'),
            'attendance_pct', COALESCE(rs.attendance_pct, 100.0)
          ) ORDER BY rs.seat_row ASC, rs.seat_col ASC
        )
        FROM public.portal_exam_seats rs
        JOIN public.portal_exams re ON rs.exam_id = re.id
        LEFT JOIN public.portal_students st ON rs.student_id = st.student_id
        WHERE re.exam_date = e.exam_date
          AND LOWER(COALESCE(re.slot, 'Morning')) = LOWER(COALESCE(e.slot, 'Morning'))
          AND LOWER(TRIM(COALESCE(re.room_name, ''))) = LOWER(TRIM(COALESCE(e.room_name, '')))
      ), '[]'::jsonb)
    ) ORDER BY e.exam_date ASC, e.start_time ASC, e.room_name ASC
  ), '[]'::jsonb)
  INTO v_fac_exams
  FROM public.portal_exams e
  LEFT JOIN public.portal_courses c ON UPPER(TRIM(e.course_code)) = UPPER(TRIM(c.course_code));

  RETURN jsonb_build_object(
    'ok', TRUE,
    'must_change_password', FALSE,
    'teacher', jsonb_build_object(
      'teacher_id', tr.teacher_id,
      'short_code', COALESCE(tr.short_code, ''),
      'name', tr.name,
      'designation', COALESCE(tr.designation, 'Lecturer'),
      'email', COALESCE(tr.email, ''),
      'phone', COALESCE(tr.phone, ''),
      'faculty_type', COALESCE(tr.faculty_type, 'Permanent'),
      'avatar_url', COALESCE(tr.avatar_url, '')
    ),
    'config', jsonb_build_object(
      'org_short_name', COALESCE(cfg.org_short_name, 'Smart Attendance'),
      'org_full_name', COALESCE(cfg.org_full_name, ''),
      'org_department', COALESCE(cfg.org_department, ''),
      'org_logo_url', COALESCE(cfg.org_logo_url, ''),
      'active_session_name', COALESCE(cfg.active_session_name, ''),
      'override_lock_hours', COALESCE(cfg.override_lock_hours, 48),
      'routine_break_start', COALESCE(cfg.routine_break_start, '10:55'),
      'routine_break_end', COALESCE(cfg.routine_break_end, '11:30'),
      'last_synced_at', cfg.last_synced_at
    ),
    'semesters', v_semesters,
    'advised_batches', v_advised,
    'routine', v_routine,
    'colleagues', v_colleagues,
    'outgoing_substitutes', v_outgoing_subs,
    'substitutes', v_subs,
    'recent_sessions', v_sessions,
    'leave_disputes', v_leave_disputes,
    'exams', v_fac_exams
  );
END;
$$;

-- ==============================================================================
-- RPC 5: CHANGE FACULTY DEFAULT PASSWORD (FIRST-LOGIN)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.change_faculty_portal_password(
  p_teacher_id TEXT,
  p_current_pin TEXT,
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr RECORD;
  v_ident TEXT := TRIM(COALESCE(p_teacher_id, ''));
  v_cur TEXT := TRIM(COALESCE(p_current_pin, ''));
  v_new TEXT := TRIM(COALESCE(p_new_password, ''));
BEGIN
  IF LENGTH(v_new) < 6 OR LENGTH(v_new) > 12 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Password must be between 6 and 12 characters.');
  END IF;

  SELECT * INTO tr
  FROM public.portal_teachers
  WHERE UPPER(TRIM(teacher_id)) = UPPER(v_ident)
     OR (TRIM(COALESCE(short_code, '')) <> '' AND UPPER(TRIM(short_code)) = UPPER(v_ident))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Teacher ID not found.');
  END IF;

  IF TRIM(COALESCE(tr.portal_password, '')) <> '' THEN
    IF TRIM(tr.portal_password) <> v_cur THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Current password is incorrect.');
    END IF;
  ELSE
    IF TRIM(COALESCE(tr.portal_pin, '')) <> v_cur THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Default 6-digit PIN is incorrect.');
    END IF;
  END IF;

  IF v_new = TRIM(COALESCE(tr.portal_pin, '')) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'New password must be different from your default 6-digit PIN.');
  END IF;

  UPDATE public.portal_teachers
  SET portal_password = v_new,
      password_updated_at = now(),
      updated_at = now()
  WHERE teacher_id = tr.teacher_id;

  RETURN jsonb_build_object('ok', TRUE, 'teacher_id', tr.teacher_id, 'message', 'Faculty password updated successfully.');
END;
$$;

-- ==============================================================================
-- RPC 6: PARENT / GUARDIAN READ-ONLY PORTAL ACCESS
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_parent_portal_data(
  p_student_id TEXT,
  p_guardian_phone TEXT,
  p_semester_id INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  st RECORD;
  v_sid TEXT := TRIM(COALESCE(p_student_id, ''));
  v_input_digits TEXT := regexp_replace(COALESCE(p_guardian_phone, ''), '\D', '', 'g');
  v_g_digits TEXT;
  v_s_digits TEXT;
BEGIN
  IF LENGTH(v_input_digits) < 8 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Please enter a valid Guardian Phone Number.');
  END IF;

  SELECT * INTO st FROM public.portal_students WHERE student_id = v_sid LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Student ID not found.');
  END IF;

  v_g_digits := regexp_replace(COALESCE(st.guardian_phone, ''), '\D', '', 'g');
  v_s_digits := regexp_replace(COALESCE(st.phone, ''), '\D', '', 'g');

  IF LENGTH(v_g_digits) >= 8 THEN
    IF RIGHT(v_g_digits, 10) <> RIGHT(v_input_digits, 10) THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Guardian phone number does not match our student record.');
    END IF;
  ELSIF LENGTH(v_s_digits) >= 8 THEN
    IF RIGHT(v_s_digits, 10) <> RIGHT(v_input_digits, 10) THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Registered contact number does not match our student record.');
    END IF;
  ELSE
    RETURN jsonb_build_object('ok', FALSE, 'error', 'No Guardian Phone is registered for this student yet. Contact department office.');
  END IF;

  RETURN public._build_student_payload(st.student_id, p_semester_id) || jsonb_build_object('read_only', TRUE);
END;
$$;

-- Grant execute permissions to anon & authenticated roles
GRANT EXECUTE ON FUNCTION public.get_portal_branding() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_portal_data(TEXT, TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_student_portal_password(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_faculty_portal_data(TEXT, TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_faculty_portal_password(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_parent_portal_data(TEXT, TEXT, INTEGER) TO anon, authenticated;


-- ==============================================================================
-- INTERNAL HELPER: AUTHENTICATE FACULTY & CHECK COURSE AUTHORIZATION (Part 2)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public._auth_faculty_teacher(
  p_teacher_id TEXT,
  p_pin TEXT
)
RETURNS public.portal_teachers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  v_ident TEXT := TRIM(COALESCE(p_teacher_id, ''));
  v_pin TEXT := TRIM(COALESCE(p_pin, ''));
BEGIN
  SELECT * INTO tr
  FROM public.portal_teachers
  WHERE UPPER(TRIM(teacher_id)) = UPPER(v_ident)
     OR (TRIM(COALESCE(short_code, '')) <> '' AND UPPER(TRIM(short_code)) = UPPER(v_ident))
  ORDER BY CASE WHEN UPPER(TRIM(teacher_id)) = UPPER(v_ident) THEN 0 ELSE 1 END
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF UPPER(COALESCE(tr.status, 'ACTIVE')) = 'ARCHIVED' THEN
    RETURN NULL;
  END IF;

  IF LENGTH(TRIM(COALESCE(tr.portal_password, ''))) > 0 THEN
    IF TRIM(tr.portal_password) <> v_pin THEN
      RETURN NULL;
    END IF;
  ELSE
    IF TRIM(COALESCE(tr.portal_pin, '')) <> v_pin THEN
      RETURN NULL;
    END IF;
  END IF;

  RETURN tr;
END;
$$;

CREATE OR REPLACE FUNCTION public._is_teacher_authorized_for_course(
  p_teacher_id TEXT,
  p_batch TEXT,
  p_course_code TEXT,
  p_date TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ok BOOLEAN := FALSE;
BEGIN
  -- 1. Primary or Co-Teacher in weekly routine
  SELECT EXISTS(
    SELECT 1 FROM public.portal_routine r
    WHERE r.batch = p_batch
      AND UPPER(TRIM(r.course_code)) = UPPER(TRIM(p_course_code))
      AND (r.teacher_id = p_teacher_id OR r.co_teacher_id = p_teacher_id)
  ) INTO v_ok;
  IF v_ok THEN RETURN TRUE; END IF;

  -- 2. Scheduled Temporary Substitute for this course
  SELECT EXISTS(
    SELECT 1
    FROM public.portal_substitutes rs
    JOIN public.portal_routine r ON rs.routine_id = r.id
    WHERE rs.substitute_teacher_id = p_teacher_id
      AND r.batch = p_batch
      AND UPPER(TRIM(r.course_code)) = UPPER(TRIM(p_course_code))
      AND (p_date IS NULL OR rs.sub_date = p_date)
  ) INTO v_ok;
  IF v_ok THEN RETURN TRUE; END IF;

  -- 3. Batch Course Advisor
  SELECT EXISTS(
    SELECT 1 FROM public.portal_batches b
    WHERE b.batch = p_batch AND b.advisor_teacher_id = p_teacher_id
  ) INTO v_ok;
  RETURN v_ok;
END;
$$;

-- ==============================================================================
-- RPC 7: FACULTY COURSE ROSTER FOR A SPECIFIC DATE (1-TAP OVERRIDE WORKSPACE)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.faculty_get_course_roster(
  p_teacher_id TEXT,
  p_pin TEXT,
  p_batch TEXT,
  p_course_code TEXT,
  p_date TEXT DEFAULT NULL,
  p_section TEXT DEFAULT 'ALL'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  cfg public.portal_config%ROWTYPE;
  v_today DATE := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_target_date DATE;
  v_date_iso TEXT;
  v_lock_hours INTEGER := 48;
  v_locked BOOLEAN := FALSE;
  v_lock_msg TEXT := '';
  v_hours_elapsed NUMERIC := 0;
  v_roster JSONB := '[]'::jsonb;
  v_session JSONB := NULL;
  v_sec TEXT := UPPER(TRIM(COALESCE(p_section, 'ALL')));
BEGIN
  tr := public._auth_faculty_teacher(p_teacher_id, p_pin);
  IF tr.teacher_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Faculty authentication failed. Please sign in again.');
  END IF;

  IF NOT public._is_teacher_authorized_for_course(tr.teacher_id, TRIM(p_batch), TRIM(p_course_code), p_date) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'You are not assigned to this course or batch.');
  END IF;

  IF TRIM(COALESCE(p_date, '')) <> '' THEN
    v_target_date := TRIM(p_date)::date;
  ELSE
    v_target_date := v_today;
  END IF;
  v_date_iso := to_char(v_target_date, 'YYYY-MM-DD');

  SELECT * INTO cfg FROM public.portal_config WHERE id = 1 LIMIT 1;
  IF FOUND THEN
    v_lock_hours := COALESCE(cfg.override_lock_hours, 48);
  END IF;

  IF v_target_date > v_today THEN
    v_locked := TRUE;
    v_lock_msg := 'Cannot override attendance for a future date.';
  ELSIF v_lock_hours > 0 THEN
    -- Count hours since end of target class day (23:59:59 Dhaka time)
    v_hours_elapsed := EXTRACT(EPOCH FROM ((now() AT TIME ZONE 'Asia/Dhaka') - (v_target_date::timestamp + interval '1 day'))) / 3600.0;
    IF v_hours_elapsed > v_lock_hours THEN
      v_locked := TRUE;
      v_lock_msg := format('Override time-lock active (%s-hour policy expired for %s). Contact Admin.', v_lock_hours, v_date_iso);
    END IF;
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'student_id', s.student_id,
      'name', s.name,
      'section', COALESCE(NULLIF(TRIM(s.section), ''), 'A'),
      'student_type', COALESCE(NULLIF(TRIM(s.student_type), ''), 'R'),
      'avatar_url', COALESCE(s.avatar_url, ''),
      'status', COALESCE(a.status, 'A'),
      'marked_time', COALESCE(a.marked_time, ''),
      'method', COALESCE(NULLIF(TRIM(a.method), ''), CASE WHEN a.status IS NOT NULL THEN 'AI' ELSE '' END),
      'remarks', COALESCE(a.remarks, ''),
      'modified_by', COALESCE(a.modified_by, '')
    ) ORDER BY
      CASE WHEN UPPER(COALESCE(s.student_type, 'R')) = 'O' THEN 1 ELSE 0 END ASC,
      CASE WHEN RIGHT(s.student_id, 3) ~ '^\d+$' THEN RIGHT(s.student_id, 3)::int ELSE 9999 END ASC,
      s.student_id ASC
  ), '[]'::jsonb)
  INTO v_roster
  FROM public.portal_students s
  LEFT JOIN public.portal_attendance a
    ON a.student_id = s.student_id
   AND a.date = v_date_iso
   AND UPPER(TRIM(a.course_code)) = UPPER(TRIM(p_course_code))
  WHERE s.batch = TRIM(p_batch)
    AND (v_sec = 'ALL' OR v_sec = '' OR UPPER(COALESCE(NULLIF(TRIM(s.section), ''), 'A')) = v_sec);

  SELECT jsonb_build_object(
    'id', cs.id,
    'start_time', cs.start_time,
    'room_name', COALESCE(cs.room_name, ''),
    'topic_covered', COALESCE(cs.topic_covered, ''),
    'remarks', COALESCE(cs.remarks, ''),
    'ai_teacher_verified', COALESCE(cs.ai_teacher_verified, FALSE),
    'verified_time', COALESCE(cs.verified_time, '')
  )
  INTO v_session
  FROM public.portal_class_sessions cs
  WHERE cs.batch = TRIM(p_batch)
    AND UPPER(TRIM(cs.course_code)) = UPPER(TRIM(p_course_code))
    AND cs.date = v_date_iso
  ORDER BY cs.updated_at DESC
  LIMIT 1;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'date', v_date_iso,
    'batch', TRIM(p_batch),
    'course_code', UPPER(TRIM(p_course_code)),
    'override_lock_hours', v_lock_hours,
    'override_locked', v_locked,
    'lock_message', v_lock_msg,
    'session', v_session,
    'roster', v_roster
  );
END;
$$;

-- ==============================================================================
-- RPC 8: 1-TAP FACULTY ATTENDANCE OVERRIDE (ENFORCES TIME-LOCK + AUDIT TRAIL)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.faculty_override_attendance(
  p_teacher_id TEXT,
  p_pin TEXT,
  p_student_id TEXT,
  p_batch TEXT,
  p_course_code TEXT,
  p_date TEXT,
  p_status TEXT,
  p_reason TEXT,
  p_room_name TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  cfg public.portal_config%ROWTYPE;
  v_today DATE := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_target_date DATE;
  v_date_iso TEXT;
  v_lock_hours INTEGER := 48;
  v_hours_elapsed NUMERIC := 0;
  v_status TEXT := UPPER(TRIM(COALESCE(p_status, '')));
  v_reason TEXT := TRIM(COALESCE(p_reason, ''));
  v_course TEXT := UPPER(TRIM(COALESCE(p_course_code, '')));
  v_batch TEXT := TRIM(COALESCE(p_batch, ''));
  v_sid TEXT := TRIM(COALESCE(p_student_id, ''));
  v_actor TEXT;
  v_now_time TEXT := to_char(now() AT TIME ZONE 'Asia/Dhaka', 'HH24:MI:SS');
  v_month_year TEXT;
  v_sem_id INTEGER := NULL;
BEGIN
  tr := public._auth_faculty_teacher(p_teacher_id, p_pin);
  IF tr.teacher_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Faculty authentication failed.');
  END IF;

  IF v_status NOT IN ('P', 'L', 'LV', 'A') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Invalid status. Must be P, L, LV, or A.');
  END IF;

  IF LENGTH(v_reason) < 3 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Please enter a brief override reason (at least 3 characters).');
  END IF;

  IF NOT public._is_teacher_authorized_for_course(tr.teacher_id, v_batch, v_course, p_date) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Not authorized to override attendance for this course.');
  END IF;

  v_target_date := TRIM(p_date)::date;
  v_date_iso := to_char(v_target_date, 'YYYY-MM-DD');

  SELECT * INTO cfg FROM public.portal_config WHERE id = 1 LIMIT 1;
  IF FOUND THEN
    v_lock_hours := COALESCE(cfg.override_lock_hours, 48);
  END IF;

  IF v_target_date > v_today THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Cannot override attendance for a future date.');
  END IF;

  IF v_lock_hours > 0 THEN
    v_hours_elapsed := EXTRACT(EPOCH FROM ((now() AT TIME ZONE 'Asia/Dhaka') - (v_target_date::timestamp + interval '1 day'))) / 3600.0;
    IF v_hours_elapsed > v_lock_hours THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'error', format('Locked: %s-hour override window expired for %s. Contact department admin.', v_lock_hours, v_date_iso)
      );
    END IF;
  END IF;

  SELECT id INTO v_sem_id
  FROM public.portal_semesters
  WHERE v_date_iso >= start_date AND v_date_iso <= end_date
  ORDER BY is_active DESC, id DESC
  LIMIT 1;

  IF v_sem_id IS NULL THEN
    SELECT id INTO v_sem_id FROM public.portal_semesters WHERE is_active = TRUE LIMIT 1;
  END IF;

  v_month_year := to_char(v_target_date, 'FMMonth_YYYY');
  v_actor := tr.teacher_id || CASE
    WHEN TRIM(COALESCE(tr.short_code, '')) <> '' THEN ' (' || TRIM(tr.short_code) || ')'
    ELSE ' (' || tr.name || ')'
  END;

  INSERT INTO public.portal_attendance (
    student_id, batch, course_code, room_name, date, month_year, status,
    marked_time, semester_id, method, remarks, modified_by, updated_at
  )
  VALUES (
    v_sid, v_batch, v_course,
    COALESCE(NULLIF(TRIM(p_room_name), ''), 'Faculty Portal'),
    v_date_iso, v_month_year, v_status,
    v_now_time, v_sem_id, 'OVERRIDE', v_reason, v_actor, now()
  )
  ON CONFLICT (student_id, date, course_code) DO UPDATE SET
    status = EXCLUDED.status,
    marked_time = EXCLUDED.marked_time,
    room_name = COALESCE(NULLIF(TRIM(EXCLUDED.room_name), ''), public.portal_attendance.room_name),
    semester_id = COALESCE(EXCLUDED.semester_id, public.portal_attendance.semester_id),
    method = 'OVERRIDE',
    remarks = EXCLUDED.remarks,
    modified_by = EXCLUDED.modified_by,
    updated_at = now();

  RETURN jsonb_build_object(
    'ok', TRUE,
    'student_id', v_sid,
    'status', v_status,
    'method', 'OVERRIDE',
    'remarks', v_reason,
    'modified_by', v_actor,
    'marked_time', v_now_time
  );
END;
$$;

-- ==============================================================================
-- RPC 9: FACULTY LECTURE TOPIC & CLASS SESSION LOGGER
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.faculty_save_class_session(
  p_teacher_id TEXT,
  p_pin TEXT,
  p_batch TEXT,
  p_section TEXT,
  p_course_code TEXT,
  p_date TEXT,
  p_start_time TEXT DEFAULT '08:00',
  p_room_name TEXT DEFAULT '',
  p_topic_covered TEXT DEFAULT '',
  p_remarks TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  v_batch TEXT := TRIM(COALESCE(p_batch, ''));
  v_sec TEXT := COALESCE(NULLIF(UPPER(TRIM(COALESCE(p_section, 'A'))), ''), 'A');
  v_course TEXT := UPPER(TRIM(COALESCE(p_course_code, '')));
  v_date_iso TEXT := to_char(TRIM(p_date)::date, 'YYYY-MM-DD');
  v_start TEXT := COALESCE(NULLIF(TRIM(COALESCE(p_start_time, '08:00')), ''), '08:00');
  v_topic TEXT := TRIM(COALESCE(p_topic_covered, ''));
  v_rem TEXT := TRIM(COALESCE(p_remarks, ''));
  v_sem_id INTEGER := NULL;
  v_now_time TEXT := to_char(now() AT TIME ZONE 'Asia/Dhaka', 'HH24:MI:SS');
BEGIN
  tr := public._auth_faculty_teacher(p_teacher_id, p_pin);
  IF tr.teacher_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Faculty authentication failed.');
  END IF;

  IF NOT public._is_teacher_authorized_for_course(tr.teacher_id, v_batch, v_course, v_date_iso) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Not authorized to log lecture topics for this course.');
  END IF;

  IF LENGTH(v_topic) < 2 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Please enter the Lecture Topic Covered.');
  END IF;

  SELECT id INTO v_sem_id
  FROM public.portal_semesters
  WHERE v_date_iso >= start_date AND v_date_iso <= end_date
  ORDER BY is_active DESC, id DESC
  LIMIT 1;

  INSERT INTO public.portal_class_sessions (
    semester_id, batch, section, course_code, date, start_time, room_name,
    teacher_id, expected_teacher_id, topic_covered, verified_time, remarks, updated_at
  )
  VALUES (
    v_sem_id, v_batch, v_sec, v_course, v_date_iso, v_start, TRIM(COALESCE(p_room_name, '')),
    tr.teacher_id, tr.teacher_id, v_topic, v_now_time, v_rem, now()
  )
  ON CONFLICT (batch, section, course_code, date, start_time) DO UPDATE SET
    teacher_id = EXCLUDED.teacher_id,
    topic_covered = EXCLUDED.topic_covered,
    remarks = CASE WHEN TRIM(EXCLUDED.remarks) <> '' THEN EXCLUDED.remarks ELSE public.portal_class_sessions.remarks END,
    updated_at = now();

  RETURN jsonb_build_object(
    'ok', TRUE,
    'date', v_date_iso,
    'course_code', v_course,
    'topic_covered', v_topic,
    'remarks', v_rem
  );
END;
$$;

-- ==============================================================================
-- RPC 10: FACULTY FULL COURSE ATTENDANCE & ELIGIBILITY SHEET (FOR VIEW + EXPORT)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.faculty_get_course_sheet(
  p_teacher_id TEXT,
  p_pin TEXT,
  p_batch TEXT,
  p_course_code TEXT,
  p_semester_id INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  cfg public.portal_config%ROWTYPE;
  crs public.portal_courses%ROWTYPE;
  v_batch TEXT := TRIM(COALESCE(p_batch, ''));
  v_course TEXT := UPPER(TRIM(COALESCE(p_course_code, '')));
  v_sem_id INTEGER := NULL;
  v_sem_start TEXT := NULL;
  v_sem_end TEXT := NULL;
  v_late_pen INTEGER := 2;
  v_col_t INTEGER := 75;
  v_non_t INTEGER := 60;
  v_total_classes INTEGER := 0;
  v_rows JSONB := '[]'::jsonb;
  v_col_cnt INTEGER := 0;
  v_non_cnt INTEGER := 0;
  v_dis_cnt INTEGER := 0;
  v_avg_pct NUMERIC := 0;
BEGIN
  tr := public._auth_faculty_teacher(p_teacher_id, p_pin);
  IF tr.teacher_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Faculty authentication failed.');
  END IF;

  IF NOT public._is_teacher_authorized_for_course(tr.teacher_id, v_batch, v_course, NULL) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Not authorized to view this course sheet.');
  END IF;

  SELECT * INTO cfg FROM public.portal_config WHERE id = 1 LIMIT 1;
  IF FOUND THEN
    v_late_pen := COALESCE(cfg.late_penalty_count, 2);
    v_col_t := COALESCE(cfg.collegiate_threshold, 75);
    v_non_t := COALESCE(cfg.non_collegiate_threshold, 60);
  END IF;

  IF p_semester_id IS NOT NULL THEN
    SELECT id, start_date, end_date
    INTO v_sem_id, v_sem_start, v_sem_end
    FROM public.portal_semesters
    WHERE id = p_semester_id
    LIMIT 1;
  END IF;

  SELECT * INTO crs
  FROM public.portal_courses
  WHERE UPPER(TRIM(course_code)) = v_course
  LIMIT 1;

  SELECT COUNT(DISTINCT a.date) INTO v_total_classes
  FROM public.portal_attendance a
  WHERE a.batch = v_batch
    AND UPPER(TRIM(a.course_code)) = v_course
    AND (
      p_semester_id IS NULL
      OR a.semester_id = p_semester_id
      OR (v_sem_id IS NOT NULL AND a.date >= v_sem_start AND a.date <= v_sem_end)
    );

  WITH per_st AS (
    SELECT a.student_id,
           COUNT(*) FILTER (WHERE a.status = 'P') AS p_cnt,
           COUNT(*) FILTER (WHERE a.status = 'L') AS l_cnt,
           COUNT(*) FILTER (WHERE a.status = 'LV') AS lv_cnt
    FROM public.portal_attendance a
    WHERE a.batch = v_batch
      AND UPPER(TRIM(a.course_code)) = v_course
      AND (
        p_semester_id IS NULL
        OR a.semester_id = p_semester_id
        OR (v_sem_id IS NOT NULL AND a.date >= v_sem_start AND a.date <= v_sem_end)
      )
    GROUP BY a.student_id
  ),
  calc AS (
    SELECT s.student_id,
           s.name,
           COALESCE(NULLIF(TRIM(s.section), ''), 'A') AS section,
           COALESCE(NULLIF(TRIM(s.student_type), ''), 'R') AS student_type,
           COALESCE(ps.p_cnt, 0) AS present_cnt,
           COALESCE(ps.l_cnt, 0) AS late_cnt,
           COALESCE(ps.lv_cnt, 0) AS leave_cnt,
           CASE WHEN v_late_pen > 0 THEN FLOOR(COALESCE(ps.l_cnt, 0)::numeric / v_late_pen)::int ELSE 0 END AS pen_abs
    FROM public.portal_students s
    LEFT JOIN per_st ps ON s.student_id = ps.student_id
    WHERE s.batch = v_batch
  ),
  final_r AS (
    SELECT *,
           GREATEST(0, LEAST(v_total_classes, present_cnt + late_cnt + leave_cnt - pen_abs)) AS eff_present,
           CASE WHEN v_total_classes > 0
             THEN ROUND((GREATEST(0, LEAST(v_total_classes, present_cnt + late_cnt + leave_cnt - pen_abs))::numeric / v_total_classes::numeric) * 100.0, 1)
             ELSE 0
           END AS pct
    FROM calc
  )
  SELECT
    COALESCE(jsonb_agg(
      jsonb_build_object(
        'student_id', student_id,
        'name', name,
        'section', section,
        'student_type', student_type,
        'total_classes', v_total_classes,
        'present', present_cnt,
        'late', late_cnt,
        'leave', leave_cnt,
        'late_penalty_absents', pen_abs,
        'effective_present', eff_present,
        'absent', GREATEST(0, v_total_classes - eff_present),
        'percentage', pct,
        'eligibility', CASE
          WHEN v_total_classes = 0 THEN 'No Data'
          WHEN pct >= v_col_t THEN 'Collegiate'
          WHEN pct >= v_non_t THEN 'Non-Collegiate'
          ELSE 'Dis-Collegiate'
        END
      ) ORDER BY
        CASE WHEN UPPER(student_type) = 'O' THEN 1 ELSE 0 END ASC,
        CASE WHEN RIGHT(student_id, 3) ~ '^\d+$' THEN RIGHT(student_id, 3)::int ELSE 9999 END ASC,
        student_id ASC
    ), '[]'::jsonb),
    COUNT(*) FILTER (WHERE v_total_classes > 0 AND pct >= v_col_t),
    COUNT(*) FILTER (WHERE v_total_classes > 0 AND pct >= v_non_t AND pct < v_col_t),
    COUNT(*) FILTER (WHERE v_total_classes > 0 AND pct < v_non_t),
    COALESCE(ROUND(AVG(pct), 1), 0)
  INTO v_rows, v_col_cnt, v_non_cnt, v_dis_cnt, v_avg_pct
  FROM final_r;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'batch', v_batch,
    'course_code', v_course,
    'course_title', COALESCE(crs.course_title, ''),
    'course_type', COALESCE(crs.course_type, 'Theory'),
    'credit', COALESCE(crs.credit, 3.0),
    'summary', jsonb_build_object(
      'total_classes', v_total_classes,
      'total_students', jsonb_array_length(v_rows),
      'collegiate', v_col_cnt,
      'non_collegiate', v_non_cnt,
      'dis_collegiate', v_dis_cnt,
      'average_pct', v_avg_pct
    ),
    'students', v_rows
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.faculty_get_course_roster(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.faculty_override_attendance(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.faculty_save_class_session(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.faculty_get_course_sheet(TEXT, TEXT, TEXT, TEXT, INTEGER) TO anon, authenticated;


-- ==============================================================================
-- RPC 11: STUDENT SUBMIT LEAVE / ATTENDANCE DISPUTE REQUEST (Part 3)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.student_submit_leave_dispute(
  p_student_id TEXT,
  p_pin TEXT,
  p_request_type TEXT,
  p_course_code TEXT,
  p_target_date TEXT,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  st public.portal_students%ROWTYPE;
  v_sid TEXT := TRIM(COALESCE(p_student_id, ''));
  v_pin TEXT := TRIM(COALESCE(p_pin, ''));
  v_type TEXT := UPPER(TRIM(COALESCE(p_request_type, 'LEAVE')));
  v_course TEXT := UPPER(TRIM(COALESCE(p_course_code, 'ALL')));
  v_date_iso TEXT;
  v_reason TEXT := TRIM(COALESCE(p_reason, ''));
  v_new_id BIGINT;
BEGIN
  SELECT * INTO st FROM public.portal_students WHERE student_id = v_sid LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Student account not found.');
  END IF;

  IF LENGTH(TRIM(COALESCE(st.portal_password, ''))) > 0 THEN
    IF TRIM(st.portal_password) <> v_pin THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Authentication failed. Please sign in again.');
    END IF;
  ELSE
    IF TRIM(COALESCE(st.portal_pin, '')) <> v_pin THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Authentication failed.');
    END IF;
  END IF;

  IF v_type NOT IN ('LEAVE', 'DISPUTE') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Request type must be LEAVE or DISPUTE.');
  END IF;

  IF LENGTH(v_reason) < 5 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Please describe your reason (at least 5 characters).');
  END IF;

  v_date_iso := to_char(TRIM(p_target_date)::date, 'YYYY-MM-DD');

  IF EXISTS(
    SELECT 1 FROM public.portal_leave_disputes
    WHERE student_id = st.student_id
      AND target_date = v_date_iso
      AND COALESCE(course_code, '') = v_course
      AND status = 'PENDING'
  ) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'You already have a pending request for this date and course.');
  END IF;

  INSERT INTO public.portal_leave_disputes (
    student_id, batch, request_type, course_code, target_date, reason, status
  )
  VALUES (
    st.student_id, st.batch, v_type, v_course, v_date_iso, v_reason, 'PENDING'
  )
  RETURNING id INTO v_new_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'id', v_new_id,
    'request_type', v_type,
    'course_code', v_course,
    'target_date', v_date_iso,
    'status', 'PENDING'
  );
END;
$$;

-- ==============================================================================
-- RPC 12: STUDENT CANCEL PENDING LEAVE / DISPUTE REQUEST (Part 3)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.student_cancel_leave_dispute(
  p_student_id TEXT,
  p_pin TEXT,
  p_request_id BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  st public.portal_students%ROWTYPE;
  v_sid TEXT := TRIM(COALESCE(p_student_id, ''));
  v_pin TEXT := TRIM(COALESCE(p_pin, ''));
BEGIN
  SELECT * INTO st FROM public.portal_students WHERE student_id = v_sid LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Student account not found.');
  END IF;

  IF LENGTH(TRIM(COALESCE(st.portal_password, ''))) > 0 THEN
    IF TRIM(st.portal_password) <> v_pin THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Authentication failed.');
    END IF;
  ELSE
    IF TRIM(COALESCE(st.portal_pin, '')) <> v_pin THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'Authentication failed.');
    END IF;
  END IF;

  UPDATE public.portal_leave_disputes
  SET status = 'CANCELLED', updated_at = now()
  WHERE id = p_request_id
    AND student_id = st.student_id
    AND status = 'PENDING';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Only pending requests can be cancelled.');
  END IF;

  RETURN jsonb_build_object('ok', TRUE, 'id', p_request_id, 'status', 'CANCELLED');
END;
$$;

GRANT EXECUTE ON FUNCTION public.student_submit_leave_dispute(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.student_cancel_leave_dispute(TEXT, TEXT, BIGINT) TO anon, authenticated;


-- ==============================================================================
-- RPC 13: FACULTY APPROVE / REJECT STUDENT LEAVE OR ATTENDANCE DISPUTE
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.faculty_review_leave_dispute(
  p_teacher_id TEXT,
  p_pin TEXT,
  p_request_id BIGINT,
  p_decision TEXT,
  p_review_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  ld public.portal_leave_disputes%ROWTYPE;
  v_decision TEXT := UPPER(TRIM(COALESCE(p_decision, '')));
  v_note TEXT := TRIM(COALESCE(p_review_note, ''));
  v_cc TEXT;
  v_is_advisor BOOLEAN := FALSE;
  v_authorized BOOLEAN := FALSE;
  v_actor TEXT;
  v_mark_status TEXT;
  v_target_date DATE;
  v_weekday TEXT;
  v_month_year TEXT;
  v_now_time TEXT := to_char(now() AT TIME ZONE 'Asia/Dhaka', 'HH24:MI:SS');
  v_sem_id INTEGER := NULL;
  v_remarks TEXT;
  v_courses TEXT[] := ARRAY[]::TEXT[];
  v_c TEXT;
BEGIN
  tr := public._auth_faculty_teacher(p_teacher_id, p_pin);
  IF tr.teacher_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Faculty authentication failed. Please sign in again.');
  END IF;

  IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Decision must be APPROVED or REJECTED.');
  END IF;

  SELECT * INTO ld FROM public.portal_leave_disputes WHERE id = p_request_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Leave / Dispute request not found.');
  END IF;

  IF UPPER(COALESCE(ld.status, '')) <> 'PENDING' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', format('This request was already %s.', ld.status));
  END IF;

  v_cc := UPPER(COALESCE(NULLIF(TRIM(ld.course_code), ''), 'ALL'));

  SELECT EXISTS(
    SELECT 1 FROM public.portal_batches b
    WHERE b.batch = ld.batch AND b.advisor_teacher_id = tr.teacher_id
  ) INTO v_is_advisor;

  IF v_cc <> 'ALL' THEN
    v_authorized := public._is_teacher_authorized_for_course(tr.teacher_id, ld.batch, v_cc, ld.target_date);
  ELSE
    IF v_is_advisor THEN
      v_authorized := TRUE;
    ELSE
      SELECT EXISTS(
        SELECT 1 FROM public.portal_routine r
        WHERE r.batch = ld.batch AND (r.teacher_id = tr.teacher_id OR r.co_teacher_id = tr.teacher_id)
      ) INTO v_authorized;
    END IF;
  END IF;

  IF NOT v_authorized THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'You are not authorized to review requests for this course or batch.');
  END IF;

  v_actor := tr.teacher_id || CASE
    WHEN TRIM(COALESCE(tr.short_code, '')) <> '' THEN ' (' || TRIM(tr.short_code) || ')'
    ELSE ' (' || tr.name || ')'
  END;

  UPDATE public.portal_leave_disputes
  SET status = v_decision,
      reviewed_by = v_actor,
      review_note = v_note,
      updated_at = now()
  WHERE id = ld.id;

  IF v_decision = 'APPROVED' THEN
    v_mark_status := CASE WHEN UPPER(ld.request_type) = 'LEAVE' THEN 'LV' ELSE 'P' END;
    v_target_date := ld.target_date::date;
    v_weekday := TRIM(to_char(v_target_date, 'FMDay'));
    v_month_year := to_char(v_target_date, 'FMMonth_YYYY');

    SELECT id INTO v_sem_id
    FROM public.portal_semesters
    WHERE ld.target_date >= start_date AND ld.target_date <= end_date
    ORDER BY is_active DESC, id DESC
    LIMIT 1;
    IF v_sem_id IS NULL THEN
      SELECT id INTO v_sem_id FROM public.portal_semesters WHERE is_active = TRUE LIMIT 1;
    END IF;

    IF v_cc <> 'ALL' THEN
      v_courses := ARRAY[v_cc];
    ELSIF v_is_advisor THEN
      SELECT COALESCE(array_agg(DISTINCT UPPER(TRIM(r.course_code))), ARRAY[]::TEXT[])
      INTO v_courses
      FROM public.portal_routine r
      WHERE r.batch = ld.batch AND LOWER(TRIM(r.day)) = LOWER(v_weekday);
      IF array_length(v_courses, 1) IS NULL THEN
        SELECT COALESCE(array_agg(DISTINCT UPPER(TRIM(r.course_code))), ARRAY[]::TEXT[])
        INTO v_courses
        FROM public.portal_routine r
        WHERE r.batch = ld.batch;
      END IF;
    ELSE
      SELECT COALESCE(array_agg(DISTINCT UPPER(TRIM(r.course_code))), ARRAY[]::TEXT[])
      INTO v_courses
      FROM public.portal_routine r
      WHERE r.batch = ld.batch
        AND LOWER(TRIM(r.day)) = LOWER(v_weekday)
        AND (r.teacher_id = tr.teacher_id OR r.co_teacher_id = tr.teacher_id);
      IF array_length(v_courses, 1) IS NULL THEN
        SELECT COALESCE(array_agg(DISTINCT UPPER(TRIM(r.course_code))), ARRAY[]::TEXT[])
        INTO v_courses
        FROM public.portal_routine r
        WHERE r.batch = ld.batch
          AND (r.teacher_id = tr.teacher_id OR r.co_teacher_id = tr.teacher_id);
      END IF;
    END IF;

    v_remarks := CASE
      WHEN UPPER(ld.request_type) = 'LEAVE' THEN 'Approved Leave: ' || ld.reason
      ELSE 'Dispute Approved: ' || ld.reason
    END;
    IF v_note <> '' THEN
      v_remarks := v_remarks || ' (' || v_note || ')';
    END IF;

    IF array_length(v_courses, 1) IS NOT NULL THEN
      FOREACH v_c IN ARRAY v_courses LOOP
        INSERT INTO public.portal_attendance (
          student_id, batch, course_code, room_name, date, month_year, status,
          marked_time, semester_id, method, remarks, modified_by, updated_at
        )
        VALUES (
          ld.student_id, ld.batch, v_c, 'Faculty Portal', ld.target_date, v_month_year, v_mark_status,
          v_now_time, v_sem_id, 'OVERRIDE', v_remarks, v_actor, now()
        )
        ON CONFLICT (student_id, date, course_code) DO UPDATE SET
          status = EXCLUDED.status,
          marked_time = EXCLUDED.marked_time,
          semester_id = COALESCE(EXCLUDED.semester_id, public.portal_attendance.semester_id),
          method = 'OVERRIDE',
          remarks = EXCLUDED.remarks,
          modified_by = EXCLUDED.modified_by,
          updated_at = now();
      END LOOP;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'id', ld.id,
    'status', v_decision,
    'reviewed_by', v_actor,
    'marked_courses', to_jsonb(v_courses)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.faculty_review_leave_dispute(TEXT, TEXT, BIGINT, TEXT, TEXT) TO anon, authenticated;


-- ==============================================================================
-- RPC 14: FACULTY ASSIGN TEMPORARY SUBSTITUTE FOR OWN CLASS (2-Way Sync)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.faculty_create_substitute(
  p_teacher_id TEXT,
  p_pin TEXT,
  p_routine_id INTEGER,
  p_sub_date TEXT,
  p_substitute_teacher_id TEXT,
  p_reason TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  rslot public.portal_routine%ROWTYPE;
  sub_tr public.portal_teachers%ROWTYPE;
  v_today DATE := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_target_date DATE;
  v_date_iso TEXT;
  v_sub_tid TEXT := TRIM(COALESCE(p_substitute_teacher_id, ''));
  v_reason TEXT := TRIM(COALESCE(p_reason, ''));
  v_actor TEXT;
  v_new_id INTEGER;
BEGIN
  tr := public._auth_faculty_teacher(p_teacher_id, p_pin);
  IF tr.teacher_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Faculty authentication failed. Please sign in again.');
  END IF;

  SELECT * INTO rslot FROM public.portal_routine WHERE id = p_routine_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Selected class routine slot not found.');
  END IF;

  IF rslot.teacher_id <> tr.teacher_id AND COALESCE(rslot.co_teacher_id, '') <> tr.teacher_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'You can only assign a substitute for your own scheduled classes.');
  END IF;

  v_target_date := TRIM(COALESCE(p_sub_date, ''))::date;
  IF v_target_date < v_today THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Cannot assign a substitute for a past date.');
  END IF;
  v_date_iso := to_char(v_target_date, 'YYYY-MM-DD');

  SELECT * INTO sub_tr FROM public.portal_teachers WHERE teacher_id = v_sub_tid LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Selected substitute teacher not found.');
  END IF;
  IF UPPER(COALESCE(sub_tr.status, 'ACTIVE')) <> 'ACTIVE' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Selected substitute teacher is not active.');
  END IF;
  IF sub_tr.teacher_id = tr.teacher_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Substitute teacher cannot be yourself.');
  END IF;

  v_actor := tr.teacher_id || CASE
    WHEN TRIM(COALESCE(tr.short_code, '')) <> '' THEN ' (' || TRIM(tr.short_code) || ')'
    ELSE ' (' || tr.name || ')'
  END;

  INSERT INTO public.portal_substitutes (
    routine_id, sub_date, substitute_teacher_id, original_teacher_id, reason, created_by, updated_at
  )
  VALUES (
    rslot.id, v_date_iso, sub_tr.teacher_id,
    COALESCE(NULLIF(TRIM(rslot.teacher_id), ''), tr.teacher_id),
    v_reason, v_actor, now()
  )
  ON CONFLICT (routine_id, sub_date) DO UPDATE SET
    substitute_teacher_id = EXCLUDED.substitute_teacher_id,
    original_teacher_id = EXCLUDED.original_teacher_id,
    reason = EXCLUDED.reason,
    created_by = EXCLUDED.created_by,
    updated_at = now()
  RETURNING id INTO v_new_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'id', v_new_id,
    'routine_id', rslot.id,
    'sub_date', v_date_iso,
    'substitute_teacher_id', sub_tr.teacher_id,
    'substitute_teacher_name', sub_tr.name
  );
END;
$$;

-- ==============================================================================
-- RPC 15: FACULTY CANCEL / DELETE OWN TEMPORARY SUBSTITUTE
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.faculty_delete_substitute(
  p_teacher_id TEXT,
  p_pin TEXT,
  p_sub_id INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tr public.portal_teachers%ROWTYPE;
  srow public.portal_substitutes%ROWTYPE;
  rslot public.portal_routine%ROWTYPE;
BEGIN
  tr := public._auth_faculty_teacher(p_teacher_id, p_pin);
  IF tr.teacher_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Faculty authentication failed.');
  END IF;

  SELECT * INTO srow FROM public.portal_substitutes WHERE id = p_sub_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Substitute assignment not found.');
  END IF;

  SELECT * INTO rslot FROM public.portal_routine WHERE id = srow.routine_id LIMIT 1;
  IF srow.original_teacher_id <> tr.teacher_id
     AND COALESCE(rslot.teacher_id, '') <> tr.teacher_id
     AND COALESCE(rslot.co_teacher_id, '') <> tr.teacher_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'You can only cancel substitute assignments for your own classes.');
  END IF;

  DELETE FROM public.portal_substitutes WHERE id = srow.id;
  RETURN jsonb_build_object('ok', TRUE, 'deleted_id', srow.id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.faculty_create_substitute(TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.faculty_delete_substitute(TEXT, TEXT, INTEGER) TO anon, authenticated;
