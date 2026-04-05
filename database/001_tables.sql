-- School Management System - Database Schema
-- Run in Supabase SQL Editor

-- ================================
-- TABLE 1: teachers
-- ================================
CREATE TABLE IF NOT EXISTS teachers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  subject_expertise TEXT[] NOT NULL DEFAULT '{}',
  max_periods_per_day INTEGER DEFAULT 6,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ================================
-- TABLE 2: leave_records
-- ================================
DO $$ BEGIN
  CREATE TYPE leave_type AS ENUM ('emergency', 'earned');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE leave_duration AS ENUM ('full_day', 'first_half', 'second_half');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS leave_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  teacher_id UUID REFERENCES teachers(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  leave_type leave_type NOT NULL,
  duration leave_duration NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ================================
-- TABLE 3: school_config (single row)
-- ================================
CREATE TABLE IF NOT EXISTS school_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  academic_year TEXT NOT NULL DEFAULT '2025-2026',
  periods_per_day INTEGER NOT NULL DEFAULT 8,
  period_duration_minutes INTEGER NOT NULL DEFAULT 40,
  school_days TEXT[] DEFAULT '{"Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"}',
  emergency_leave_quota INTEGER DEFAULT 10,
  earned_leave_quota INTEGER DEFAULT 5,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ================================
-- TABLE 4: breaks
-- ================================
CREATE TABLE IF NOT EXISTS breaks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  after_period INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT 'Break'
);

-- ================================
-- TABLE 5: classes
-- ================================
CREATE TABLE IF NOT EXISTS classes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER DEFAULT 0
);

-- ================================
-- TABLE 6: class_subjects
-- ================================
CREATE TABLE IF NOT EXISTS class_subjects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  periods_per_week INTEGER NOT NULL DEFAULT 5,
  UNIQUE(class_id, subject)
);

-- ================================
-- TABLE 7: teaching_assignments
-- ================================
CREATE TABLE IF NOT EXISTS teaching_assignments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  teacher_id UUID REFERENCES teachers(id) ON DELETE CASCADE,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  UNIQUE(class_id, subject)
);

-- ================================
-- TABLE 8: timetable_slots
-- ================================
CREATE TABLE IF NOT EXISTS timetable_slots (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  period_number INTEGER NOT NULL,
  subject TEXT,
  teacher_id UUID REFERENCES teachers(id) ON DELETE SET NULL,
  UNIQUE(class_id, day, period_number)
);
