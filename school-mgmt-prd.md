# 🏫 School Management System — Vibe-Code Ready PRD
**For: Headmistress Dashboard**
**Stack: React + Tailwind + Supabase (PostgreSQL)**

---

## 🧭 App Overview

A multi-page dashboard app with **4 core modules** accessible via a sidebar/tab navigation:

1. **Teacher Profile Manager**
2. **Leave Management System**
3. **Timetable Creator**
4. **Teacher-Subject Assignment Engine**

> **Full-stack app.** Frontend in React + Tailwind. Backend and database on Supabase (PostgreSQL). Auth via Supabase Auth. Accessible from any device via browser.

---

## 🛠️ TECH STACK & ARCHITECTURE

### Frontend
- **React 18+** with Vite (or Next.js)
- **Tailwind CSS** for styling
- **React Router** for navigation
- **@supabase/supabase-js** client library

### Backend and Database (Supabase — no custom server needed)
- **Python**
- **Supabase PostgreSQL** database
- **Supabase Auth** for login (email/password — single headmistress account, or invite-based for staff)
- **Supabase Row Level Security (RLS)** — enable on all tables, allow only authenticated users
- **Supabase Realtime** (optional) — for live updates if multiple users are logged in

### Deployment
- Frontend: **Vercel** or **Netlify** (free tier)
- Backend: **Supabase** free tier (500MB DB, 50K auth users, unlimited API requests)

### Environment Variables (in `.env`)
```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### Supabase Client Setup (create `src/lib/supabase.js`)
```javascript
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)
```

---

## 🗄️ DATABASE SCHEMA (Supabase PostgreSQL)

Run these SQL statements in the Supabase SQL Editor to create all tables:

```sql
-- ================================
-- TABLE 1: teachers
-- ================================
CREATE TABLE teachers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  subject_expertise TEXT[] NOT NULL DEFAULT '{}',  -- e.g. {"Math","Science","English"}
  max_periods_per_day INTEGER DEFAULT 6,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ================================
-- TABLE 2: leave_records
-- ================================
CREATE TYPE leave_type AS ENUM ('emergency', 'earned');
CREATE TYPE leave_duration AS ENUM ('full_day', 'first_half', 'second_half');

CREATE TABLE leave_records (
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
CREATE TABLE school_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  academic_year TEXT NOT NULL DEFAULT '2025-2026',
  periods_per_day INTEGER NOT NULL DEFAULT 8,
  period_duration_minutes INTEGER NOT NULL DEFAULT 40,
  school_days TEXT[] DEFAULT '{"Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"}',
  emergency_leave_quota INTEGER DEFAULT 10,
  earned_leave_quota INTEGER DEFAULT 5,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default config row
INSERT INTO school_config (academic_year) VALUES ('2025-2026');

-- ================================
-- TABLE 4: breaks
-- ================================
CREATE TABLE breaks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  after_period INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT 'Break'
);

-- Insert default breaks
INSERT INTO breaks (after_period, duration_minutes, label) VALUES
  (3, 20, 'Short Break'),
  (5, 40, 'Lunch Break');

-- ================================
-- TABLE 5: classes
-- ================================
CREATE TABLE classes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,  -- e.g. "5A", "10B"
  sort_order INTEGER DEFAULT 0
);

-- ================================
-- TABLE 6: class_subjects
-- ================================
CREATE TABLE class_subjects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  periods_per_week INTEGER NOT NULL DEFAULT 5,
  UNIQUE(class_id, subject)
);

-- ================================
-- TABLE 7: teaching_assignments
-- ================================
CREATE TABLE teaching_assignments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  teacher_id UUID REFERENCES teachers(id) ON DELETE CASCADE,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  UNIQUE(class_id, subject)  -- one teacher per subject per class
);

-- ================================
-- TABLE 8: timetable_slots
-- ================================
CREATE TABLE timetable_slots (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  day TEXT NOT NULL,           -- "Monday", "Tuesday", etc.
  period_number INTEGER NOT NULL,
  subject TEXT,
  teacher_id UUID REFERENCES teachers(id) ON DELETE SET NULL,
  UNIQUE(class_id, day, period_number)  -- one slot per class per day per period
);

-- ================================
-- VIEWS: helpful read queries
-- ================================

-- Leave balance view (calculates remaining leaves per teacher per year)
CREATE VIEW teacher_leave_balance AS
SELECT
  t.id AS teacher_id,
  t.name AS teacher_name,
  sc.emergency_leave_quota,
  sc.earned_leave_quota,
  COALESCE(SUM(CASE WHEN lr.leave_type = 'emergency' THEN 1 ELSE 0 END), 0) AS emergency_taken,
  COALESCE(SUM(CASE WHEN lr.leave_type = 'earned' THEN 1 ELSE 0 END), 0) AS earned_taken,
  sc.emergency_leave_quota - COALESCE(SUM(CASE WHEN lr.leave_type = 'emergency' THEN 1 ELSE 0 END), 0) AS emergency_remaining,
  sc.earned_leave_quota - COALESCE(SUM(CASE WHEN lr.leave_type = 'earned' THEN 1 ELSE 0 END), 0) AS earned_remaining
FROM teachers t
CROSS JOIN school_config sc
LEFT JOIN leave_records lr ON lr.teacher_id = t.id
  AND EXTRACT(YEAR FROM lr.date) = EXTRACT(YEAR FROM NOW())
WHERE t.is_active = true
GROUP BY t.id, t.name, sc.emergency_leave_quota, sc.earned_leave_quota;

-- Teacher load view (total periods assigned per week)
CREATE VIEW teacher_weekly_load AS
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

-- Conflict detection view (teachers double-booked)
CREATE VIEW timetable_conflicts AS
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

-- ================================
-- ROW LEVEL SECURITY
-- ================================
ALTER TABLE teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE breaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE teaching_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE timetable_slots ENABLE ROW LEVEL SECURITY;

-- Policy: Authenticated users can do everything (single-user app for headmistress)
CREATE POLICY "Authenticated access" ON teachers FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON leave_records FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON school_config FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON breaks FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON classes FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON class_subjects FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON teaching_assignments FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Authenticated access" ON timetable_slots FOR ALL USING (auth.role() = 'authenticated');
```

---

## 🔐 AUTHENTICATION

### Setup
- Use **Supabase Auth** with email + password
- Create one account for the headmistress manually in the Supabase dashboard (Authentication → Users → Add User)
- The app should have a **simple login page** — email + password → redirect to dashboard

### Pages
- `/login` — Login form
- `/` — Dashboard (protected, redirect to login if not authenticated)
- All other routes are protected behind auth

### Auth Flow (in React)
```javascript
// Login
const { data, error } = await supabase.auth.signInWithPassword({
  email: 'headmistress@school.com',
  password: 'securepassword'
})

// Check session on app load
const { data: { session } } = await supabase.auth.getSession()

// Logout
await supabase.auth.signOut()
```

---

## MODULE 1: Teacher Profile Manager

**Purpose:** Central registry of all teachers. This feeds data into every other module.

### Supabase Table: `teachers`
(See schema above)

### UI & Features
- A searchable, sortable **table/list** of all teachers
- **Add Teacher** form (modal or inline):
  - Name (required)
  - Phone (optional)
  - Email (optional)
  - Subject Expertise: multi-select tag input (e.g. select from ["Math", "Science", "English", "Hindi", "Social Studies", "Computer", "Art", "Music", "PE", "Sanskrit"] — also allow custom subjects)
  - Max periods per day (default 6)
- **Edit** and **Deactivate** (soft delete) options per teacher
- Each teacher row shows: name, subjects (as tags/chips), leave balance summary
- **Detail view** per teacher showing: profile info, full leave history, current timetable assignments across all classes

### Supabase Queries
```javascript
// Fetch all active teachers
const { data } = await supabase.from('teachers').select('*').eq('is_active', true).order('name')

// Add teacher
const { data } = await supabase.from('teachers').insert({ name, phone, email, subject_expertise, max_periods_per_day })

// Update teacher
const { data } = await supabase.from('teachers').update({ name, phone, email, subject_expertise }).eq('id', teacherId)

// Deactivate teacher
const { data } = await supabase.from('teachers').update({ is_active: false }).eq('id', teacherId)
```

---

## MODULE 2: Leave Management System

**Purpose:** Calendar-based interface for the Headmistress to record and track teacher leaves.

### Supabase Tables: `leave_records` + View `teacher_leave_balance`
(See schema above)

### Leave Policy (from `school_config` table — editable)
| Leave Type | Default Annual Quota |
|---|---|
| Emergency Leave | 10 per year |
| Earned Leave | 5 per year |

### UI & Features

#### Calendar Dashboard
- **Monthly calendar view** (default view when this module opens)
- Use a library like `react-calendar` or build a custom grid
- Each date cell shows **colored dots/badges** indicating:
  - Number of teachers on leave that day
  - On hover/click: list of teacher names + leave type
- Navigation: Previous/Next month arrows, "Today" button

#### Add Leave Modal (triggered by clicking any date cell)
- **Date**: Pre-filled from clicked cell (editable)
- **Teacher selector**: Searchable dropdown of all active teachers
- **Leave type**: Radio buttons — Emergency / Earned
- **Duration**: Radio buttons — Full Day / First Half / Second Half
- **Reason**: Text field (required)
- **Live leave balance display**: Appears instantly when a teacher is selected:
  ```
  Emergency: 7/10 remaining  ✅
  Earned: 3/5 remaining      ✅
  ```
- ⚠️ **Validation rules:**
  - Block submission if selected leave type quota is exhausted → show red warning
  - Block duplicate leave on same date for same teacher
  - Half-day validation: a teacher can take first_half and second_half on the same date (counts as 2 half-day records), but not two full_days
- **"+ Add Another Teacher" button**: Adds another teacher row inside the same modal. Allows recording 2, 3, or more teachers' leaves simultaneously for the same date. Each row has its own teacher, type, duration, reason fields.
- **Submit**: Saves all leave entries in a single batch insert

#### Leave History View
- Table with columns: Date, Teacher Name, Leave Type, Duration, Reason
- Filters: Teacher name (dropdown), Leave type (dropdown), Date range (date pickers)
- Sortable by any column
- Nice-to-have: CSV export button

#### Per-Teacher Leave Summary
- Accessible from Teacher Profile detail view
- Shows: Emergency taken/remaining, Earned taken/remaining
- Chronological list of all past leaves

### Supabase Queries
```javascript
// Get leaves for a specific month (for calendar rendering)
const { data } = await supabase
  .from('leave_records')
  .select('*, teachers(name)')
  .gte('date', startOfMonth)
  .lte('date', endOfMonth)

// Get leave balance for a teacher
const { data } = await supabase
  .from('teacher_leave_balance')
  .select('*')
  .eq('teacher_id', teacherId)
  .single()

// Insert leave (single)
const { data } = await supabase.from('leave_records').insert({
  teacher_id, date, leave_type, duration, reason
})

// Batch insert (multiple teachers same date)
const { data } = await supabase.from('leave_records').insert([
  { teacher_id: id1, date, leave_type: 'emergency', duration: 'full_day', reason: '...' },
  { teacher_id: id2, date, leave_type: 'earned', duration: 'first_half', reason: '...' }
])
```

---

## MODULE 3: Timetable Creator

**Purpose:** Create weekly class timetables with periods, breaks, and subject slots.

### Supabase Tables: `school_config`, `breaks`, `classes`, `class_subjects`, `timetable_slots`
(See schema above)

### UI & Features

#### 3A: School Configuration Page (Settings)
- **Periods per day**: Number input (default 8)
- **Period duration**: Number input in minutes (default 40)
- **School days**: Checkbox list (Mon–Sat, default all checked)
- **Leave quotas**: Emergency (default 10), Earned (default 5)
- **Breaks manager**:
  - List of breaks with: after which period, duration, label
  - Add/edit/delete breaks
  - Default: Short Break after period 3 (20 min), Lunch after period 5 (40 min)

#### 3B: Class Manager
- Add/edit/delete classes (e.g. "1A", "1B", "2A", "5A", "10B")
- Sortable list

#### 3C: Per-Class Subject Setup
- Select a class from dropdown
- Add subjects for that class with periods per week:
  ```
  Math       — 6 periods/week
  English    — 5 periods/week
  Science    — 5 periods/week
  Hindi      — 5 periods/week
  SST        — 4 periods/week
  Computer   — 3 periods/week
  Art        — 2 periods/week
  PE         — 2 periods/week
  ──────────────────────────
  Total:       32 / 48 available (6 days × 8 periods)
  ```
- **Validation**: Total periods/week for a class must not exceed `periodsPerDay × number of school days`
- Subjects can be selected from a master list or custom-typed

#### 3D: Timetable Grid View
- **Class selector dropdown** at the top
- Weekly grid layout:
  - **Columns**: Monday, Tuesday, ..., Saturday
  - **Rows**: Period 1, Period 2, Period 3, ☕ Break, Period 4, Period 5, 🍽️ Lunch, Period 6, Period 7, Period 8
  - Break rows are visually distinct (gray background, non-clickable)
- Each cell shows: **Subject name** + **Teacher name** (if assigned via Module 4)
- Cells are **clickable** — opens a dropdown to select a subject for that slot
- A **"Clear Timetable"** button to reset all slots for that class

#### 3E: Auto-Generate Timetable
- Button: **"Auto-Generate Timetable for [Selected Class]"**
- Algorithm logic:
  1. Takes the class's subject list with required periods per week
  2. Distributes subjects across available slots (days × periods, excluding breaks)
  3. Soft constraints:
     - Avoid same subject in consecutive periods
     - Distribute subjects evenly across days (e.g. if Math has 6 periods/week across 6 days → 1 per day)
  4. If teacher assignments exist (from Module 4), respect teacher availability (no double-booking)
- Generated timetable is **editable** — headmistress can manually swap slots after auto-generation
- Show a **"Regenerate"** button to try a different arrangement

### Supabase Queries
```javascript
// Get timetable for a class
const { data } = await supabase
  .from('timetable_slots')
  .select('*, teachers(name)')
  .eq('class_id', classId)
  .order('period_number')

// Upsert a timetable slot
const { data } = await supabase
  .from('timetable_slots')
  .upsert({ class_id, day, period_number, subject, teacher_id },
    { onConflict: 'class_id,day,period_number' })

// Bulk insert for auto-generated timetable
const { data } = await supabase
  .from('timetable_slots')
  .upsert(generatedSlots, { onConflict: 'class_id,day,period_number' })
```

---

## MODULE 4: Teacher-Subject-Class Assignment Engine

**Purpose:** Assign teachers to subjects for specific classes, with automatic conflict detection.

### Supabase Tables: `teaching_assignments`, `timetable_slots` + View `timetable_conflicts`
(See schema above)

### UI & Features

#### 4A: Assignment Interface
- **Select a class** from dropdown
- Shows a list of all subjects configured for that class
- For each subject:
  - **Teacher dropdown** — filtered to show ONLY teachers whose `subject_expertise` array includes that subject
  - Shows currently assigned teacher (if any)
  - Shows teacher's current weekly load next to their name: `Mrs. Sharma (24 periods/week)`
- **Save Assignments** button

#### 4B: 🚨 Conflict Detection (CRITICAL)

**The system must enforce this rule at all times:**
> A teacher CANNOT be assigned to two different classes during the same day + same period number.

**How it works:**
1. When assigning a teacher to a class-subject, the system checks all `timetable_slots` where that teacher is already assigned
2. If ANY slot overlaps (same day + same period) with the new class's timetable, show an error:
   ```
   ⚠️ CONFLICT: Mrs. Sharma is already teaching Math in Class 3A
   during Monday Period 2. Cannot assign her to Science in Class 5B
   for the same slot.
   ```
3. **Conflict Dashboard**: A dedicated page/tab showing ALL current conflicts across the entire school
   - Query the `timetable_conflicts` view
   - Show: Teacher Name | Day | Period | Class 1 + Subject | Class 2 + Subject
   - Each conflict row has a **"Resolve"** button that takes you to the relevant assignment

**When to check for conflicts:**
- When assigning a teacher to a subject (Module 4)
- When modifying a timetable slot (Module 3)
- When auto-generating a timetable (Module 3E)
- On the Dashboard (show conflict count badge)

#### 4C: Teacher Load View
- Table showing each teacher:
  - Name
  - Subjects assigned (with class names)
  - Total periods/week
  - Periods per day breakdown
- **Highlight in red** any teacher exceeding their `max_periods_per_day`
- Query the `teacher_weekly_load` view

### Supabase Queries
```javascript
// Get assignments for a class
const { data } = await supabase
  .from('teaching_assignments')
  .select('*, teachers(name, subject_expertise)')
  .eq('class_id', classId)

// Assign teacher to class-subject
const { data } = await supabase
  .from('teaching_assignments')
  .upsert({ teacher_id, class_id, subject },
    { onConflict: 'class_id,subject' })

// Also update all timetable_slots for that class+subject with the teacher
const { data } = await supabase
  .from('timetable_slots')
  .update({ teacher_id })
  .eq('class_id', classId)
  .eq('subject', subject)

// Check for conflicts
const { data: conflicts } = await supabase
  .from('timetable_conflicts')
  .select('*')

// Get teacher load
const { data } = await supabase
  .from('teacher_weekly_load')
  .select('*')
  .order('total_periods_per_week', { ascending: false })
```

---

## 📊 DASHBOARD (Home Screen — `/`)

A summary landing page showing:

### Top Section
- **Today's date + day** (large, prominent)
- **Quick stats cards:**
  - Total active teachers
  - Teachers on leave today
  - Total classes configured
  - Timetable conflicts (🔴 red badge if > 0)

### Middle Section
- **"Teachers on Leave Today"** panel:
  - List of teachers with leave type, duration (full/first half/second half)
  - If no one is on leave: "No teachers on leave today ✅"

### Bottom Section
- **Quick action buttons:**
  - ➕ Add Leave
  - 📅 View Timetable
  - 👩‍🏫 Manage Teachers
  - ⚠️ View Conflicts (if any)

### Alerts/Notifications Bar
- Teachers nearing leave quota exhaustion (e.g. "Mrs. Gupta has only 1 emergency leave remaining")
- Unresolved timetable conflicts

---

## 📁 SUGGESTED FOLDER STRUCTURE

```
src/
├── lib/
│   └── supabase.js              # Supabase client init
├── components/
│   ├── Layout/
│   │   ├── Sidebar.jsx           # Navigation sidebar
│   │   └── ProtectedRoute.jsx    # Auth guard wrapper
│   ├── Dashboard/
│   │   └── Dashboard.jsx
│   ├── Teachers/
│   │   ├── TeacherList.jsx
│   │   ├── TeacherForm.jsx       # Add/Edit modal
│   │   └── TeacherDetail.jsx
│   ├── Leave/
│   │   ├── LeaveCalendar.jsx     # Monthly calendar view
│   │   ├── AddLeaveModal.jsx     # Multi-teacher leave form
│   │   ├── LeaveHistory.jsx      # Filterable table
│   │   └── LeaveBalance.jsx      # Per-teacher summary
│   ├── Timetable/
│   │   ├── SchoolConfig.jsx      # Periods, breaks, days
│   │   ├── ClassManager.jsx      # Add/edit classes
│   │   ├── ClassSubjects.jsx     # Subjects per class
│   │   ├── TimetableGrid.jsx     # Weekly grid view
│   │   └── AutoGenerate.jsx      # Auto-generate logic
│   └── Assignments/
│       ├── AssignTeachers.jsx    # Per-class subject-teacher mapping
│       ├── ConflictDashboard.jsx # All conflicts view
│       └── TeacherLoad.jsx       # Load per teacher
├── pages/
│   ├── LoginPage.jsx
│   ├── DashboardPage.jsx
│   ├── TeachersPage.jsx
│   ├── LeavePage.jsx
│   ├── TimetablePage.jsx
│   └── AssignmentsPage.jsx
├── hooks/
│   ├── useAuth.js
│   ├── useTeachers.js
│   ├── useLeaves.js
│   ├── useTimetable.js
│   └── useAssignments.js
├── utils/
│   └── timetableGenerator.js     # Auto-generate algorithm
├── App.jsx
└── main.jsx
```

---

## 🔄 BUILD ORDER (Critical for Vibe Coding)

Feed these to your AI coding tool **in this exact sequence**. Each step depends on the previous:

```
STEP 1: Project Setup
  → Init React + Vite + Tailwind
  → Configure Supabase client
  → Set up routing + auth (login page + protected routes)
  → Create the sidebar layout shell

STEP 2: Database Setup
  → Run the full SQL schema in Supabase SQL Editor
  → Verify tables and views are created

STEP 3: Teacher Profile Manager (Module 1)
  → Teacher CRUD (list, add, edit, deactivate)
  → Searchable teacher list
  → Subject expertise multi-select

STEP 4: Leave Management System (Module 2)
  → Calendar view with leave indicators
  → Add Leave modal with teacher search
  → Live leave balance display
  → Multi-teacher leave entry
  → Leave history with filters

STEP 5: School Config + Timetable Creator (Module 3)
  → School settings (periods, days, breaks)
  → Class manager
  → Subject setup per class
  → Timetable grid view
  → Auto-generate algorithm

STEP 6: Teacher Assignment Engine (Module 4)
  → Per-class teacher-subject assignment
  → Expertise-based teacher filtering
  → Conflict detection
  → Conflict dashboard
  → Teacher load view

STEP 7: Dashboard (Home Screen)
  → Today's leave summary
  → Quick stats
  → Alerts & conflict badges
  → Quick action buttons
```

---

## 🧪 KEY CONSTRAINTS TO ALWAYS ENFORCE

1. **Leave balance can never go negative** — validate before insert
2. **A teacher cannot be in two classes at the same time** — check `timetable_conflicts` view
3. **A teacher can only be assigned subjects matching their `subject_expertise`** — filter dropdown
4. **Total subject periods per class per week ≤ available slots** — validate in UI
5. **All data persists in Supabase** — no localStorage, no in-memory state for persistence
6. **App requires authentication** — all routes protected except `/login`

---

## 🎯 MVP SCOPE (Build This First)
- [x] Supabase setup + auth + protected routes
- [ ] Teacher CRUD (add, edit, list, deactivate)
- [ ] Calendar view with click-to-add-leave
- [ ] Leave balance tracking with quota enforcement
- [ ] Multi-teacher leave entry on same date
- [ ] School config (classes, periods, breaks)
- [ ] Per-class subject setup
- [ ] Manual timetable grid with teacher assignment
- [ ] Conflict detection on assignment
- [ ] Dashboard with today's summary

## 🚀 NICE-TO-HAVE (Phase 2)
- [ ] Auto-generate timetable algorithm
- [ ] CSV/PDF export for timetable and leave reports
- [ ] Substitute teacher suggestions when someone is on leave
- [ ] Academic year reset (archive old data, reset leave balances)
- [ ] Mobile-responsive design for tablet use
- [ ] Print-friendly timetable view
- [ ] Email notifications for leave approvals
- [ ] Multiple user roles (headmistress, admin, teacher view-only)
