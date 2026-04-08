import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import {
  Settings,
  Save,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Check,
  AlertCircle,
  X,
  Clock,
  Coffee,
  Calendar,
  BookOpen
} from 'lucide-react'

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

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

export default function SettingsPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [configId, setConfigId] = useState(null)
  const [toast, setToast] = useState(null)

  // School config
  const [periodsPerDay, setPeriodsPerDay] = useState(8)
  const [periodDuration, setPeriodDuration] = useState(40)
  const [schoolDays, setSchoolDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
  const [emergencyLeaveQuota, setEmergencyLeaveQuota] = useState(10)
  const [earnedLeaveQuota, setEarnedLeaveQuota] = useState(5)
  const [academicYear, setAcademicYear] = useState('')

  // Main subjects
  const [mainSubjects, setMainSubjects] = useState([
    'English', 'Hindi', 'Math', 'Science', 'Computer',
    'Chemistry', 'Biology', 'Physics', 'Social Studies'
  ])
  const [newMainSubject, setNewMainSubject] = useState('')
  const [editingMainSubject, setEditingMainSubject] = useState(null)
  const [editMainSubjectValue, setEditMainSubjectValue] = useState('')

  // All subjects (global dropdown list)
  const [allSubjects, setAllSubjects] = useState([
    'Math', 'Science', 'English', 'Hindi', 'Social Studies',
    'Computer', 'Art', 'Music', 'PE', 'Sanskrit',
    'Chemistry', 'Biology', 'Physics'
  ])
  const [newSubject, setNewSubject] = useState('')
  const [editingSubject, setEditingSubject] = useState(null)
  const [editSubjectValue, setEditSubjectValue] = useState('')

  // Breaks
  const [breaks, setBreaks] = useState([])
  const [breakForm, setBreakForm] = useState({ after_period: 1, duration_minutes: 15, label: '' })
  const [editingBreakId, setEditingBreakId] = useState(null)
  const [editBreakForm, setEditBreakForm] = useState({ after_period: 1, duration_minutes: 15, label: '' })

  useEffect(() => {
    fetchData()
  }, [])

  async function fetchData() {
    setLoading(true)
    try {
      const [configRes, breaksRes] = await Promise.all([
        supabase.from('school_config').select('*').limit(1).single(),
        supabase.from('breaks').select('*').order('after_period'),
      ])

      if (configRes.data) {
        const c = configRes.data
        setConfigId(c.id)
        setPeriodsPerDay(c.periods_per_day ?? 8)
        setPeriodDuration(c.period_duration_minutes ?? 40)
        setSchoolDays(c.school_days?.length ? c.school_days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
        setEmergencyLeaveQuota(c.emergency_leave_quota ?? 10)
        setEarnedLeaveQuota(c.earned_leave_quota ?? 5)
        setAcademicYear(c.academic_year ?? '')
        if (c.main_subjects?.length) setMainSubjects(c.main_subjects)
        if (c.all_subjects?.length) setAllSubjects(c.all_subjects)
      }

      setBreaks(breaksRes.data || [])
    } catch (err) {
      console.error('Error fetching settings:', err)
    } finally {
      setLoading(false)
    }
  }

  async function handleSaveConfig(e) {
    e.preventDefault()
    if (!configId) {
      setToast({ message: 'No configuration found to update', type: 'error' })
      return
    }
    if (schoolDays.length === 0) {
      setToast({ message: 'Select at least one school day', type: 'error' })
      return
    }
    setSaving(true)
    try {
      const { error } = await supabase
        .from('school_config')
        .update({
          periods_per_day: periodsPerDay,
          period_duration_minutes: periodDuration,
          school_days: schoolDays,
          emergency_leave_quota: emergencyLeaveQuota,
          earned_leave_quota: earnedLeaveQuota,
          academic_year: academicYear,
          main_subjects: mainSubjects,
        })
        .eq('id', configId)

      if (error) throw error
      setToast({ message: 'Settings saved successfully', type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to save settings', type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  function toggleDay(day) {
    setSchoolDays(prev =>
      prev.includes(day)
        ? prev.filter(d => d !== day)
        : [...prev, day].sort((a, b) => ALL_DAYS.indexOf(a) - ALL_DAYS.indexOf(b))
    )
  }

  // ─── Break CRUD ──────────────────────────────────────────────────

  async function handleAddBreak(e) {
    e.preventDefault()
    if (!breakForm.label.trim()) return
    try {
      const { error } = await supabase.from('breaks').insert({
        after_period: breakForm.after_period,
        duration_minutes: breakForm.duration_minutes,
        label: breakForm.label.trim(),
      })
      if (error) throw error
      setBreakForm({ after_period: 1, duration_minutes: 15, label: '' })
      const { data } = await supabase.from('breaks').select('*').order('after_period')
      setBreaks(data || [])
      setToast({ message: 'Break added', type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to add break', type: 'error' })
    }
  }

  async function handleUpdateBreak(id) {
    if (!editBreakForm.label.trim()) return
    try {
      const { error } = await supabase
        .from('breaks')
        .update({
          after_period: editBreakForm.after_period,
          duration_minutes: editBreakForm.duration_minutes,
          label: editBreakForm.label.trim(),
        })
        .eq('id', id)
      if (error) throw error
      setEditingBreakId(null)
      const { data } = await supabase.from('breaks').select('*').order('after_period')
      setBreaks(data || [])
      setToast({ message: 'Break updated', type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to update break', type: 'error' })
    }
  }

  async function handleDeleteBreak(id, label) {
    if (!window.confirm(`Delete break "${label}"?`)) return
    try {
      const { error } = await supabase.from('breaks').delete().eq('id', id)
      if (error) throw error
      const { data } = await supabase.from('breaks').select('*').order('after_period')
      setBreaks(data || [])
      setToast({ message: `Break "${label}" deleted`, type: 'success' })
    } catch (err) {
      setToast({ message: err.message || 'Failed to delete break', type: 'error' })
    }
  }

  function startEditBreak(brk) {
    setEditingBreakId(brk.id)
    setEditBreakForm({
      after_period: brk.after_period,
      duration_minutes: brk.duration_minutes,
      label: brk.label || '',
    })
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-sm text-gray-500 mt-1">Configure your school management system</p>
        </div>
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500 mt-1">Configure your school management system</p>
      </div>

      {/* School Configuration */}
      <form onSubmit={handleSaveConfig} className="space-y-6">
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2">
            <Clock className="w-5 h-5 text-gray-400" />
            <h2 className="text-lg font-semibold text-gray-900">Period Configuration</h2>
          </div>
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Periods Per Day</label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={periodsPerDay}
                  onChange={(e) => setPeriodsPerDay(e.target.value === '' ? '' : parseInt(e.target.value))}
                  onBlur={(e) => { if (!e.target.value || parseInt(e.target.value) < 1) setPeriodsPerDay(1) }}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Period Duration (minutes)</label>
                <input
                  type="number"
                  min={10}
                  max={120}
                  value={periodDuration}
                  onChange={(e) => setPeriodDuration(e.target.value === '' ? '' : parseInt(e.target.value))}
                  onBlur={(e) => { if (!e.target.value || parseInt(e.target.value) < 10) setPeriodDuration(10) }}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                />
              </div>
            </div>
          </div>
        </div>

        {/* School Days */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-gray-400" />
            <h2 className="text-lg font-semibold text-gray-900">School Days</h2>
          </div>
          <div className="p-6">
            <div className="flex flex-wrap gap-3">
              {ALL_DAYS.map(day => {
                const isChecked = schoolDays.includes(day)
                return (
                  <label
                    key={day}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                      isChecked
                        ? 'bg-blue-50 border-blue-300 text-blue-700'
                        : 'bg-white border-gray-300 text-gray-600 hover:border-gray-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleDay(day)}
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm font-medium">{day}</span>
                  </label>
                )
              })}
            </div>
            {schoolDays.length === 0 && (
              <p className="mt-3 text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2">
                No days selected — timetable will default to Mon–Sat. Select at least one day to customise.
              </p>
            )}
          </div>
        </div>

        {/* Leave Quotas */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-gray-400" />
            <h2 className="text-lg font-semibold text-gray-900">Leave Quotas</h2>
          </div>
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Emergency Leave (days/year)</label>
                <input
                  type="number"
                  min={0}
                  value={emergencyLeaveQuota}
                  onChange={(e) => setEmergencyLeaveQuota(e.target.value === '' ? '' : parseInt(e.target.value))}
                  onBlur={(e) => { if (e.target.value === '' || isNaN(parseInt(e.target.value))) setEmergencyLeaveQuota(0) }}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Earned Leave (days/year)</label>
                <input
                  type="number"
                  min={0}
                  value={earnedLeaveQuota}
                  onChange={(e) => setEarnedLeaveQuota(e.target.value === '' ? '' : parseInt(e.target.value))}
                  onBlur={(e) => { if (e.target.value === '' || isNaN(parseInt(e.target.value))) setEarnedLeaveQuota(0) }}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Academic Year */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2">
            <Settings className="w-5 h-5 text-gray-400" />
            <h2 className="text-lg font-semibold text-gray-900">Academic Year</h2>
          </div>
          <div className="p-6">
            <div className="max-w-sm">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Current Academic Year</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="e.g. 2025-2026"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
              />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Breaks Manager */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2">
          <Coffee className="w-5 h-5 text-gray-400" />
          <h2 className="text-lg font-semibold text-gray-900">Breaks</h2>
        </div>
        <div className="p-6 space-y-4">
          {/* Add break form */}
          <form onSubmit={handleAddBreak} className="flex items-end gap-3 flex-wrap">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">After Period</label>
              <input
                type="number"
                min={1}
                max={periodsPerDay}
                value={breakForm.after_period}
                onChange={(e) => setBreakForm({ ...breakForm, after_period: e.target.value === '' ? '' : parseInt(e.target.value) })}
                onBlur={(e) => { if (!e.target.value || parseInt(e.target.value) < 1) setBreakForm(f => ({ ...f, after_period: 1 })) }}
                className="w-28 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Duration (min)</label>
              <input
                type="number"
                min={5}
                max={60}
                value={breakForm.duration_minutes}
                onChange={(e) => setBreakForm({ ...breakForm, duration_minutes: e.target.value === '' ? '' : parseInt(e.target.value) })}
                onBlur={(e) => { if (!e.target.value || parseInt(e.target.value) < 5) setBreakForm(f => ({ ...f, duration_minutes: 5 })) }}
                className="w-28 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Label</label>
              <input
                type="text"
                value={breakForm.label}
                onChange={(e) => setBreakForm({ ...breakForm, label: e.target.value })}
                placeholder="e.g. Lunch Break"
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                required
              />
            </div>
            <button
              type="submit"
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Break
            </button>
          </form>

          {/* Breaks list */}
          {breaks.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Coffee className="w-10 h-10 mx-auto mb-3 text-gray-300" />
              <p className="text-sm font-medium">No breaks configured</p>
              <p className="text-xs text-gray-400 mt-1">Add breaks to show them in the timetable grid</p>
            </div>
          ) : (
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="px-6 py-3 text-left font-medium text-gray-500">Label</th>
                    <th className="px-6 py-3 text-left font-medium text-gray-500">After Period</th>
                    <th className="px-6 py-3 text-left font-medium text-gray-500">Duration</th>
                    <th className="px-6 py-3 text-right font-medium text-gray-500">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {breaks.map(brk => (
                    <tr key={brk.id} className="hover:bg-gray-50">
                      {editingBreakId === brk.id ? (
                        <>
                          <td className="px-6 py-3">
                            <input
                              type="text"
                              value={editBreakForm.label}
                              onChange={(e) => setEditBreakForm({ ...editBreakForm, label: e.target.value })}
                              className="px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                            />
                          </td>
                          <td className="px-6 py-3">
                            <input
                              type="number"
                              min={1}
                              max={periodsPerDay}
                              value={editBreakForm.after_period}
                              onChange={(e) => setEditBreakForm({ ...editBreakForm, after_period: e.target.value === '' ? '' : parseInt(e.target.value) })}
                              onBlur={(e) => { if (!e.target.value || parseInt(e.target.value) < 1) setEditBreakForm(f => ({ ...f, after_period: 1 })) }}
                              className="w-20 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                            />
                          </td>
                          <td className="px-6 py-3">
                            <input
                              type="number"
                              min={5}
                              max={60}
                              value={editBreakForm.duration_minutes}
                              onChange={(e) => setEditBreakForm({ ...editBreakForm, duration_minutes: e.target.value === '' ? '' : parseInt(e.target.value) })}
                              onBlur={(e) => { if (!e.target.value || parseInt(e.target.value) < 5) setEditBreakForm(f => ({ ...f, duration_minutes: 5 })) }}
                              className="w-20 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                            />
                          </td>
                          <td className="px-6 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleUpdateBreak(brk.id)}
                                className="px-3 py-1 bg-green-600 text-white text-xs font-medium rounded hover:bg-green-700 transition-colors"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingBreakId(null)}
                                className="px-3 py-1 border border-gray-300 text-gray-600 text-xs font-medium rounded hover:bg-gray-50 transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-6 py-3 font-medium text-gray-900">{brk.label}</td>
                          <td className="px-6 py-3 text-gray-600">After Period {brk.after_period}</td>
                          <td className="px-6 py-3 text-gray-600">{brk.duration_minutes} min</td>
                          <td className="px-6 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => startEditBreak(brk)}
                                className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteBreak(brk.id, brk.label)}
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
            </div>
          )}
        </div>
      </div>

      {/* All Subjects */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-gray-400" />
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Subjects</h2>
            <p className="text-xs text-gray-500 mt-0.5">These appear in all subject dropdowns across the app (timetable, teacher expertise, etc.)</p>
          </div>
        </div>
        <div className="px-6 py-4 space-y-4">
          <form
            onSubmit={e => {
              e.preventDefault()
              const val = newSubject.trim()
              if (!val || allSubjects.includes(val)) return
              setAllSubjects(prev => [...prev, val].sort())
              setNewSubject('')
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newSubject}
              onChange={e => setNewSubject(e.target.value)}
              placeholder="Add subject name…"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
            <button
              type="submit"
              disabled={!newSubject.trim() || allSubjects.includes(newSubject.trim())}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {allSubjects.map(subj => (
              <div key={subj} className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5">
                {editingSubject === subj ? (
                  <>
                    <input
                      autoFocus
                      type="text"
                      value={editSubjectValue}
                      onChange={e => setEditSubjectValue(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          const val = editSubjectValue.trim()
                          if (val && !allSubjects.includes(val))
                            setAllSubjects(prev => prev.map(s => s === subj ? val : s).sort())
                          setEditingSubject(null)
                        }
                        if (e.key === 'Escape') setEditingSubject(null)
                      }}
                      className="text-sm border border-gray-300 rounded px-1.5 py-0.5 w-28 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      onClick={() => {
                        const val = editSubjectValue.trim()
                        if (val && !allSubjects.includes(val))
                          setAllSubjects(prev => prev.map(s => s === subj ? val : s).sort())
                        setEditingSubject(null)
                      }}
                      className="text-green-600 hover:text-green-700 p-0.5"
                    ><Check className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setEditingSubject(null)} className="text-gray-400 hover:text-gray-600 p-0.5">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-sm font-medium text-gray-700">{subj}</span>
                    <button
                      onClick={() => { setEditingSubject(subj); setEditSubjectValue(subj) }}
                      className="text-gray-400 hover:text-gray-600 p-0.5 ml-1"
                    ><Pencil className="w-3 h-3" /></button>
                    <button
                      onClick={() => setAllSubjects(prev => prev.filter(s => s !== subj))}
                      className="text-gray-300 hover:text-red-500 p-0.5"
                    ><X className="w-3 h-3" /></button>
                  </>
                )}
              </div>
            ))}
            {allSubjects.length === 0 && (
              <p className="text-sm text-gray-400">No subjects added yet.</p>
            )}
          </div>

          <div className="flex justify-end pt-2 border-t border-gray-100">
            <button
              onClick={async () => {
                if (!configId) return
                setSaving(true)
                try {
                  const { error } = await supabase.from('school_config').update({ all_subjects: allSubjects }).eq('id', configId)
                  if (error) throw error
                  setToast({ message: 'Subjects saved', type: 'success' })
                } catch (err) {
                  setToast({ message: err.message || 'Failed to save', type: 'error' })
                } finally {
                  setSaving(false)
                }
              }}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Subjects
            </button>
          </div>
        </div>
      </div>

      {/* Main Subjects */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-gray-400" />
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Main Subjects</h2>
            <p className="text-xs text-gray-500 mt-0.5">Main subjects can have up to 2 periods per day. Others are limited to 1.</p>
          </div>
        </div>

        <div className="px-6 py-4 space-y-4">
          {/* Add new */}
          <form
            onSubmit={e => {
              e.preventDefault()
              const val = newMainSubject.trim()
              if (!val || mainSubjects.includes(val)) return
              setMainSubjects(prev => [...prev, val])
              setNewMainSubject('')
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newMainSubject}
              onChange={e => setNewMainSubject(e.target.value)}
              placeholder="Add subject name…"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
            <button
              type="submit"
              disabled={!newMainSubject.trim() || mainSubjects.includes(newMainSubject.trim())}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </form>

          {/* List */}
          <div className="flex flex-wrap gap-2">
            {mainSubjects.map(subj => (
              <div key={subj} className="flex items-center gap-1 bg-blue-50 border border-blue-200 rounded-lg px-3 py-1.5">
                {editingMainSubject === subj ? (
                  <>
                    <input
                      autoFocus
                      type="text"
                      value={editMainSubjectValue}
                      onChange={e => setEditMainSubjectValue(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          const val = editMainSubjectValue.trim()
                          if (val && !mainSubjects.includes(val)) {
                            setMainSubjects(prev => prev.map(s => s === subj ? val : s))
                          }
                          setEditingMainSubject(null)
                        }
                        if (e.key === 'Escape') setEditingMainSubject(null)
                      }}
                      className="text-sm border border-blue-300 rounded px-1.5 py-0.5 w-28 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      onClick={() => {
                        const val = editMainSubjectValue.trim()
                        if (val && !mainSubjects.includes(val)) {
                          setMainSubjects(prev => prev.map(s => s === subj ? val : s))
                        }
                        setEditingMainSubject(null)
                      }}
                      className="text-green-600 hover:text-green-700 p-0.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setEditingMainSubject(null)} className="text-gray-400 hover:text-gray-600 p-0.5">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-sm font-medium text-blue-800">{subj}</span>
                    <button
                      onClick={() => { setEditingMainSubject(subj); setEditMainSubjectValue(subj) }}
                      className="text-blue-400 hover:text-blue-600 p-0.5 ml-1"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => setMainSubjects(prev => prev.filter(s => s !== subj))}
                      className="text-blue-300 hover:text-red-500 p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            ))}
            {mainSubjects.length === 0 && (
              <p className="text-sm text-gray-400">No main subjects configured. All subjects will be limited to 1 period per day.</p>
            )}
          </div>

          {/* Save button */}
          <div className="flex justify-end pt-2 border-t border-gray-100">
            <button
              onClick={async () => {
                if (!configId) return
                setSaving(true)
                try {
                  const { error } = await supabase.from('school_config').update({ main_subjects: mainSubjects }).eq('id', configId)
                  if (error) throw error
                  setToast({ message: 'Main subjects saved', type: 'success' })
                } catch (err) {
                  setToast({ message: err.message || 'Failed to save', type: 'error' })
                } finally {
                  setSaving(false)
                }
              }}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Main Subjects
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
