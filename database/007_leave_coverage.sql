-- Leave Coverage table
-- Tracks substitute teacher assignments when a teacher is on leave
-- and has timetable slots scheduled for that day.

CREATE TABLE IF NOT EXISTS leave_coverage (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  leave_record_id UUID REFERENCES leave_records(id) ON DELETE CASCADE,
  timetable_slot_id UUID REFERENCES timetable_slots(id) ON DELETE CASCADE,
  -- denormalised for quick display (slot info may change)
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  day TEXT NOT NULL,           -- e.g. 'Mon'
  period_number INTEGER NOT NULL,
  subject TEXT NOT NULL,
  original_teacher_id UUID REFERENCES teachers(id) ON DELETE SET NULL,
  substitute_teacher_id UUID REFERENCES teachers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'resolved' | 'ignored'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(leave_record_id, timetable_slot_id)
);
