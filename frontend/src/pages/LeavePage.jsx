import { useState, useEffect, useCallback } from 'react'
import { useLocation } from 'react-router-dom'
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
  ShieldAlert,
  UserCheck,
  Check,
  EyeOff,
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
  const location = useLocation()
  const initialTab = new URLSearchParams(location.search).get('tab') || 'calendar'
  const [activeTab, setActiveTab] = useState(initialTab)

  // Calendar state
  const today = new Date()
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [expandedCalendarDate, setExpandedCalendarDate] = useState(null) // dateStr for "show all" popup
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

  // Coverage state
  const [coverageRecords, setCoverageRecords] = useState([])
  const [loadingCoverage, setLoadingCoverage] = useState(false)
  const [coverageFilter, setCoverageFilter] = useState('pending') // 'pending' | 'all'
  const [expandedCoverage, setExpandedCoverage] = useState(null) // coverage id being resolved
  const [substituteSuggestions, setSubstituteSuggestions] = useState([]) // suggestions for expanded
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [resolvingId, setResolvingId] = useState(null)

  // ----- Fetch teachers once -----
  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('teachers')
        .select('id, name, subject_expertise')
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

  // ----- Coverage: fetch all records -----
  const fetchCoverage = useCallback(async () => {
    setLoadingCoverage(true)
    const { data } = await supabase
      .from('leave_coverage')
      .select(`
        *,
        leave_records(date, duration, leave_type),
        classes(name),
        original_teacher:teachers!leave_coverage_original_teacher_id_fkey(name),
        substitute_teacher:teachers!leave_coverage_substitute_teacher_id_fkey(name)
      `)
      .order('created_at', { ascending: false })
    if (data) setCoverageRecords(data)
    setLoadingCoverage(false)
  }, [])

  useEffect(() => {
    if (activeTab === 'coverage') {
      setLoadingCoverage(true)
      fetch(`${import.meta.env.VITE_API_URL}/api/leave-coverage/detect-all`, { method: 'POST' })
        .finally(() => fetchCoverage())
    }
  }, [activeTab, fetchCoverage])

  // ----- Coverage: load substitute suggestions for a record -----
  async function loadSuggestions(coverageId) {
    if (expandedCoverage === coverageId) { setExpandedCoverage(null); return }
    setExpandedCoverage(coverageId)
    setLoadingSuggestions(true)
    setSubstituteSuggestions([])
    const res = await fetch(`${import.meta.env.VITE_API_URL}/api/leave-coverage/substitute-suggestions/${coverageId}`)
    const data = await res.json()
    setSubstituteSuggestions(data)
    setLoadingSuggestions(false)
  }

  // ----- Coverage: resolve (assign substitute) -----
  async function resolveWithSubstitute(coverageId, substituteTeacherId) {
    setResolvingId(coverageId)
    await fetch(`${import.meta.env.VITE_API_URL}/api/leave-coverage/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coverage_id: coverageId, substitute_teacher_id: substituteTeacherId }),
    })
    setExpandedCoverage(null)
    setResolvingId(null)
    fetchCoverage()
  }

  // ----- Coverage: ignore -----
  async function ignoreCoverage(coverageId) {
    await fetch(`${import.meta.env.VITE_API_URL}/api/leave-coverage/ignore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coverage_id: coverageId }),
    })
    fetchCoverage()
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
        <button
          onClick={() => setActiveTab('coverage')}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === 'coverage' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Coverage
          {coverageRecords.filter(c => c.status === 'pending').length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 text-xs font-bold bg-red-500 text-white rounded-full">
              {coverageRecords.filter(c => c.status === 'pending').length}
            </span>
          )}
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
            {/* Month/Year jump pickers */}
            <div className="flex items-center gap-2">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(parseInt(e.target.value))}
                className="px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i}>{m}</option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(parseInt(e.target.value))}
                className="px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                {Array.from({ length: 10 }, (_, i) => today.getFullYear() - 2 + i).map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Day Headers */}
          <div className="grid grid-cols-7 border-b border-gray-200">
            {DAY_NAMES.map((d) => (
              <div key={d} className={`py-2.5 text-center text-xs font-semibold uppercase tracking-wider ${d === 'Sun' ? 'text-red-400' : 'text-gray-500'}`}>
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
                const isSunday = day.date.getDay() === 0
                const isExpanded = expandedCalendarDate === dateStr

                return (
                  <div
                    key={idx}
                    className={`relative min-h-[90px] p-2 border-b border-r border-gray-100 group ${
                      isSunday
                        ? 'bg-red-50/40'
                        : !isCurrentMonth
                        ? 'bg-gray-50/60'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <button
                        onClick={() => !isSunday && openModal(day.date)}
                        className={`inline-flex items-center justify-center w-7 h-7 text-sm font-medium rounded-full transition-colors ${
                          isToday
                            ? 'bg-blue-600 text-white ring-2 ring-blue-300'
                            : isSunday
                            ? 'text-red-400 cursor-default'
                            : isCurrentMonth
                            ? 'text-gray-900 hover:bg-blue-50'
                            : 'text-gray-400 hover:bg-blue-50'
                        }`}
                      >
                        {day.date.getDate()}
                      </button>
                      {isSunday && (
                        <span className="text-[9px] font-medium text-red-400 uppercase tracking-wide mt-1">Holiday</span>
                      )}
                      {!isSunday && (
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => openModal(day.date)}>
                            <Plus className="w-4 h-4 text-blue-500" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Leave indicators */}
                    {leaves.length > 0 && (
                      <div className="mt-1 space-y-0.5">
                        {(isExpanded ? leaves : leaves.slice(0, 2)).map((l) => (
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
                        ))}
                        {!isExpanded && leaves.length > 2 && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setExpandedCalendarDate(dateStr) }}
                            className="text-[10px] font-medium text-blue-600 hover:text-blue-800 px-1.5 py-0.5 rounded hover:bg-blue-50 transition-colors"
                          >
                            +{leaves.length - 2} more
                          </button>
                        )}
                        {isExpanded && leaves.length > 2 && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setExpandedCalendarDate(null) }}
                            className="text-[10px] font-medium text-gray-500 hover:text-gray-700 px-1.5 py-0.5 rounded hover:bg-gray-100 transition-colors"
                          >
                            Show less
                          </button>
                        )}
                      </div>
                    )}
                  </div>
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
                    <th
                      className="px-4 py-3 font-semibold text-gray-600 cursor-pointer hover:text-gray-900 select-none"
                      onClick={() => handleSort('updated_at')}
                    >
                      <span className="inline-flex items-center gap-1.5">Last Updated <SortIcon col="updated_at" /></span>
                    </th>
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
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap text-xs">
                        {leave.updated_at
                          ? new Date(leave.updated_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                          : leave.created_at
                          ? new Date(leave.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                          : '-'}
                      </td>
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

      {/* ===================== COVERAGE TAB ===================== */}
      {activeTab === 'coverage' && (
        <div className="space-y-4">
          {/* Filter bar */}
          <div className="flex items-center gap-2">
            {['pending', 'all'].map(f => (
              <button
                key={f}
                onClick={() => setCoverageFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors capitalize ${
                  coverageFilter === f
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                }`}
              >
                {f === 'pending' ? 'Needs Action' : 'All Records'}
              </button>
            ))}
            <button onClick={async () => {
              setLoadingCoverage(true)
              await fetch(`${import.meta.env.VITE_API_URL}/api/leave-coverage/reset-and-detect`, { method: 'POST' })
              fetchCoverage()
            }} className="ml-auto px-3 py-1.5 text-sm text-gray-500 hover:text-gray-800 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
              Refresh
            </button>
          </div>

          {loadingCoverage ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            </div>
          ) : (() => {
            const shown = coverageFilter === 'pending'
              ? coverageRecords.filter(c => c.status === 'pending')
              : coverageRecords
            const isPast = (dateStr) => new Date(dateStr) < new Date(new Date().toDateString())

            if (shown.length === 0) return (
              <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center py-20 text-gray-500">
                <Check className="w-10 h-10 text-green-500 mb-3" />
                <p className="font-medium">All coverage slots are handled</p>
                <p className="text-sm text-gray-400 mt-1">No pending substitutions needed</p>
              </div>
            )

            return shown.map(cov => {
              const past = isPast(cov.leave_records?.date)
              const isExpanded = expandedCoverage === cov.id
              return (
                <div key={cov.id} className={`bg-white rounded-xl border overflow-hidden ${
                  cov.status === 'pending' ? 'border-amber-200' : cov.status === 'resolved' ? 'border-green-200' : 'border-gray-200'
                }`}>
                  {/* Card header */}
                  <div className="px-5 py-4 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        cov.status === 'pending' ? 'bg-amber-100 text-amber-600' :
                        cov.status === 'resolved' ? 'bg-green-100 text-green-600' :
                        'bg-gray-100 text-gray-400'
                      }`}>
                        {cov.status === 'resolved' ? <CheckCircle2 className="w-4 h-4" /> :
                         cov.status === 'ignored' ? <EyeOff className="w-4 h-4" /> :
                         <ShieldAlert className="w-4 h-4" />}
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">
                          {cov.original_teacher?.name} · {cov.subject}
                        </p>
                        <p className="text-sm text-gray-500 mt-0.5">
                          {cov.classes?.name} · Period {cov.period_number} · {cov.day}
                          {' · '}
                          <span className="font-medium text-gray-700">{cov.leave_records?.date}</span>
                          {past && <span className="ml-2 text-xs text-gray-400">(past)</span>}
                        </p>
                        {cov.status === 'resolved' && (
                          <p className="text-sm text-green-700 mt-1 font-medium">
                            ✓ Substitute: {cov.substitute_teacher?.name}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {(cov.status === 'pending' || cov.status === 'resolved') && (
                        <>
                          <button
                            onClick={() => loadSuggestions(cov.id)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                              cov.status === 'resolved'
                                ? 'border border-gray-300 text-gray-600 hover:bg-gray-50'
                                : 'bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            {isExpanded ? 'Hide' : cov.status === 'resolved' ? 'Change Substitute' : 'Assign Substitute'}
                          </button>
                          {cov.status === 'pending' && past && (
                            <button
                              onClick={() => ignoreCoverage(cov.id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border border-gray-200 text-gray-500 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                              Ignore
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Substitute picker */}
                  {isExpanded && (
                    <div className="border-t border-gray-100 bg-gray-50 px-5 py-4">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                        Select Substitute Teacher
                      </p>
                      {loadingSuggestions ? (
                        <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                          <Loader2 className="w-4 h-4 animate-spin" /> Loading suggestions...
                        </div>
                      ) : substituteSuggestions.length === 0 ? (
                        <p className="text-sm text-gray-500">No available teachers found.</p>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                          {substituteSuggestions.map(t => (
                            <div key={t.id} className={`flex items-center justify-between px-4 py-3 rounded-lg border bg-white ${
                              t.unavailable ? 'opacity-50 border-gray-200' : 'border-gray-200 hover:border-blue-300'
                            }`}>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-medium text-gray-900">{t.name}</span>
                                  {t.teaches_subject && (
                                    <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full border border-blue-100">Same subject</span>
                                  )}
                                  {t.teaches_this_class && (
                                    <span className="text-xs px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full border border-purple-100">Teaches this class</span>
                                  )}
                                  {t.is_on_leave && (
                                    <span className="text-xs px-2 py-0.5 bg-red-50 text-red-600 rounded-full border border-red-100">On leave</span>
                                  )}
                                  {t.overloaded_day && !t.is_on_leave && (
                                    <span className="text-xs px-2 py-0.5 bg-orange-50 text-orange-600 rounded-full border border-orange-100">
                                      Max periods reached ({t.current_day_periods}/{t.max_periods_per_day})
                                    </span>
                                  )}
                                  {t.overloaded_class && !t.is_on_leave && !t.overloaded_day && (
                                    <span className="text-xs px-2 py-0.5 bg-orange-50 text-orange-600 rounded-full border border-orange-100">At class period limit</span>
                                  )}
                                </div>
                                {(t.subject_expertise || []).length > 0 && (
                                  <p className="text-xs text-gray-400 mt-0.5">{t.subject_expertise.join(', ')}</p>
                                )}
                              </div>
                              {!t.unavailable ? (
                                <button
                                  disabled={resolvingId === cov.id}
                                  onClick={() => resolveWithSubstitute(cov.id, t.id)}
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                                >
                                  {resolvingId === cov.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                  Assign
                                </button>
                              ) : (
                                <span className="text-xs text-gray-400 italic">Unavailable</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          })()}
        </div>
      )}

      {/* ===================== ADD LEAVE MODAL ===================== */}
      {modalOpen && (
        <AddLeaveModal
          initialDate={modalDate}
          teachers={teachers}
          onClose={() => setModalOpen(false)}
          onSaved={async (savedLeaveIds) => {
            setModalOpen(false)
            fetchMonthLeaves()
            if (activeTab === 'history') fetchHistory()
            // Auto-detect coverage conflicts for each saved leave
            if (savedLeaveIds?.length) {
              const results = await Promise.all(savedLeaveIds.map(id =>
                fetch(`${import.meta.env.VITE_API_URL}/api/leave-coverage/detect/${id}`, { method: 'POST' }).then(r => r.json())
              ))
              fetchCoverage()
              // Only switch to coverage tab if conflicts were actually detected
              const hasConflicts = results.some(r => r.created > 0)
              if (hasConflicts) setActiveTab('coverage')
            }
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
  const [teacherDropdownOpen, setTeacherDropdownOpen] = useState({})
  const [subjectFilter, setSubjectFilter] = useState({})
  const [subjectFilterOpen, setSubjectFilterOpen] = useState({})
  const [allSubjects, setAllSubjects] = useState([])
  // teacherSubjectMap: { teacher_id -> Set of subjects they're assigned to teach }
  const [teacherSubjectMap, setTeacherSubjectMap] = useState({})

  // Fetch subjects and teacher assignments for the filter
  useEffect(() => {
    Promise.all([
      supabase.from('class_subjects').select('subject'),
      supabase.from('teaching_assignments').select('teacher_id, subject'),
    ]).then(([subjectsRes, assignmentsRes]) => {
      if (subjectsRes.data)
        setAllSubjects([...new Set(subjectsRes.data.map((r) => r.subject))].sort())
      if (assignmentsRes.data) {
        const map = {}
        assignmentsRes.data.forEach(({ teacher_id, subject }) => {
          if (!map[teacher_id]) map[teacher_id] = new Set()
          map[teacher_id].add(subject)
        })
        setTeacherSubjectMap(map)
      }
    })
  }, [])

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

      // Check quota using DB view fields: emergency_remaining / earned_remaining
      if (entry.balance) {
        const emergencyRemaining = entry.balance.emergency_remaining ?? entry.balance.emergency_leave_quota - (entry.balance.emergency_taken || 0)
        const earnedRemaining = entry.balance.earned_remaining ?? entry.balance.earned_leave_quota - (entry.balance.earned_taken || 0)
        if (entry.leave_type === 'emergency' && emergencyRemaining <= 0) {
          setError(`Entry ${i + 1}: Emergency leave quota exhausted for this teacher.`)
          return
        }
        if (entry.leave_type === 'earned' && earnedRemaining <= 0) {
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

    const { data: inserted, error: insertError } = await supabase
      .from('leave_records')
      .insert(records)
      .select('id')

    if (insertError) {
      setError(insertError.message)
      setSubmitting(false)
      return
    }

    onSaved(inserted?.map(r => r.id) || [])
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
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-gray-700">Teacher</label>
                  <button
                    type="button"
                    onClick={() => setSubjectFilterOpen((prev) => ({ ...prev, [index]: !prev[index] }))}
                    className={`text-xs px-2 py-1 rounded-md border transition-colors ${
                      subjectFilter[index]
                        ? 'bg-blue-50 border-blue-300 text-blue-700'
                        : 'border-gray-200 text-gray-500 hover:border-gray-300 hover:text-gray-700'
                    }`}
                  >
                    {subjectFilter[index] ? `Subject: ${subjectFilter[index]}` : 'Filter by subject'}
                  </button>
                </div>

                {/* Subject filter — shown only when toggled */}
                {subjectFilterOpen[index] && (
                  <div className="mb-2 flex gap-2">
                    <select
                      value={subjectFilter[index] || ''}
                      onChange={(e) => {
                        setSubjectFilter((prev) => ({ ...prev, [index]: e.target.value }))
                        if (!e.target.value) setSubjectFilterOpen((prev) => ({ ...prev, [index]: false }))
                      }}
                      autoFocus
                      className="flex-1 px-3 py-2 border border-blue-300 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      <option value="">All subjects</option>
                      {allSubjects.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    {subjectFilter[index] && (
                      <button
                        type="button"
                        onClick={() => {
                          setSubjectFilter((prev) => ({ ...prev, [index]: '' }))
                          setSubjectFilterOpen((prev) => ({ ...prev, [index]: false }))
                        }}
                        className="px-2 py-1 text-xs text-gray-500 hover:text-red-600 border border-gray-200 rounded-lg hover:border-red-200 transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}

                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search teachers..."
                    value={teacherSearch[index] ?? (entry.teacher_id ? teachers.find((t) => t.id === entry.teacher_id)?.name || '' : '')}
                    onChange={(e) => {
                      setTeacherSearch((prev) => ({ ...prev, [index]: e.target.value }))
                      setTeacherDropdownOpen((prev) => ({ ...prev, [index]: true }))
                      if (entry.teacher_id) updateEntry(index, 'teacher_id', '')
                    }}
                    onFocus={() => {
                      if (entry.teacher_id) {
                        setTeacherSearch((prev) => ({ ...prev, [index]: '' }))
                        updateEntry(index, 'teacher_id', '')
                      }
                      setTeacherDropdownOpen((prev) => ({ ...prev, [index]: true }))
                    }}
                    onBlur={() => setTimeout(() => setTeacherDropdownOpen((prev) => ({ ...prev, [index]: false })), 150)}
                    className="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-colors text-sm"
                  />
                  {/* Dropdown */}
                  {!entry.teacher_id && teacherDropdownOpen[index] && (() => {
                    const filtered = teachers.filter((t) => {
                      const matchesName = t.name.toLowerCase().includes((teacherSearch[index] || '').toLowerCase())
                      const matchesSubject = !subjectFilter[index] ||
                        (teacherSubjectMap[t.id]?.has(subjectFilter[index]) ?? false) ||
                        (t.subject_expertise || []).includes(subjectFilter[index])
                      return matchesName && matchesSubject
                    })
                    return (
                      <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-52 overflow-y-auto">
                        {filtered.length === 0 ? (
                          <div className="px-3 py-3 text-sm text-gray-500">No teachers found</div>
                        ) : filtered.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              updateEntry(index, 'teacher_id', t.id)
                              setTeacherSearch((prev) => ({ ...prev, [index]: undefined }))
                              setTeacherDropdownOpen((prev) => ({ ...prev, [index]: false }))
                              fetchBalance(index, t.id)
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-blue-50 transition-colors border-b border-gray-50 last:border-0"
                          >
                            <div className="text-sm font-medium text-gray-800">{t.name}</div>
                            {(t.subject_expertise || []).length > 0 && (
                              <div className="text-xs text-gray-400 mt-0.5">{t.subject_expertise.join(', ')}</div>
                            )}
                          </button>
                        ))}
                      </div>
                    )
                  })()}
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
