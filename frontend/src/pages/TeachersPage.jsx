import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import {
  Plus,
  Search,
  Pencil,
  UserX,
  X,
  Loader2,
  ChevronDown,
  ChevronUp,
  Check,
  AlertTriangle
} from 'lucide-react'

const FALLBACK_SUBJECTS = [
  'Math', 'Science', 'English', 'Hindi', 'Social Studies',
  'Computer', 'Art', 'Music', 'PE', 'Sanskrit'
]

const SUBJECT_COLORS = {
  Math: 'bg-blue-100 text-blue-700',
  Science: 'bg-green-100 text-green-700',
  English: 'bg-purple-100 text-purple-700',
  Hindi: 'bg-orange-100 text-orange-700',
  'Social Studies': 'bg-yellow-100 text-yellow-800',
  Computer: 'bg-cyan-100 text-cyan-700',
  Art: 'bg-pink-100 text-pink-700',
  Music: 'bg-indigo-100 text-indigo-700',
  PE: 'bg-red-100 text-red-700',
  Sanskrit: 'bg-amber-100 text-amber-700',
}

function getSubjectColor(subject) {
  return SUBJECT_COLORS[subject] || 'bg-gray-100 text-gray-700'
}

// ─── Teacher Modal ────────────────────────────────────────────────────────────

function TeacherModal({ isOpen, onClose, onSave, teacher, allSubjects }) {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    subject_expertise: [],
    max_periods_per_day: 6,
  })
  const [customSubject, setCustomSubject] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (teacher) {
      setForm({
        name: teacher.name || '',
        phone: teacher.phone || '',
        email: teacher.email || '',
        subject_expertise: teacher.subject_expertise || [],
        max_periods_per_day: teacher.max_periods_per_day || 6,
      })
    } else {
      setForm({
        name: '',
        phone: '',
        email: '',
        subject_expertise: [],
        max_periods_per_day: 6,
      })
    }
    setError('')
    setCustomSubject('')
  }, [teacher, isOpen])

  function toggleSubject(subject) {
    setForm((prev) => ({
      ...prev,
      subject_expertise: prev.subject_expertise.includes(subject)
        ? prev.subject_expertise.filter((s) => s !== subject)
        : [...prev.subject_expertise, subject],
    }))
  }

  function addCustomSubject() {
    const trimmed = customSubject.trim()
    if (trimmed && !form.subject_expertise.includes(trimmed)) {
      setForm((prev) => ({
        ...prev,
        subject_expertise: [...prev.subject_expertise, trimmed],
      }))
    }
    setCustomSubject('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) {
      setError('Name is required')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave(form)
      onClose()
    } catch (err) {
      setError(err.message || 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            {teacher ? 'Edit Teacher' : 'Add Teacher'}
          </h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Teacher name"
            />
          </div>

          {/* Phone */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Phone number"
            />
          </div>

          {/* Email */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Email address"
            />
          </div>

          {/* Subjects */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Subject Expertise</label>
            <div className="flex flex-wrap gap-2 mb-3">
              {(allSubjects || FALLBACK_SUBJECTS).map((subject) => {
                const selected = form.subject_expertise.includes(subject)
                return (
                  <button
                    key={subject}
                    type="button"
                    onClick={() => toggleSubject(subject)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      selected
                        ? `${getSubjectColor(subject)} border-transparent ring-2 ring-offset-1 ring-blue-400`
                        : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    {subject}
                  </button>
                )
              })}
            </div>
            {/* Custom subjects already added */}
            {form.subject_expertise
              .filter((s) => !(allSubjects || FALLBACK_SUBJECTS).includes(s))
              .map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 px-3 py-1.5 mr-2 mb-2 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-transparent ring-2 ring-offset-1 ring-blue-400"
                >
                  {s}
                  <button type="button" onClick={() => toggleSubject(s)} className="ml-0.5 hover:text-red-500">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            {/* Add custom subject */}
            <div className="flex gap-2">
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addCustomSubject()
                  }
                }}
                className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Add custom subject..."
              />
              <button
                type="button"
                onClick={addCustomSubject}
                className="px-3 py-1.5 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
              >
                Add
              </button>
            </div>
          </div>

          {/* Max Periods */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Max Periods Per Day</label>
            <input
              type="number"
              min={1}
              max={12}
              value={form.max_periods_per_day}
              onChange={(e) => setForm({ ...form, max_periods_per_day: e.target.value === '' ? '' : parseInt(e.target.value) })}
              onBlur={(e) => { if (!e.target.value || parseInt(e.target.value) < 1) setForm(f => ({ ...f, max_periods_per_day: 1 })) }}
              className="w-24 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {teacher ? 'Save Changes' : 'Add Teacher'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Deactivate Confirm Dialog ───────────────────────────────────────────────

function DeactivateDialog({ isOpen, teacher, onConfirm, onCancel, loading }) {
  if (!isOpen || !teacher) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Deactivate Teacher</h3>
          </div>
        </div>
        <p className="text-sm text-gray-600 mb-6">
          Are you sure you want to deactivate <span className="font-semibold">{teacher.name}</span>?
          They will no longer appear in active teacher lists and won't be available for assignments.
        </p>
        <div className="flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(teacher.id)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Deactivate
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Expanded Teacher Detail ─────────────────────────────────────────────────

function TeacherDetail({ teacherId }) {
  const [leaveBalance, setLeaveBalance] = useState([])
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchDetail() {
      setLoading(true)
      const [balanceRes, slotsRes] = await Promise.all([
        supabase.from('teacher_leave_balance').select('*').eq('teacher_id', teacherId),
        supabase.from('timetable_slots').select('*, classes(name)').eq('teacher_id', teacherId).order('day').order('period_number'),
      ])
      setLeaveBalance(balanceRes.data || [])
      setSlots(slotsRes.data || [])
      setLoading(false)
    }
    fetchDetail()
  }, [teacherId])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Loader2 className="w-5 h-5 text-gray-400 animate-spin" />
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4">
      {/* Leave Balance */}
      <div>
        <h4 className="text-sm font-semibold text-gray-700 mb-3">Leave Balance</h4>
        {leaveBalance.length === 0 ? (
          <p className="text-sm text-gray-400">No leave balance records</p>
        ) : (
          <div className="space-y-2">
            {leaveBalance.flatMap((b) => [
              { key: 'emergency', label: 'Emergency', used: b.emergency_taken || 0, total: b.emergency_leave_quota || 0 },
              { key: 'earned', label: 'Earned', used: b.earned_taken || 0, total: b.earned_leave_quota || 0 },
            ]).map(({ key, label, used, total }) => {
              const remaining = total - used
              const pct = total > 0 ? Math.round((used / total) * 100) : 0
              return (
                <div key={key} className="p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-gray-700">{label}</span>
                    <span className="text-xs text-gray-500">
                      {used}/{total} used &middot; {remaining} remaining
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-gray-200 rounded-full">
                    <div
                      className={`h-full rounded-full ${pct >= 80 ? 'bg-red-500' : pct >= 50 ? 'bg-amber-500' : 'bg-green-500'}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Timetable Slots */}
      <div>
        <h4 className="text-sm font-semibold text-gray-700 mb-3">Timetable Slots</h4>
        {slots.length === 0 ? (
          <p className="text-sm text-gray-400">No timetable slots found</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-3 py-2 text-left font-medium text-gray-500">Class</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500">Subject</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500">Day</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500">Period</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {slots.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2 text-gray-700">{s.classes?.name || '-'}</td>
                    <td className="px-3 py-2 text-gray-700">{s.subject || '-'}</td>
                    <td className="px-3 py-2 text-gray-700">{s.day || '-'}</td>
                    <td className="px-3 py-2 text-gray-700">P{s.period_number ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Main TeachersPage ───────────────────────────────────────────────────────

export default function TeachersPage() {
  const [teachers, setTeachers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTeacher, setEditingTeacher] = useState(null)
  const [deactivateTarget, setDeactivateTarget] = useState(null)
  const [deactivating, setDeactivating] = useState(false)
  const [expandedIds, setExpandedIds] = useState(new Set())
  const [allSubjects, setAllSubjects] = useState(FALLBACK_SUBJECTS)

  useEffect(() => {
    fetchTeachers()
    supabase.from('school_config').select('all_subjects').limit(1).single()
      .then(({ data }) => { if (data?.all_subjects?.length) setAllSubjects(data.all_subjects) })
  }, [])

  async function fetchTeachers() {
    setLoading(true)
    const { data, error } = await supabase
      .from('teachers')
      .select('*')
      .eq('is_active', true)
      .order('name')
    if (!error) setTeachers(data || [])
    setLoading(false)
  }

  const filteredTeachers = useMemo(() => {
    if (!search.trim()) return teachers
    const q = search.toLowerCase()
    return teachers.filter((t) => t.name?.toLowerCase().includes(q))
  }, [teachers, search])

  async function handleSaveTeacher(form) {
    if (editingTeacher) {
      const { error } = await supabase
        .from('teachers')
        .update({
          name: form.name,
          phone: form.phone,
          email: form.email,
          subject_expertise: form.subject_expertise,
          max_periods_per_day: form.max_periods_per_day,
        })
        .eq('id', editingTeacher.id)
      if (error) throw error
    } else {
      const { error } = await supabase.from('teachers').insert({
        name: form.name,
        phone: form.phone,
        email: form.email,
        subject_expertise: form.subject_expertise,
        max_periods_per_day: form.max_periods_per_day,
      })
      if (error) throw error
    }
    await fetchTeachers()
  }

  async function handleDeactivate(id) {
    setDeactivating(true)
    const { error } = await supabase.from('teachers').update({ is_active: false }).eq('id', id)
    if (!error) {
      setTeachers((prev) => prev.filter((t) => t.id !== id))
    }
    setDeactivating(false)
    setDeactivateTarget(null)
  }

  function openAdd() {
    setEditingTeacher(null)
    setModalOpen(true)
  }

  function openEdit(teacher) {
    setEditingTeacher(teacher)
    setModalOpen(true)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Teachers</h1>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Teacher
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search teachers by name..."
          className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400">
            <UserX className="w-10 h-10 mb-3" />
            <p className="text-sm font-medium">
              {search ? 'No teachers match your search' : 'No active teachers found'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-6 py-3 text-left font-medium text-gray-500 w-8"></th>
                  <th className="px-6 py-3 text-left font-medium text-gray-500">Name</th>
                  <th className="px-6 py-3 text-left font-medium text-gray-500">Phone</th>
                  <th className="px-6 py-3 text-left font-medium text-gray-500">Email</th>
                  <th className="px-6 py-3 text-left font-medium text-gray-500">Subjects</th>
                  <th className="px-6 py-3 text-left font-medium text-gray-500">Max Periods</th>
                  <th className="px-6 py-3 text-right font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredTeachers.map((teacher) => (
                  <TeacherRow
                    key={teacher.id}
                    teacher={teacher}
                    expanded={expandedIds.has(teacher.id)}
                    onToggleExpand={() =>
                      setExpandedIds(prev => {
                        const next = new Set(prev)
                        next.has(teacher.id) ? next.delete(teacher.id) : next.add(teacher.id)
                        return next
                      })
                    }
                    onEdit={() => openEdit(teacher)}
                    onDeactivate={() => setDeactivateTarget(teacher)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      <TeacherModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingTeacher(null)
        }}
        onSave={handleSaveTeacher}
        teacher={editingTeacher}
        allSubjects={allSubjects}
      />

      {/* Deactivate Dialog */}
      <DeactivateDialog
        isOpen={!!deactivateTarget}
        teacher={deactivateTarget}
        onConfirm={handleDeactivate}
        onCancel={() => setDeactivateTarget(null)}
        loading={deactivating}
      />
    </div>
  )
}

// ─── Teacher Table Row ───────────────────────────────────────────────────────

function TeacherRow({ teacher, expanded, onToggleExpand, onEdit, onDeactivate }) {
  const subjects = teacher.subject_expertise || []

  return (
    <>
      <tr className="hover:bg-gray-50">
        <td className="px-6 py-3">
          <button onClick={onToggleExpand} className="p-0.5 rounded hover:bg-gray-200 text-gray-400">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </td>
        <td className="px-6 py-3 font-medium text-gray-900">{teacher.name}</td>
        <td className="px-6 py-3 text-gray-600">{teacher.phone || '-'}</td>
        <td className="px-6 py-3 text-gray-600">{teacher.email || '-'}</td>
        <td className="px-6 py-3">
          <div className="flex flex-wrap gap-1">
            {subjects.length === 0 ? (
              <span className="text-gray-400 text-xs">None</span>
            ) : (
              subjects.map((s) => (
                <span
                  key={s}
                  className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${getSubjectColor(s)}`}
                >
                  {s}
                </span>
              ))
            )}
          </div>
        </td>
        <td className="px-6 py-3 text-gray-600">{teacher.max_periods_per_day || '-'}</td>
        <td className="px-6 py-3">
          <div className="flex items-center justify-end gap-2">
            <button
              onClick={onEdit}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
            >
              <Pencil className="w-3 h-3" />
              Edit
            </button>
            <button
              onClick={onDeactivate}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
            >
              <UserX className="w-3 h-3" />
              Deactivate
            </button>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={7} className="bg-gray-50 border-t border-gray-100">
            <TeacherDetail teacherId={teacher.id} />
          </td>
        </tr>
      )}
    </>
  )
}
