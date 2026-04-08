-- Leave balance view
CREATE OR REPLACE VIEW teacher_leave_balance AS
SELECT
  t.id AS teacher_id,
  t.name AS teacher_name,
  sc.emergency_leave_quota,
  sc.earned_leave_quota,
  COALESCE(SUM(CASE WHEN lr.leave_type = 'emergency' THEN CASE WHEN lr.duration = 'full_day' THEN 1.0 ELSE 0.5 END ELSE 0 END), 0) AS emergency_taken,
  COALESCE(SUM(CASE WHEN lr.leave_type = 'earned' THEN CASE WHEN lr.duration = 'full_day' THEN 1.0 ELSE 0.5 END ELSE 0 END), 0) AS earned_taken,
  sc.emergency_leave_quota - COALESCE(SUM(CASE WHEN lr.leave_type = 'emergency' THEN CASE WHEN lr.duration = 'full_day' THEN 1.0 ELSE 0.5 END ELSE 0 END), 0) AS emergency_remaining,
  sc.earned_leave_quota - COALESCE(SUM(CASE WHEN lr.leave_type = 'earned' THEN CASE WHEN lr.duration = 'full_day' THEN 1.0 ELSE 0.5 END ELSE 0 END), 0) AS earned_remaining
FROM teachers t
CROSS JOIN school_config sc
LEFT JOIN leave_records lr ON lr.teacher_id = t.id
  AND EXTRACT(YEAR FROM lr.date) = EXTRACT(YEAR FROM NOW())
WHERE t.is_active = true
GROUP BY t.id, t.name, sc.emergency_leave_quota, sc.earned_leave_quota;

-- Teacher weekly load view
CREATE OR REPLACE VIEW teacher_weekly_load AS
SELECT
  t.id AS teacher_id,
  t.name AS teacher_name,
  t.max_periods_per_day,
  COUNT(ts.id) AS total_periods_per_week,
  COUNT(DISTINCT ts.class_id) AS total_classes
FROM teachers t
LEFT JOIN timetable_slots ts ON ts.teacher_id = t.id
WHERE t.is_active = true
GROUP BY t.id, t.name, t.max_periods_per_day;

-- Timetable conflict detection view
CREATE OR REPLACE VIEW timetable_conflicts AS
SELECT
  ts1.teacher_id,
  t.name AS teacher_name,
  ts1.day,
  ts1.period_number,
  ts1.class_id AS class_1,
  c1.name AS class_1_name,
  ts1.subject AS subject_1,
  ts2.class_id AS class_2,
  c2.name AS class_2_name,
  ts2.subject AS subject_2
FROM timetable_slots ts1
JOIN timetable_slots ts2
  ON ts1.teacher_id = ts2.teacher_id
  AND ts1.day = ts2.day
  AND ts1.period_number = ts2.period_number
  AND ts1.id < ts2.id
JOIN teachers t ON t.id = ts1.teacher_id
JOIN classes c1 ON c1.id = ts1.class_id
JOIN classes c2 ON c2.id = ts2.class_id
WHERE ts1.teacher_id IS NOT NULL;
