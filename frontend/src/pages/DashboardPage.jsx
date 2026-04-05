import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  Users,
  CalendarDays,
  GraduationCap,
  AlertTriangle,
  CheckCircle,
  Plus,
  Clock,
  UserCheck,
  Eye,
  Loader2,
  AlertCircle
} from 'lucide-react'

function StatCard({ title, value, icon: Icon, color, loading }) {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    green: 'bg-green-50 text-green-600 border-green-100',
    red: 'bg-red-50 text-red-600 border-red-100',
  }
  const iconBgMap = {
    blue: 'bg-blue-100',
    amber: 'bg-amber-100',
    green: 'bg-green-100',
    red: 'bg-red-100',
  }

  return (
    <div className={`rounded-xl border p-5 ${colorMap[color]}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium opacity-75">{title}</p>
          {loading ? (
            <Loader2 className="w-5 h-5 mt-2 animate-spin" />
          ) : (
            <p className="text-3xl font-bold mt-1">{value}</p>
          )}
        </div>
        <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${iconBgMap[color]}`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </div>
  )
}

function LeaveTypeBadge({ type }) {
  const styles = {
    casual: 'bg-blue-100 text-blue-700',
    sick: 'bg-red-100 text-red-700',
    earned: 'bg-purple-100 text-purple-700',
    maternity: 'bg-pink-100 text-pink-700',
    emergency: 'bg-orange-100 text-orange-700',
  }
  const style = styles[type?.toLowerCase()] || 'bg-gray-100 text-gray-700'

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${style}`}>
      {type || 'N/A'}
    </span>
  )
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    totalTeachers: 0,
    onLeaveToday: 0,
    totalClasses: 0,
    conflicts: 0,
  })
  const [leavesToday, setLeavesToday] = useState([])
  const [quotaAlerts, setQuotaAlerts] = useState([])

  const today = new Date()
  const hour = today.getHours()
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'
  const formattedDate = today.toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  useEffect(() => {
    fetchDashboardData()
  }, [])

  async function fetchDashboardData() {
    setLoading(true)
    try {
      const todayStr = new Date().toISOString().split('T')[0]

      const [teachersRes, leavesTodayRes, classesRes, conflictsRes, balancesRes] = await Promise.all([
        supabase.from('teachers').select('id', { count: 'exact' }).eq('is_active', true),
        supabase.from('leave_records').select('*, teachers(name)').eq('date', todayStr),
        supabase.from('classes').select('id', { count: 'exact' }),
        supabase.from('timetable_conflicts').select('*'),
        supabase.from('teacher_leave_balance').select('*, teachers(name)'),
      ])

      setStats({
        totalTeachers: teachersRes.count || 0,
        onLeaveToday: leavesTodayRes.data?.length || 0,
        totalClasses: classesRes.count || 0,
        conflicts: conflictsRes.data?.length || 0,
      })

      setLeavesToday(leavesTodayRes.data || [])

      // Find teachers nearing quota exhaustion (80%+ used)
      const alerts = (balancesRes.data || []).filter((b) => {
        if (!b.total_allowed || b.total_allowed === 0) return false
        const used = b.used || 0
        return used / b.total_allowed >= 0.8
      })
      setQuotaAlerts(alerts)
    } catch (err) {
      console.error('Error fetching dashboard data:', err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-sm text-gray-500">{formattedDate}</p>
        <h1 className="text-2xl font-bold text-gray-900 mt-1">
          {greeting}, Headmistress
        </h1>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Active Teachers"
          value={stats.totalTeachers}
          icon={Users}
          color="blue"
          loading={loading}
        />
        <StatCard
          title="On Leave Today"
          value={stats.onLeaveToday}
          icon={CalendarDays}
          color="amber"
          loading={loading}
        />
        <StatCard
          title="Total Classes"
          value={stats.totalClasses}
          icon={GraduationCap}
          color="green"
          loading={loading}
        />
        <StatCard
          title="Timetable Conflicts"
          value={stats.conflicts}
          icon={AlertTriangle}
          color={stats.conflicts > 0 ? 'red' : 'green'}
          loading={loading}
        />
      </div>

      {/* Teachers on Leave Today */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Teachers on Leave Today</h2>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
          </div>
        ) : leavesToday.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-500">
            <CheckCircle className="w-10 h-10 text-green-500 mb-3" />
            <p className="text-sm font-medium">No teachers on leave today</p>
            <p className="text-xs text-gray-400 mt-1">All staff members are available</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-6 py-3 text-left font-medium text-gray-500">Teacher Name</th>
                  <th className="px-6 py-3 text-left font-medium text-gray-500">Leave Type</th>
                  <th className="px-6 py-3 text-left font-medium text-gray-500">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {leavesToday.map((leave) => (
                  <tr key={leave.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3 font-medium text-gray-900">
                      {leave.teachers?.name || 'Unknown'}
                    </td>
                    <td className="px-6 py-3">
                      <LeaveTypeBadge type={leave.leave_type} />
                    </td>
                    <td className="px-6 py-3 text-gray-600">
                      {leave.duration || 'Full Day'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link
            to="/leave"
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 hover:border-blue-300 hover:bg-blue-50 transition-colors group"
          >
            <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center group-hover:bg-blue-200 transition-colors">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-sm font-medium text-gray-700 group-hover:text-blue-700">Add Leave</span>
          </Link>
          <Link
            to="/timetable"
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 hover:border-green-300 hover:bg-green-50 transition-colors group"
          >
            <div className="w-10 h-10 rounded-lg bg-green-100 text-green-600 flex items-center justify-center group-hover:bg-green-200 transition-colors">
              <Clock className="w-5 h-5" />
            </div>
            <span className="text-sm font-medium text-gray-700 group-hover:text-green-700">View Timetable</span>
          </Link>
          <Link
            to="/teachers"
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 hover:border-purple-300 hover:bg-purple-50 transition-colors group"
          >
            <div className="w-10 h-10 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center group-hover:bg-purple-200 transition-colors">
              <UserCheck className="w-5 h-5" />
            </div>
            <span className="text-sm font-medium text-gray-700 group-hover:text-purple-700">Manage Teachers</span>
          </Link>
          <Link
            to="/assignments"
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 hover:border-amber-300 hover:bg-amber-50 transition-colors group"
          >
            <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center group-hover:bg-amber-200 transition-colors">
              <Eye className="w-5 h-5" />
            </div>
            <span className="text-sm font-medium text-gray-700 group-hover:text-amber-700">View Conflicts</span>
          </Link>
        </div>
      </div>

      {/* Alerts - Leave Quota Exhaustion */}
      {quotaAlerts.length > 0 && (
        <div className="bg-white rounded-xl border border-red-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-red-100 bg-red-50">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-500" />
              <h2 className="text-lg font-semibold text-red-800">Leave Quota Alerts</h2>
            </div>
            <p className="text-sm text-red-600 mt-1">
              The following teachers have used 80% or more of their leave quota
            </p>
          </div>
          <div className="divide-y divide-red-100">
            {quotaAlerts.map((alert) => {
              const used = alert.used || 0
              const total = alert.total_allowed || 0
              const percentage = total > 0 ? Math.round((used / total) * 100) : 0

              return (
                <div key={alert.id} className="px-6 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {alert.teachers?.name || 'Unknown Teacher'}
                    </p>
                    <p className="text-xs text-gray-500 capitalize">
                      {alert.leave_type || 'General'} Leave
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-red-600">
                      {used}/{total} days used
                    </p>
                    <div className="w-24 h-1.5 bg-red-100 rounded-full mt-1">
                      <div
                        className="h-full bg-red-500 rounded-full"
                        style={{ width: `${Math.min(percentage, 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
