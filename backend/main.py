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
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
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
async def generate_timetable(class_id: str):
    # Get school config
    config_res = supabase.table("school_config").select("*").limit(1).single().execute()
    config = config_res.data

    # Get breaks
    breaks_res = supabase.table("breaks").select("*").execute()
    break_periods = {b["after_period"] for b in breaks_res.data}

    # Get class subjects
    subjects_res = supabase.table("class_subjects").select("*").eq("class_id", class_id).execute()
    subjects = subjects_res.data

    if not subjects:
        raise HTTPException(status_code=400, detail="No subjects configured for this class")

    # Get teaching assignments for this class
    assignments_res = supabase.table("teaching_assignments").select("*, teachers(name)").eq("class_id", class_id).execute()
    subject_teacher_map = {a["subject"]: a["teacher_id"] for a in assignments_res.data}

    # Get all existing timetable slots for assigned teachers (to avoid conflicts)
    teacher_ids = list(subject_teacher_map.values())
    teacher_busy = {}
    if teacher_ids:
        for tid in teacher_ids:
            busy_res = supabase.table("timetable_slots").select("day, period_number").eq("teacher_id", tid).neq("class_id", class_id).execute()
            teacher_busy[tid] = {(s["day"], s["period_number"]) for s in busy_res.data}

    school_days = config["school_days"]
    periods_per_day = config["periods_per_day"]

    # Build subject pool
    subject_pool = []
    for s in subjects:
        subject_pool.extend([s["subject"]] * s["periods_per_week"])

    # Available slots (excluding break periods - but breaks are AFTER period, so all period numbers are valid)
    available_slots = []
    for day in school_days:
        for period in range(1, periods_per_day + 1):
            available_slots.append((day, period))

    if len(subject_pool) > len(available_slots):
        raise HTTPException(status_code=400, detail="Too many subject periods for available slots")

    # Shuffle and distribute with soft constraints
    random.shuffle(available_slots)
    slots_to_insert = []

    # Group subjects by name for even distribution
    subject_periods = {}
    for s in subjects:
        subject_periods[s["subject"]] = s["periods_per_week"]

    # Try to distribute evenly across days
    day_slots = {day: [] for day in school_days}
    for day, period in available_slots:
        day_slots[day].append(period)
    for day in day_slots:
        day_slots[day].sort()

    assigned = []
    remaining_subjects = list(subject_pool)
    random.shuffle(remaining_subjects)

    # Round-robin across days
    day_index = 0
    day_list = list(school_days)
    day_period_index = {day: 0 for day in school_days}
    used_slots = set()

    for subj in remaining_subjects:
        placed = False
        attempts = 0
        start_day = day_index

        while attempts < len(day_list) * periods_per_day:
            current_day = day_list[day_index % len(day_list)]
            slots_for_day = day_slots[current_day]

            for pi, period in enumerate(slots_for_day):
                slot_key = (current_day, period)
                if slot_key in used_slots:
                    continue

                # Check teacher availability
                teacher_id = subject_teacher_map.get(subj)
                if teacher_id and slot_key in teacher_busy.get(teacher_id, set()):
                    continue

                # Soft constraint: avoid same subject in consecutive periods
                prev_slot = (current_day, period - 1)
                prev_assigned = next((s for s in assigned if s[0] == current_day and s[1] == period - 1), None)
                if prev_assigned and prev_assigned[2] == subj and attempts < len(day_list):
                    day_index = (day_index + 1) % len(day_list)
                    attempts += 1
                    continue

                used_slots.add(slot_key)
                assigned.append((current_day, period, subj))
                slots_to_insert.append({
                    "class_id": class_id,
                    "day": current_day,
                    "period_number": period,
                    "subject": subj,
                    "teacher_id": teacher_id
                })
                placed = True
                break

            if placed:
                day_index = (day_index + 1) % len(day_list)
                break
            day_index = (day_index + 1) % len(day_list)
            attempts += 1

        if not placed:
            # Fallback: place in any available slot
            for day in school_days:
                for period in day_slots[day]:
                    if (day, period) not in used_slots:
                        used_slots.add((day, period))
                        teacher_id = subject_teacher_map.get(subj)
                        slots_to_insert.append({
                            "class_id": class_id,
                            "day": day,
                            "period_number": period,
                            "subject": subj,
                            "teacher_id": teacher_id
                        })
                        placed = True
                        break
                if placed:
                    break

    # Clear existing timetable for this class
    supabase.table("timetable_slots").delete().eq("class_id", class_id).execute()

    # Insert new timetable
    if slots_to_insert:
        res = supabase.table("timetable_slots").insert(slots_to_insert).execute()
        return {"message": f"Generated {len(slots_to_insert)} slots", "data": res.data}

    return {"message": "No slots generated", "data": []}

# ---- Conflicts ----

@app.get("/api/conflicts")
async def get_conflicts():
    res = supabase.table("timetable_conflicts").select("*").execute()
    return res.data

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
