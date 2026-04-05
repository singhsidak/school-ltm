import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  Trash2,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  CheckCircle2,
  XCircle,
  History,
  Calendar,
  Loader2,
} from 'lucide-react'

// --------------- Helpers ---------------

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function buildCalendarDays(year, month) {
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const startDow = firstDay.getDay()
  const daysInMonth = lastDay.getDate()

  const prevMonthLast = new Date(year, month, 0).getDate()

  const days = []

  // leading days from previous month
  for (let i = startDow - 1; i >= 0; i--) {
    const d = prevMonthLast - i
    days.push({ date: new Date(year, month - 1, d), currentMonth: false })
  }

  // current month
  for (let d = 1; d <= daysInMonth; d++) {
    days.push({ date: new Date(year, month, d), currentMonth: true })
  }

  // trailing days to fill 6 rows (42 cells) or at least complete the last row
  const remaining = 42 - days.length
  for (let d = 1; d <= remaining; d++) {
    days.push({ date: new Date(year, month + 1, d), currentMonth: false })
  }

  return days
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

// --------------- Leave Type / Duration Badges ---------------

function LeaveTypeBadge({ type }) {
  const styles = type === 'emergency'
    ? 'bg-red-50 text-red-700 border-red-200'
    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles} capitalize`}>
      {type}
    </span>
  )
}

function DurationBadge({ duration }) {
  const label = duration === 'full_day' ? 'Full Day' : duration === 'first_half' ? 'First Half' : 'Second Half'
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
      {label}
    </span>
  )
}

// --------------- Main Component ---------------

export default function LeavePage() {
  const [activeTab, setActiveTab] = useState('calendar')

  // Calendar state
  const today = new Date()
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [monthLeaves, setMonthLeaves] = useState([])
  const [loadingMonth, setLoadingMonth] = useState(false)

  // Teachers
  const [teachers, setTeachers] = useState([])

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [modalDate, setModalDate] = useState(null)

  // History state
  const [historyLeaves, setHistoryLeaves] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [historyFilterTeacher, setHistoryFilterTeacher] = useState('')
  const [historyFilterType, setHistoryFilterType] = useState('')
  const [historyDateFrom, setHistoryDateFrom] = useState('')
  const [historyDateTo, setHistoryDateTo] = useState('')
  const [sortCol, setSortCol] = useState('date')
  const [sortDir, setSortDir] = useState('desc')

  // ----- Fetch teachers once -----
  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('teachers')
        .select('id, name')
        .eq('is_active', true)
        .order('name')
      if (data) setTeachers(data)
    }
    load()
  }, [])

  // ----- Fetch month leaves -----
  const fetchMonthLeaves = useCallback(async () => {
    setLoadingMonth(true)
    const startOfMonth = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`
    const lastDay = new Date(viewYear, viewMonth + 1, 0).getDate()
    const endOfMonth = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

    const { data } = await supabase
      .from('leave_records')
      .select('*, teachers(name)')
      .gte('date', startOfMonth)
      .lte('date', endOfMonth)

    if (data) setMonthLeaves(data)
    setLoadingMonth(false)
  }, [viewYear, viewMonth])

  useEffect(() => {
    fetchMonthLeaves()
  }, [fetchMonthLeaves])

  // ----- Fetch history -----
  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true)
    let query = supabase
      .from('leave_records')
      .select('*, teachers(name)')
      .order(sortCol, { ascending: sortDir === 'asc' })

    if (historyFilterTeacher) query = query.eq('teacher_id', historyFilterTeacher)
    if (historyFilterType) query = query.eq('leave_type', historyFilterType)
    if (historyDateFrom) query = query.gte('date', historyDateFrom)
    if (historyDateTo) query = query.lte('date', historyDateTo)

    const { data } = await query
    if (data) setHistoryLeaves(data)
    setLoadingHistory(false)
  }, [historyFilterTeacher, historyFilterType, historyDateFrom, historyDateTo, sortCol, sortDir])

  useEffect(() => {
    if (activeTab === 'history') fetchHistory()
  }, [activeTab, fetchHistory])

  // ----- Calendar navigation -----
  function goToPrevMonth() {
    if (viewMonth === 0) { setViewYear(viewYear - 1); setViewMonth(11) }
    else setViewMonth(viewMonth - 1)
  }
  function goToNextMonth() {
    if (viewMonth === 11) { setViewYear(viewYear + 1); setViewMonth(0) }
    else setViewMonth(viewMonth + 1)
  }
  function goToToday() {
    setViewYear(today.getFullYear())
    setViewMonth(today.getMonth())
  }

  // ----- Count leaves per date -----
  function leavesForDate(dateStr) {
    return monthLeaves.filter((l) => l.date === dateStr)
  }

  // ----- Sort handler -----
  function handleSort(col) {
    if (sortCol === col) setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir('asc') }
  }

  function SortIcon({ col }) {
    if (sortCol !== col) return <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />
    return sortDir === 'asc'
      ? <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
      : <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
  }

  // ----- Delete leave -----
  async function deleteLeave(id) {
    if (!window.confirm('Delete this leave record?')) return
    await supabase.from('leave_records').delete().eq('id', id)
    fetchHistory()
    fetchMonthLeaves()
  }

  // ----- Open modal -----
  function openModal(date) {
    setModalDate(date)
    setModalOpen(true)
  }

  // ----- Calendar grid -----
  const calendarDays = buildCalendarDays(viewYear, viewMonth)

  return (
    <div>
      {/* Page Header */}
      <div className="mb-6">
        <h1 className="font-heading text-2xl font-bold text-gray-900">Leave Management</h1>
        <p className="text-gray-500 mt-1">Track and manage teacher leaves</p>
      </div>

      {/* Tab Bar */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit mb-6">
        <button
          onClick={() => setActiveTab('calendar')}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === 'calendar' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Calendar className="w-4 h-4" />
          Calendar View
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === 'history' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <History className="w-4 h-4" />
          Leave History
        </button>
      </div>

      {/* ===================== CALENDAR TAB ===================== */}
      {activeTab === 'calendar' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
          {/* Calendar Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <button
                onClick={goToPrevMonth}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="font-heading text-lg font-semibold text-gray-900 min-w-[180px] text-center">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
              <button
                onClick={goToNextMonth}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
            <button
              onClick={goToToday}
              className="px-3 py-1.5 text-sm font-medium text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors"
            >
              Today
            </button>
          </div>

          {/* Day Headers */}
          <div className="grid grid-cols-7 border-b border-gray-200">
            {DAY_NAMES.map((d) => (
              <div key={d} className="py-2.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          {loadingMonth ? (
            <div className="flex items-center justify-center py-32">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-7">
              {calendarDays.map((day, idx) => {
                const dateStr = formatDate(day.date)
                const leaves = leavesForDate(dateStr)
                const isToday = isSameDay(day.date, today)
                const isCurrentMonth = day.currentMonth

                return (
                  <button
                    key={idx}
                    onClick={() => openModal(day.date)}
                    className={`relative min-h-[90px] p-2 border-b border-r border-gray-100 text-left transition-colors hover:bg-blue-50/50 group ${
                      !isCurrentMonth ? 'bg-gray-50/60' : ''
                    }`}
                  >
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 text-sm font-medium rounded-full ${
                        isToday
                          ? 'bg-blue-600 text-white ring-2 ring-blue-300'
                          : isCurrentMonth
                          ? 'text-gray-900'
                          : 'text-gray-400'
                      }`}
                    >
                      {day.date.getDate()}
                    </span>

                    {/* Leave indicators */}
                    {leaves.length > 0 && (
                      <div className="mt-1.5 space-y-1">
                        {leaves.length <= 2 ? (
                          leaves.map((l) => (
                            <div
                              key={l.id}
                              className={`text-[10px] leading-tight font-medium px-1.5 py-0.5 rounded truncate ${
                                l.leave_type === 'emergency'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {l.teachers?.name}
                            </div>
                          ))
                        ) : (
                          <>
                            <div
                              className={`text-[10px] leading-tight font-medium px-1.5 py-0.5 rounded truncate ${
                                leaves[0].leave_type === 'emergency'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {leaves[0].teachers?.name}
                            </div>
                            <div className="text-[10px] font-medium text-gray-500 px-1.5">
                              +{leaves.length - 1} more
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Hover Plus icon */}
                    <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Plus className="w-4 h-4 text-blue-500" />
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================== HISTORY TAB ===================== */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
          {/* Filters */}
          <div className="p-4 border-b border-gray-200">
            <div className="flex flex-wrap items-end gap-3">
              {/* Teacher filter */}
              <div className="min-w-[180px]">
                <label className="block text-xs font-medium text-gray-600 mb-1">Teacher</label>
                <select
                  value={historyFilterTeacher}
                  onChange={(e) => setHistoryFilterTeacher(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">All Teachers</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              {/* Leave type filter */}
              <div className="min-w-[150px]">
                <label className="block text-xs font-medium text-gray-600 mb-1">Leave Type</label>
                <select
                  value={historyFilterType}
                  onChange={(e) => setHistoryFilterType(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">All Types</option>
                  <option value="emergency">Emergency</option>
                  <option value="earned">Earned</option>
                </select>
              </div>

              {/* Date range */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">From</label>
                <input
                  type="date"
                  value={historyDateFrom}
                  onChange={(e) => setHistoryDateFrom(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">To</label>
                <input
                  type="date"
                  value={historyDateTo}
                  onChange={(e) => setHistoryDateTo(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              {/* Clear filters */}
              {(historyFilterTeacher || historyFilterType || historyDateFrom || historyDateTo) && (
                <button
                  onClick={() => {
                    setHistoryFilterTeacher('')
                    setHistoryFilterType('')
                    setHistoryDateFrom('')
                    setHistoryDateTo('')
                  }}
                  className="px-3 py-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          {loadingHistory ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            </div>
          ) : historyLeaves.length === 0 ? (
            <div className="text-center py-20 text-gray-500">
              <CalendarDays className="w-10 h-10 mx-auto mb-3 text-gray-300" />
              <p className="font-medium">No leave records found</p>
              <p className="text-sm mt-1">Adjust your filters or add leaves from the Calendar View</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-left">
                    <th
                      className="px-4 py-3 font-semibold text-gray-600 cursor-pointer hover:text-gray-900 select-none"
                      onClick={() => handleSort('date')}
                    >
                      <span className="inline-flex items-center gap-1.5">Date <SortIcon col="date" /></span>
                    </th>
                    <th
                      className="px-4 py-3 font-semibold text-gray-600 cursor-pointer hover:text-gray-900 select-none"
                      onClick={() => handleSort('teacher_id')}
                    >
                      <span className="inline-flex items-center gap-1.5">Teacher Name <SortIcon col="teacher_id" /></span>
                    </th>
                    <th
                      className="px-4 py-3 font-semibold text-gray-600 cursor-pointer hover:text-gray-900 select-none"
                      onClick={() => handleSort('leave_type')}
                    >
                      <span className="inline-flex items-center gap-1.5">Leave Type <SortIcon col="leave_type" /></span>
                    </th>
                    <th
                      className="px-4 py-3 font-semibold text-gray-600 cursor-pointer hover:text-gray-900 select-none"
                      onClick={() => handleSort('duration')}
                    >
                      <span className="inline-flex items-center gap-1.5">Duration <SortIcon col="duration" /></span>
                    </th>
                    <th className="px-4 py-3 font-semibold text-gray-600">Reason</th>
                    <th className="px-4 py-3 font-semibold text-gray-600 w-16"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {historyLeaves.map((leave) => (
                    <tr key={leave.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap">{leave.date}</td>
                      <td className="px-4 py-3 text-gray-700">{leave.teachers?.name || '-'}</td>
                      <td className="px-4 py-3"><LeaveTypeBadge type={leave.leave_type} /></td>
                      <td className="px-4 py-3"><DurationBadge duration={leave.duration} /></td>
                      <td className="px-4 py-3 text-gray-600 max-w-xs truncate">{leave.reason}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => deleteLeave(leave.id)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ===================== ADD LEAVE MODAL ===================== */}
      {modalOpen && (
        <AddLeaveModal
          initialDate={modalDate}
          teachers={teachers}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setModalOpen(false)
            fetchMonthLeaves()
            if (activeTab === 'history') fetchHistory()
          }}
        />
      )}
    </div>
  )
}

// --------------- ADD LEAVE MODAL ---------------

function AddLeaveModal({ initialDate, teachers, onClose, onSaved }) {
  const emptyEntry = () => ({
    key: Date.now() + Math.random(),
    teacher_id: '',
    leave_type: 'emergency',
    duration: 'full_day',
    reason: '',
    balance: null,
    loadingBalance: false,
  })

  const [date, setDate] = useState(formatDate(initialDate))
  const [entries, setEntries] = useState([emptyEntry()])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [teacherSearch, setTeacherSearch] = useState({})

  // Update a specific entry field
  function updateEntry(index, field, value) {
    setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, [field]: value } : e)))
  }

  // Fetch leave balance when teacher changes
  async function fetchBalance(index, teacherId) {
    if (!teacherId) {
      updateEntry(index, 'balance', null)
      return
    }
    updateEntry(index, 'loadingBalance', true)
    const { data } = await supabase
      .from('teacher_leave_balance')
      .select('*')
      .eq('teacher_id', teacherId)
      .single()

    setEntries((prev) =>
      prev.map((e, i) =>
        i === index ? { ...e, balance: data || null, loadingBalance: false } : e
      )
    )
  }

  function addAnotherTeacher() {
    setEntries((prev) => [...prev, emptyEntry()])
  }

  function removeEntry(index) {
    if (entries.length <= 1) return
    setEntries((prev) => prev.filter((_, i) => i !== index))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    // Validate all entries
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]
      if (!entry.teacher_id) {
        setError(`Entry ${i + 1}: Please select a teacher.`)
        return
      }
      if (!entry.reason.trim()) {
        setError(`Entry ${i + 1}: Please provide a reason.`)
        return
      }

      // Check quota
      if (entry.balance) {
        if (entry.leave_type === 'emergency' && entry.balance.emergency_remaining <= 0) {
          setError(`Entry ${i + 1}: Emergency leave quota exhausted for this teacher.`)
          return
        }
        if (entry.leave_type === 'earned' && entry.balance.earned_remaining <= 0) {
          setError(`Entry ${i + 1}: Earned leave quota exhausted for this teacher.`)
          return
        }
      }
    }

    // Check for duplicate teacher+date in the batch
    const seen = new Set()
    for (let i = 0; i < entries.length; i++) {
      const key = `${entries[i].teacher_id}_${date}`
      if (seen.has(key)) {
        setError(`Entry ${i + 1}: Duplicate teacher on the same date in this batch.`)
        return
      }
      seen.add(key)
    }

    setSubmitting(true)

    // Check for existing records with same teacher+date in database
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]
      const { data: existing } = await supabase
        .from('leave_records')
        .select('id')
        .eq('teacher_id', entry.teacher_id)
        .eq('date', date)

      if (existing && existing.length > 0) {
        const teacher = teachers.find((t) => t.id === entry.teacher_id)
        setError(`Entry ${i + 1}: ${teacher?.name || 'Teacher'} already has a leave on ${date}.`)
        setSubmitting(false)
        return
      }
    }

    const records = entries.map((entry) => ({
      teacher_id: entry.teacher_id,
      date,
      leave_type: entry.leave_type,
      duration: entry.duration,
      reason: entry.reason.trim(),
    }))

    const { error: insertError } = await supabase.from('leave_records').insert(records)

    if (insertError) {
      setError(insertError.message)
      setSubmitting(false)
      return
    }

    onSaved()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="font-heading text-lg font-bold text-gray-900">Add Leave</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors"
              required
            />
          </div>

          {/* Entries */}
          {entries.map((entry, index) => (
            <div key={entry.key} className="border border-gray-200 rounded-xl p-4 space-y-4 relative">
              {entries.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeEntry(index)}
                  className="absolute top-3 right-3 p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {entries.length > 1 && (
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Teacher {index + 1}
                </p>
              )}

              {/* Teacher Selector */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Teacher</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search teachers..."
                    value={teacherSearch[index] ?? (entry.teacher_id ? teachers.find((t) => t.id === entry.teacher_id)?.name || '' : '')}
                    onChange={(e) => {
                      setTeacherSearch((prev) => ({ ...prev, [index]: e.target.value }))
                      if (entry.teacher_id) updateEntry(index, 'teacher_id', '')
                    }}
                    onFocus={() => {
                      if (entry.teacher_id) {
                        setTeacherSearch((prev) => ({ ...prev, [index]: '' }))
                      }
                    }}
                    className="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors text-sm"
                  />
                  {/* Dropdown */}
                  {!entry.teacher_id && (teacherSearch[index] !== undefined) && (
                    <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                      {teachers
                        .filter((t) => t.name.toLowerCase().includes((teacherSearch[index] || '').toLowerCase()))
                        .map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              updateEntry(index, 'teacher_id', t.id)
                              setTeacherSearch((prev) => ({ ...prev, [index]: undefined }))
                              fetchBalance(index, t.id)
                            }}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50 hover:text-blue-700 transition-colors"
                          >
                            {t.name}
                          </button>
                        ))}
                      {teachers.filter((t) => t.name.toLowerCase().includes((teacherSearch[index] || '').toLowerCase())).length === 0 && (
                        <div className="px-3 py-2 text-sm text-gray-500">No teachers found</div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Leave Balance Display */}
              {entry.teacher_id && (
                <div className="bg-gray-50 rounded-lg px-4 py-3 space-y-1.5">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Leave Balance</p>
                  {entry.loadingBalance ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading...
                    </div>
                  ) : entry.balance ? (
                    <>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-gray-700">Emergency:</span>
                        <span className="font-semibold text-gray-900">
                          {entry.balance.emergency_remaining}/{entry.balance.emergency_total}
                        </span>
                        <span className="text-gray-500">remaining</span>
                        {entry.balance.emergency_remaining > 0 ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-500" />
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-gray-700">Earned:</span>
                        <span className="font-semibold text-gray-900">
                          {entry.balance.earned_remaining}/{entry.balance.earned_total}
                        </span>
                        <span className="text-gray-500">remaining</span>
                        {entry.balance.earned_remaining > 0 ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-500" />
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-gray-500">No balance data found</p>
                  )}
                </div>
              )}

              {/* Quota exhausted warning */}
              {entry.teacher_id && entry.balance && (
                <>
                  {entry.leave_type === 'emergency' && entry.balance.emergency_remaining <= 0 && (
                    <div className="flex items-center gap-2 bg-red-50 text-red-700 px-3 py-2 rounded-lg text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      Emergency leave quota exhausted. Cannot submit.
                    </div>
                  )}
                  {entry.leave_type === 'earned' && entry.balance.earned_remaining <= 0 && (
                    <div className="flex items-center gap-2 bg-red-50 text-red-700 px-3 py-2 rounded-lg text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      Earned leave quota exhausted. Cannot submit.
                    </div>
                  )}
                </>
              )}

              {/* Leave Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Leave Type</label>
                <div className="flex gap-3">
                  {['emergency', 'earned'].map((type) => (
                    <label
                      key={type}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg border cursor-pointer text-sm font-medium transition-colors ${
                        entry.leave_type === type
                          ? type === 'emergency'
                            ? 'border-red-300 bg-red-50 text-red-700'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`leave_type_${index}`}
                        value={type}
                        checked={entry.leave_type === type}
                        onChange={() => updateEntry(index, 'leave_type', type)}
                        className="sr-only"
                      />
                      <span className="capitalize">{type}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Duration */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Duration</label>
                <div className="flex gap-2">
                  {[
                    { value: 'full_day', label: 'Full Day' },
                    { value: 'first_half', label: 'First Half' },
                    { value: 'second_half', label: 'Second Half' },
                  ].map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm font-medium transition-colors ${
                        entry.duration === opt.value
                          ? 'border-blue-300 bg-blue-50 text-blue-700'
                          : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`duration_${index}`}
                        value={opt.value}
                        checked={entry.duration === opt.value}
                        onChange={() => updateEntry(index, 'duration', opt.value)}
                        className="sr-only"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Reason */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Reason</label>
                <textarea
                  value={entry.reason}
                  onChange={(e) => updateEntry(index, 'reason', e.target.value)}
                  placeholder="Enter reason for leave..."
                  rows={2}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors text-sm resize-none"
                  required
                />
              </div>
            </div>
          ))}

          {/* Add Another Teacher */}
          <button
            type="button"
            onClick={addAnotherTeacher}
            className="flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Another Teacher
          </button>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2 bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          {/* Submit */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Saving...' : `Save Leave${entries.length > 1 ? 's' : ''}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
