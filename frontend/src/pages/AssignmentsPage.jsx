import { useState, useEffect, useCallback, Fragment } from 'react'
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
} from 'lucide-react'

const TABS = [
  { key: 'assign', label: 'Assign Teachers', icon: UserCheck },
  { key: 'conflicts', label: 'Conflicts', icon: AlertTriangle },
  { key: 'load', label: 'Teacher Load', icon: BarChart3 },
]

export default function AssignmentsPage() {
  const [activeTab, setActiveTab] = useState('assign')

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
      const [classRes, teacherRes, loadRes] = await Promise.all([
        supabase.from('classes').select('*').order('sort_order'),
        supabase.from('teachers').select('*').eq('is_active', true),
        supabase.from('teacher_weekly_load').select('*'),
      ])
      if (classRes.data) setClasses(classRes.data)
      if (teacherRes.data) setTeachers(teacherRes.data)
      if (loadRes.data) setTeacherLoads(loadRes.data)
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
    const entry = teacherLoads.find((t) => t.teacher_id === teacherId)
    return entry?.total_periods ?? 0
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

  // ─── Save assignments ──────────────────────────────────────────────
  async function handleSaveAssignments() {
    setSaving(true)
    setSaveMessage(null)

    try {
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
      const loadRes = await supabase.from('teacher_weekly_load').select('*')
      if (loadRes.data) setTeacherLoads(loadRes.data)
      await fetchClassData(selectedClassId)

      setSaveMessage({ type: 'success', text: 'Assignments saved successfully!' })
    } catch (err) {
      setSaveMessage({ type: 'error', text: err.message || 'Failed to save assignments' })
    } finally {
      setSaving(false)
      setTimeout(() => setSaveMessage(null), 4000)
    }
  }

  // ─── Navigate to assign tab with class pre-selected ─────────────────
  function resolveConflict(classId) {
    setSelectedClassId(classId)
    setActiveTab('assign')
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
            className={`flex items-center gap-2 px-4 py-3 rounded-lg text-sm ${
              saveMessage.type === 'success'
                ? 'bg-green-50 text-green-700 border border-green-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {saveMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 flex-shrink-0" />
            )}
            {saveMessage.text}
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
                          {t.name} ({getTeacherLoad(t.id)} periods/week)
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
                        <td className="px-5 py-3 text-gray-700">{c.period}</td>
                        <td className="px-5 py-3 text-gray-700">
                          <span className="font-medium">{c.class1_name}</span>
                          <span className="text-gray-400 mx-1">/</span>
                          {c.subject1}
                        </td>
                        <td className="px-5 py-3 text-gray-700">
                          <span className="font-medium">{c.class2_name}</span>
                          <span className="text-gray-400 mx-1">/</span>
                          {c.subject2}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            onClick={() => resolveConflict(c.class1_id)}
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
                    const maxPerDay = teacher?.max_periods_per_day ?? 8
                    const isExceeding = (tl.max_periods_in_a_day ?? 0) > maxPerDay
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
                            {tl.total_periods ?? 0}
                          </td>
                          <td className="px-5 py-3 text-gray-700">
                            {tl.total_classes ?? 0}
                          </td>
                          <td className="px-5 py-3 text-gray-700">
                            <span className={isExceeding ? 'text-red-600 font-semibold' : ''}>
                              {tl.max_periods_in_a_day ?? 0}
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
