-- Add main_subjects column to school_config
-- Main subjects are allowed up to 2 periods per day; others are limited to 1 per day

ALTER TABLE school_config
ADD COLUMN IF NOT EXISTS main_subjects TEXT[] DEFAULT '{"English","Hindi","Math","Science","Computer","Chemistry","Biology","Physics","Social Studies"}';
