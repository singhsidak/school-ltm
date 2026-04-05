import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './hooks/useAuth'
import ProtectedRoute from './components/Layout/ProtectedRoute'
import Sidebar from './components/Layout/Sidebar'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import TeachersPage from './pages/TeachersPage'
import LeavePage from './pages/LeavePage'
import TimetablePage from './pages/TimetablePage'
import AssignmentsPage from './pages/AssignmentsPage'
import SettingsPage from './pages/SettingsPage'

function AppLayout({ children }) {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar />
      <main className="flex-1 overflow-auto">
        <div className="p-6 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<ProtectedRoute><AppLayout><DashboardPage /></AppLayout></ProtectedRoute>} />
          <Route path="/teachers" element={<ProtectedRoute><AppLayout><TeachersPage /></AppLayout></ProtectedRoute>} />
          <Route path="/leave" element={<ProtectedRoute><AppLayout><LeavePage /></AppLayout></ProtectedRoute>} />
          <Route path="/timetable" element={<ProtectedRoute><AppLayout><TimetablePage /></AppLayout></ProtectedRoute>} />
          <Route path="/assignments" element={<ProtectedRoute><AppLayout><AssignmentsPage /></AppLayout></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><AppLayout><SettingsPage /></AppLayout></ProtectedRoute>} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
