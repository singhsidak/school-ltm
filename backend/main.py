from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from supabase import create_client, Client
from dotenv import load_dotenv
from pydantic import BaseModel
from typing import Optional, List
import os
import random

load_dotenv()

app = FastAPI(title="School Management API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "https://schoolltmfrontend.vercel.app"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

supabase: Client = create_client(
    os.getenv("SUPABASE_URL", ""),
    os.getenv("SUPABASE_KEY", "")
)

# ---- Pydantic Models ----

class TeacherCreate(BaseModel):
    name: str
    phone: Optional[str] = None
    email: Optional[str] = None
    subject_expertise: List[str] = []
    max_periods_per_day: int = 6

class TeacherUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    subject_expertise: Optional[List[str]] = None
    max_periods_per_day: Optional[int] = None

class LeaveCreate(BaseModel):
    teacher_id: str
    date: str
    leave_type: str
    duration: str
    reason: str

class BatchLeaveCreate(BaseModel):
    leaves: List[LeaveCreate]

class ClassCreate(BaseModel):
    name: str
    sort_order: int = 0

class ClassSubjectCreate(BaseModel):
    class_id: str
    subject: str
    periods_per_week: int = 5

class AssignmentCreate(BaseModel):
    teacher_id: str
    class_id: str
    subject: str

class TimetableSlotUpdate(BaseModel):
    class_id: str
    day: str
    period_number: int
    subject: Optional[str] = None
    teacher_id: Optional[str] = None

class SchoolConfigUpdate(BaseModel):
    academic_year: Optional[str] = None
    periods_per_day: Optional[int] = None
    period_duration_minutes: Optional[int] = None
    school_days: Optional[List[str]] = None
    emergency_leave_quota: Optional[int] = None
    earned_leave_quota: Optional[int] = None

class BreakCreate(BaseModel):
    after_period: int
    duration_minutes: int
    label: str = "Break"

class TimetableSlotInput(BaseModel):
    class_id: str
    day: str
    period_number: int
    subject: str
    teacher_id: Optional[str] = None

class GenerateRequest(BaseModel):
    keep_existing: bool = False
    existing_slots: Optional[List[TimetableSlotInput]] = None

class ConfirmRequest(BaseModel):
    slots: List[TimetableSlotInput]

# Subject categories for time-of-day preferences
HEAVY_SUBJECTS = {
    "Math", "Maths", "Mathematics", "Science", "English", "Chemistry", "Physics",
    "Biology", "History", "Geography", "Social Science", "Social Studies",
    "Computer Science", "Computer", "Hindi"
}
LIGHT_SUBJECTS = {"Art", "Music", "PE", "Sanskrit", "Moral Science"}

# ---- Teachers ----

@app.get("/api/teachers")
async def get_teachers(active_only: bool = True):
    query = supabase.table("teachers").select("*").order("name")
    if active_only:
        query = query.eq("is_active", True)
    res = query.execute()
    return res.data

@app.get("/api/teachers/{teacher_id}")
async def get_teacher(teacher_id: str):
    res = supabase.table("teachers").select("*").eq("id", teacher_id).single().execute()
    return res.data

@app.post("/api/teachers")
async def create_teacher(teacher: TeacherCreate):
    res = supabase.table("teachers").insert(teacher.model_dump()).execute()
    return res.data

@app.put("/api/teachers/{teacher_id}")
async def update_teacher(teacher_id: str, teacher: TeacherUpdate):
    data = {k: v for k, v in teacher.model_dump().items() if v is not None}
    res = supabase.table("teachers").update(data).eq("id", teacher_id).execute()
    return res.data

@app.put("/api/teachers/{teacher_id}/deactivate")
async def deactivate_teacher(teacher_id: str):
    res = supabase.table("teachers").update({"is_active": False}).eq("id", teacher_id).execute()
    return res.data

@app.put("/api/teachers/{teacher_id}/activate")
async def activate_teacher(teacher_id: str):
    res = supabase.table("teachers").update({"is_active": True}).eq("id", teacher_id).execute()
    return res.data

# ---- Leave Records ----

@app.get("/api/leaves")
async def get_leaves(month: Optional[str] = None, teacher_id: Optional[str] = None):
    query = supabase.table("leave_records").select("*, teachers(name)").order("date", desc=True)
    if teacher_id:
        query = query.eq("teacher_id", teacher_id)
    if month:
        year, m = month.split("-")
        start = f"{year}-{m}-01"
        if int(m) == 12:
            end = f"{int(year)+1}-01-01"
        else:
            end = f"{year}-{int(m)+1:02d}-01"
        query = query.gte("date", start).lt("date", end)
    res = query.execute()
    return res.data

@app.post("/api/leaves")
async def create_leave(leave: LeaveCreate):
    res = supabase.table("leave_records").insert(leave.model_dump()).execute()
    return res.data

@app.post("/api/leaves/batch")
async def create_leaves_batch(batch: BatchLeaveCreate):
    records = [l.model_dump() for l in batch.leaves]
    res = supabase.table("leave_records").insert(records).execute()
    return res.data

@app.delete("/api/leaves/{leave_id}")
async def delete_leave(leave_id: str):
    res = supabase.table("leave_records").delete().eq("id", leave_id).execute()
    return res.data

@app.get("/api/leave-balance")
async def get_leave_balances():
    res = supabase.table("teacher_leave_balance").select("*").execute()
    return res.data

@app.get("/api/leave-balance/{teacher_id}")
async def get_teacher_leave_balance(teacher_id: str):
    res = supabase.table("teacher_leave_balance").select("*").eq("teacher_id", teacher_id).single().execute()
    return res.data

# ---- School Config ----

@app.get("/api/config")
async def get_config():
    res = supabase.table("school_config").select("*").limit(1).single().execute()
    return res.data

@app.put("/api/config/{config_id}")
async def update_config(config_id: str, config: SchoolConfigUpdate):
    data = {k: v for k, v in config.model_dump().items() if v is not None}
    res = supabase.table("school_config").update(data).eq("id", config_id).execute()
    return res.data

# ---- Breaks ----

@app.get("/api/breaks")
async def get_breaks():
    res = supabase.table("breaks").select("*").order("after_period").execute()
    return res.data

@app.post("/api/breaks")
async def create_break(brk: BreakCreate):
    res = supabase.table("breaks").insert(brk.model_dump()).execute()
    return res.data

@app.put("/api/breaks/{break_id}")
async def update_break(break_id: str, brk: BreakCreate):
    res = supabase.table("breaks").update(brk.model_dump()).eq("id", break_id).execute()
    return res.data

@app.delete("/api/breaks/{break_id}")
async def delete_break(break_id: str):
    res = supabase.table("breaks").delete().eq("id", break_id).execute()
    return res.data

# ---- Classes ----

@app.get("/api/classes")
async def get_classes():
    res = supabase.table("classes").select("*").order("sort_order").execute()
    return res.data

@app.post("/api/classes")
async def create_class(cls: ClassCreate):
    res = supabase.table("classes").insert(cls.model_dump()).execute()
    return res.data

@app.put("/api/classes/{class_id}")
async def update_class(class_id: str, cls: ClassCreate):
    res = supabase.table("classes").update(cls.model_dump()).eq("id", class_id).execute()
    return res.data

@app.delete("/api/classes/{class_id}")
async def delete_class(class_id: str):
    res = supabase.table("classes").delete().eq("id", class_id).execute()
    return res.data

# ---- Class Subjects ----

@app.get("/api/classes/{class_id}/subjects")
async def get_class_subjects(class_id: str):
    res = supabase.table("class_subjects").select("*").eq("class_id", class_id).order("subject").execute()
    return res.data

@app.post("/api/class-subjects")
async def create_class_subject(cs: ClassSubjectCreate):
    res = supabase.table("class_subjects").insert(cs.model_dump()).execute()
    return res.data

@app.put("/api/class-subjects/{cs_id}")
async def update_class_subject(cs_id: str, cs: ClassSubjectCreate):
    res = supabase.table("class_subjects").update(cs.model_dump()).eq("id", cs_id).execute()
    return res.data

@app.delete("/api/class-subjects/{cs_id}")
async def delete_class_subject(cs_id: str):
    res = supabase.table("class_subjects").delete().eq("id", cs_id).execute()
    return res.data

# ---- Teaching Assignments ----

@app.get("/api/assignments")
async def get_all_assignments():
    res = supabase.table("teaching_assignments").select("*, teachers(name, subject_expertise), classes(name)").execute()
    return res.data

@app.get("/api/assignments/{class_id}")
async def get_class_assignments(class_id: str):
    res = supabase.table("teaching_assignments").select("*, teachers(name, subject_expertise)").eq("class_id", class_id).execute()
    return res.data

@app.post("/api/assignments")
async def create_assignment(assignment: AssignmentCreate):
    # Upsert assignment
    res = supabase.table("teaching_assignments").upsert(
        assignment.model_dump(),
        on_conflict="class_id,subject"
    ).execute()
    # Also update timetable slots
    supabase.table("timetable_slots").update(
        {"teacher_id": assignment.teacher_id}
    ).eq("class_id", assignment.class_id).eq("subject", assignment.subject).execute()
    return res.data

@app.delete("/api/assignments/{assignment_id}")
async def delete_assignment(assignment_id: str):
    res = supabase.table("teaching_assignments").delete().eq("id", assignment_id).execute()
    return res.data

# ---- Timetable ----

@app.get("/api/timetable/{class_id}")
async def get_timetable(class_id: str):
    res = supabase.table("timetable_slots").select("*, teachers(name)").eq("class_id", class_id).order("period_number").execute()
    return res.data

@app.post("/api/timetable/slot")
async def upsert_slot(slot: TimetableSlotUpdate):
    res = supabase.table("timetable_slots").upsert(
        slot.model_dump(),
        on_conflict="class_id,day,period_number"
    ).execute()
    return res.data

@app.post("/api/timetable/bulk")
async def bulk_upsert_slots(slots: List[TimetableSlotUpdate]):
    data = [s.model_dump() for s in slots]
    res = supabase.table("timetable_slots").upsert(
        data,
        on_conflict="class_id,day,period_number"
    ).execute()
    return res.data

@app.delete("/api/timetable/{class_id}")
async def clear_timetable(class_id: str):
    res = supabase.table("timetable_slots").delete().eq("class_id", class_id).execute()
    return res.data

# ---- Auto-Generate Timetable ----

@app.post("/api/timetable/generate/{class_id}")
async def generate_timetable(class_id: str, body: GenerateRequest = None):
    if body is None:
        body = GenerateRequest()

    # Get school config
    config_res = supabase.table("school_config").select("*").limit(1).single().execute()
    config = config_res.data

    # Get class subjects
    subjects_res = supabase.table("class_subjects").select("*").eq("class_id", class_id).execute()
    subjects = subjects_res.data

    if not subjects:
        raise HTTPException(status_code=400, detail="No subjects configured for this class")

    # Get teaching assignments for this class
    assignments_res = supabase.table("teaching_assignments").select("*").eq("class_id", class_id).execute()
    subject_teacher_map = {a["subject"]: a["teacher_id"] for a in assignments_res.data}

    # Improvement 7: warn about subjects with no teacher assigned
    warnings = []
    for s in subjects:
        if s["subject"] not in subject_teacher_map:
            warnings.append(f"'{s['subject']}' has no teacher assigned — slot will be created without a teacher")

    # Fetch teacher max_periods_per_day limits (improvement 1)
    teacher_ids = [tid for tid in subject_teacher_map.values() if tid]
    teacher_max_ppd = {}
    if teacher_ids:
        teachers_res = supabase.table("teachers").select("id, max_periods_per_day").in_("id", teacher_ids).execute()
        teacher_max_ppd = {t["id"]: t["max_periods_per_day"] for t in teachers_res.data}

    # Get busy slots for each teacher in OTHER classes (to avoid conflicts)
    teacher_busy = {}
    if teacher_ids:
        for tid in teacher_ids:
            busy_res = supabase.table("timetable_slots").select("day, period_number").eq("teacher_id", tid).neq("class_id", class_id).execute()
            teacher_busy[tid] = {(s["day"], s["period_number"]) for s in busy_res.data}

    school_days = config["school_days"]
    periods_per_day = config["periods_per_day"]
    half = periods_per_day // 2
    main_subjects = set(config.get("main_subjects") or [
        "English", "Hindi", "Math", "Science", "Computer",
        "Chemistry", "Biology", "Physics", "Social Studies"
    ])

    # Build all available slots per day (sorted ascending)
    all_slots_per_day = {day: list(range(1, periods_per_day + 1)) for day in school_days}

    # If keep_existing: mark those slots as already used and track teacher load from them
    used_slots = set()
    slots_to_insert = []
    # track counts for constraints
    teacher_day_count = {}   # teacher_id -> {day -> count}  (improvement 1 & 3)
    subject_day_count = {}   # subject -> {day -> count}     (improvement 2)
    assigned = []            # list of (day, period, subject) for consecutive-check

    if body.keep_existing and body.existing_slots:
        for es in body.existing_slots:
            key = (es.day, es.period_number)
            used_slots.add(key)
            assigned.append((es.day, es.period_number, es.subject))
            if es.teacher_id:
                teacher_day_count.setdefault(es.teacher_id, {})
                teacher_day_count[es.teacher_id][es.day] = teacher_day_count[es.teacher_id].get(es.day, 0) + 1
            subject_day_count.setdefault(es.subject, {})
            subject_day_count[es.subject][es.day] = subject_day_count[es.subject].get(es.day, 0) + 1

    day_list = list(school_days)
    early_periods = list(range(1, half + 1))
    late_periods = list(range(half + 1, periods_per_day + 1))
    all_periods = list(range(1, periods_per_day + 1))

    # ── Step 1: Pre-assign each subject instance to a day (round-robin) ──────
    # This ensures subjects are spread across the week before period-placement.
    # For each subject, distribute its N periods across N different days evenly.
    # Result: day_assignments = list of (subject, day) pairs to place.

    day_assignments = []  # [(subj, day), ...]

    for s in subjects:
        subj = s["subject"]
        needed = s["periods_per_week"]
        max_per_day = 2 if subj in main_subjects else 1

        # Build candidate days sorted by fewest existing assignments for this subject
        # Spread periods: cycle through days evenly
        remaining = needed
        # count how many times we can assign per day
        day_slots = {d: 0 for d in day_list}

        # Distribute round-robin across days
        # Shuffle day order for variety
        shuffled_days = day_list[:]
        random.shuffle(shuffled_days)
        # First pass: respect max_per_day limit
        # If periods_per_week > len(days) * max_per_day (shouldn't happen with valid config),
        # we'll still try to place as many as possible without exceeding max_per_day.
        assigned_days = []
        for _ in range(max_per_day):
            for d in shuffled_days:
                if remaining == 0:
                    break
                if day_slots[d] < max_per_day:
                    assigned_days.append(d)
                    day_slots[d] += 1
                    remaining -= 1
            if remaining == 0:
                break

        # If still unplaced (edge case: more periods than days*max_per_day),
        # allow extra periods on least-loaded days without hard cap
        if remaining > 0:
            for d in sorted(shuffled_days, key=lambda x: day_slots[x]):
                if remaining == 0:
                    break
                assigned_days.append(d)
                day_slots[d] += 1
                remaining -= 1

        for d in assigned_days:
            day_assignments.append((subj, d))

    # Shuffle to interleave subjects (avoid placing all of one subject first)
    # But keep heavy subjects before light for period-time preference
    heavy_pairs = [(s, d) for s, d in day_assignments if s in HEAVY_SUBJECTS]
    light_pairs = [(s, d) for s, d in day_assignments if s in LIGHT_SUBJECTS]
    other_pairs = [(s, d) for s, d in day_assignments if s not in HEAVY_SUBJECTS and s not in LIGHT_SUBJECTS]
    random.shuffle(heavy_pairs)
    random.shuffle(other_pairs)
    random.shuffle(light_pairs)
    ordered_pairs = heavy_pairs + other_pairs + light_pairs

    # ── Step 2: Place each (subject, day) into a period slot ─────────────────
    skipped = []

    def place_on_day(subj, day, preferred_periods):
        """Try to place subject on a specific day in one of the preferred periods."""
        teacher_id = subject_teacher_map.get(subj)

        for period in preferred_periods:
            slot_key = (day, period)
            if slot_key in used_slots:
                continue

            # Respect teacher max_periods_per_day
            if teacher_id:
                day_count = teacher_day_count.get(teacher_id, {}).get(day, 0)
                if day_count >= teacher_max_ppd.get(teacher_id, 999):
                    continue
                if slot_key in teacher_busy.get(teacher_id, set()):
                    continue

            # Avoid same subject in consecutive period
            prev = next((a for a in assigned if a[0] == day and a[1] == period - 1), None)
            if prev and prev[2] == subj:
                continue

            # Place it
            used_slots.add(slot_key)
            assigned.append((day, period, subj))
            slots_to_insert.append({
                "class_id": class_id,
                "day": day,
                "period_number": period,
                "subject": subj,
                "teacher_id": teacher_id,
            })
            if teacher_id:
                teacher_day_count.setdefault(teacher_id, {})
                teacher_day_count[teacher_id][day] = teacher_day_count[teacher_id].get(day, 0) + 1
            subject_day_count.setdefault(subj, {})
            subject_day_count[subj][day] = subject_day_count[subj].get(day, 0) + 1
            return True
        return False

    for subj, day in ordered_pairs:
        # Pick period range by subject category
        if subj in HEAVY_SUBJECTS:
            placed = place_on_day(subj, day, early_periods) or place_on_day(subj, day, late_periods)
        elif subj in LIGHT_SUBJECTS:
            placed = place_on_day(subj, day, late_periods) or place_on_day(subj, day, early_periods)
        else:
            placed = place_on_day(subj, day, all_periods)

        # If that day is fully blocked for this subject (teacher conflict etc.),
        # fall back to any other day that still has room
        if not placed:
            for alt_day in sorted(day_list, key=lambda d: len([a for a in assigned if a[0] == d])):
                if alt_day == day:
                    continue
                max_per_day = 2 if subj in main_subjects else 1
                if subject_day_count.get(subj, {}).get(alt_day, 0) >= max_per_day:
                    continue
                if place_on_day(subj, alt_day, all_periods):
                    placed = True
                    break

    return {
        "slots": slots_to_insert,
        "skipped": skipped,
        "warnings": warnings,
    }


@app.post("/api/timetable/confirm/{class_id}")
async def confirm_timetable(class_id: str, body: ConfirmRequest):
    # Delete only auto-generated slots (all current slots) if not keeping existing,
    # or delete everything and re-insert all (existing + new) passed in body
    supabase.table("timetable_slots").delete().eq("class_id", class_id).execute()
    if body.slots:
        supabase.table("timetable_slots").insert(
            [s.model_dump() for s in body.slots]
        ).execute()
    return {"message": f"Saved {len(body.slots)} slots"}

# ---- Conflicts ----

@app.get("/api/conflicts")
async def get_conflicts():
    res = supabase.table("timetable_conflicts").select("*").execute()
    return res.data

# ---- Leave Coverage ----

# Day-of-week mapping (Python weekday: Mon=0 .. Sun=6) to full day names (as stored in timetable_slots)
DOW_MAP = {0: "Mon", 1: "Tue", 2: "Wed", 3: "Thu", 4: "Fri", 5: "Sat", 6: "Sun"}

class CoverageResolveRequest(BaseModel):
    coverage_id: str
    substitute_teacher_id: str

class CoverageIgnoreRequest(BaseModel):
    coverage_id: str

@app.post("/api/leave-coverage/detect/{leave_record_id}")
async def detect_leave_coverage(leave_record_id: str):
    """
    Given a leave record, find all timetable slots the teacher has on that day-of-week
    and create pending coverage records for each unresolved slot.
    """
    from datetime import date as dt_date, datetime

    # Fetch the leave record
    leave_res = supabase.table("leave_records").select("*").eq("id", leave_record_id).single().execute()
    leave = leave_res.data
    if not leave:
        raise HTTPException(status_code=404, detail="Leave record not found")

    teacher_id = leave["teacher_id"]
    leave_date = datetime.strptime(leave["date"], "%Y-%m-%d").date()
    day_abbr = DOW_MAP[leave_date.weekday()]  # e.g. "Mon"

    # Find timetable slots for this teacher on this day-of-week
    slots_res = supabase.table("timetable_slots").select("*, classes(name)").eq("teacher_id", teacher_id).eq("day", day_abbr).execute()
    slots = slots_res.data or []

    # For each slot, upsert a coverage record (ignore duplicates)
    created = []
    for slot in slots:
        # Check if already exists
        existing = supabase.table("leave_coverage") \
            .select("id") \
            .eq("leave_record_id", leave_record_id) \
            .eq("timetable_slot_id", slot["id"]) \
            .execute()
        if existing.data:
            continue
        rec = {
            "leave_record_id": leave_record_id,
            "timetable_slot_id": slot["id"],
            "class_id": slot["class_id"],
            "day": day_abbr,
            "period_number": slot["period_number"],
            "subject": slot["subject"],
            "original_teacher_id": teacher_id,
            "substitute_teacher_id": None,
            "status": "pending",
        }
        res = supabase.table("leave_coverage").insert(rec).execute()
        created.extend(res.data or [])

    return {"detected": len(slots), "created": len(created)}


@app.post("/api/leave-coverage/reset-and-detect")
async def reset_and_detect_all():
    """Delete all existing coverage records and re-detect from scratch."""
    from datetime import datetime
    # Delete all existing coverage records
    supabase.table("leave_coverage").delete().neq("id", "00000000-0000-0000-0000-000000000000").execute()
    # Re-run full detection
    leaves_res = supabase.table("leave_records").select("*").execute()
    leaves = leaves_res.data or []
    total_created = 0
    for lv in leaves:
        lid = lv["id"]
        teacher_id = lv["teacher_id"]
        leave_date = datetime.strptime(lv["date"], "%Y-%m-%d").date()
        day_abbr = DOW_MAP[leave_date.weekday()]
        slots_res = supabase.table("timetable_slots").select("*").eq("teacher_id", teacher_id).eq("day", day_abbr).execute()
        for slot in (slots_res.data or []):
            rec = {
                "leave_record_id": lid,
                "timetable_slot_id": slot["id"],
                "class_id": slot["class_id"],
                "day": day_abbr,
                "period_number": slot["period_number"],
                "subject": slot["subject"],
                "original_teacher_id": teacher_id,
                "substitute_teacher_id": None,
                "status": "pending",
            }
            res = supabase.table("leave_coverage").insert(rec).execute()
            total_created += len(res.data or [])
    return {"created": total_created}


@app.post("/api/leave-coverage/detect-all")
async def detect_all_leave_coverage():
    """Re-run conflict detection for every leave record that has no coverage entries yet."""
    from datetime import datetime

    leaves_res = supabase.table("leave_records").select("*").execute()
    leaves = leaves_res.data or []
    total_created = 0
    for lv in leaves:
        lid = lv["id"]
        teacher_id = lv["teacher_id"]
        leave_date = datetime.strptime(lv["date"], "%Y-%m-%d").date()
        day_abbr = DOW_MAP[leave_date.weekday()]
        slots_res = supabase.table("timetable_slots").select("*, classes(name)").eq("teacher_id", teacher_id).eq("day", day_abbr).execute()
        for slot in (slots_res.data or []):
            # Check per-slot — don't skip entire leave if some slots already have coverage
            existing = supabase.table("leave_coverage") \
                .select("id") \
                .eq("leave_record_id", lid) \
                .eq("timetable_slot_id", slot["id"]) \
                .execute()
            if existing.data:
                continue
            rec = {
                "leave_record_id": lid,
                "timetable_slot_id": slot["id"],
                "class_id": slot["class_id"],
                "day": day_abbr,
                "period_number": slot["period_number"],
                "subject": slot["subject"],
                "original_teacher_id": teacher_id,
                "substitute_teacher_id": None,
                "status": "pending",
            }
            res = supabase.table("leave_coverage").insert(rec).execute()
            total_created += len(res.data or [])
    return {"created": total_created}


@app.get("/api/leave-coverage")
async def get_all_coverage():
    """Return all coverage records with related info."""
    res = supabase.table("leave_coverage").select(
        "*, leave_records(date, duration, leave_type), classes(name), "
        "original_teacher:teachers!leave_coverage_original_teacher_id_fkey(name), "
        "substitute_teacher:teachers!leave_coverage_substitute_teacher_id_fkey(name)"
    ).order("created_at", desc=True).execute()
    return res.data


@app.post("/api/leave-coverage/resolve")
async def resolve_coverage(body: CoverageResolveRequest):
    """
    Assign a substitute teacher to a coverage slot:
    1. Update leave_coverage status -> resolved + set substitute_teacher_id
    2. Update the actual timetable_slot teacher_id for that day
       (we store a note that this is a temp override — the slot is modified directly)
    """
    # Fetch coverage record
    cov_res = supabase.table("leave_coverage").select("*").eq("id", body.coverage_id).single().execute()
    cov = cov_res.data
    if not cov:
        raise HTTPException(status_code=404, detail="Coverage record not found")

    # Update timetable slot teacher
    supabase.table("timetable_slots").update(
        {"teacher_id": body.substitute_teacher_id}
    ).eq("id", cov["timetable_slot_id"]).execute()

    # Mark coverage resolved
    res = supabase.table("leave_coverage").update({
        "substitute_teacher_id": body.substitute_teacher_id,
        "status": "resolved",
    }).eq("id", body.coverage_id).execute()

    return res.data


@app.post("/api/leave-coverage/ignore")
async def ignore_coverage(body: CoverageIgnoreRequest):
    """Mark a coverage record as ignored (past date, no action needed)."""
    res = supabase.table("leave_coverage").update(
        {"status": "ignored"}
    ).eq("id", body.coverage_id).execute()
    return res.data


@app.get("/api/leave-coverage/pending-count")
async def get_pending_coverage_count():
    """Count of unresolved (pending) coverage records — for dashboard badge."""
    res = supabase.table("leave_coverage").select("id", count="exact").eq("status", "pending").execute()
    return {"count": res.count or 0}


@app.get("/api/leave-coverage/substitute-suggestions/{coverage_id}")
async def get_substitute_suggestions(coverage_id: str):
    """
    Return teachers sorted by suitability:
    1. Same-subject teachers (from teaching_assignments) who are NOT on leave that day
    2. All other available teachers
    Excludes the original teacher.
    """
    from datetime import datetime

    cov_res = supabase.table("leave_coverage").select("*").eq("id", coverage_id).single().execute()
    cov = cov_res.data
    if not cov:
        raise HTTPException(status_code=404, detail="Coverage not found")

    leave_res = supabase.table("leave_records").select("date").eq("id", cov["leave_record_id"]).single().execute()
    leave_date = leave_res.data["date"] if leave_res.data else None

    # Get all active teachers except original
    teachers_res = supabase.table("teachers").select("id, name, subject_expertise, max_periods_per_day").eq("is_active", True).execute()
    all_teachers = [t for t in (teachers_res.data or []) if t["id"] != cov["original_teacher_id"]]

    # Teachers on leave that same date
    on_leave_ids = set()
    if leave_date:
        leave_res2 = supabase.table("leave_records").select("teacher_id").eq("date", leave_date).execute()
        on_leave_ids = {r["teacher_id"] for r in (leave_res2.data or [])}

    # Teachers who teach the same subject (by assignment or expertise)
    same_subj_res = supabase.table("teaching_assignments").select("teacher_id").eq("subject", cov["subject"]).execute()
    same_subj_ids = {r["teacher_id"] for r in (same_subj_res.data or [])}

    # Teachers who teach this class (preferred)
    class_assign_res = supabase.table("teaching_assignments").select("teacher_id").eq("class_id", cov["class_id"]).execute()
    class_teacher_ids = {r["teacher_id"] for r in (class_assign_res.data or [])}

    # How many timetable periods each teacher already has on that day-of-week
    # (to check against max_periods_per_day)
    day_of_week = cov["day"]  # e.g. "Wednesday"
    all_slots_res = supabase.table("timetable_slots").select("teacher_id, day").execute()
    periods_on_day: dict = {}
    for slot in (all_slots_res.data or []):
        if slot["day"] == day_of_week and slot["teacher_id"]:
            tid = slot["teacher_id"]
            periods_on_day[tid] = periods_on_day.get(tid, 0) + 1

    # How many periods each teacher already teaches THIS class per week
    class_slots_res = supabase.table("timetable_slots").select("teacher_id").eq("class_id", cov["class_id"]).execute()
    periods_in_class: dict = {}
    for slot in (class_slots_res.data or []):
        if slot["teacher_id"]:
            tid = slot["teacher_id"]
            periods_in_class[tid] = periods_in_class.get(tid, 0) + 1

    # Max periods/week for this subject in this class
    subj_config_res = supabase.table("class_subjects").select("periods_per_week").eq("class_id", cov["class_id"]).eq("subject", cov["subject"]).execute()
    subj_max_per_week = subj_config_res.data[0]["periods_per_week"] if subj_config_res.data else None

    result = []
    for t in all_teachers:
        tid = t["id"]
        is_on_leave = tid in on_leave_ids
        teaches_subject = tid in same_subj_ids or cov["subject"] in (t.get("subject_expertise") or [])
        teaches_this_class = tid in class_teacher_ids

        # Overload check: periods on that day vs max_periods_per_day
        current_day_periods = periods_on_day.get(tid, 0)
        max_day = t.get("max_periods_per_day") or 6
        overloaded_day = current_day_periods >= max_day

        # Weekly class cap check: if teacher already at or above periods_per_week for this subject/class
        current_class_periods = periods_in_class.get(tid, 0)
        overloaded_class = subj_max_per_week is not None and current_class_periods >= subj_max_per_week

        unavailable = is_on_leave or overloaded_day or overloaded_class

        result.append({
            **t,
            "teaches_subject": teaches_subject,
            "teaches_this_class": teaches_this_class,
            "is_on_leave": is_on_leave,
            "overloaded_day": overloaded_day,
            "overloaded_class": overloaded_class,
            "unavailable": unavailable,
            "current_day_periods": current_day_periods,
            "max_periods_per_day": max_day,
        })

    # Sort: unavailable last, then prefer same-subject + same-class, then alphabetical
    result.sort(key=lambda t: (
        t["unavailable"],
        not t["teaches_subject"],
        not t["teaches_this_class"],
        t["name"]
    ))
    return result

# ---- Teacher Load ----

@app.get("/api/teacher-load")
async def get_teacher_load():
    res = supabase.table("teacher_weekly_load").select("*").order("total_periods_per_week", desc=True).execute()
    return res.data

# ---- Dashboard Stats ----

@app.get("/api/dashboard/stats")
async def get_dashboard_stats():
    from datetime import date
    today = date.today().isoformat()

    teachers_res = supabase.table("teachers").select("id", count="exact").eq("is_active", True).execute()
    leaves_today_res = supabase.table("leave_records").select("*, teachers(name)").eq("date", today).execute()
    classes_res = supabase.table("classes").select("id", count="exact").execute()
    conflicts_res = supabase.table("timetable_conflicts").select("*").execute()

    # Teachers nearing quota exhaustion
    balance_res = supabase.table("teacher_leave_balance").select("*").execute()
    alerts = []
    for b in balance_res.data:
        if b["emergency_remaining"] <= 2 and b["emergency_remaining"] > 0:
            alerts.append(f"{b['teacher_name']} has only {b['emergency_remaining']} emergency leave(s) remaining")
        if b["earned_remaining"] <= 1 and b["earned_remaining"] > 0:
            alerts.append(f"{b['teacher_name']} has only {b['earned_remaining']} earned leave(s) remaining")

    return {
        "total_teachers": teachers_res.count or 0,
        "teachers_on_leave_today": len(leaves_today_res.data),
        "leaves_today": leaves_today_res.data,
        "total_classes": classes_res.count or 0,
        "total_conflicts": len(conflicts_res.data),
        "conflicts": conflicts_res.data,
        "alerts": alerts,
        "leave_balances": balance_res.data
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
