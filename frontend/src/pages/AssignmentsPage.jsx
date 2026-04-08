import { useState, useEffect, useCallback, Fragment } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  UserCheck,
  AlertTriangle,
  BarChart3,
  Save,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  ArrowRight,
  X,
  Calendar,
} from 'lucide-react'

const TABS = [
  { key: 'assign', label: 'Assign Teachers', icon: UserCheck },
  { key: 'conflicts', label: 'Conflicts', icon: AlertTriangle },
  { key: 'load', label: 'Teacher Load', icon: BarChart3 },
]

export default function AssignmentsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(location.search)
    const tab = params.get('tab')
    return TABS.some(t => t.key === tab) ? tab : 'assign'
  })

  // Shared state
  const [classes, setClasses] = useState([])
  const [teachers, setTeachers] = useState([])
  const [teacherLoads, setTeacherLoads] = useState([])

  // Tab 1 state
  const [selectedClassId, setSelectedClassId] = useState('')
  const [classSubjects, setClassSubjects] = useState([])
  const [assignments, setAssignments] = useState({}) // { subject: teacher_id }
  const [existingAssignments, setExistingAssignments] = useState([])
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState(null)

  // Tab 2 state
  const [conflicts, setConflicts] = useState([])
  const [conflictsLoading, setConflictsLoading] = useState(false)
  const [resolveModal, setResolveModal] = useState(null) // null | conflict row
  const [resolveChoices, setResolveChoices] = useState({}) // { class_1: teacher_id, class_2: teacher_id }
  const [resolving, setResolving] = useState(false)

  // Conflict warning modal state
  const [conflictWarning, setConflictWarning] = useState(null) // null | { items: [...] }

  // Tab 3 state
  const [teachingAssignments, setTeachingAssignments] = useState([])
  const [expandedTeacher, setExpandedTeacher] = useState(null)
  const [loadLoading, setLoadLoading] = useState(false)

  // Loading states
  const [initialLoading, setInitialLoading] = useState(true)

  // ─── Fetch shared data ──────────────────────────────────────────────
  useEffect(() => {
    async function fetchSharedData() {
      setInitialLoading(true)
      const [classRes, teacherRes, loadRes, allAssignRes] = await Promise.all([
        supabase.from('classes').select('*').order('sort_order'),
        supabase.from('teachers').select('*').eq('is_active', true),
        supabase.from('teacher_weekly_load').select('*'),
        supabase.from('teaching_assignments').select('*'),
      ])
      if (classRes.data) setClasses(classRes.data)
      if (teacherRes.data) setTeachers(teacherRes.data)
      if (loadRes.data) setTeacherLoads(loadRes.data)
      if (allAssignRes.data) setTeachingAssignments(allAssignRes.data)
      if (classRes.data?.length > 0 && !selectedClassId) {
        setSelectedClassId(classRes.data[0].id)
      }
      setInitialLoading(false)
    }
    fetchSharedData()
  }, [])

  // ─── Tab 1: Fetch subjects & assignments when class changes ─────────
  const fetchClassData = useCallback(async (classId) => {
    if (!classId) return
    const [subjectsRes, assignmentsRes] = await Promise.all([
      supabase.from('class_subjects').select('*').eq('class_id', classId),
      supabase
        .from('teaching_assignments')
        .select('*, teachers(name, subject_expertise)')
        .eq('class_id', classId),
    ])

    if (subjectsRes.data) setClassSubjects(subjectsRes.data)
    if (assignmentsRes.data) {
      setExistingAssignments(assignmentsRes.data)
      const map = {}
      assignmentsRes.data.forEach((a) => {
        map[a.subject] = a.teacher_id
      })
      setAssignments(map)
    } else {
      setExistingAssignments([])
      setAssignments({})
    }
  }, [])

  useEffect(() => {
    if (selectedClassId) {
      fetchClassData(selectedClassId)
    }
  }, [selectedClassId, fetchClassData])

  // ─── Tab 2: Fetch conflicts ─────────────────────────────────────────
  const fetchConflicts = useCallback(async () => {
    setConflictsLoading(true)
    const { data } = await supabase.from('timetable_conflicts').select('*')
    if (data) setConflicts(data)
    setConflictsLoading(false)
  }, [])

  useEffect(() => {
    if (activeTab === 'conflicts') fetchConflicts()
  }, [activeTab, fetchConflicts])

  // ─── Tab 3: Fetch load data ─────────────────────────────────────────
  const fetchLoadData = useCallback(async () => {
    setLoadLoading(true)
    const [loadRes, assignRes] = await Promise.all([
      supabase.from('teacher_weekly_load').select('*'),
      supabase.from('teaching_assignments').select('*'),
    ])
    if (loadRes.data) setTeacherLoads(loadRes.data)
    if (assignRes.data) setTeachingAssignments(assignRes.data)
    setLoadLoading(false)
  }, [])

  useEffect(() => {
    if (activeTab === 'load') fetchLoadData()
  }, [activeTab, fetchLoadData])

  // ─── Helpers ────────────────────────────────────────────────────────
  function getTeacherLoad(teacherId) {
    return teachingAssignments.filter((a) => a.teacher_id === teacherId).length
  }

  function getTeachersForSubject(subject) {
    return teachers.filter((t) => {
      if (!t.subject_expertise) return false
      if (Array.isArray(t.subject_expertise)) {
        return t.subject_expertise.includes(subject)
      }
      if (typeof t.subject_expertise === 'string') {
        try {
          const parsed = JSON.parse(t.subject_expertise)
          return Array.isArray(parsed) && parsed.includes(subject)
        } catch {
          return t.subject_expertise.includes(subject)
        }
      }
      return false
    })
  }

  // ─── Save assignments (with pre-save conflict check) ──────────────
  async function handleSaveAssignments() {
    setSaving(true)
    setSaveMessage(null)

    try {
      // Step 1: Get all timetable slots for this class that have a teacher assigned
      const teacherIds = [...new Set(Object.values(assignments).filter(Boolean))]
      if (teacherIds.length === 0) {
        setSaveMessage({ type: 'error', text: 'No teachers selected to assign.' })
        setSaving(false)
        return
      }

      // Fetch slots for current class (what we're about to update)
      const { data: currentSlots } = await supabase
        .from('timetable_slots')
        .select('day, period_number, subject')
        .eq('class_id', selectedClassId)

      // Fetch all slots for these teachers in OTHER classes
      const { data: otherSlots } = await supabase
        .from('timetable_slots')
        .select('day, period_number, subject, class_id, teacher_id')
        .in('teacher_id', teacherIds)
        .neq('class_id', selectedClassId)

      // Build a lookup: teacher_id → Set of "day|period" already booked elsewhere
      const bookedMap = {}
      ;(otherSlots || []).forEach((s) => {
        if (!bookedMap[s.teacher_id]) bookedMap[s.teacher_id] = []
        bookedMap[s.teacher_id].push(s)
      })

      // Check each subject→teacher assignment against slots of this class
      const warningItems = []
      for (const [subject, teacher_id] of Object.entries(assignments)) {
        if (!teacher_id) continue
        const teacherBookings = bookedMap[teacher_id] || []
        // Slots in current class that will get this teacher
        const affectedSlots = (currentSlots || []).filter((s) => s.subject === subject)
        for (const slot of affectedSlots) {
          const clash = teacherBookings.find(
            (b) => b.day === slot.day && b.period_number === slot.period_number
          )
          if (clash) {
            const teacher = teachers.find((t) => t.id === teacher_id)
            const clashClass = classes.find((c) => c.id === clash.class_id)
            warningItems.push({
              teacher_name: teacher?.name || teacher_id,
              subject,
              day: slot.day,
              period_number: slot.period_number,
              clash_class: clashClass?.name || clash.class_id,
              clash_subject: clash.subject,
            })
          }
        }
      }

      if (warningItems.length > 0) {
        setConflictWarning({ items: warningItems })
        setSaving(false)
        return
      }

      // Step 2: No conflicts — proceed with save
      const upsertPromises = Object.entries(assignments).map(([subject, teacher_id]) => {
        if (!teacher_id) return Promise.resolve()
        return supabase.from('teaching_assignments').upsert(
          { teacher_id, class_id: selectedClassId, subject },
          { onConflict: 'class_id,subject' }
        )
      })

      const slotPromises = Object.entries(assignments).map(([subject, teacher_id]) => {
        if (!teacher_id) return Promise.resolve()
        return supabase
          .from('timetable_slots')
          .update({ teacher_id })
          .eq('class_id', selectedClassId)
          .eq('subject', subject)
      })

      await Promise.all([...upsertPromises, ...slotPromises])

      // Refresh data
      const [loadRes, allAssignRes] = await Promise.all([
        supabase.from('teacher_weekly_load').select('*'),
        supabase.from('teaching_assignments').select('*'),
      ])
      if (loadRes.data) setTeacherLoads(loadRes.data)
      if (allAssignRes.data) setTeachingAssignments(allAssignRes.data)
      await fetchClassData(selectedClassId)

      setSaveMessage({ type: 'success', text: 'Assignments saved successfully!' })
    } catch (err) {
      setSaveMessage({ type: 'error', text: err.message || 'Failed to save assignments' })
    } finally {
      setSaving(false)
      setTimeout(() => setSaveMessage(null), 4000)
    }
  }

  // ─── Open inline resolve modal ───────────────────────────────────────
  function openResolveModal(conflict) {
    setResolveChoices({
      [conflict.class_1]: conflict.teacher_id,
      [conflict.class_2]: conflict.teacher_id,
    })
    setResolveModal(conflict)
  }

  // ─── Save resolution ─────────────────────────────────────────────────
  async function handleResolveConflict() {
    if (!resolveModal) return
    setResolving(true)
    try {
      const { class_1, class_2, subject_1, subject_2, day, period_number } = resolveModal
      const teacher1 = resolveChoices[class_1]
      const teacher2 = resolveChoices[class_2]

      // Update timetable_slots for the specific day+period of each class
      const updates = []
      if (teacher1) {
        updates.push(
          supabase
            .from('timetable_slots')
            .update({ teacher_id: teacher1 })
            .eq('class_id', class_1)
            .eq('day', day)
            .eq('period_number', period_number)
        )
        // Also update teaching_assignments for this class+subject
        updates.push(
          supabase
            .from('teaching_assignments')
            .upsert({ teacher_id: teacher1, class_id: class_1, subject: subject_1 }, { onConflict: 'class_id,subject' })
        )
      }
      if (teacher2) {
        updates.push(
          supabase
            .from('timetable_slots')
            .update({ teacher_id: teacher2 })
            .eq('class_id', class_2)
            .eq('day', day)
            .eq('period_number', period_number)
        )
        updates.push(
          supabase
            .from('teaching_assignments')
            .upsert({ teacher_id: teacher2, class_id: class_2, subject: subject_2 }, { onConflict: 'class_id,subject' })
        )
      }

      await Promise.all(updates)
      setResolveModal(null)
      await fetchConflicts()
    } catch (err) {
      console.error('Failed to resolve conflict:', err)
    } finally {
      setResolving(false)
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────
  if (initialLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-heading text-2xl font-bold text-gray-900">Assignments</h1>
        <p className="text-gray-500 mt-1">Manage teacher-subject assignments and resolve conflicts</p>
      </div>

      {/* Workflow stepper */}
      <div className="flex items-center gap-2 bg-blue-50 border border-blue-100 rounded-xl px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">1</span>
          <span className="text-sm font-medium text-blue-900">Assign Teachers</span>
        </div>
        <ArrowRight className="w-4 h-4 text-blue-400 flex-shrink-0" />
        <button
          onClick={() => navigate('/timetable')}
          className="flex items-center gap-2 hover:underline"
        >
          <span className="w-6 h-6 rounded-full bg-blue-200 text-blue-700 text-xs font-bold flex items-center justify-center flex-shrink-0">2</span>
          <span className="text-sm font-medium text-blue-700">Generate Timetable</span>
          <Calendar className="w-3.5 h-3.5 text-blue-500" />
        </button>
        <ArrowRight className="w-4 h-4 text-blue-400 flex-shrink-0" />
        <button
          onClick={() => setActiveTab('load')}
          className="flex items-center gap-2 hover:underline"
        >
          <span className="w-6 h-6 rounded-full bg-blue-200 text-blue-700 text-xs font-bold flex items-center justify-center flex-shrink-0">3</span>
          <span className="text-sm font-medium text-blue-700">View Teacher Load</span>
          <BarChart3 className="w-3.5 h-3.5 text-blue-500" />
        </button>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-6">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-2 pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${
                activeTab === key
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
              {key === 'conflicts' && conflicts.length > 0 && (
                <span className="ml-1 bg-red-100 text-red-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                  {conflicts.length}
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'assign' && <AssignTeachersTab />}
      {activeTab === 'conflicts' && <ConflictsTab />}
      {activeTab === 'load' && <TeacherLoadTab />}

      {/* Inline Resolve Conflict Modal */}
      {resolveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
            {/* Header */}
            <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-gray-200">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-orange-600" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Resolve Conflict</h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    <span className="font-medium text-gray-700">{resolveModal.teacher_name}</span>
                    {' '}is double-booked on{' '}
                    <span className="font-medium text-gray-700">{resolveModal.day}, Period {resolveModal.period_number}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setResolveModal(null)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Two class rows */}
            <div className="px-6 py-5 space-y-4">
              {[
                { classId: resolveModal.class_1, className: resolveModal.class_1_name, subject: resolveModal.subject_1 },
                { classId: resolveModal.class_2, className: resolveModal.class_2_name, subject: resolveModal.subject_2 },
              ].map(({ classId, className, subject }) => (
                <div key={classId} className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{className}</p>
                      <p className="text-xs text-gray-500">{subject}</p>
                    </div>
                    {resolveChoices[classId] === resolveModal.teacher_id ? (
                      <span className="text-xs bg-red-100 text-red-700 font-medium px-2 py-0.5 rounded-full">Conflicting</span>
                    ) : (
                      <span className="text-xs bg-green-100 text-green-700 font-medium px-2 py-0.5 rounded-full">Reassigned</span>
                    )}
                  </div>
                  <select
                    value={resolveChoices[classId] || ''}
                    onChange={(e) => setResolveChoices((prev) => ({ ...prev, [classId]: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  >
                    <option value="">-- Select Teacher --</option>
                    {teachers
                      .filter((t) => {
                        if (!t.subject_expertise) return false
                        const exp = Array.isArray(t.subject_expertise)
                          ? t.subject_expertise
                          : (() => { try { return JSON.parse(t.subject_expertise) } catch { return [] } })()
                        return exp.includes(subject)
                      })
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}{t.id === resolveModal.teacher_id ? ' (currently conflicting)' : ''}
                        </option>
                      ))}
                  </select>
                </div>
              ))}

              <p className="text-xs text-gray-400">
                Reassign at least one class to a different teacher to resolve the conflict.
              </p>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
              <button
                onClick={() => setResolveModal(null)}
                className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleResolveConflict}
                disabled={
                  resolving ||
                  (resolveChoices[resolveModal.class_1] === resolveModal.teacher_id &&
                    resolveChoices[resolveModal.class_2] === resolveModal.teacher_id)
                }
                className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {resolving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {resolving ? 'Saving...' : 'Save & Resolve'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conflict Warning Modal */}
      {conflictWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
            {/* Modal header */}
            <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-gray-200">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Slot Already Booked</h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {conflictWarning.items.length} conflict{conflictWarning.items.length !== 1 ? 's' : ''} found. Assignment was not saved.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setConflictWarning(null)}
                className="text-gray-400 hover:text-gray-600 transition-colors mt-0.5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Conflict list */}
            <div className="px-6 py-4 space-y-3 max-h-72 overflow-y-auto">
              {conflictWarning.items.map((item, i) => (
                <div key={i} className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  <p className="text-sm font-semibold text-red-800">
                    {item.teacher_name} — {item.subject}
                  </p>
                  <p className="text-sm text-red-700 mt-1">
                    <span className="font-medium">{item.day}, Period {item.period_number}</span>
                    {' '}is already booked for{' '}
                    <span className="font-medium">{item.clash_subject}</span>
                    {' '}in <span className="font-medium">{item.clash_class}</span>.
                  </p>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
              <button
                onClick={() => setConflictWarning(null)}
                className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                Reassign &amp; Fix
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  // ═══════════════════════════════════════════════════════════════════
  //  TAB 1: Assign Teachers
  // ═══════════════════════════════════════════════════════════════════
  function AssignTeachersTab() {
    const selectedClass = classes.find((c) => c.id === selectedClassId)

    return (
      <div className="space-y-6">
        {/* Class selector */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <label className="block text-sm font-medium text-gray-700 mb-2">Select Class</label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full max-w-xs px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors bg-white"
          >
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>

        {/* Save message */}
        {saveMessage && (
          <div
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-sm ${
              saveMessage.type === 'success'
                ? 'bg-green-50 text-green-700 border border-green-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {saveMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 flex-shrink-0" />
              )}
              {saveMessage.text}
            </div>
            {saveMessage.type === 'success' && (
              <button
                onClick={() => navigate('/timetable')}
                className="flex items-center gap-1.5 bg-green-700 hover:bg-green-800 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex-shrink-0"
              >
                <Calendar className="w-3.5 h-3.5" />
                Go to Timetable
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Subject-teacher assignment rows */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">
              Subjects for {selectedClass?.name || 'Selected Class'}
            </h2>
            <span className="text-sm text-gray-500">{classSubjects.length} subjects</span>
          </div>

          {classSubjects.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-sm">
              No subjects configured for this class. Add subjects in Settings.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {classSubjects.map((cs) => {
                const eligibleTeachers = getTeachersForSubject(cs.subject)
                const currentTeacherId = assignments[cs.subject] || ''
                const existingAssignment = existingAssignments.find(
                  (a) => a.subject === cs.subject
                )

                return (
                  <div
                    key={cs.subject}
                    className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-gray-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900">{cs.subject}</p>
                      {existingAssignment?.teachers?.name && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          Currently: {existingAssignment.teachers.name}
                        </p>
                      )}
                    </div>

                    <select
                      value={currentTeacherId}
                      onChange={(e) =>
                        setAssignments((prev) => ({
                          ...prev,
                          [cs.subject]: e.target.value,
                        }))
                      }
                      className={`min-w-[260px] px-3 py-2 border rounded-lg text-sm outline-none transition-colors bg-white ${
                        currentTeacherId &&
                        existingAssignment?.teacher_id &&
                        currentTeacherId === existingAssignment.teacher_id
                          ? 'border-green-300 bg-green-50 focus:ring-2 focus:ring-green-500 focus:border-green-500'
                          : 'border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                      }`}
                    >
                      <option value="">-- Select Teacher --</option>
                      {eligibleTeachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({getTeacherLoad(t.id)} subjects assigned)
                        </option>
                      ))}
                    </select>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Save button */}
        {classSubjects.length > 0 && (
          <div className="flex justify-end">
            <button
              onClick={handleSaveAssignments}
              disabled={saving}
              className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? 'Saving...' : 'Save Assignments'}
            </button>
          </div>
        )}
      </div>
    )
  }

  // ═══════════════════════════════════════════════════════════════════
  //  TAB 2: Conflicts Dashboard
  // ═══════════════════════════════════════════════════════════════════
  function ConflictsTab() {
    return (
      <div className="space-y-4">
        {conflictsLoading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          </div>
        ) : conflicts.length === 0 ? (
          <div className="bg-green-50 border border-green-200 rounded-xl px-5 py-4 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
            <p className="text-sm font-medium text-green-700">
              No timetable conflicts found. All teacher assignments are clean!
            </p>
          </div>
        ) : (
          <>
            {/* Warning banner */}
            <div className="bg-red-50 border border-red-200 rounded-xl px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
                <p className="text-sm font-medium text-red-700">
                  {conflicts.length} timetable conflict{conflicts.length !== 1 ? 's' : ''} found.
                  Teachers are double-booked in the slots below.
                </p>
              </div>
              <button
                onClick={fetchConflicts}
                className="text-red-600 hover:text-red-800 transition-colors"
                title="Refresh conflicts"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {/* Conflicts table */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-5 py-3 font-semibold text-gray-700">Teacher</th>
                      <th className="text-left px-5 py-3 font-semibold text-gray-700">Day</th>
                      <th className="text-left px-5 py-3 font-semibold text-gray-700">Period</th>
                      <th className="text-left px-5 py-3 font-semibold text-gray-700">
                        Class 1 + Subject
                      </th>
                      <th className="text-left px-5 py-3 font-semibold text-gray-700">
                        Class 2 + Subject
                      </th>
                      <th className="text-right px-5 py-3 font-semibold text-gray-700">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {conflicts.map((c, idx) => (
                      <tr key={idx} className="hover:bg-red-50/40 transition-colors">
                        <td className="px-5 py-3 font-medium text-gray-900">
                          {c.teacher_name}
                        </td>
                        <td className="px-5 py-3 text-gray-700">{c.day}</td>
                        <td className="px-5 py-3 text-gray-700">{c.period_number}</td>
                        <td className="px-5 py-3 text-gray-700">
                          <span className="font-medium">{c.class_1_name}</span>
                          <span className="text-gray-400 mx-1">/</span>
                          {c.subject_1}
                        </td>
                        <td className="px-5 py-3 text-gray-700">
                          <span className="font-medium">{c.class_2_name}</span>
                          <span className="text-gray-400 mx-1">/</span>
                          {c.subject_2}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            onClick={() => openResolveModal(c)}
                            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-medium text-sm transition-colors"
                          >
                            Resolve
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    )
  }

  // ═══════════════════════════════════════════════════════════════════
  //  TAB 3: Teacher Load
  // ═══════════════════════════════════════════════════════════════════
  function TeacherLoadTab() {
    function getTeacherAssignments(teacherId) {
      return teachingAssignments.filter((a) => a.teacher_id === teacherId)
    }

    function getClassName(classId) {
      const cls = classes.find((c) => c.id === classId)
      return cls?.name || classId
    }

    return (
      <div className="space-y-4">
        {loadLoading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          </div>
        ) : teacherLoads.length === 0 ? (
          <div className="bg-gray-50 border border-gray-200 rounded-xl px-5 py-8 text-center text-gray-500 text-sm">
            No teacher load data available.
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">Teacher Weekly Load Overview</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-5 py-3 font-semibold text-gray-700">Teacher</th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-700">
                      Periods/Week
                    </th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-700">
                      Total Classes
                    </th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-700">
                      Max Periods/Day
                    </th>
                    <th className="text-left px-5 py-3 font-semibold text-gray-700">Status</th>
                    <th className="w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {teacherLoads.map((tl) => {
                    const teacher = teachers.find((t) => t.id === tl.teacher_id)
                    const maxPerDay = tl.max_periods_per_day ?? teacher?.max_periods_per_day ?? 8
                    const isExceeding = (tl.total_periods_per_week ?? 0) > maxPerDay * 6
                    const ta = getTeacherAssignments(tl.teacher_id)
                    const isExpanded = expandedTeacher === tl.teacher_id

                    return (
                      <Fragment key={tl.teacher_id}>
                        <tr
                          className={`hover:bg-gray-50 transition-colors cursor-pointer ${
                            isExceeding ? 'bg-red-50/50' : ''
                          }`}
                          onClick={() =>
                            setExpandedTeacher(isExpanded ? null : tl.teacher_id)
                          }
                        >
                          <td className="px-5 py-3">
                            <p className="font-medium text-gray-900">
                              {tl.teacher_name || teacher?.name || 'Unknown'}
                            </p>
                          </td>
                          <td className="px-5 py-3 text-gray-700">
                            {tl.total_periods_per_week ?? 0}
                          </td>
                          <td className="px-5 py-3 text-gray-700">
                            {tl.total_classes ?? 0}
                          </td>
                          <td className="px-5 py-3 text-gray-700">
                            <span className={isExceeding ? 'text-red-600 font-semibold' : ''}>
                              {tl.max_periods_per_day ?? 0}
                            </span>
                            <span className="text-gray-400"> / {maxPerDay}</span>
                          </td>
                          <td className="px-5 py-3">
                            {isExceeding ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-100 px-2.5 py-1 rounded-full">
                                <XCircle className="w-3.5 h-3.5" />
                                Exceeding Limit
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-100 px-2.5 py-1 rounded-full">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Within Limit
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-gray-400">
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </td>
                        </tr>

                        {/* Expanded detail row */}
                        {isExpanded && (
                          <tr>
                            <td colSpan={6} className="bg-gray-50 px-5 py-4">
                              {ta.length === 0 ? (
                                <p className="text-sm text-gray-500">
                                  No teaching assignments found for this teacher.
                                </p>
                              ) : (
                                <div>
                                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                                    Assigned Subjects & Classes
                                  </p>
                                  <div className="flex flex-wrap gap-2">
                                    {ta.map((a, i) => (
                                      <span
                                        key={i}
                                        className="inline-flex items-center bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-sm text-gray-700"
                                      >
                                        <span className="font-medium">{a.subject}</span>
                                        <span className="text-gray-400 mx-1.5">-</span>
                                        {getClassName(a.class_id)}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    )
  }
}
