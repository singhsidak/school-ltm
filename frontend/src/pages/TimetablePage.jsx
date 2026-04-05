import { useState, useEffect, useCallback } from 'react'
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
  ChevronDown
} from 'lucide-react'

const PREDEFINED_SUBJECTS = [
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

// ─── Tab 1: Timetable Grid ────────────────────────────────────────
function TimetableGrid() {
  const [config, setConfig] = useState(null)
  const [breaks, setBreaks] = useState([])
  const [classes, setClasses] = useState([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [slots, setSlots] = useState([])
  const [classSubjects, setClassSubjects] = useState([])
  const [assignments, setAssignments] = useState([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [activeCell, setActiveCell] = useState(null) // { day, period }
  const [toast, setToast] = useState(null)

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
      const [configRes, breaksRes, classesRes] = await Promise.all([
        supabase.from('school_config').select('*').limit(1).single(),
        supabase.from('breaks').select('*').order('after_period'),
        supabase.from('classes').select('*').order('sort_order'),
      ])
      setConfig(configRes.data)
      setBreaks(breaksRes.data || [])
      setClasses(classesRes.data || [])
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
      const [slotsRes, subjectsRes, assignmentsRes] = await Promise.all([
        supabase.from('timetable_slots').select('*, teachers(name)').eq('class_id', classId),
        supabase.from('class_subjects').select('*').eq('class_id', classId),
        supabase.from('teaching_assignments').select('*, teachers(name)').eq('class_id', classId),
      ])
      setSlots(slotsRes.data || [])
      setClassSubjects(subjectsRes.data || [])
      setAssignments(assignmentsRes.data || [])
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

  async function handleSelectSubject(day, period, subject) {
    setActiveCell(null)
    const assignment = assignments.find(a => a.subject === subject)
    const teacher_id = assignment?.teacher_id || null

    const { data, error } = await supabase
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

    // Refresh slots
    await fetchClassData(selectedClassId)
    setToast({ message: `Set ${subject} for ${day} Period ${period}`, type: 'success' })
  }

  async function handleAutoGenerate() {
    if (!selectedClassId) return
    setGenerating(true)
    try {
      const res = await fetch('/api/timetable/generate/' + selectedClassId, { method: 'POST' })
      if (!res.ok) throw new Error('Generation failed')
      await fetchClassData(selectedClassId)
      setToast({ message: 'Timetable generated successfully', type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to generate timetable', type: 'error' })
    } finally {
      setGenerating(false)
    }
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

  const days = config?.school_days || DEFAULT_DAYS
  const periodsPerDay = config?.periods_per_day || 8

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
                    {day}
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
                        {breakInfo.label || 'Break'} ({breakInfo.duration} min)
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
                          {isActive ? (
                            <div className="absolute inset-0 z-10 bg-white border-2 border-blue-500 rounded shadow-lg p-1 overflow-auto max-h-48">
                              <div className="flex items-center justify-between mb-1 px-1">
                                <span className="text-xs font-medium text-gray-500">Select Subject</span>
                                <button onClick={() => setActiveCell(null)}>
                                  <X className="w-3 h-3 text-gray-400" />
                                </button>
                              </div>
                              {classSubjects.length === 0 ? (
                                <p className="text-xs text-gray-400 px-1">No subjects configured</p>
                              ) : (
                                <div className="space-y-0.5">
                                  {classSubjects.map(cs => (
                                    <button
                                      key={cs.id}
                                      onClick={() => handleSelectSubject(day, period, cs.subject)}
                                      className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-blue-50 hover:text-blue-700 transition-colors"
                                    >
                                      {cs.subject}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : null}

                          <button
                            onClick={() => setActiveCell({ day, period })}
                            className="w-full min-h-[3rem] text-center rounded hover:bg-blue-50 transition-colors p-1"
                          >
                            {slot ? (
                              <div>
                                <div className="text-xs font-medium text-gray-900">{slot.subject}</div>
                                {slot.teachers?.name && (
                                  <div className="text-[10px] text-gray-500 mt-0.5">{slot.teachers.name}</div>
                                )}
                              </div>
                            ) : (
                              <div className="text-[10px] text-gray-300">--</div>
                            )}
                          </button>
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
                          {lastBreak.label || 'Break'} ({lastBreak.duration} min)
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
            value={sortOrder}
            onChange={(e) => setSortOrder(parseInt(e.target.value) || 0)}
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
                          value={editSortOrder}
                          onChange={(e) => setEditSortOrder(parseInt(e.target.value) || 0)}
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

  const days = config?.school_days || DEFAULT_DAYS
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
                {PREDEFINED_SUBJECTS.map(s => (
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
                onChange={(e) => setPeriodsPerWeek(parseInt(e.target.value) || 1)}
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
                              onChange={(e) => setEditPeriods(parseInt(e.target.value) || 1)}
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
