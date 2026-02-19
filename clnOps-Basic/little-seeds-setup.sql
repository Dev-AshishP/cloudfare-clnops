-- ============================================================
-- LITTLE SEEDS CLINIC — COMPLETE SUPABASE SETUP SCRIPT
-- Run this in Supabase → SQL Editor → New Query
-- Run it in ORDER: Step 1 first, then Step 2, then Step 3
-- ============================================================


-- ============================================================
-- STEP 1: CREATE ALL TABLES
-- ============================================================

-- 1A. CLINICS
CREATE TABLE IF NOT EXISTS clinics (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL,
  clinic_name         TEXT,
  address             TEXT,
  phone               TEXT,
  email               TEXT,
  currency_symbol     TEXT DEFAULT '₹',
  session_duration    INTEGER DEFAULT 60,
  daily_target        NUMERIC DEFAULT 10000,
  shift_start         TIME DEFAULT '08:00:00',
  shift_end           TIME DEFAULT '18:00:00',
  weekly_off          TEXT DEFAULT 'Sunday',
  app_status          TEXT DEFAULT 'Active',
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- 1B. STAFF
CREATE TABLE IF NOT EXISTS staff (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id             UUID REFERENCES clinics(id),
  auth_user_id          UUID,  -- linked to Supabase Auth user
  staff_id              TEXT,
  first_name            TEXT NOT NULL,
  last_name             TEXT DEFAULT '',
  role                  TEXT NOT NULL CHECK (role IN ('Director', 'Reception', 'Therapist')),
  mobile                TEXT,
  email                 TEXT,
  specialization        TEXT,
  status                TEXT DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  join_date             DATE,
  dob                   DATE,
  alternate_number      TEXT,
  is_whatsapp_on_primary    BOOLEAN DEFAULT TRUE,
  is_whatsapp_on_alternate  BOOLEAN DEFAULT FALSE,
  standard_in_time      TIME,
  standard_out_time     TIME,
  created_at            TIMESTAMPTZ DEFAULT NOW()
);

-- 1C. PATIENTS
CREATE TABLE IF NOT EXISTS patients (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id             UUID NOT NULL REFERENCES clinics(id),
  uhid                  TEXT NOT NULL UNIQUE,
  patient_id            TEXT,
  first_name            TEXT NOT NULL,
  last_name             TEXT DEFAULT '',
  mobile                TEXT NOT NULL,
  parent_name           TEXT,
  alternate_number      TEXT,
  date_of_birth         DATE,
  age                   INTEGER,
  gender                TEXT CHECK (gender IN ('Male', 'Female', 'Other')),
  address               TEXT,
  city                  TEXT,
  billing_type          TEXT DEFAULT 'Prepaid' CHECK (billing_type IN ('Prepaid', 'Postpaid', 'Package')),
  assigned_rate_code    TEXT,
  custom_override       NUMERIC,
  wallet_balance        NUMERIC DEFAULT 0,
  current_dues          NUMERIC DEFAULT 0,
  status                TEXT DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Discharged')),
  active_since          DATE DEFAULT CURRENT_DATE,
  last_visit            DATE,
  medical_summary       TEXT,
  current_goals         TEXT,
  current_therapy_goals TEXT,
  next_report_due       DATE,
  is_whatsapp_on_primary    BOOLEAN DEFAULT TRUE,
  is_whatsapp_on_alternate  BOOLEAN DEFAULT FALSE,
  emergency_contact     TEXT,
  last_updated_by       TEXT,
  created_at            TIMESTAMPTZ DEFAULT NOW()
);

-- 1D. MASTER RATES
CREATE TABLE IF NOT EXISTS master_rates (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID REFERENCES clinics(id),
  rate_code     TEXT NOT NULL,
  therapy_name  TEXT NOT NULL,
  duration      INTEGER DEFAULT 60,
  std_price     NUMERIC NOT NULL,
  pkg_price     NUMERIC,
  status        TEXT DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- 1E. SESSIONS
CREATE TABLE IF NOT EXISTS sessions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id            UUID NOT NULL REFERENCES clinics(id),
  patient_id           UUID NOT NULL REFERENCES patients(id),
  therapist_id         UUID REFERENCES staff(id),
  sessions_id          TEXT,
  excel_session_id     TEXT,
  session_date         DATE NOT NULL,
  start_time           TIME,
  duration             INTEGER DEFAULT 60,
  amount               NUMERIC DEFAULT 0,
  paid_amount          NUMERIC DEFAULT 0,
  status               TEXT DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Completed', 'Cancelled')),
  attendance_status    TEXT CHECK (attendance_status IN ('Present', 'Absent')),
  payment_status       TEXT DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Paid', 'Waived')),
  therapy_name         TEXT,
  rate_code            TEXT,
  service_type         TEXT,
  is_recurring         BOOLEAN DEFAULT FALSE,
  recurring_series_id  VARCHAR,
  notes                TEXT,
  absent_reason        TEXT,
  cancellation_reason  TEXT,
  created_at           TIMESTAMPTZ DEFAULT NOW()
);

-- 1F. PAYMENTS
CREATE TABLE IF NOT EXISTS payments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         UUID NOT NULL REFERENCES clinics(id),
  patient_id        UUID NOT NULL REFERENCES patients(id),
  date              DATE NOT NULL DEFAULT CURRENT_DATE,
  type              TEXT DEFAULT 'Credit' CHECK (type IN ('Credit', 'Debit', 'Adjustment')),
  method            TEXT CHECK (method IN ('Cash', 'UPI', 'Card', 'Cheque', 'Online')),
  mode              TEXT,
  amount            NUMERIC NOT NULL,
  purpose           TEXT,
  wallet_before     NUMERIC DEFAULT 0,
  wallet_after      NUMERIC DEFAULT 0,
  txn_id            TEXT,
  excel_txn_id      TEXT,
  linked_session_id     UUID REFERENCES sessions(id),
  linked_session_ids    JSONB,
  recorded_by           UUID REFERENCES staff(id),
  created_at            TIMESTAMPTZ DEFAULT NOW()
);

-- 1G. CLINICAL NOTES
CREATE TABLE IF NOT EXISTS clinical_notes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id),
  patient_id    UUID NOT NULL REFERENCES patients(id),
  therapist_id  UUID NOT NULL REFERENCES staff(id),
  session_id    UUID REFERENCES sessions(id),
  note_id       TEXT,
  date          DATE NOT NULL DEFAULT CURRENT_DATE,
  note_type     TEXT DEFAULT 'Progress',
  subjective    TEXT,
  objective     TEXT,
  assessment    TEXT,
  plan          TEXT,
  tags          TEXT,
  media_url     TEXT,
  is_milestone  BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- 1H. ACTIVITY LOGS
CREATE TABLE IF NOT EXISTS activity_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id   UUID,
  timestamp   TIMESTAMPTZ DEFAULT NOW(),
  actor_id    TEXT,
  action_type TEXT,
  target_id   TEXT,
  details     TEXT
);

-- 1I. LEAVE REQUESTS
CREATE TABLE IF NOT EXISTS leave_requests (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         UUID NOT NULL REFERENCES clinics(id),
  staff_id          UUID NOT NULL REFERENCES staff(id),
  leave_type        VARCHAR NOT NULL,
  date_from         DATE NOT NULL,
  date_to           DATE NOT NULL,
  total_days        INTEGER NOT NULL DEFAULT 1,
  duration_type     VARCHAR DEFAULT 'Full Day',
  reason            TEXT NOT NULL,
  status            VARCHAR DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  requested_by      UUID NOT NULL REFERENCES staff(id),
  requested_at      TIMESTAMPTZ DEFAULT NOW(),
  approved_by       UUID REFERENCES staff(id),
  approved_at       TIMESTAMPTZ,
  approval_remarks  TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- STEP 2: INSERT DUMMY DATA
-- (Run AFTER creating tables)
-- ============================================================

-- ── 2A. INSERT CLINIC ────────────────────────────────────────

INSERT INTO clinics (id, name, clinic_name, address, phone, email, currency_symbol, session_duration, daily_target, shift_start, shift_end, weekly_off, app_status)
VALUES (
  'a1b2c3d4-0000-0000-0000-000000000001',
  'Little Seeds',
  'Little Seeds Therapy Centre',
  '12, Green Park, Raipur, Chhattisgarh - 492001',
  '0771-4000000',
  'hello@littleseeds.in',
  '₹',
  60,
  15000,
  '09:00:00',
  '18:00:00',
  'Sunday',
  'Active'
);


-- ── 2B. INSERT STAFF ─────────────────────────────────────────
-- NOTE: After inserting, you MUST link auth_user_id manually
-- after creating Supabase Auth accounts (see Step 3 below)

INSERT INTO staff (id, clinic_id, staff_id, first_name, last_name, role, mobile, email, specialization, status, join_date)
VALUES
  -- Director
  ('b1000000-0000-0000-0000-000000000001',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'STAFF-001', 'Ashish', 'Verma', 'Director',
   '9876500001', 'ashish@littleseeds.in',
   'Management', 'Active', '2023-01-01'),

  -- Reception
  ('b2000000-0000-0000-0000-000000000002',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'STAFF-002', 'Sunita', 'Patel', 'Reception',
   '9876500002', 'sunita@littleseeds.in',
   NULL, 'Active', '2023-03-15'),

  -- Therapist 1 - Physio
  ('b3000000-0000-0000-0000-000000000003',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'STAFF-003', 'Priya', 'Singh', 'Therapist',
   '9876500003', 'priya@littleseeds.in',
   'Physiotherapy', 'Active', '2023-02-01'),

  -- Therapist 2 - OT
  ('b4000000-0000-0000-0000-000000000004',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'STAFF-004', 'Rahul', 'Sharma', 'Therapist',
   '9876500004', 'rahul@littleseeds.in',
   'Occupational Therapy', 'Active', '2023-04-10'),

  -- Therapist 3 - Speech
  ('b5000000-0000-0000-0000-000000000005',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'STAFF-005', 'Meera', 'Joshi', 'Therapist',
   '9876500005', 'meera@littleseeds.in',
   'Speech Therapy', 'Active', '2023-05-01');


-- ── 2C. INSERT MASTER RATES ──────────────────────────────────

INSERT INTO master_rates (clinic_id, rate_code, therapy_name, duration, std_price, pkg_price, status)
VALUES
  ('a1b2c3d4-0000-0000-0000-000000000001', 'PT-STD', 'Physiotherapy',        60, 600, 500, 'Active'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'OT-STD', 'Occupational Therapy', 60, 600, 500, 'Active'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'ST-STD', 'Speech Therapy',       45, 500, 420, 'Active'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'BT-STD', 'Behavioral Therapy',   60, 700, 600, 'Active'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'SI-STD', 'Sensory Integration',  60, 650, 550, 'Active');


-- ── 2D. INSERT PATIENTS ──────────────────────────────────────

INSERT INTO patients (id, clinic_id, uhid, first_name, last_name, mobile, parent_name, date_of_birth, gender, billing_type, assigned_rate_code, wallet_balance, current_dues, status, active_since, city)
VALUES
  ('c1000000-0000-0000-0000-000000000001',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'LS-001', 'Aarav', 'Sharma', '9811000001',
   'Rajesh Sharma', '2018-05-12', 'Male',
   'Prepaid', 'PT-STD', 4200, 0, 'Active', '2023-06-01', 'Raipur'),

  ('c2000000-0000-0000-0000-000000000002',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'LS-002', 'Dia', 'Patel', '9811000002',
   'Neha Patel', '2019-08-22', 'Female',
   'Prepaid', 'OT-STD', 1800, 0, 'Active', '2023-07-15', 'Raipur'),

  ('c3000000-0000-0000-0000-000000000003',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'LS-003', 'Rohan', 'Gupta', '9811000003',
   'Anita Gupta', '2017-03-10', 'Male',
   'Prepaid', 'ST-STD', 350, 0, 'Active', '2023-08-01', 'Raipur'),

  ('c4000000-0000-0000-0000-000000000004',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'LS-004', 'Ananya', 'Mehta', '9811000004',
   'Sanjay Mehta', '2020-01-30', 'Female',
   'Postpaid', 'BT-STD', 0, 2100, 'Active', '2023-09-10', 'Raipur'),

  ('c5000000-0000-0000-0000-000000000005',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'LS-005', 'Kabir', 'Khan', '9811000005',
   'Farida Khan', '2016-11-05', 'Male',
   'Prepaid', 'PT-STD', 0, 0, 'Active', '2024-01-05', 'Raipur'),

  ('c6000000-0000-0000-0000-000000000006',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'LS-006', 'Ishaan', 'Jain', '9811000006',
   'Pooja Jain', '2018-07-19', 'Male',
   'Package', 'SI-STD', 6500, 0, 'Active', '2024-02-01', 'Bilaspur'),

  ('c7000000-0000-0000-0000-000000000007',
   'a1b2c3d4-0000-0000-0000-000000000001',
   'LS-007', 'Saanvi', 'Reddy', '9811000007',
   'Pradeep Reddy', '2019-12-25', 'Female',
   'Prepaid', 'ST-STD', 2500, 0, 'Active', '2024-03-01', 'Raipur');


-- ── 2E. INSERT SESSIONS ──────────────────────────────────────
-- Mix of today's sessions + past sessions for reports

-- TODAY'S SESSIONS (adjust date if needed — using CURRENT_DATE)
INSERT INTO sessions (clinic_id, patient_id, therapist_id, session_date, start_time, duration, amount, status, attendance_status, therapy_name, rate_code, is_recurring)
VALUES
  -- 9 AM - Aarav - Physio - Priya (Scheduled)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c1000000-0000-0000-0000-000000000001',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE, '09:00:00', 60, 600,
   'Scheduled', NULL, 'Physiotherapy', 'PT-STD', FALSE),

  -- 9 AM - Dia - OT - Rahul (Scheduled)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c2000000-0000-0000-0000-000000000002',
   'b4000000-0000-0000-0000-000000000004',
   CURRENT_DATE, '09:00:00', 60, 600,
   'Scheduled', NULL, 'Occupational Therapy', 'OT-STD', FALSE),

  -- 10 AM - Rohan - Speech - Meera (Scheduled)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c3000000-0000-0000-0000-000000000003',
   'b5000000-0000-0000-0000-000000000005',
   CURRENT_DATE, '10:00:00', 45, 500,
   'Scheduled', NULL, 'Speech Therapy', 'ST-STD', FALSE),

  -- 10 AM - Ananya - BT - Priya (Scheduled)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c4000000-0000-0000-0000-000000000004',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE, '10:00:00', 60, 700,
   'Scheduled', NULL, 'Behavioral Therapy', 'BT-STD', FALSE),

  -- 11 AM - Kabir - Physio - Priya (Scheduled)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c5000000-0000-0000-0000-000000000005',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE, '11:00:00', 60, 600,
   'Scheduled', NULL, 'Physiotherapy', 'PT-STD', FALSE),

  -- 11 AM - Ishaan - SI - Rahul (Scheduled)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000006',
   'b4000000-0000-0000-0000-000000000004',
   CURRENT_DATE, '11:00:00', 60, 650,
   'Scheduled', NULL, 'Sensory Integration', 'SI-STD', FALSE),

  -- 12 PM - Saanvi - Speech - Meera (Scheduled)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c7000000-0000-0000-0000-000000000007',
   'b5000000-0000-0000-0000-000000000005',
   CURRENT_DATE, '12:00:00', 45, 500,
   'Scheduled', NULL, 'Speech Therapy', 'ST-STD', FALSE);


-- PAST SESSIONS THIS MONTH (for reports)
INSERT INTO sessions (clinic_id, patient_id, therapist_id, session_date, start_time, duration, amount, status, attendance_status, therapy_name, rate_code, is_recurring)
VALUES
  -- Aarav - last week - Present
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c1000000-0000-0000-0000-000000000001',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE - 7, '09:00:00', 60, 600,
   'Completed', 'Present', 'Physiotherapy', 'PT-STD', FALSE),

  -- Aarav - 2 weeks ago - Present
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c1000000-0000-0000-0000-000000000001',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE - 14, '09:00:00', 60, 600,
   'Completed', 'Present', 'Physiotherapy', 'PT-STD', FALSE),

  -- Dia - last week - Present
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c2000000-0000-0000-0000-000000000002',
   'b4000000-0000-0000-0000-000000000004',
   CURRENT_DATE - 7, '09:00:00', 60, 600,
   'Completed', 'Present', 'Occupational Therapy', 'OT-STD', FALSE),

  -- Rohan - last week - Absent
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c3000000-0000-0000-0000-000000000003',
   'b5000000-0000-0000-0000-000000000005',
   CURRENT_DATE - 7, '10:00:00', 45, 500,
   'Completed', 'Absent', 'Speech Therapy', 'ST-STD', FALSE),

  -- Ananya - last week - Present
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c4000000-0000-0000-0000-000000000004',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE - 7, '10:00:00', 60, 700,
   'Completed', 'Present', 'Behavioral Therapy', 'BT-STD', FALSE),

  -- Ishaan - last week - Present
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000006',
   'b4000000-0000-0000-0000-000000000004',
   CURRENT_DATE - 7, '11:00:00', 60, 650,
   'Completed', 'Present', 'Sensory Integration', 'SI-STD', FALSE),

  -- Saanvi - last week - Present
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c7000000-0000-0000-0000-000000000007',
   'b5000000-0000-0000-0000-000000000005',
   CURRENT_DATE - 7, '12:00:00', 45, 500,
   'Completed', 'Present', 'Speech Therapy', 'ST-STD', FALSE),

  -- Kabir - 2 weeks ago - Cancelled
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c5000000-0000-0000-0000-000000000005',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE - 14, '11:00:00', 60, 600,
   'Cancelled', NULL, 'Physiotherapy', 'PT-STD', FALSE),

  -- Dia - 2 weeks ago - Present
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c2000000-0000-0000-0000-000000000002',
   'b4000000-0000-0000-0000-000000000004',
   CURRENT_DATE - 14, '09:00:00', 60, 600,
   'Completed', 'Present', 'Occupational Therapy', 'OT-STD', FALSE),

  -- Rohan - 2 weeks ago - Present
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c3000000-0000-0000-0000-000000000003',
   'b5000000-0000-0000-0000-000000000005',
   CURRENT_DATE - 14, '10:00:00', 45, 500,
   'Completed', 'Present', 'Speech Therapy', 'ST-STD', FALSE);


-- ── 2F. INSERT PAYMENTS ──────────────────────────────────────

INSERT INTO payments (clinic_id, patient_id, date, type, method, amount, purpose, wallet_before, wallet_after)
VALUES
  -- Aarav wallet top-up
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c1000000-0000-0000-0000-000000000001',
   CURRENT_DATE - 10, 'Credit', 'Cash', 3000,
   'Wallet Top-up', 1800, 4800),

  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c1000000-0000-0000-0000-000000000001',
   CURRENT_DATE - 20, 'Credit', 'UPI', 3000,
   'Wallet Top-up', 0, 3000),

  -- Dia wallet top-up
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c2000000-0000-0000-0000-000000000002',
   CURRENT_DATE - 5, 'Credit', 'UPI', 3000,
   'Wallet Top-up', 0, 3000),

  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c2000000-0000-0000-0000-000000000002',
   CURRENT_DATE - 15, 'Credit', 'Cash', 2000,
   'Wallet Top-up', 400, 2400),

  -- Rohan top-up (low balance warning)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c3000000-0000-0000-0000-000000000003',
   CURRENT_DATE - 20, 'Credit', 'Cash', 1500,
   'Wallet Top-up', 0, 1500),

  -- Ananya - postpaid payment (session fee direct)
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c4000000-0000-0000-0000-000000000004',
   CURRENT_DATE - 3, 'Credit', 'UPI', 1400,
   'Session Fee', 0, 0),

  -- Ishaan package top-up
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000006',
   CURRENT_DATE - 8, 'Credit', 'Card', 6500,
   'Wallet Top-up', 0, 6500),

  -- Saanvi top-up
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c7000000-0000-0000-0000-000000000007',
   CURRENT_DATE - 12, 'Credit', 'UPI', 2500,
   'Wallet Top-up', 0, 2500);


-- ── 2G. INSERT CLINICAL NOTES ────────────────────────────────

INSERT INTO clinical_notes (clinic_id, patient_id, therapist_id, date, note_type, subjective, objective, assessment, plan, is_milestone)
VALUES
  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c1000000-0000-0000-0000-000000000001',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE - 7, 'Progress',
   'Patient reports reduced pain in left knee',
   'ROM improved to 120 degrees. Gait steady.',
   'Good progress. Continue current protocol.',
   'Add resistance band exercises next session.',
   FALSE),

  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c1000000-0000-0000-0000-000000000001',
   'b3000000-0000-0000-0000-000000000003',
   CURRENT_DATE - 14, 'Milestone',
   'Patient achieved full weight bearing today',
   'Full WB achieved. No limp observed.',
   'Milestone achieved — full weight bearing.',
   'Progress to functional training.',
   TRUE),

  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c2000000-0000-0000-0000-000000000002',
   'b4000000-0000-0000-0000-000000000004',
   CURRENT_DATE - 7, 'Progress',
   'Better focus during fine motor activities',
   'Completed pegboard task with minimal prompts.',
   'Improving attention span. Continue OT.',
   'Introduce scissor cutting activities.',
   FALSE),

  ('a1b2c3d4-0000-0000-0000-000000000001',
   'c3000000-0000-0000-0000-000000000003',
   'b5000000-0000-0000-0000-000000000005',
   CURRENT_DATE - 14, 'Progress',
   'Parent reports better clarity in speech at home',
   'Produced /r/ sound correctly in 6/10 trials.',
   'Good progress on target phonemes.',
   'Extend to word-level practice.',
   FALSE);


-- ============================================================
-- STEP 3: LINK AUTH USERS (Run AFTER creating Auth accounts)
-- ============================================================

-- INSTRUCTIONS:
-- 1. Go to Supabase → Authentication → Users
-- 2. Click "Add User" for each staff member
--    Email: ashish@littleseeds.in   Password: Admin@123
--    Email: sunita@littleseeds.in   Password: Staff@123
--    Email: priya@littleseeds.in    Password: Staff@123
--    Email: rahul@littleseeds.in    Password: Staff@123
--    Email: meera@littleseeds.in    Password: Staff@123
--
-- 3. Copy the UUID shown for each user
-- 4. Run these UPDATE statements with those UUIDs:

-- UPDATE staff SET auth_user_id = 'PASTE-UUID-FROM-AUTH-HERE' WHERE email = 'ashish@littleseeds.in';
-- UPDATE staff SET auth_user_id = 'PASTE-UUID-FROM-AUTH-HERE' WHERE email = 'sunita@littleseeds.in';
-- UPDATE staff SET auth_user_id = 'PASTE-UUID-FROM-AUTH-HERE' WHERE email = 'priya@littleseeds.in';
-- UPDATE staff SET auth_user_id = 'PASTE-UUID-FROM-AUTH-HERE' WHERE email = 'rahul@littleseeds.in';
-- UPDATE staff SET auth_user_id = 'PASTE-UUID-FROM-AUTH-HERE' WHERE email = 'meera@littleseeds.in';


-- ============================================================
-- STEP 4: VERIFY (Run to check everything inserted correctly)
-- ============================================================

SELECT 'clinics' as table_name, count(*) FROM clinics
UNION ALL
SELECT 'staff', count(*) FROM staff
UNION ALL
SELECT 'master_rates', count(*) FROM master_rates
UNION ALL
SELECT 'patients', count(*) FROM patients
UNION ALL
SELECT 'sessions', count(*) FROM sessions
UNION ALL
SELECT 'payments', count(*) FROM payments
UNION ALL
SELECT 'clinical_notes', count(*) FROM clinical_notes;

-- Expected output:
-- clinics       | 1
-- staff         | 5
-- master_rates  | 5
-- patients      | 7
-- sessions      | 17
-- payments      | 8
-- clinical_notes| 4


-- ============================================================
-- OPTIONAL: RESET EVERYTHING (if you want to start over)
-- Run this ONLY if you want to wipe and redo
-- ============================================================

-- DROP TABLE IF EXISTS clinical_notes CASCADE;
-- DROP TABLE IF EXISTS leave_requests CASCADE;
-- DROP TABLE IF EXISTS activity_logs CASCADE;
-- DROP TABLE IF EXISTS payments CASCADE;
-- DROP TABLE IF EXISTS sessions CASCADE;
-- DROP TABLE IF EXISTS patients CASCADE;
-- DROP TABLE IF EXISTS master_rates CASCADE;
-- DROP TABLE IF EXISTS staff CASCADE;
-- DROP TABLE IF EXISTS clinics CASCADE;
