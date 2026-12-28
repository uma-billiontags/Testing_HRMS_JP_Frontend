// App.tsx
import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./components/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./components/Login";
import Sidebar from "./components/Sidebar";
import Reports_Admin from "./components/admin/insights/Reports_Admin";
import Audit_History_Admin from "./components/admin/insights/Audit_History_Admin";
import Reports_Employee from "./components/employee/insights/Reports_Employee";
import Audit_History_Employee from "./components/employee/insights/Audit_History_Employee";
import Admin_Dashboard from "./components/admin/Admin_Dashboard";
import Departments_Admin from "./components/admin/Departments_Admin";
import AdminTaskWorkspace from "./components/admin/AdminTaskWorkspace";
import Employee_Dashboard from "./components/employee/Employee_Dashboard";
import Team_Access from "./components/admin/Team_Access";
import EmployeeJiraTasks from "./components/employee/tasks/EmployeeJiraTasks";
import Team_Tasks_TL from "./components/employee/tasks/Team_Tasks_TL";
import Upcoming_Scheduled_Tasks_Admin from "./components/admin/tasks/Employee_Tasks/Upcoming_Scheduled_Tasks_Admin";
import My_Upcoming_Task_Admin from "./components/admin/tasks/My_Tasks/My_Upcoming_Task_Admin";
import Employee_Upcoming_Tasks from "./components/employee/tasks/Employee_Upcoming_Tasks";
import Attendance_Admin from "./components/admin/attendance/Attendance_Admin";
import Attendance_Employee from "./components/employee/attendance/Attendance_Employee";
import EmployeeRequests from "./components/requests/EmployeeRequests";
import AdminRequests from "./components/requests/AdminRequests";
import TaskRequestsWorkspace from "./components/requests/TaskRequestsWorkspace";
import Performance_Report from "./components/common/Performance_Report";
import WorkScheduleSettings from "./components/admin/WorkScheduleSettings";
import RecurringKpiTargets from "./components/admin/RecurringKpiTargets";
import Header from "./components/common/Header";


// Shared shell: Sidebar on the left, page content on the right.
// Every admin page and every employee page renders inside this.
function DashboardLayout({ role }: { role: "admin" | "employee" }) {
  const { user } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem("hrms_sidebar_collapsed") === "true";
  });

  useEffect(() => {
    try {
      if (location.pathname.toLowerCase().replace(/\/$/, "") !== "/admin/departments") {
        sessionStorage.removeItem("admin-departments-board-view-v2");
      }
    } catch { /* Ignore storage restrictions; department navigation should still work. */ }
  }, [location.pathname]);

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("hrms_sidebar_collapsed", String(next));
      return next;
    });
  };

  if (!user) return null; // ProtectedRoute guarantees this won't render without a user, but satisfies TS

  return (
    <div className={`db-root ${collapsed ? "sidebar-collapsed" : ""}`}>
      <Sidebar
        role={role}
        userName={user.name}
        collapsed={collapsed}
        onToggle={toggleSidebar}
      />
      <div className="db-main">
        <Header
          role={role}
          userName={user.name}
          sidebarCollapsed={collapsed}
          onToggleSidebar={toggleSidebar}
        />
        <main className="db-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
// Decides where "/" sends someone, based on whether they're logged in and their role.
function RootRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "admin" ? "/admin/dashboard" : "/employee/normal_tasks"} replace />;
}

function TeamLeadDepartments() {
  const { user } = useAuth();
  if (!user?.is_tl) return <Navigate to="/employee/dashboard" replace />;
  return <Departments_Admin teamLeadView />;
}

function LegacyAdminTaskRedirect({ tab }: { tab: string }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set("tab", tab);
  return <Navigate to={`/admin/task_workspace?${params.toString()}`} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />

          {/* Admin-only */}
          <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
            <Route element={<DashboardLayout role="admin" />}>
              <Route path="/admin/dashboard" element={<Admin_Dashboard />} />
              <Route path="/admin/departments" element={<Departments_Admin />} />
              <Route path="/admin/task_workspace" element={<AdminTaskWorkspace />} />
              <Route path="/admin/attendance" element={<Attendance_Admin />} />
              <Route path="/admin/requests" element={<AdminRequests />} />
              <Route path="/admin/my_upcoming_tasks" element={<My_Upcoming_Task_Admin />} /> {/* <-- ADD THIS */}
              <Route path="/admin/my_tasks" element={<LegacyAdminTaskRedirect tab="list" />} />
              <Route path="/admin/my_submitted_tasks" element={<LegacyAdminTaskRedirect tab="review" />} />
              <Route path="/admin/my_completed_tasks" element={<LegacyAdminTaskRedirect tab="completed" />} />
              {/* Legacy task links now open the matching tab in the unified workspace. */}
              <Route path="/admin/all_tasks" element={<LegacyAdminTaskRedirect tab="list" />} />
              <Route path="/admin/open_tasks" element={<LegacyAdminTaskRedirect tab="list" />} />
              <Route path="/admin/overdue_tasks" element={<LegacyAdminTaskRedirect tab="list" />} />
              <Route path="/admin/rework_tasks" element={<LegacyAdminTaskRedirect tab="list" />} />
              <Route path="/admin/review_tasks" element={<LegacyAdminTaskRedirect tab="review" />} />
              <Route path="/admin/completed_tasks" element={<LegacyAdminTaskRedirect tab="completed" />} />
              <Route path="/admin/cancel_tasks" element={<LegacyAdminTaskRedirect tab="list" />} />

              <Route path="/admin/reports" element={<Reports_Admin />} />
              <Route path="/admin/performance" element={<Performance_Report role="admin" />} />
              <Route path="/admin/kpi" element={<RecurringKpiTargets />} />
              <Route path="/admin/settings/work-schedule" element={<WorkScheduleSettings />} />
              <Route path="/admin/audit_history" element={<Audit_History_Admin />} />
              <Route path="/admin/team_access" element={<Team_Access />} />
              <Route path="/admin/upcoming_scheduled_tasks" element={<Upcoming_Scheduled_Tasks_Admin />} /> {/* <-- ADD THIS */}

            </Route>
          </Route>

          {/* Employee-only */}
          <Route element={<ProtectedRoute allowedRoles={["employee"]} />}>
            <Route element={<DashboardLayout role="employee" />}>
              <Route path="/employee/dashboard" element={<Employee_Dashboard />} />
              <Route path="/employee/normal_tasks" element={<EmployeeJiraTasks mode="normal" pageTitle="Normal Tasks" />} />
              <Route path="/employee/interteam_tasks" element={<EmployeeJiraTasks mode="interteam" pageTitle="Inter-Team Tasks" />} />
              <Route path="/employee/task_requests" element={<TaskRequestsWorkspace />} />
              <Route path="/employee/recurring_tasks" element={<EmployeeJiraTasks mode="recurring" pageTitle="Recurring Tasks" />} />
              <Route path="/employee/team_tasks" element={<Team_Tasks_TL />} />
              <Route path="/employee/departments" element={<TeamLeadDepartments />} />
              <Route path="/employee/attendance" element={<Attendance_Employee />} />
              <Route path="/employee/requests" element={<EmployeeRequests />} />
              {/* Keep old links working, but send employees to the current task workspace. */}
              <Route path="/employee/all_tasks" element={<Navigate to="/employee/normal_tasks?tab=list" replace />} />
              <Route path="/employee/submitted_tasks" element={<Navigate to="/employee/normal_tasks?tab=submitted" replace />} />
              <Route path="/employee/completed_tasks" element={<Navigate to="/employee/normal_tasks?tab=completed" replace />} />
              <Route path="/employee/my_upcoming_tasks" element={<Employee_Upcoming_Tasks />} /> {/* <-- ADD THIS */}
              <Route path="/employee/reports" element={<Reports_Employee />} />
              <Route path="/employee/performance" element={<Performance_Report role="employee" />} />
              <Route path="/employee/audit_history" element={<Audit_History_Employee />} />
            </Route>
          </Route>

          {/* "/" and unknown URLs */}
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;

