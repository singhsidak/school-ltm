import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  Clock,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Wand2,
  X,
  BookOpen,
  GraduationCap,
  Check,
  AlertCircle,
  ChevronDown,
  ArrowRight,
} from 'lucide-react'

const FALLBACK_SUBJECTS = [
  'Math', 'Science', 'English', 'Hindi', 'Social Studies',
  'Computer', 'Art', 'Music', 'PE', 'Sanskrit'
]

const DEFAULT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// ─── Toast Component ───────────────────────────────────────────────
function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000)
    return () => clearTimeout(timer)
  }, [onClose])

  return (
    <div className={`fixed top-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${
      type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
    }`}>
      {type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
      {message}
      <button onClick={onClose} className="ml-2 hover:opacity-75"><X className="w-4 h-4" /></button>
    </div>
  )
}

// ─── Preview Modal ────────────────────────────────────────────────
function PreviewModal({ previewData, classSubjects, mainSubjects, days, periodsPerDay, breaks, keepManual, onKeepManualChange, onConfirm, onRegenerate, onCancel, confirming, generating, teacherAssignments, allClassSlots, classId }) {
  const { skipped, warnings } = previewData
  const [editableSlots, setEditableSlots] = useState(previewData.slots)
  const [activeCell, setActiveCell] = useState(null) // { day, period }

  // Sync when previewData.slots changes (e.g. after regenerate)
  useEffect(() => { setEditableSlots(previewData.slots) }, [previewData.slots])

  const subjectNames = classSubjects.map(cs => cs.subject)
  const [validationError, setValidationError] = useState(null)

  function getSlot(day, period) {
    return editableSlots.find(s => s.day === day && s.period_number === period)
  }

  function getBreakAfter(period) {
    return breaks.find(b => b.after_period === period)
  }

  // Returns an error string if placing subject in (day, period) violates constraints, else null
  function validatePlacement(day, period, subject, slots) {
    // Exclude the current cell from counts (we're replacing it)
    const otherSlots = slots.filter(s => !(s.day === day && s.period_number === period))

    // Main subjects allow max 2/day, others max 1/day
    const maxPerDay = mainSubjects.includes(subject) ? 2 : 1
    const countOnDay = otherSlots.filter(s => s.day === day && s.subject === subject).length
    if (countOnDay >= maxPerDay) {
      return `${subject} already has ${countOnDay} period(s) on ${day} (max ${maxPerDay} per day${maxPerDay === 1 ? ' — not a main subject' : ''})`
    }

    // Check periods_per_week limit from class_subjects config
    const subjectConfig = classSubjects.find(cs => cs.subject === subject)
    if (subjectConfig?.periods_per_week) {
      const countInWeek = otherSlots.filter(s => s.subject === subject).length
      if (countInWeek >= subjectConfig.periods_per_week) {
        return `${subject} already has ${countInWeek}/${subjectConfig.periods_per_week} periods this week (limit reached)`
      }
    }

    // Teacher checks
    const assignment = (teacherAssignments || []).find(a => a.subject === subject)
    if (assignment?.teacher_id) {
      const tid = assignment.teacher_id
      const teacherName = assignment.teachers?.name || 'This teacher'

      // Max periods per day for teacher (count across THIS class's editable slots)
      const teacherDayCount = otherSlots.filter(s => {
        const a2 = (teacherAssignments || []).find(a => a.subject === s.subject)
        return a2?.teacher_id === tid && s.day === day
      }).length
      const maxPpd = assignment.teachers?.max_periods_per_day || 999
      if (teacherDayCount >= maxPpd) {
        return `${teacherName} already has ${teacherDayCount} period(s) on ${day} (max ${maxPpd}/day)`
      }

      // Cross-class: teacher already assigned to another class at this day+period
      const conflict = (allClassSlots || []).find(s =>
        s.teacher_id === tid && s.day === day && s.period_number === period && s.class_id !== classId
      )
      if (conflict) {
        return `${teacherName} already has a class on ${day} Period ${period} (another class)`
      }
    }

    return null
  }

  function handleCellClick(day, period) {
    const key = `${day}-${period}`
    setValidationError(null)
    setActiveCell(prev => (prev === key ? null : key))
  }

  function handlePickSubject(day, period, subject) {
    if (subject === null) {
      setEditableSlots(prev => prev.filter(s => !(s.day === day && s.period_number === period)))
      setActiveCell(null)
      setValidationError(null)
      return
    }

    // Validate before applying
    const err = validatePlacement(day, period, subject, editableSlots)
    if (err) {
      setValidationError(err)
      return
    }

    const existing = editableSlots.find(s => s.day === day && s.period_number === period)
    if (existing) {
      setEditableSlots(prev => prev.map(s =>
        s.day === day && s.period_number === period ? { ...s, subject } : s
      ))
    } else {
      const template = editableSlots[0] || previewData.slots[0]
      setEditableSlots(prev => [...prev, { ...template, day, period_number: period, subject, teacher_id: null }])
    }
    setActiveCell(null)
    setValidationError(null)
  }

  // Which subjects are blocked for a given (day, period) cell
  // Returns Map<subject, errorString> for all blocked subjects
  function getBlockedSubjects(day, period) {
    const blocked = new Map()
    subjectNames.forEach(subj => {
      const err = validatePlacement(day, period, subj, editableSlots)
      if (err) blocked.set(subj, err)
    })
    return blocked
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setActiveCell(null)}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Preview Generated Timetable</h2>
            <p className="text-xs text-gray-500 mt-0.5">Click any cell to edit · Review before saving — this has not been applied yet</p>
          </div>
          <button onClick={onCancel} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        {/* Warnings */}
        {(warnings?.length > 0 || skipped?.length > 0) && (
          <div className="px-6 py-3 bg-amber-50 border-b border-amber-200 space-y-1">
            {warnings?.map((w, i) => (
              <p key={i} className="text-xs text-amber-700 flex items-center gap-1"><AlertCircle className="w-3 h-3 shrink-0" />{w}</p>
            ))}
            {skipped?.map((s, i) => (
              <p key={i} className="text-xs text-red-600 flex items-center gap-1"><AlertCircle className="w-3 h-3 shrink-0" />Could not place <strong>{s.subject}</strong>: {s.reason}</p>
            ))}
          </div>
        )}

        {/* Keep manual checkbox */}
        <div className="px-6 py-3 border-b border-gray-100 flex items-center gap-2">
          <input
            id="keep-manual"
            type="checkbox"
            checked={keepManual}
            onChange={e => onKeepManualChange(e.target.checked)}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <label htmlFor="keep-manual" className="text-sm text-gray-700">Keep manually placed slots (only fill empty slots)</label>
          {keepManual && <span className="text-xs text-blue-600 ml-1">— regenerating with this option…</span>}
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-auto px-6 py-4">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50">
                <th className="px-3 py-2 text-left font-medium text-gray-500 border-b border-r border-gray-200 w-16">Period</th>
                {days.map(day => (
                  <th key={day} className="px-3 py-2 text-center font-medium text-gray-500 border-b border-r border-gray-200 last:border-r-0">{day}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: periodsPerDay }, (_, i) => i + 1).flatMap(period => {
                const breakInfo = getBreakAfter(period - 1)
                const rows = []
                if (breakInfo) {
                  rows.push(
                    <tr key={`break-${breakInfo.id}`} className="bg-gray-100">
                      <td colSpan={days.length + 1} className="px-3 py-1.5 text-center text-xs font-medium text-gray-500 border-b border-gray-200">
                        {breakInfo.label} ({breakInfo.duration_minutes} min)
                      </td>
                    </tr>
                  )
                }
                rows.push(
                  <tr key={`period-${period}`}>
                    <td className="px-3 py-2 font-medium text-gray-600 border-b border-r border-gray-200 text-center text-xs">P{period}</td>
                    {days.map(day => {
                      const slot = getSlot(day, period)
                      const cellKey = `${day}-${period}`
                      const isOpen = activeCell === cellKey
                      return (
                        <td key={cellKey} className="px-2 py-2 border-b border-r border-gray-200 last:border-r-0 text-center">
                          <div className="relative">
                            <button
                              onClick={() => handleCellClick(day, period)}
                              className={`w-full text-xs rounded px-1 py-1 transition-colors ${
                                slot
                                  ? 'font-medium text-gray-800 bg-blue-50 hover:bg-blue-100'
                                  : 'text-gray-300 hover:bg-gray-50 hover:text-gray-400'
                              } ${isOpen ? 'ring-2 ring-blue-400' : ''}`}
                            >
                              {slot ? slot.subject : '--'}
                            </button>
                            {isOpen && (() => {
                              const blocked = getBlockedSubjects(day, period)
                              return (
                                <div className="absolute z-10 top-full left-1/2 -translate-x-1/2 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[160px] py-1 text-left">
                                  {validationError && (
                                    <div className="px-3 py-1.5 text-xs text-red-600 bg-red-50 border-b border-red-100 flex items-center gap-1">
                                      <AlertCircle className="w-3 h-3 shrink-0" />{validationError}
                                    </div>
                                  )}
                                  {subjectNames.map(subj => {
                                    const isBlocked = blocked.has(subj)
                                    const isCurrent = slot?.subject === subj
                                    return (
                                      <button
                                        key={subj}
                                        onClick={() => !isBlocked && handlePickSubject(day, period, subj)}
                                        title={isBlocked ? blocked.get(subj) : undefined}
                                        className={`w-full px-3 py-1.5 text-xs text-left transition-colors flex items-center justify-between gap-2 ${
                                          isCurrent
                                            ? 'bg-blue-50 text-blue-700 font-medium'
                                            : isBlocked
                                            ? 'text-gray-300 cursor-not-allowed'
                                            : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700'
                                        }`}
                                      >
                                        {subj}
                                        {isBlocked && <span className="text-[10px] text-gray-300">max</span>}
                                      </button>
                                    )
                                  })}
                                  {slot && (
                                    <>
                                      <div className="border-t border-gray-100 my-1" />
                                      <button
                                        onClick={() => handlePickSubject(day, period, null)}
                                        className="w-full px-3 py-1.5 text-xs text-left text-red-500 hover:bg-red-50 transition-colors"
                                      >
                                        Clear slot
                                      </button>
                                    </>
                                  )}
                                </div>
                              )
                            })()}
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                )
                return rows
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200">
          <div className="text-xs text-gray-500 space-y-0.5">
            <p>{editableSlots.length} of {periodsPerDay * days.length} slots filled</p>
            {periodsPerDay * days.length - editableSlots.length > 0 && (
              <p className="text-amber-600">
                {periodsPerDay * days.length - editableSlots.length} slot(s) empty — total periods/week across subjects is less than available slots
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onCancel} className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
            <button
              onClick={onRegenerate}
              disabled={generating}
              className="flex items-center gap-2 px-4 py-2 text-sm text-blue-600 border border-blue-300 rounded-lg hover:bg-blue-50 disabled:opacity-50"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              Regenerate
            </button>
            <button
              onClick={() => onConfirm(editableSlots)}
              disabled={confirming || editableSlots.length === 0}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {confirming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Confirm & Save
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Missing Teacher Warning Modal ────────────────────────────────
function MissingTeacherModal({ subjects, onCancel }) {
  const navigate = useNavigate()
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-start gap-3 mb-4">
          <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-semibold text-gray-900">Missing Teacher Assignments</h3>
            <p className="text-sm text-gray-500 mt-1">The following subjects have no teacher assigned. Slots will be created without a teacher.</p>
          </div>
        </div>
        <ul className="mb-5 space-y-1">
          {subjects.map(s => (
            <li key={s} className="text-sm text-amber-700 bg-amber-50 rounded px-3 py-1.5">{s}</li>
          ))}
        </ul>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={() => navigate('/assignments')} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700">Go to Assignments</button>
        </div>
      </div>
    </div>
  )
}

// ─── Tab 1: Timetable Grid ────────────────────────────────────────
function TimetableGrid() {
  const navigate = useNavigate()
  const [config, setConfig] = useState(null)
  const [breaks, setBreaks] = useState([])
  const [classes, setClasses] = useState([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [slots, setSlots] = useState([])
  const [classSubjects, setClassSubjects] = useState([])
  const [assignments, setAssignments] = useState([])
  const [allClassSlots, setAllClassSlots] = useState([]) // slots across ALL classes for teacher conflict check
  const [coverageMap, setCoverageMap] = useState({}) // key: "day-period" -> coverage record
  const [unsolvedConflictSet, setUnsolvedConflictSet] = useState(new Set()) // key: "day-period" with no substitute
  const [conflictLeaveMap, setConflictLeaveMap] = useState({}) // key: "day-period" -> { teacherName, leaveType, leaveDate }
  const [editMode, setEditMode] = useState(false)
  const [coveragePopup, setCoveragePopup] = useState(null) // coverage record to show in popup
  const [liveValidationError, setLiveValidationError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [activeCell, setActiveCell] = useState(null) // { day, period }
  const [toast, setToast] = useState(null)
  const [previewData, setPreviewData] = useState(null)   // preview modal data
  const [keepManual, setKeepManual] = useState(false)    // keep existing slots option
  const [missingTeachers, setMissingTeachers] = useState(null) // warning modal

  useEffect(() => {
    fetchInitialData()
  }, [])

  useEffect(() => {
    if (selectedClassId) {
      fetchClassData(selectedClassId)
    }
  }, [selectedClassId])

  async function fetchInitialData() {
    setLoading(true)
    try {
      const [configRes, breaksRes, classesRes, allSlotsRes] = await Promise.all([
        supabase.from('school_config').select('*').limit(1).single(),
        supabase.from('breaks').select('*').order('after_period'),
        supabase.from('classes').select('*').order('sort_order'),
        supabase.from('timetable_slots').select('class_id, day, period_number, teacher_id'),
      ])
      setConfig(configRes.data)
      setBreaks(breaksRes.data || [])
      setClasses(classesRes.data || [])
      setAllClassSlots(allSlotsRes.data || [])
      if (classesRes.data?.length > 0) {
        setSelectedClassId(classesRes.data[0].id)
      }
    } catch (err) {
      console.error('Error fetching initial data:', err)
    } finally {
      setLoading(false)
    }
  }

  async function fetchClassData(classId) {
    try {
      const [slotsRes, subjectsRes, assignmentsRes, resolvedCovRes, allSlotsRes, pendingCovRes] = await Promise.all([
        supabase.from('timetable_slots').select('*, teachers(name)').eq('class_id', classId),
        supabase.from('class_subjects').select('*').eq('class_id', classId),
        supabase.from('teaching_assignments').select('*, teachers(name, max_periods_per_day)').eq('class_id', classId),
        supabase.from('leave_coverage').select('*, original_teacher:teachers!leave_coverage_original_teacher_id_fkey(name), substitute_teacher:teachers!leave_coverage_substitute_teacher_id_fkey(name), leave_records(duration, leave_type, date)').eq('class_id', classId).eq('status', 'resolved'),
        supabase.from('timetable_slots').select('class_id, day, period_number, teacher_id'),
        supabase.from('leave_coverage').select('*, original_teacher:teachers!leave_coverage_original_teacher_id_fkey(name), leave_records(duration, leave_type, date)').eq('class_id', classId).eq('status', 'pending'),
      ])

      const fetchedSlots = slotsRes.data || []
      const resolvedCoverage = resolvedCovRes.data || []
      const pendingCoverage = pendingCovRes.data || []

      setSlots(fetchedSlots)
      setClassSubjects(subjectsRes.data || [])
      setAssignments(assignmentsRes.data || [])
      setAllClassSlots(allSlotsRes.data || [])

      // Resolved coverage: amber highlight (sub assigned)
      setCoverageMap(Object.fromEntries(resolvedCoverage.map(c => [`${c.day}-${c.period_number}`, c])))

      // Pending coverage: red highlight (no sub yet) — comes directly from leave_coverage table
      const conflicts = new Set()
      const newConflictLeaveMap = {}
      pendingCoverage.forEach(c => {
        const key = `${c.day}-${c.period_number}`
        conflicts.add(key)
        newConflictLeaveMap[key] = {
          teacherName: c.original_teacher?.name || '',
          leaveType: c.leave_records?.leave_type || '',
          leaveDate: c.leave_records?.date || '',
          duration: c.leave_records?.duration || '',
        }
      })
      setUnsolvedConflictSet(conflicts)
      setConflictLeaveMap(newConflictLeaveMap)
    } catch (err) {
      console.error('Error fetching class data:', err)
    }
  }

  function getSlot(day, period) {
    return slots.find(s => s.day === day && s.period_number === period)
  }

  function getBreakAfter(period) {
    return breaks.find(b => b.after_period === period)
  }

  function validateLiveEdit(day, period, subject) {
    const mainSubjects = new Set(config?.main_subjects || [])
    // Exclude the current cell
    const otherSlots = slots.filter(s => !(s.day === day && s.period_number === period))

    // Per-day subject limit
    const maxPerDay = mainSubjects.has(subject) ? 2 : 1
    const countOnDay = otherSlots.filter(s => s.day === day && s.subject === subject).length
    if (countOnDay >= maxPerDay) {
      return `${subject} already has ${countOnDay} period(s) on ${day} (max ${maxPerDay}/day${maxPerDay === 1 ? ' — not a main subject' : ''})`
    }

    // Per-week subject limit
    const subjectConfig = classSubjects.find(cs => cs.subject === subject)
    if (subjectConfig?.periods_per_week) {
      const countInWeek = otherSlots.filter(s => s.subject === subject).length
      if (countInWeek >= subjectConfig.periods_per_week) {
        return `${subject} already has ${countInWeek}/${subjectConfig.periods_per_week} periods this week (limit reached)`
      }
    }

    // Teacher checks
    const assignment = assignments.find(a => a.subject === subject)
    if (assignment?.teacher_id) {
      const tid = assignment.teacher_id
      const teacherName = assignment.teachers?.name || 'This teacher'
      const maxPpd = assignment.teachers?.max_periods_per_day || 999

      // Count teacher's periods on this day across ALL subjects for this class
      const teacherDayCount = otherSlots.filter(s => {
        const a2 = assignments.find(a => a.subject === s.subject)
        return a2?.teacher_id === tid && s.day === day
      }).length
      if (teacherDayCount >= maxPpd) {
        return `${teacherName} already has ${teacherDayCount} period(s) on ${day} (max ${maxPpd}/day)`
      }

      // Cross-class: teacher already booked at this day+period in another class
      const conflict = allClassSlots.find(s =>
        s.teacher_id === tid && s.day === day && s.period_number === period && s.class_id !== selectedClassId
      )
      if (conflict) {
        return `${teacherName} already has a class on ${day} Period ${period} in another class`
      }
    }

    return null
  }

  async function handleClearSlot(day, period) {
    setActiveCell(null)
    const { error } = await supabase
      .from('timetable_slots')
      .delete()
      .eq('class_id', selectedClassId)
      .eq('day', day)
      .eq('period_number', period)
    if (error) {
      setToast({ message: 'Failed to clear slot', type: 'error' })
      return
    }
    await fetchClassData(selectedClassId)
  }

  async function handleSelectSubject(day, period, subject) {
    const err = validateLiveEdit(day, period, subject)
    if (err) {
      setLiveValidationError({ day, period, message: err })
      return
    }
    setLiveValidationError(null)
    setActiveCell(null)
    const assignment = assignments.find(a => a.subject === subject)
    const teacher_id = assignment?.teacher_id || null

    const { error } = await supabase
      .from('timetable_slots')
      .upsert(
        { class_id: selectedClassId, day, period_number: period, subject, teacher_id },
        { onConflict: 'class_id,day,period_number' }
      )
      .select('*, teachers(name)')

    if (error) {
      setToast({ message: 'Failed to update slot', type: 'error' })
      return
    }

    await fetchClassData(selectedClassId)
    setToast({ message: `Set ${subject} for ${day} Period ${period}`, type: 'success' })
  }

  async function doGenerate(keepExisting) {
    setGenerating(true)
    try {
      const body = { keep_existing: keepExisting }
      if (keepExisting) {
        body.existing_slots = slots.map(s => ({
          class_id: s.class_id,
          day: s.day,
          period_number: s.period_number,
          subject: s.subject,
          teacher_id: s.teacher_id,
        }))
      }
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/timetable/generate/` + selectedClassId, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Generation failed')
      }
      const data = await res.json()
      // If keeping manual, merge existing slots + new generated slots for preview
      if (keepExisting) {
        const existingSlotObjs = slots.map(s => ({
          class_id: s.class_id, day: s.day, period_number: s.period_number,
          subject: s.subject, teacher_id: s.teacher_id,
        }))
        setPreviewData({ ...data, slots: [...existingSlotObjs, ...data.slots] })
      } else {
        setPreviewData(data)
      }
    } catch (err) {
      setToast({ message: err.message || 'Failed to generate timetable', type: 'error' })
    } finally {
      setGenerating(false)
    }
  }

  function handleAutoGenerate() {
    if (!selectedClassId) return
    // Improvement 7: pre-flight check for missing teacher assignments
    const unassigned = classSubjects
      .filter(cs => !assignments.find(a => a.subject === cs.subject))
      .map(cs => cs.subject)
    if (unassigned.length > 0) {
      setMissingTeachers(unassigned)
    } else {
      doGenerate(keepManual)
    }
  }

  async function handleConfirmPreview(editedSlots) {
    if (!previewData) return
    setConfirming(true)
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/timetable/confirm/` + selectedClassId, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slots: editedSlots ?? previewData.slots }),
      })
      if (!res.ok) throw new Error('Failed to save timetable')
      setPreviewData(null)
      await fetchClassData(selectedClassId)
      const skippedCount = previewData.skipped?.length || 0
      setToast({
        message: skippedCount > 0
          ? `Timetable saved. ${skippedCount} subject(s) could not be placed.`
          : 'Timetable generated and saved successfully',
        type: skippedCount > 0 ? 'error' : 'success',
      })
    } catch (err) {
      setToast({ message: err.message || 'Failed to save timetable', type: 'error' })
    } finally {
      setConfirming(false)
    }
  }

  function handleKeepManualChange(val) {
    setKeepManual(val)
    doGenerate(val)
  }

  async function handleClearTimetable() {
    if (!selectedClassId) return
    if (!window.confirm('Are you sure you want to clear the entire timetable for this class?')) return
    setClearing(true)
    try {
      const { error } = await supabase.from('timetable_slots').delete().eq('class_id', selectedClassId)
      if (error) throw error
      setSlots([])
      setToast({ message: 'Timetable cleared', type: 'success' })
    } catch (err) {
      setToast({ message: 'Failed to clear timetable', type: 'error' })
    } finally {
      setClearing(false)
    }
  }

  const days = (config?.school_days?.length ? config.school_days : null) ?? DEFAULT_DAYS
  const periodsPerDay = config?.periods_per_day || 8

  // Compute dates for the current week keyed by day abbreviation
  const weekDates = (() => {
    const today = new Date()
    const dow = today.getDay() // 0=Sun
    const monday = new Date(today)
    monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1))
    const abbrs = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    const map = {}
    abbrs.forEach((abbr, i) => {
      const d = new Date(monday)
      d.setDate(monday.getDate() + i)
      map[abbr] = d.getDate()
    })
    return map
  })()

  // Full ISO dates for the current week keyed by day abbreviation (for leave lookup)
  const weekISODates = (() => {
    const today = new Date()
    const dow = today.getDay()
    const monday = new Date(today)
    monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1))
    const abbrs = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    const map = {}
    abbrs.forEach((abbr, i) => {
      const d = new Date(monday)
      d.setDate(monday.getDate() + i)
      map[abbr] = d.toISOString().slice(0, 10)
    })
    return map
  })()

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Missing teacher warning modal */}
      {missingTeachers && (
        <MissingTeacherModal
          subjects={missingTeachers}
          onCancel={() => setMissingTeachers(null)}
        />
      )}

      {/* Preview modal */}
      {previewData && (
        <PreviewModal
          previewData={previewData}
          classSubjects={classSubjects}
          mainSubjects={config?.main_subjects || []}
          days={days}
          periodsPerDay={periodsPerDay}
          breaks={breaks}
          keepManual={keepManual}
          onKeepManualChange={handleKeepManualChange}
          onConfirm={handleConfirmPreview}
          onRegenerate={() => doGenerate(keepManual)}
          onCancel={() => setPreviewData(null)}
          confirming={confirming}
          generating={generating}
          teacherAssignments={assignments}
          allClassSlots={allClassSlots}
          classId={selectedClassId}
        />
      )}

      {/* Controls */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700">Class:</label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          >
            {classes.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setEditMode(m => !m); setActiveCell(null) }}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${
              editMode
                ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            <Pencil className="w-4 h-4" />
            {editMode ? 'Editing — Click to Exit' : 'Edit Timetable'}
          </button>
          <button
            onClick={handleAutoGenerate}
            disabled={generating || !selectedClassId}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            Auto-Generate
          </button>
          <button
            onClick={handleClearTimetable}
            disabled={clearing || !selectedClassId}
            className="flex items-center gap-2 px-4 py-2 border border-red-300 text-red-600 text-sm font-medium rounded-lg hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {clearing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            Clear Timetable
          </button>
        </div>
      </div>

      {/* Grid */}
      {classes.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <GraduationCap className="w-10 h-10 mx-auto mb-3 text-gray-300" />
          <p className="text-sm font-medium">No classes configured yet</p>
          <p className="text-xs text-gray-400 mt-1">Add classes from the Classes tab first</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50">
                <th className="px-4 py-3 text-left font-medium text-gray-500 border-b border-r border-gray-200 w-24">
                  Period
                </th>
                {days.map(day => (
                  <th key={day} className="px-4 py-3 text-center font-medium text-gray-500 border-b border-r border-gray-200 last:border-r-0">
                    <div>{day}</div>
                    <div className="text-xs font-normal text-gray-400">{weekDates[day]}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: periodsPerDay }, (_, i) => i + 1).flatMap(period => {
                const breakInfo = getBreakAfter(period - 1)
                const rows = []

                // Insert break row BEFORE this period if configured
                if (breakInfo) {
                  rows.push(
                    <tr key={`break-${breakInfo.id}`} className="bg-gray-100">
                      <td
                        colSpan={days.length + 1}
                        className="px-4 py-2 text-center text-xs font-medium text-gray-500 border-b border-gray-200"
                      >
                        {breakInfo.label || 'Break'} ({breakInfo.duration_minutes} min)
                      </td>
                    </tr>
                  )
                }

                rows.push(
                  <tr key={`period-${period}`} className="hover:bg-gray-50/50">
                    <td className="px-4 py-3 font-medium text-gray-600 border-b border-r border-gray-200 text-center">
                      P{period}
                    </td>
                    {days.map(day => {
                      const slot = getSlot(day, period)
                      const isActive = activeCell?.day === day && activeCell?.period === period

                      return (
                        <td
                          key={`${day}-${period}`}
                          className="px-2 py-2 border-b border-r border-gray-200 last:border-r-0 relative"
                        >
                          {isActive && editMode ? (
                            <div className="absolute inset-0 z-10 bg-white border-2 border-blue-500 rounded shadow-lg p-1 overflow-auto max-h-56">
                              <div className="flex items-center justify-between mb-1 px-1">
                                <span className="text-xs font-medium text-gray-500">Select Subject</span>
                                <button onClick={() => { setActiveCell(null); setLiveValidationError(null) }}>
                                  <X className="w-3 h-3 text-gray-400" />
                                </button>
                              </div>
                              {liveValidationError?.day === day && liveValidationError?.period === period && (
                                <div className="mx-1 mb-1 px-2 py-1 text-[10px] text-red-600 bg-red-50 rounded border border-red-200 flex items-start gap-1">
                                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                                  {liveValidationError.message}
                                </div>
                              )}
                              {classSubjects.length === 0 ? (
                                <p className="text-xs text-gray-400 px-1">No subjects configured</p>
                              ) : (
                                <div className="space-y-0.5">
                                  {classSubjects.map(cs => {
                                    const blockErr = validateLiveEdit(day, period, cs.subject)
                                    const isCurrent = slot?.subject === cs.subject
                                    return (
                                      <button
                                        key={cs.id}
                                        onClick={() => !blockErr && handleSelectSubject(day, period, cs.subject)}
                                        title={blockErr || undefined}
                                        className={`w-full text-left px-2 py-1.5 text-xs rounded flex items-center justify-between gap-1 transition-colors ${
                                          isCurrent
                                            ? 'bg-blue-50 text-blue-700 font-medium'
                                            : blockErr
                                            ? 'text-gray-300 cursor-not-allowed'
                                            : 'hover:bg-blue-50 hover:text-blue-700 text-gray-700'
                                        }`}
                                      >
                                        <span>{cs.subject}</span>
                                        {blockErr && <span className="text-[9px] text-gray-300 shrink-0">max</span>}
                                      </button>
                                    )
                                  })}
                                  {slot && (
                                    <>
                                      <div className="border-t border-gray-100 my-1" />
                                      <button
                                        onClick={() => { setLiveValidationError(null); handleClearSlot(day, period) }}
                                        className="w-full text-left px-2 py-1.5 text-xs rounded text-red-500 hover:bg-red-50 transition-colors"
                                      >
                                        Clear slot
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : null}

                          {(() => {
                            const coverage = coverageMap[`${day}-${period}`]
                            const isConflict = unsolvedConflictSet.has(`${day}-${period}`)
                            const conflictInfo = conflictLeaveMap[`${day}-${period}`]
                            const isPopupOpen = (coveragePopup != null && coverage != null && coveragePopup?.id === coverage?.id) ||
                              (isConflict && coveragePopup?.conflictKey === `${day}-${period}`)
                            return (
                              <div className="relative">
                                <button
                                  onClick={() => {
                                    if (coverage) { setCoveragePopup(isPopupOpen ? null : coverage); return }
                                    if (isConflict) {
                                      setCoveragePopup(isPopupOpen ? null : { conflictKey: `${day}-${period}` })
                                      return
                                    }
                                    if (editMode) setActiveCell({ day, period })
                                  }}
                                  className={`w-full min-h-[3rem] text-center rounded transition-colors p-1 ${
                                    isConflict
                                      ? 'bg-red-50 hover:bg-red-100 cursor-pointer'
                                      : coverage
                                      ? 'bg-amber-50 hover:bg-amber-100 cursor-pointer'
                                      : editMode
                                      ? 'hover:bg-blue-50 cursor-pointer'
                                      : 'cursor-default'
                                  }`}
                                >
                                  {slot ? (
                                    <div>
                                      <div className="text-xs font-medium text-gray-900">{slot.subject}</div>
                                      {slot.teachers?.name && (
                                        <div className={`text-[10px] mt-0.5 ${isConflict ? 'text-red-500' : coverage ? 'text-amber-600' : 'text-gray-500'}`}>
                                          {slot.teachers.name}
                                          {coverage && <span className="ml-1">(sub)</span>}
                                          {isConflict && <span className="ml-1 font-medium">⚠ No sub</span>}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-gray-300">--</div>
                                  )}
                                </button>

                                {/* Conflict popup: teacher on leave, no sub yet */}
                                {isPopupOpen && isConflict && conflictInfo && (
                                  <div className="absolute z-20 top-full left-1/2 -translate-x-1/2 mt-1 w-64 bg-white border border-red-200 rounded-lg shadow-lg p-3 text-left">
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="text-xs font-semibold text-red-700 uppercase tracking-wide">Teacher on Leave</span>
                                      <button onClick={() => setCoveragePopup(null)} className="text-gray-400 hover:text-gray-600"><X className="w-3 h-3" /></button>
                                    </div>
                                    <p className="text-xs text-gray-700 mb-1">
                                      <span className="font-medium">{conflictInfo.teacherName}</span> is on{' '}
                                      <span className="font-medium capitalize">{conflictInfo.leaveType}</span> leave
                                      {conflictInfo.duration ? ` (${conflictInfo.duration.replace('_', ' ')})` : ''} on{' '}
                                      <span className="font-medium">{conflictInfo.leaveDate}</span>.
                                    </p>
                                    <p className="text-xs text-red-600 mb-2">No substitute assigned yet. This period will be uncovered.</p>
                                    <button
                                      onClick={() => { setCoveragePopup(null); navigate('/leave?tab=coverage') }}
                                      className="flex items-center gap-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 px-2.5 py-1.5 rounded-lg transition-colors w-full justify-center"
                                    >
                                      Assign Substitute <ArrowRight className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}

                                {/* Coverage popup: substitute already assigned */}
                                {isPopupOpen && coverage && !isConflict && (
                                  <div className="absolute z-20 top-full left-1/2 -translate-x-1/2 mt-1 w-56 bg-white border border-amber-200 rounded-lg shadow-lg p-3 text-left">
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="text-xs font-semibold text-amber-700 uppercase tracking-wide">Substitution</span>
                                      <button onClick={() => setCoveragePopup(null)} className="text-gray-400 hover:text-gray-600"><X className="w-3 h-3" /></button>
                                    </div>
                                    <p className="text-xs text-gray-700">
                                      <span className="font-medium">{coverage.substitute_teacher?.name}</span> is covering for{' '}
                                      <span className="font-medium">{coverage.original_teacher?.name}</span>, who is on{' '}
                                      <span className="font-medium">
                                        {coverage.leave_records?.duration === 'full_day' ? 'full day' :
                                         coverage.leave_records?.duration === 'first_half' ? 'first half' : 'second half'}
                                      </span>{' '}
                                      <span className="capitalize">{coverage.leave_records?.leave_type}</span> leave.
                                    </p>
                                  </div>
                                )}
                              </div>
                            )
                          })()}
                        </td>
                      )
                    })}
                  </tr>
                )

                // Insert break row AFTER the last period if configured
                if (period === periodsPerDay) {
                  const lastBreak = getBreakAfter(period)
                  if (lastBreak) {
                    rows.push(
                      <tr key={`break-end-${lastBreak.id}`} className="bg-gray-100">
                        <td
                          colSpan={days.length + 1}
                          className="px-4 py-2 text-center text-xs font-medium text-gray-500"
                        >
                          {lastBreak.label || 'Break'} ({lastBreak.duration_minutes} min)
                        </td>
                      </tr>
                    )
                  }
                }

                return rows
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ─── Tab 2: Classes Manager ───────────────────────────────────────
function ClassesManager() {
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [sortOrder, setSortOrder] = useState(0)
  const [editingId, setEditingId] = useState(null)
  const [editName, setEditName] = useState('')
  const [editSortOrder, setEditSortOrder] = useState(0)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    fetchClasses()
  }, [])

  async function fetchClasses() {
    setLoading(true)
    try {
      const { data, error } = await supabase.from('classes').select('*').order('sort_order')
      if (error) throw error
      setClasses(data || [])
    } catch (err) {
      console.error('Error fetching classes:', err)
    } finally {
      setLoading(false)
    }
  }

  async function handleAdd(e) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      const { error } = await supabase.from('classes').insert({ name: name.trim(), sort_order: sortOrder })
      if (error) throw error
      setName('')
      setSortOrder(0)
      fetchClasses()
      setToast({ message: `Class "${name.trim()}" added`, type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to add class', type: 'error' })
    }
  }

  async function handleUpdate(id) {
    if (!editName.trim()) return
    try {
      const { error } = await supabase
        .from('classes')
        .update({ name: editName.trim(), sort_order: editSortOrder })
        .eq('id', id)
      if (error) throw error
      setEditingId(null)
      fetchClasses()
      setToast({ message: 'Class updated', type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to update class', type: 'error' })
    }
  }

  async function handleDelete(id, className) {
    if (!window.confirm(`Delete class "${className}"? This will also remove related timetable data.`)) return
    try {
      const { error } = await supabase.from('classes').delete().eq('id', id)
      if (error) throw error
      fetchClasses()
      setToast({ message: `Class "${className}" deleted`, type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to delete class', type: 'error' })
    }
  }

  function startEdit(cls) {
    setEditingId(cls.id)
    setEditName(cls.name)
    setEditSortOrder(cls.sort_order || 0)
  }

  return (
    <div className="space-y-4">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Add form */}
      <form onSubmit={handleAdd} className="flex items-end gap-3 flex-wrap">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Class Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Class 1-A"
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Sort Order</label>
          <input
            type="number"
            value={sortOrder === 0 ? '' : sortOrder}
            min="0"
            onChange={(e) => setSortOrder(e.target.value === '' ? 0 : parseInt(e.target.value, 10))}
            placeholder="0"
            className="w-24 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>
        <button
          type="submit"
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </form>

      {/* Classes list */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
          </div>
        ) : classes.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <GraduationCap className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="text-sm font-medium">No classes added yet</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="px-6 py-3 text-left font-medium text-gray-500">Class Name</th>
                <th className="px-6 py-3 text-left font-medium text-gray-500">Sort Order</th>
                <th className="px-6 py-3 text-right font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {classes.map(cls => (
                <tr key={cls.id} className="hover:bg-gray-50">
                  {editingId === cls.id ? (
                    <>
                      <td className="px-6 py-3">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        />
                      </td>
                      <td className="px-6 py-3">
                        <input
                          type="number"
                          value={editSortOrder === 0 ? '' : editSortOrder}
                          min="0"
                          onChange={(e) => setEditSortOrder(e.target.value === '' ? 0 : parseInt(e.target.value, 10))}
                          placeholder="0"
                          className="w-20 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        />
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleUpdate(cls.id)}
                            className="px-3 py-1 bg-green-600 text-white text-xs font-medium rounded hover:bg-green-700 transition-colors"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1 border border-gray-300 text-gray-600 text-xs font-medium rounded hover:bg-gray-50 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-6 py-3 font-medium text-gray-900">{cls.name}</td>
                      <td className="px-6 py-3 text-gray-600">{cls.sort_order ?? 0}</td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => startEdit(cls)}
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(cls.id, cls.name)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

// ─── Tab 3: Subject Setup ─────────────────────────────────────────
function SubjectSetup() {
  const [config, setConfig] = useState(null)
  const [classes, setClasses] = useState([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [classSubjects, setClassSubjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [subjectName, setSubjectName] = useState('')
  const [customSubject, setCustomSubject] = useState('')
  const [periodsPerWeek, setPeriodsPerWeek] = useState(1)
  const [editingId, setEditingId] = useState(null)
  const [editSubject, setEditSubject] = useState('')
  const [editPeriods, setEditPeriods] = useState(1)
  const [toast, setToast] = useState(null)
  const [allSubjects, setAllSubjects] = useState(FALLBACK_SUBJECTS)

  useEffect(() => {
    fetchInitial()
  }, [])

  useEffect(() => {
    if (selectedClassId) {
      fetchSubjects(selectedClassId)
    }
  }, [selectedClassId])

  async function fetchInitial() {
    setLoading(true)
    try {
      const [configRes, classesRes] = await Promise.all([
        supabase.from('school_config').select('*').limit(1).single(),
        supabase.from('classes').select('*').order('sort_order'),
      ])
      setConfig(configRes.data)
      if (configRes.data?.all_subjects?.length) setAllSubjects(configRes.data.all_subjects)
      setClasses(classesRes.data || [])
      if (classesRes.data?.length > 0) {
        setSelectedClassId(classesRes.data[0].id)
      }
    } catch (err) {
      console.error('Error:', err)
    } finally {
      setLoading(false)
    }
  }

  async function fetchSubjects(classId) {
    try {
      const { data, error } = await supabase.from('class_subjects').select('*').eq('class_id', classId)
      if (error) throw error
      setClassSubjects(data || [])
    } catch (err) {
      console.error('Error fetching subjects:', err)
    }
  }

  const days = (config?.school_days?.length ? config.school_days : null) ?? DEFAULT_DAYS
  const periodsPerDay = config?.periods_per_day || 8
  const totalAvailable = days.length * periodsPerDay
  const totalAssigned = classSubjects.reduce((sum, s) => sum + (s.periods_per_week || 0), 0)

  async function handleAdd(e) {
    e.preventDefault()
    const finalSubject = subjectName === '__custom__' ? customSubject.trim() : subjectName
    if (!finalSubject || !selectedClassId) return

    if (totalAssigned + periodsPerWeek > totalAvailable) {
      setToast({ message: `Cannot exceed ${totalAvailable} available slots`, type: 'error' })
      return
    }

    try {
      const { error } = await supabase.from('class_subjects').insert({
        class_id: selectedClassId,
        subject: finalSubject,
        periods_per_week: periodsPerWeek,
      })
      if (error) throw error
      setSubjectName('')
      setCustomSubject('')
      setPeriodsPerWeek(1)
      fetchSubjects(selectedClassId)
      setToast({ message: `Subject "${finalSubject}" added`, type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to add subject', type: 'error' })
    }
  }

  async function handleUpdate(id) {
    if (!editSubject.trim()) return
    const otherTotal = classSubjects
      .filter(s => s.id !== id)
      .reduce((sum, s) => sum + (s.periods_per_week || 0), 0)

    if (otherTotal + editPeriods > totalAvailable) {
      setToast({ message: `Cannot exceed ${totalAvailable} available slots`, type: 'error' })
      return
    }

    try {
      const { error } = await supabase
        .from('class_subjects')
        .update({ subject: editSubject.trim(), periods_per_week: editPeriods })
        .eq('id', id)
      if (error) throw error
      setEditingId(null)
      fetchSubjects(selectedClassId)
      setToast({ message: 'Subject updated', type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to update', type: 'error' })
    }
  }

  async function handleDelete(id, subjectLabel) {
    if (!window.confirm(`Delete subject "${subjectLabel}"?`)) return
    try {
      const { error } = await supabase.from('class_subjects').delete().eq('id', id)
      if (error) throw error
      fetchSubjects(selectedClassId)
      setToast({ message: `Subject "${subjectLabel}" deleted`, type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to delete', type: 'error' })
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Class selector */}
      <div className="flex items-center gap-3">
        <label className="text-sm font-medium text-gray-700">Class:</label>
        <select
          value={selectedClassId}
          onChange={(e) => setSelectedClassId(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
        >
          {classes.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {classes.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <GraduationCap className="w-10 h-10 mx-auto mb-3 text-gray-300" />
          <p className="text-sm font-medium">No classes configured yet</p>
        </div>
      ) : (
        <>
          {/* Add subject form */}
          <form onSubmit={handleAdd} className="flex items-end gap-3 flex-wrap">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
              <select
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none min-w-[180px]"
                required
              >
                <option value="">Select subject...</option>
                {allSubjects.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
                <option value="__custom__">-- Custom Subject --</option>
              </select>
            </div>
            {subjectName === '__custom__' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Custom Name</label>
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="Enter subject name"
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  required
                />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Periods/Week</label>
              <input
                type="number"
                min={1}
                value={periodsPerWeek}
                onChange={(e) => setPeriodsPerWeek(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                onBlur={(e) => { if (!e.target.value || parseInt(e.target.value) < 1) setPeriodsPerWeek(1) }}
                onFocus={(e) => e.target.select()}
                className="w-24 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <button
              type="submit"
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </form>

          {/* Total indicator */}
          <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium ${
            totalAssigned > totalAvailable
              ? 'bg-red-50 text-red-700 border border-red-200'
              : 'bg-blue-50 text-blue-700 border border-blue-200'
          }`}>
            <BookOpen className="w-4 h-4" />
            Total: {totalAssigned} / {totalAvailable} available ({days.length} days x {periodsPerDay} periods)
          </div>

          {/* Subjects table */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {classSubjects.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <BookOpen className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                <p className="text-sm font-medium">No subjects added for this class</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="px-6 py-3 text-left font-medium text-gray-500">Subject</th>
                    <th className="px-6 py-3 text-left font-medium text-gray-500">Periods/Week</th>
                    <th className="px-6 py-3 text-right font-medium text-gray-500">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {classSubjects.map(cs => (
                    <tr key={cs.id} className="hover:bg-gray-50">
                      {editingId === cs.id ? (
                        <>
                          <td className="px-6 py-3">
                            <input
                              type="text"
                              value={editSubject}
                              onChange={(e) => setEditSubject(e.target.value)}
                              className="px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                            />
                          </td>
                          <td className="px-6 py-3">
                            <input
                              type="number"
                              min={1}
                              value={editPeriods}
                              onChange={(e) => setEditPeriods(e.target.value)}
                              onBlur={(e) => setEditPeriods(v => Math.max(1, parseInt(v, 10) || 1))}
                              onFocus={(e) => e.target.select()}
                              className="w-20 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                            />
                          </td>
                          <td className="px-6 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleUpdate(cs.id)}
                                className="px-3 py-1 bg-green-600 text-white text-xs font-medium rounded hover:bg-green-700 transition-colors"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingId(null)}
                                className="px-3 py-1 border border-gray-300 text-gray-600 text-xs font-medium rounded hover:bg-gray-50 transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-6 py-3 font-medium text-gray-900">{cs.subject}</td>
                          <td className="px-6 py-3 text-gray-600">{cs.periods_per_week}</td>
                          <td className="px-6 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => {
                                  setEditingId(cs.id)
                                  setEditSubject(cs.subject)
                                  setEditPeriods(cs.periods_per_week)
                                }}
                                className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(cs.id, cs.subject)}
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────
const TABS = [
  { key: 'grid', label: 'Timetable Grid', icon: Clock },
  { key: 'classes', label: 'Classes', icon: GraduationCap },
  { key: 'subjects', label: 'Subjects', icon: BookOpen },
]

export default function TimetablePage() {
  const [activeTab, setActiveTab] = useState('grid')

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Timetable Management</h1>
        <p className="text-sm text-gray-500 mt-1">Configure classes, subjects, and manage the weekly timetable</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-6">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-2 pb-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === key
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'grid' && <TimetableGrid />}
      {activeTab === 'classes' && <ClassesManager />}
      {activeTab === 'subjects' && <SubjectSetup />}
    </div>
  )
}
