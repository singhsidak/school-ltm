-- Insert default school config
INSERT INTO school_config (academic_year) VALUES ('2025-2026')
ON CONFLICT DO NOTHING;

-- Insert default breaks
INSERT INTO breaks (after_period, duration_minutes, label) VALUES
  (3, 20, 'Short Break'),
  (5, 40, 'Lunch Break')
ON CONFLICT DO NOTHING;
