import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { AuthLayout } from './components/layout/AuthLayout';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { useAuth } from './hooks/useAuth';
import { getDefaultHomeRoute } from './lib/routeUtils';

// Auth Pages
import { Login } from './pages/auth/Login';
import { Signup } from './pages/auth/Signup';
import { VerifyEmail } from './pages/auth/VerifyEmail';
import { ForgotPassword } from './pages/auth/ForgotPassword';
import { ResetPassword } from './pages/auth/ResetPassword';

// Dashboard & App Pages
import { Dashboard } from './pages/dashboard/Dashboard';
import { AdminDashboard } from './pages/dashboard/AdminDashboard';
import { Employees } from './pages/admin/Employees';
import { Profile } from './pages/employee/Profile';
import { Attendance } from './pages/employee/Attendance';
import { AdminAttendance } from './pages/admin/Attendance';
import { Leave } from './pages/employee/Leave';
import { AdminLeave } from './pages/admin/Leave';
import { Salary } from './pages/employee/Salary';
import { AdminPayroll } from './pages/admin/Payroll';
import { Reports } from './pages/admin/Reports';
import { Notifications } from './pages/dashboard/Notifications';
import { Settings } from './pages/dashboard/Settings';

// Error Pages
import { Forbidden } from './pages/errors/Forbidden';
import { NotFound } from './pages/errors/NotFound';

function RoleHomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={getDefaultHomeRoute(user?.role)} replace />;
}

function App() {
  return (
    <Router>
      <Routes>
        {/* Authentication Routes */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
        </Route>

        {/* Protected App Routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<AppLayout />}>
            <Route index element={<RoleHomeRedirect />} />

            {/* Employee & Self-Service Routes (HR may also view employee dashboard) */}
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="profile" element={<Profile />} />
            <Route path="attendance" element={<Attendance />} />
            <Route path="leave" element={<Leave />} />
            <Route path="salary" element={<Salary />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="settings" element={<Settings />} />
            <Route path="forbidden" element={<Forbidden />} />

            {/* HR Routes */}
            <Route element={<ProtectedRoute allowedRoles={['HR']} />}>
              <Route path="admin/dashboard" element={<AdminDashboard />} />
              <Route path="admin/employees" element={<Employees />} />
              <Route path="admin/attendance" element={<AdminAttendance />} />
              <Route path="leave-requests" element={<AdminLeave />} />
              <Route path="payroll" element={<AdminPayroll />} />
              <Route path="admin/reports" element={<Reports />} />
            </Route>
          </Route>
        </Route>

        {/* Fallback 404 */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}

export default App;
