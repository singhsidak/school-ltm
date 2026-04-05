-- Enable RLS on all tables
ALTER TABLE teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE breaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE teaching_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE timetable_slots ENABLE ROW LEVEL SECURITY;

-- Authenticated users can do everything (single-user app)
CREATE POLICY "Authenticated access" ON teachers FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON leave_records FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON school_config FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON breaks FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON classes FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON class_subjects FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON teaching_assignments FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON timetable_slots FOR ALL USING (auth.role() = 'authenticated');
