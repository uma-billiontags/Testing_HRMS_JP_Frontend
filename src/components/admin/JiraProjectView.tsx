import { Fragment, useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import PauseTaskModal from "../employee/tasks/PauseTaskModal";
import TaskRequestPanel from "../common/TaskRequestPanel";
import Upcoming_Scheduled_Tasks_Admin from "./tasks/Employee_Tasks/Upcoming_Scheduled_Tasks_Admin";
import {
    Input,
    Button,
    Spin,
    Dropdown,
    Tooltip,
    Modal,
    Select,
    DatePicker,
    TimePicker,
    InputNumber,
    Form,
    Checkbox,
    message,
    Progress,
    Calendar,
    Badge,
    Tag,
    Upload,
} from "antd";
import type { MenuProps } from "antd";
import {
    SearchOutlined,
    ReloadOutlined,
    ArrowLeftOutlined,
    PlusOutlined,
    FilterOutlined,
    ShareAltOutlined,
    LayoutOutlined,
    MoreOutlined,
    CheckOutlined,
    DownOutlined,
    GlobalOutlined,
    ProfileOutlined,
    AppstoreOutlined,
    FileTextOutlined,
    ExportOutlined,
    CalendarOutlined,
    TableOutlined,
    CloseOutlined,
    BarsOutlined,
    SettingOutlined,
    PlayCircleOutlined,
    PauseCircleOutlined,
    CheckCircleOutlined,
    CheckCircleFilled,
    PaperClipOutlined,
    UploadOutlined,
    EditOutlined,
    DeleteOutlined,
    DownloadOutlined,
    EyeOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip as ChartTooltip,
    XAxis,
    YAxis,
} from "recharts";

const BASE_URL = import.meta.env.VITE_BASE_URL;

function authHeaders(): HeadersInit {
    try {
        const raw = localStorage.getItem("task_tracker_auth");
        if (!raw) return {};
        const { token } = JSON.parse(raw);
        return token ? { Authorization: `Token ${token}` } : {};
    } catch {
        return {};
    }
}

function RemarkPreview({ text, label }: { text?: string | null; label: string }) {
    if (!text?.trim()) return <span style={{ color: "#94a3b8" }}>—</span>;
    return (
        <Tooltip
            trigger={["hover", "click"]}
            placement="topLeft"
            title={<div style={{ maxWidth: 460, maxHeight: 320, overflowY: "auto", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</div>}
        >
            <span
                role="button"
                tabIndex={0}
                aria-label={`Show full ${label.toLowerCase()}`}
                style={{
                    display: "-webkit-box",
                    WebkitBoxOrient: "vertical",
                    WebkitLineClamp: 2,
                    overflow: "hidden",
                    whiteSpace: "normal",
                    overflowWrap: "anywhere",
                    cursor: "help",
                    color: "#475569",
                }}
            >
                {text}
            </span>
        </Tooltip>
    );
}

const getAttachmentUrl = (url?: string) => {
    if (!url) return "#";
    if (url.startsWith("http://") || url.startsWith("https://")) return url;
    return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
};

// ── Interfaces ──────────────────────────────────────────────────────────────
export interface TaskAttachmentItem {
    id: number;
    file: string;
    name?: string;
    size?: number;
    uploaded_at?: string;
    uploaded_by?: number | null;
    uploaded_by_admin?: number | null;
    is_creation_attachment?: boolean;
}

export interface TaskCommentItem {
    id: number;
    actor: string;
    text: string;
    created_at: string;
}

export interface JiraTask {
    id: number;
    assignment_id?: number;
    task_id: string;
    sub_task_id: string;
    inter_team_task_id?: string | null;
    adops_flow_id?: string | null;
    is_adops_final_task?: boolean;
    inter_team_sequence?: number | null;
    inter_team_total_steps?: number | null;
    inter_team_current_step?: number | null;
    inter_team_status?: string | null;
    inter_team_is_active?: boolean;
    task_name: string;
    task_details: string;
    project_name: string;
    department: string;
    department_name?: string;
    assigned_to: number | null;
    assigned_to_admin?: number | null;
    assigned_to_name: string | null;
    assignees?: Array<{
        id: number;
        employee_id: number | null;
        admin_id: number | null;
        name: string;
        role: "employee" | "admin" | null;
        allotted_time: string;
        status: string;
    }>;
    assigned_by_name: string | null;
    assigned_by_admin?: number | null;
    assigned_by_employee?: number | null;
    created_by_admin?: number | null;
    created_by_employee?: number | null;
    created_by_name?: string | null;
    reporter_key?: string | null;
    priority: "low" | "medium" | "high" | string;
    task_status: string;
    task_sheet_link?: string;
    employee_remarks?: string;
    quality_of_task?: string;
    rating?: number | null;
    admin_remarks?: string;
    reviewed_date?: string | null;
    approved_by_name?: string | null;
    submitted_date?: string | null;
    start_date?: string | null;
    assigned_date?: string | null;
    due_date?: string | null;
    due_time?: string | null;
    allotted_time?: string | number | null;
    total_time_taken?: string | number;
    remaining_or_over_time?: string | number;
    recurring_source?: number | null;
    rework_count?: number;
    is_recurring?: boolean;
    department_request_status?: "not_requested" | "pending" | "approved" | "rejected";
    department_request_decided_by_name?: string | null;
    department_request_decided_at?: string | null;
    attachments?: TaskAttachmentItem[];
}

export interface EmployeeOption {
    id: number;
    name: string;
    department: string;
    role?: string;
    team_lead_slot?: number | null;
}

function employeeOptionLabel(employee: EmployeeOption): string {
    return /^(tl|team lead)$/i.test((employee.role || "").trim())
        ? `${employee.team_lead_slot ? `TL - ${employee.team_lead_slot}: ` : "TL: "}${employee.name}${employee.department ? `(${employee.department})` : ""}`
        : employee.name;
}

function reporterOptionLabel(reporter: { name: string; type: string; role: string; department?: string; team_lead_slot?: number | null; label?: string }): string {
    if (reporter.role === "Team Lead") {
        return `${reporter.team_lead_slot ? `TL - ${reporter.team_lead_slot}: ` : "TL: "}${reporter.name}${reporter.department ? `(${reporter.department})` : ""}`;
    }
    return reporter.label || `${reporter.type === "admin" ? "Admin" : reporter.role}: ${reporter.name}`;
}

interface RecurringDefinition {
    id: number;
    task_name: string;
    project_name: string;
    task_details: string;
    assigned_to: number | null;
    assigned_to_admin: number | null;
    assigned_to_name: string | null;
    priority: string;
    allotted_time: number;
    start_date: string;
    end_date: string | null;
    weekdays: number[];
    excluded_dates: string[];
    is_active: boolean;
}

const WEEKDAY_OPTIONS = [
    { value: 0, label: "Mon" }, { value: 1, label: "Tue" }, { value: 2, label: "Wed" },
    { value: 3, label: "Thu" }, { value: 4, label: "Fri" }, { value: 5, label: "Sat" }, { value: 6, label: "Sun" },
];

function formatDuration(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === "") return "—";
    const totalMinutes = Math.round(Number(value) * 60);
    if (!Number.isFinite(totalMinutes)) return "—";
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours && minutes) return `${hours}h ${minutes}m`;
    if (hours) return `${hours}h`;
    return `${minutes}m`;
}

interface JiraProjectViewProps {
    project: {
        project_name: string;
        department: string;
        created_by_admin?: number | null;
        created_by_employee?: number | null;
        total_tasks?: number;
        open_tasks?: number;
        completed_tasks?: number;
        review_tasks?: number;
        rework_tasks?: number;
        completion_rate?: number;
        assignees?: string[];
    };
    department: {
        name: string;
        prefix?: string;
    };
    mode?: "normal" | "recurring" | "interteam" | null;
    initialTab?: "trello" | "list" | "external" | "submitted" | "review" | "completed" | "schedule" | "board" | "summary" | "timeline" | "calendar" | "backlog" | "approved_requests" | "rejected_requests";
    onBack?: () => void;
    userRole?: "admin" | "employee";
    customTitle?: string;
    interTeamView?: boolean;
    taskScope?: "mine" | "team" | "department" | "department_mine" | "department_requests";
    departmentRequestStatus?: "pending" | "rejected";
    resetTabOnMount?: boolean;
    initialTaskId?: number | null;
    onTaskModeChange?: (mode: "normal" | "recurring" | "interteam") => void;
    showTaskModeSwitcher?: boolean;
}

// ── Avatar Color Generator ───────────────────────────────────────────────────
const AVATAR_PALETTES = [
    { bg: "#0052cc", text: "#ffffff" }, // Electric Blue
    { bg: "#00875a", text: "#ffffff" }, // Emerald Teal
    { bg: "#6554c0", text: "#ffffff" }, // Royal Violet
    { bg: "#00b8d9", text: "#ffffff" }, // Ocean Blue
    { bg: "#ff5630", text: "#ffffff" }, // Coral Red
    { bg: "#36b37e", text: "#ffffff" }, // Spring Mint
    { bg: "#ffab00", text: "#172b4d" }, // Amber
    { bg: "#0e7490", text: "#ffffff" }, // Deep Cyan
];

const PROJECT_PALETTE = [
    { accent: "#D14E9A", surface: "#FDF2F8" },
    { accent: "#2563EB", surface: "#EFF6FF" },
    { accent: "#7C3AED", surface: "#F5F3FF" },
    { accent: "#059669", surface: "#ECFDF5" },
    { accent: "#EA580C", surface: "#FFF7ED" },
    { accent: "#0891B2", surface: "#ECFEFF" },
    { accent: "#4F46E5", surface: "#EEF2FF" },
];

function getProjectColor(projectName: string) {
    let hash = 0;
    for (let i = 0; i < projectName.length; i++) {
        hash = projectName.charCodeAt(i) + ((hash << 5) - hash);
    }
    return PROJECT_PALETTE[Math.abs(hash) % PROJECT_PALETTE.length];
}

function getAvatarColor(name: string) {
    if (!name) return { bg: "#94a3b8", text: "#ffffff" };
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

function getInitials(name: string) {
    if (!name) return "??";
    const parts = name.trim().split(/\s+/);
    return (parts[0]?.[0] || "?").toUpperCase();
}

// ── Jira Status Pill Configurations ─────────────────────────────────────────
interface StatusMeta {
    label: string;
    key: string;
    bg: string;
    text: string;
    border: string;
}

const STATUS_CONFIGS: Record<string, StatusMeta> = {
    not_started: { label: "To Do", key: "not_started", bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" },
    in_progress: { label: "In Progress", key: "in_progress", bg: "#e0f2fe", text: "#0284c7", border: "#bae6fd" },
    paused: { label: "Paused", key: "paused", bg: "#fef3c7", text: "#d97706", border: "#fde68a" },
    submitted: { label: "Submitted", key: "submitted", bg: "#f3e8ff", text: "#9333ea", border: "#e9d5ff" },
    rework_needed: { label: "Rework", key: "rework_needed", bg: "#fef2f2", text: "#dc2626", border: "#fecdd3" },
    completed: { label: "Done", key: "completed", bg: "#f0fdf4", text: "#16a34a", border: "#bbf7d0" },
    missed: { label: "Missed", key: "missed", bg: "#fff1f2", text: "#be123c", border: "#fecdd3" },
    expired: { label: "Expired", key: "expired", bg: "#fff7ed", text: "#c2410c", border: "#fed7aa" },
    rejected: { label: "Rejected", key: "rejected", bg: "#fef2f2", text: "#b91c1c", border: "#fecaca" },
    on_hold: { label: "On Hold", key: "on_hold", bg: "#f1f5f9", text: "#64748b", border: "#cbd5e1" },
    cancelled: { label: "Cancelled", key: "cancelled", bg: "#fee2e2", text: "#991b1b", border: "#fca5a5" },
};

const REVIEW_QUALITY_OPTIONS = [
    { value: "excellent", label: "Excellent", rating: 5 },
    { value: "good", label: "Good", rating: 4 },
    { value: "satisfactory", label: "Satisfactory", rating: 3 },
    { value: "below_expectations", label: "Below Expectations", rating: 2 },
    { value: "unsatisfactory", label: "Unsatisfactory", rating: 1 },
];

function normalizeStatus(raw: string): StatusMeta {
    return STATUS_CONFIGS[raw] || {
        label: raw ? raw.replace(/_/g, " ").toUpperCase() : "To Do",
        key: raw || "not_started",
        bg: "#f1f5f9",
        text: "#475569",
        border: "#cbd5e1",
    };
}

// ── Jira Priority Component ──────────────────────────────────────────────────
function renderPriority(p: string) {
    const norm = (p || "medium").toLowerCase();
    switch (norm) {
        case "high":
            return (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#dc2626", fontWeight: 600, fontSize: 13 }}>
                    <span style={{ fontSize: 14, lineHeight: 1 }}>↑</span> High
                </span>
            );
        case "low":
            return (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#2563eb", fontWeight: 600, fontSize: 13 }}>
                    <span style={{ fontSize: 14, lineHeight: 1 }}>↓</span> Low
                </span>
            );
        case "medium":
        default:
            return (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#d97706", fontWeight: 600, fontSize: 13 }}>
                    <span style={{ fontSize: 14, fontWeight: 800, lineHeight: 1 }}>=</span> Medium
                </span>
            );
    }
}

export default function JiraProjectView({ project, department, mode, initialTab, onBack, userRole = "admin", customTitle, interTeamView = false, taskScope = "mine", departmentRequestStatus = "pending", resetTabOnMount = false, initialTaskId = null, onTaskModeChange, showTaskModeSwitcher = false }: JiraProjectViewProps) {
    const navigate = useNavigate();
    const location = useLocation();
    const { user } = useAuth();
    const [myId, setMyId] = useState<number | null>(null);

    useEffect(() => {
        fetch(`${BASE_URL}/api/auth/me/`, { headers: authHeaders() })
            .then((r) => r.json())
            .then((d) => {
                if (d?.id) setMyId(d.id);
            })
            .catch(() => {});
    }, []);

    const isTaskMine = (task?: JiraTask | null) => {
        if (!task) return false;
        const isEmployee = userRole === "employee" || user?.role === "employee";
        if (!isEmployee) return false;
        if (myId && task.assigned_to === myId) return true;
        if (user?.name && task.assigned_to_name && task.assigned_to_name.trim().toLowerCase() === user.name.trim().toLowerCase()) return true;
        return false;
    };

    const canEditTask = (task?: JiraTask | null) => {
        if (!task || task.task_status === "completed") return false;
        if (userRole === "admin" || user?.role === "admin") return !!myId && task.created_by_admin === myId;
        return !!myId && task.created_by_employee === myId;
    };

    const canUpdateTaskStatus = (task?: JiraTask | null) => Boolean(task && task.task_status !== "completed" && (canEditTask(task) || isTaskMine(task)));

    const canDeleteTask = (task?: JiraTask | null) => {
        if (!task || !myId) return false;
        if (userRole === "admin" || user?.role === "admin") return task.created_by_admin === myId;
        return task.created_by_employee === myId;
    };

    const deleteTask = (task: JiraTask) => {
        const deletesRecurringSeries = !!task.recurring_source;
        Modal.confirm({
            title: deletesRecurringSeries ? "Delete recurring task and all occurrences?" : "Delete task?",
            content: `“${task.task_name}” will be permanently deleted, including its task history.`,
            okText: "Delete",
            okButtonProps: { danger: true },
            cancelText: "Cancel",
            onOk: async () => {
                try {
                    const response = await fetch(`${BASE_URL}/api/tasks/${task.id}/delete/`, {
                        method: "DELETE",
                        headers: authHeaders(),
                    });
                    if (!response.ok) {
                        const error = await response.json().catch(() => ({}));
                        message.error(error.detail || "Could not delete task");
                        return;
                    }
                    setTasks((current) => current.filter((item) => deletesRecurringSeries
                        ? item.recurring_source !== task.recurring_source
                        : item.id !== task.id));
                    message.success(deletesRecurringSeries ? "Recurring task and schedule deleted" : "Task deleted");
                } catch {
                    message.error("Could not delete task. Check your connection and try again.");
                }
            },
        });
    };

    const [attachmentCategory, setAttachmentCategory] = useState<"All" | "Images" | "Documents">("All");

    const [tasks, setTasks] = useState<JiraTask[]>([]);
    const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
    const [bulkDeleting, setBulkDeleting] = useState(false);
    const taskFetchSequence = useRef(0);
    const taskFetchInFlight = useRef(false);
    const hasLoadedTasks = useRef(false);
    const [activeTimerTaskId, setActiveTimerTaskId] = useState<number | null>(null);
    const [employees, setEmployees] = useState<EmployeeOption[]>([]);
    const [loading, setLoading] = useState(true);
    const [attendanceAllowsWork, setAttendanceAllowsWork] = useState(false);
    const [attendanceStatusLoaded, setAttendanceStatusLoaded] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [activeTab, setActiveTab] = useState<"trello" | "list" | "external" | "submitted" | "review" | "completed" | "schedule" | "board" | "summary" | "timeline" | "calendar" | "backlog" | "approved_requests" | "rejected_requests">(() => {
        return initialTab || "summary";
    });
    useEffect(() => {
        const url = new URL(window.location.href);
        const tabContext = JSON.stringify([taskScope, mode || "all", department.name, project.project_name || "general"]);
        if (url.searchParams.get("tab") === activeTab && url.searchParams.get("tab_context") === tabContext) return;
        url.searchParams.set("tab", activeTab);
        url.searchParams.set("tab_context", tabContext);
        navigate(`${url.pathname}${url.search}${url.hash}`, { replace: true });
    }, [activeTab, taskScope, mode, department.name, project.project_name, navigate]);

    useEffect(() => {
        if (resetTabOnMount) setActiveTab(initialTab || "summary");
    }, [mode, initialTab, resetTabOnMount, initialTaskId, location.key]);
    const isAdminUser = user?.role ? user.role === "admin" : userRole === "admin";
    const isTeamLead = Boolean(user?.is_tl);
    const isDepartmentRequestView = taskScope === "department_requests";
    const canReassignTask = (task?: JiraTask | null) => canEditTask(task) || (isDepartmentRequestView && departmentRequestStatus === "pending" && Boolean(task));
    const isEmployeeUser = (user?.role || userRole) === "employee";
    const canCreateOrWork = isAdminUser || (attendanceStatusLoaded && attendanceAllowsWork);

    useEffect(() => {
        if (!isEmployeeUser) {
            setAttendanceAllowsWork(true);
            setAttendanceStatusLoaded(true);
            return;
        }

        let mounted = true;
        const applyAttendanceStatus = (statusData: any) => {
            if (!mounted) return;
            setAttendanceAllowsWork(Boolean(statusData?.has_checked_in && !statusData?.has_checked_out));
            setAttendanceStatusLoaded(true);
        };
        const refreshAttendanceStatus = () => {
            fetch(`${BASE_URL}/api/attendance/today_status/`, { headers: authHeaders() })
                .then((response) => response.ok ? response.json() : null)
                .then((data) => {
                    if (data) applyAttendanceStatus(data);
                    else if (mounted) {
                        setAttendanceAllowsWork(false);
                        setAttendanceStatusLoaded(true);
                    }
                })
                .catch(() => {
                    if (mounted) {
                        setAttendanceAllowsWork(false);
                        setAttendanceStatusLoaded(true);
                    }
                });
        };
        const onAttendanceChanged = (event: Event) => applyAttendanceStatus((event as CustomEvent).detail);
        refreshAttendanceStatus();
        const timer = window.setInterval(refreshAttendanceStatus, 15000);
        window.addEventListener("focus", refreshAttendanceStatus);
        window.addEventListener("attendance-status-changed", onAttendanceChanged);
        return () => {
            mounted = false;
            window.clearInterval(timer);
            window.removeEventListener("focus", refreshAttendanceStatus);
            window.removeEventListener("attendance-status-changed", onAttendanceChanged);
        };
    }, [isEmployeeUser]);
    const [filterAssignee, setFilterAssignee] = useState<string | null>(null);
    const [filterReporter, setFilterReporter] = useState<string | null>(null);
    const [filterPriority, setFilterPriority] = useState<string | null>(null);
    const [filterStatus, setFilterStatus] = useState<string | null>(null);
    const [filterStartDate, setFilterStartDate] = useState<string | null>(null);
    const previousFilterTab = useRef(activeTab);
    useEffect(() => {
        if (previousFilterTab.current === activeTab) return;
        previousFilterTab.current = activeTab;
        setSearchQuery("");
        setFilterAssignee(null);
        setFilterReporter(null);
        setFilterPriority(null);
        setFilterStatus(null);
        setFilterStartDate(null);
    }, [activeTab, taskScope, isAdminUser]);
    const [dueSortDirection, setDueSortDirection] = useState<"asc" | "desc">("asc");
    const [adminSortBy, setAdminSortBy] = useState<"created" | "due" | "days">("created");
    const [summaryAssignee, setSummaryAssignee] = useState<number | null>(null);
    const [groupBy, setGroupBy] = useState<"none" | "status" | "assignee" | "priority">("none");

    // Trello board states
    const [deptProjects, setDeptProjects] = useState<string[]>([]);
    const [deptProjectOwners, setDeptProjectOwners] = useState<Record<string, { adminId: number | null; employeeId: number | null }>>({});
    const [deletedTrelloProjects, setDeletedTrelloProjects] = useState<Set<string>>(() => new Set());
    const [addingCardCol, setAddingCardCol] = useState<string | null>(null);
    const [newCardTitle, setNewCardTitle] = useState("");
    const [addCardLoading, setAddCardLoading] = useState(false);
    const [isAddingProject, setIsAddingProject] = useState(false);
    const [newProjectName, setNewProjectName] = useState("");

    // Assignee dropdown in table (Screenshot 1 clone)
    const [activeAssigneeTaskId, setActiveAssigneeTaskId] = useState<number | null>(null);
    const [requestDecisionTaskId, setRequestDecisionTaskId] = useState<number | null>(null);

    // Inline task creation
    const [isCreatingInline, setIsCreatingInline] = useState(false);
    const [inlineTaskName, setInlineTaskName] = useState("");
    const [inlineAssignee, setInlineAssignee] = useState<number | undefined>(undefined);
    const [inlineReporter, setInlineReporter] = useState<string | undefined>(undefined);
    const [reporters, setReporters] = useState<{ id: number; name: string; type: "admin" | "tl"; role: string; label: string; key: string; department?: string; team_lead_slot?: number | null }[]>([]);
    const [inlinePriority, setInlinePriority] = useState<string>("medium");
    const [inlineDueDate, setInlineDueDate] = useState<string | null>(null);
    const [inlineStartDate, setInlineStartDate] = useState<string | null>(mode === "recurring" ? dayjs().format("YYYY-MM-DD") : null);
    const [inlineDueTime, setInlineDueTime] = useState<string | null>(null);
    const [inlineAllottedHours, setInlineAllottedHours] = useState<number>(0);
    const [inlineAllottedMinutes, setInlineAllottedMinutes] = useState<number>(0);
    const [createLoading, setCreateLoading] = useState(false);
    const inlineInputRef = useRef<any>(null);

    // Full Create Task Modal state (Screenshots 2 & 3)
    const [createTaskModalOpen, setCreateTaskModalOpen] = useState(false);
    const [createTaskLoading, setCreateTaskLoading] = useState(false);
    const [recurringProjectModalOpen, setRecurringProjectModalOpen] = useState(false);
    const [recurringProjectName, setRecurringProjectName] = useState("");
    const [recurringProjectSaving, setRecurringProjectSaving] = useState(false);
    const [createTaskForm] = Form.useForm();
    const [multiAssigneeEnabled, setMultiAssigneeEnabled] = useState(false);
    const [assigneeHours, setAssigneeHours] = useState<Record<string, number>>({});
    const [recurringWeekdays, setRecurringWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5]);
    const [interTeamSeriesCount, setInterTeamSeriesCount] = useState(1);
    const [adopsFlowEnabled, setAdopsFlowEnabled] = useState(false);
    const [adopsProjectCount, setAdopsProjectCount] = useState(1);
    const [adopsSeriesCounts, setAdopsSeriesCounts] = useState<number[]>([1]);

    // Full Jira Issue Modal Dialog (Screenshots 2, 3, 4)
    const [selectedTask, setSelectedTask] = useState<JiraTask | null>(null);
    const openedDeepLinkTaskId = useRef<string | null>(null);
    const [issueModalOpen, setIssueModalOpen] = useState(false);
    const [editingTitle, setEditingTitle] = useState(false);
    const [taskTitleValue, setTaskTitleValue] = useState("");
    const [editingDesc, setEditingDesc] = useState(false);
    const [taskDescValue, setTaskDescValue] = useState("");
    const [commentText, setCommentText] = useState("");
    const [commentsList, setCommentsList] = useState<TaskCommentItem[]>([]);
    const [commentsLoading, setCommentsLoading] = useState(false);
    const [activityTab, setActivityTab] = useState<"comments" | "request">("comments");
    const [requestSubTab, setRequestSubTab] = useState<"send" | "receive">("send");
    const [requestCount, setRequestCount] = useState(0);
    const [scheduleDefinition, setScheduleDefinition] = useState<RecurringDefinition | null>(null);
    const [scheduleLoading, setScheduleLoading] = useState(false);
    const [scheduleSaving, setScheduleSaving] = useState(false);

    // Timer actions state
    const [timerBusyTaskId, setTimerBusyTaskId] = useState<number | null>(null);
    const [activeBreakTimer, setActiveBreakTimer] = useState<{ taskId: number; startedAt: number; durationSeconds: number } | null>(null);
    const [timerClockNow, setTimerClockNow] = useState(Date.now());
    const [pauseModalOpen, setPauseModalOpen] = useState(false);
    const [pauseTarget, setPauseTarget] = useState<JiraTask | null>(null);

    const [submitModalOpen, setSubmitModalOpen] = useState(false);
    const [submitTarget, setSubmitTarget] = useState<JiraTask | null>(null);
    const [submitSheetLink, setSubmitSheetLink] = useState("");
    const [submitRemarks, setSubmitRemarks] = useState("");
    const [submitFiles, setSubmitFiles] = useState<any[]>([]);
    const [existingSubmitAttachments, setExistingSubmitAttachments] = useState<TaskAttachmentItem[]>([]);
    const [deletedSubmitAttachmentIds, setDeletedSubmitAttachmentIds] = useState<number[]>([]);

    const [reviewTarget, setReviewTarget] = useState<JiraTask | null>(null);
    const [approveReviewOpen, setApproveReviewOpen] = useState(false);
    const [approveReviewForm] = Form.useForm();
    const [approveReviewLoading, setApproveReviewLoading] = useState(false);
    const [reworkReviewOpen, setReworkReviewOpen] = useState(false);
    const [reworkReviewForm] = Form.useForm();
    const [reworkReviewLoading, setReworkReviewLoading] = useState(false);
    const [rejectReviewOpen, setRejectReviewOpen] = useState(false);
    const [rejectReviewForm] = Form.useForm();
    const [rejectReviewLoading, setRejectReviewLoading] = useState(false);
    const [reviewBusyTaskId, setReviewBusyTaskId] = useState<number | null>(null);
    const [historyTarget, setHistoryTarget] = useState<JiraTask | null>(null);
    const [historyRows, setHistoryRows] = useState<JiraTask[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [previewAttachment, setPreviewAttachment] = useState<{
        url: string;
        name: string;
        mimeType: string;
        taskId: number;
        attachmentId: number;
        file: string;
    } | null>(null);

    // AI modal
    const [aiModalOpen, setAiModalOpen] = useState(false);
    const [aiQuestion, setAiQuestion] = useState("");
    const [aiResponse, setAiResponse] = useState<string | null>(null);
    const [aiThinking, setAiThinking] = useState(false);

    // Attachment download and preview helpers
    const downloadAttachmentFile = async (fileUrl: string, fileName: string, attId?: number, taskId?: number) => {
        try {
            const attachmentTaskId = taskId ?? selectedTask?.id;
            const urlToFetch = attId && attachmentTaskId
                ? `${BASE_URL}/api/tasks/${attachmentTaskId}/attachments/${attId}/download/`
                : fileUrl;
            const res = await fetch(urlToFetch, { headers: { ...authHeaders() } });
            if (!res.ok) throw new Error("Fetch failed");
            const blob = await res.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = blobUrl;
            link.download = fileName || "attachment";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
        } catch {
            message.error("Could not download this attachment. Please try again.");
        }
    };

    const previewAttachmentFile = async (attId: number, taskId: number) => {
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${taskId}/attachments/${attId}/download/`, {
                headers: { ...authHeaders() },
            });
            if (!res.ok) throw new Error("Preview fetch failed");
            const blob = await res.blob();
            const attachment = (tasks.find((task) => task.id === taskId)?.attachments || []).find((item) => item.id === attId);
            if (previewAttachment?.url) window.URL.revokeObjectURL(previewAttachment.url);
            setPreviewAttachment({
                url: window.URL.createObjectURL(blob),
                name: attachment?.name || "Attachment",
                mimeType: blob.type,
                taskId,
                attachmentId: attId,
                file: attachment?.file || "",
            });
        } catch {
            message.error("Could not preview this attachment. You can download it instead.");
        }
    };

    const closeAttachmentPreview = () => {
        if (previewAttachment?.url) window.URL.revokeObjectURL(previewAttachment.url);
        setPreviewAttachment(null);
    };

    // Fetch department projects for Trello board columns
    const fetchDeptProjects = async () => {
        if (interTeamView) {
            setDeptProjects([]);
            return;
        }
        try {
            const res = await fetch(
                `${BASE_URL}/api/tasks/departments/projects/?department=${encodeURIComponent(department.name)}&mode=${mode || "normal"}&scope=${taskScope}`,
                { headers: authHeaders() }
            );
            if (res.ok) {
                const data = await res.json();
                const names = data.map((p: any) => p.project_name).filter(Boolean);
                setDeptProjects(names);
                setDeptProjectOwners(Object.fromEntries(data.map((p: any) => [p.project_name, {
                    adminId: p.created_by_admin ?? null,
                    employeeId: p.created_by_employee ?? null,
                }])));
            }
        } catch (err) {
            console.error("Failed to fetch department projects for Trello:", err);
        }
    };

    const createDeptProject = async () => {
        if (interTeamView) return;
        const projectName = newProjectName.trim();
        if (!projectName) return;
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/departments/projects/`, {
                method: "POST",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({
                    department: department.name,
                    project_name: projectName,
                    mode: mode || "normal",
                    workspace_scope: taskScope,
                }),
            });
            if (!res.ok) {
                const error = await res.json().catch(() => ({}));
                message.error(error.detail || "Could not save project.");
                return;
            }
            const createdProject = await res.json().catch(() => ({}));
            setDeptProjects((prev) => prev.includes(projectName) ? prev : [...prev, projectName]);
            setDeptProjectOwners((prev) => ({ ...prev, [projectName]: {
                adminId: createdProject.created_by_admin ?? (isAdminUser ? myId : null),
                employeeId: createdProject.created_by_employee ?? (isEmployeeUser ? myId : null),
            } }));
            setAddingCardCol(projectName);
            setNewProjectName("");
            setIsAddingProject(false);
        } catch {
            message.error("Could not save project. Check your connection and try again.");
        }
    };

    const createRecurringProject = async () => {
        const name = recurringProjectName.trim();
        if (!name) return;
        setRecurringProjectSaving(true);
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/departments/projects/`, {
                method: "POST",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({
                    department: department.name,
                    project_name: name,
                    mode: "recurring",
                    workspace_scope: taskScope,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                message.error(data.detail || "Could not add recurring project.");
                return;
            }
            setDeptProjects((current) => current.some((item) => item.toLowerCase() === name.toLowerCase()) ? current : [...current, name]);
            createTaskForm.setFieldValue("project_name", data.project_name || name);
            setRecurringProjectModalOpen(false);
            setRecurringProjectName("");
            message.success("Recurring project added.");
        } catch {
            message.error("Could not add recurring project. Check your connection and try again.");
        } finally {
            setRecurringProjectSaving(false);
        }
    };

    const deleteDeptProject = (projectName: string) => {
        Modal.confirm({
            title: "Delete this project?",
            content: `This will delete “${projectName}” and all of its tasks. Projects with recorded work can't be deleted.`,
            okText: "Delete project",
            okButtonProps: { danger: true },
            cancelText: "Cancel",
            onOk: async () => {
                try {
                    const params = new URLSearchParams({
                        department: department.name,
                        project_name: projectName,
                        mode: mode || "normal",
                    });
                    const response = await fetch(`${BASE_URL}/api/tasks/departments/projects/?${params.toString()}`, {
                        method: "DELETE",
                        headers: authHeaders(),
                    });
                    if (!response.ok) {
                        const error = await response.json().catch(() => ({}));
                        message.error(error.detail || "Could not delete this project.");
                        return;
                    }
                    setTasks((current) => current.filter((task) => task.project_name !== projectName));
                    setDeptProjects((current) => current.filter((name) => name !== projectName));
                    setDeptProjectOwners((current) => {
                        const next = { ...current };
                        delete next[projectName];
                        return next;
                    });
                    setDeletedTrelloProjects((current) => new Set(current).add(projectName));
                    message.success("Project and its tasks deleted.");
                    fetchTasks();
                    fetchDeptProjects();
                } catch {
                    message.error("Could not delete this project. Check your connection and try again.");
                }
            },
        });
    };

    const canDeleteDeptProject = (projectName: string) => {
        if (!myId) return false;
        const creator = deptProjectOwners[projectName];
        if (isAdminUser) {
            const creatorId = creator?.adminId
                ?? (project.project_name === projectName ? project.created_by_admin : null);
            return creatorId === myId;
        }
        const creatorId = creator?.employeeId
            ?? (project.project_name === projectName ? project.created_by_employee : null);
        return isTeamLead && creatorId === myId;
    };

    useEffect(() => {
        fetchDeptProjects();
    }, [department.name, mode, taskScope, isTeamLead, interTeamView]);

    useEffect(() => {
        const refreshProjects = () => {
            if (document.visibilityState === "visible") fetchDeptProjects();
        };
        const timer = window.setInterval(refreshProjects, 10000);
        window.addEventListener("focus", refreshProjects);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", refreshProjects);
        };
    }, [department.name, mode, taskScope, isTeamLead, interTeamView]);

    // Derive Trello project columns
    const trelloColumns = useMemo(() => {
        const set = new Set<string>();
        const isDefaultProject = (name: string) => name.trim().toLowerCase() === "first project for normal";
        if (project?.project_name && project.project_name !== "General Tasks" && !deletedTrelloProjects.has(project.project_name)) {
            if (!isDefaultProject(project.project_name)) set.add(project.project_name);
        }
        deptProjects.forEach((p) => {
            if (p && p !== "General Tasks" && !isDefaultProject(p)) set.add(p);
        });
        tasks.forEach((t) => {
            if (t.project_name && t.project_name !== "General Tasks" && !isDefaultProject(t.project_name)) {
                set.add(t.project_name);
            }
        });
        return Array.from(set);
    }, [deptProjects, tasks, project?.project_name, deletedTrelloProjects, taskScope]);

    // Add Trello card handler
    const handleAddTrelloCard = async (colProjectName: string) => {
        if (!newCardTitle.trim()) {
            message.warning("Please enter a card title");
            return;
        }
        setAddCardLoading(true);
        try {
            const pName = colProjectName;
            const isEmployee = userRole === "employee" || user?.role === "employee";
            // Personal Tasks always assigns to the creator. Team Leads can
            // delegate to a selected report; with no selection, they self-assign.
            const assigneeId = taskScope === "department" || taskScope === "department_mine"
                ? inlineAssignee || null
                : taskScope === "team"
                ? (inlineAssignee || (isTeamLead ? myId : null))
                : isEmployee
                    ? myId
                    : isTeamLead
                        ? (inlineAssignee || myId)
                        : null;
            const res = await fetch(`${BASE_URL}/api/tasks/quick_create/`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...authHeaders(),
                },
                body: JSON.stringify({
                    task_name: newCardTitle.trim(),
                    project_name: pName,
                    department: department.name,
                    priority: "medium",
                    task_status: "not_started",
                    assigned_to: assigneeId,
                    workspace_scope: taskScope,
                    reporter: inlineReporter || "",
                }),
            });
            if (res.ok) {
                message.success(`Task added to ${colProjectName}`);
                setNewCardTitle("");
                setAddingCardCol(null);
                setInlineAssignee(undefined);
                setInlineReporter(undefined);
                fetchTasks();
            } else {
                const error = await res.json().catch(() => ({}));
                message.error(error.detail || "Failed to create task");
            }
        } catch (err) {
            console.error(err);
            message.error("Network error while creating task");
        } finally {
            setAddCardLoading(false);
        }
    };

    const collapseRecurringRows = (rows: JiraTask[], bucket: string) => {
        if (mode !== "recurring" || !["active", "review", "completed"].includes(bucket)) return rows;
        const grouped = new Map<number, JiraTask[]>();
        rows.forEach((row) => {
            const key = row.recurring_source ?? row.id;
            grouped.set(key, [...(grouped.get(key) || []), row]);
        });
        return Array.from(grouped.values()).flatMap((seriesRows) => {
            const byDate = [...seriesRows].sort((a, b) => (b.due_date || "").localeCompare(a.due_date || ""));
            if (bucket === "completed") {
                const completedRows = byDate.filter((row) => ["completed", "rejected", "missed", "expired"].includes(row.task_status));
                return completedRows.length ? [completedRows[0]] : [];
            }
            if (bucket === "review") {
                const pendingRows = byDate.filter((row) => ["submitted", "resubmitted"].includes(row.task_status));
                return pendingRows.length ? [pendingRows[0]] : [];
            }
            return byDate.length ? [byDate[0]] : [];
        });
    };

    // Fetch tasks for this project & mode
    const fetchTasks = async (silent = false) => {
        if (silent && taskFetchInFlight.current) return;
        const requestSequence = ++taskFetchSequence.current;
        const isLatestRequest = () => requestSequence === taskFetchSequence.current;
        taskFetchInFlight.current = true;
        if (!silent) setLoading(true);
        try {
            const modeParam = interTeamView ? "&mode=interteam" : mode ? `&mode=${mode}` : "";
            const bucket = isDepartmentRequestView ? "all" : activeTab === "external" ? "external" : activeTab === "review" ? "review" : activeTab === "submitted" ? "submitted" : activeTab === "completed" ? "completed" : activeTab === "backlog" ? "backlog" : activeTab === "list" ? "active" : "all";
            // Department TL workspaces keep the lead's created tasks and
            // reportees' work in memory. Apply list/backlog buckets client-side
            // so an unassigned task is not dropped during a tab switch. Review
            // and completed use server-side assignee rows for safe decisions.
            const requestBucket = taskScope === "department_mine" && !["review", "completed"].includes(bucket)
                ? "all"
                : bucket;
            const bucketParam = `&bucket=${requestBucket}`;
            const scopeParam = taskScope !== "mine" ? `&scope=${taskScope}` : "";
            const requestStatusParam = isDepartmentRequestView ? `&request_status=${departmentRequestStatus}` : "";
            const outcomeStatus = activeTab === "approved_requests" ? "approved" : activeTab === "rejected_requests" ? "rejected" : null;
            const outcomeStatusParam = taskScope === "department_mine" && outcomeStatus ? `&outcome_status=${outcomeStatus}` : "";
            const notificationTaskParam = initialTaskId
                ? `&task_id=${initialTaskId}`
                : "";
            const projParam = project?.project_name ? `project_name=${encodeURIComponent(project.project_name)}&` : "";
            const isEmployeePersonalTasks = userRole === "employee" && taskScope === "mine" && !interTeamView;
            const url = interTeamView
                ? `${BASE_URL}/api/tasks/project_tasks/?${projParam}department=${encodeURIComponent(department.name)}${modeParam}${bucketParam}${scopeParam}${requestStatusParam}`
                : isEmployeePersonalTasks
                ? `${BASE_URL}/api/tasks/my_tasks/?${mode ? `mode=${mode}&` : ""}bucket=${bucket}${notificationTaskParam}`
                : `${BASE_URL}/api/tasks/project_tasks/?${projParam}department=${encodeURIComponent(
                    department.name
                )}${modeParam}${bucketParam}${scopeParam}${requestStatusParam}${outcomeStatusParam}${notificationTaskParam}`;
            const res = await fetch(url, { headers: authHeaders() });
            if (res.ok) {
                const responseData = await res.json();
                if (!isLatestRequest()) return;
                const normalizeTaskStatus = (task: JiraTask) => (task.task_status || "not_started").trim().toLowerCase().replace(/\s+/g, "_");
                const data = (Array.isArray(responseData) ? responseData : []).filter((task: JiraTask) => {
                    if (outcomeStatus) return task.department_request_status === outcomeStatus;
                    const isExternalTask = task.department_request_status === "approved";
                    const isCreatorPendingRequest = taskScope === "department_mine" && task.department_request_status === "pending";
                    if (bucket === "external") return isExternalTask;
                    if (!isDepartmentRequestView && task.department_request_status === "pending" && !isCreatorPendingRequest) return false;
                    if (isExternalTask && !isDepartmentRequestView && !isCreatorPendingRequest) return false;
                    if (initialTaskId && task.id === initialTaskId) return true;
                    const taskStatus = normalizeTaskStatus(task);
                    if (bucket === "active") return !["submitted", "resubmitted", "completed", "cancelled", "missed", "expired", "rejected"].includes(taskStatus)
                        && (mode !== "recurring" || task.due_date === dayjs().format("YYYY-MM-DD"));
                    if (bucket === "submitted") return ["submitted", "resubmitted"].includes(taskStatus);
                    if (bucket === "review") return ["submitted", "resubmitted"].includes(taskStatus);
                    if (bucket === "completed") return mode === "recurring"
                        ? ["completed", "rejected", "missed", "expired"].includes(taskStatus)
                        : taskStatus === "completed";
                    if (bucket === "backlog") return task.assigned_to == null && task.assigned_to_admin == null;
                    return true;
                });
                const visibleRows = collapseRecurringRows(data, bucket);
                setTasks(visibleRows);
                setSelectedTask((current) => current
                    ? visibleRows.find((task: JiraTask) => task.id === current.id) || current
                    : current);
            } else {
                if (userRole === "employee" && taskScope !== "mine") {
                    setTasks([]);
                    return;
                }
                const fallbackRes = await fetch(`${BASE_URL}/api/tasks/get_all_tasks/`, {
                    headers: authHeaders(),
                });
                if (fallbackRes.ok) {
                    if (!isLatestRequest()) return;
                    const allData: JiraTask[] = await fallbackRes.json();
                    const filtered = allData.filter((t) => {
                        const matchDept = !t.department || t.department.toLowerCase() === department.name.toLowerCase();
                        const matchProj = (t.project_name || "").toLowerCase() === project.project_name.toLowerCase();
                        const matchMode = !mode || (mode === "recurring" ? t.is_recurring : !t.is_recurring);
                        const isEmployee = userRole === "employee" || user?.role === "employee";
                        const matchAssignee = taskScope === "department_mine"
                            ? (myId ? t.created_by_employee === myId : t.created_by_name === user?.name)
                            : !isEmployee || (myId ? t.assigned_to === myId : t.assigned_to_name === user?.name);
                        const taskStatus = (t.task_status || "not_started").trim().toLowerCase().replace(/\s+/g, "_");
                        const isNotificationTask = initialTaskId === t.id;
                    const isExternalTask = t.department_request_status === "approved";
                        const isCreatorPendingRequest = taskScope === "department_mine" && t.department_request_status === "pending";
                        const isRejectedDepartmentRequest = taskScope === "department_mine" && t.department_request_status === "rejected";
                        const matchBucket = outcomeStatus
                            ? t.department_request_status === outcomeStatus && matchAssignee
                            : bucket === "external"
                            ? isExternalTask
                            : !isRejectedDepartmentRequest && (isDepartmentRequestView || !isExternalTask || isCreatorPendingRequest) && (isNotificationTask || bucket === "all"
                            || (bucket === "active" && !["submitted", "resubmitted", "completed", "cancelled", "missed", "expired", "rejected"].includes(taskStatus) && (mode !== "recurring" || t.due_date === dayjs().format("YYYY-MM-DD")))
                            || (bucket === "submitted" && ["submitted", "resubmitted"].includes(taskStatus))
                            || (bucket === "review" && ["submitted", "resubmitted"].includes(taskStatus))
                            || (bucket === "completed" && (mode === "recurring" ? ["completed", "rejected", "missed", "expired"].includes(taskStatus) : taskStatus === "completed"))
                            || (bucket === "backlog" && t.assigned_to == null && t.assigned_to_admin == null));
                        return matchDept && matchProj && matchMode && matchAssignee && matchBucket;
                    });
                    const visibleRows = collapseRecurringRows(filtered, bucket);
                    setTasks(visibleRows);
                    setSelectedTask((current) => current
                        ? visibleRows.find((task) => task.id === current.id) || current
                        : current);
                }
            }
        } catch (err) {
            if (!isLatestRequest()) return;
            console.error("Failed to load project tasks:", err);
            message.error("Could not fetch project tasks");
        } finally {
            if (isLatestRequest()) {
                taskFetchInFlight.current = false;
                hasLoadedTasks.current = true;
                setLoading(false);
            }
        }
    };

    // Fetch department employees
    const fetchEmployees = async () => {
        try {
            const res = await fetch(
                `${BASE_URL}/api/tasks/get_all_employees/?${isDepartmentRequestView && isAdminUser ? "" : taskScope === "team" && isTeamLead ? `scope=team&department=${encodeURIComponent(department.name)}` : taskScope === "department" || taskScope === "department_mine" || taskScope === "department_requests" || taskScope === "team" ? `scope=department&department=${encodeURIComponent(department.name)}` : isTeamLead ? `scope=department&department=${encodeURIComponent(department.name)}` : `department=${encodeURIComponent(department.name)}`}`,
                { headers: authHeaders() }
            );
            if (res.ok) {
                const data = await res.json();
                setEmployees(data);
            }
        } catch (err) {
            console.error("Failed to fetch employees:", err);
        }
    };

    // Fetch reporters (Admins and TLs)
    const fetchReporters = async () => {
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/get_all_reporters/?department=${encodeURIComponent(department.name)}`, { headers: authHeaders() });
            if (res.ok) {
                const data = await res.json();
                setReporters(data);
            }
        } catch (err) {
            console.error("Failed to fetch reporters:", err);
        }
    };

    useEffect(() => {
        setTasks([]);
        fetchTasks();
    }, [project.project_name, department.name, mode, activeTab, taskScope, departmentRequestStatus, initialTaskId, interTeamView]);

    useEffect(() => {
        const refresh = () => {
            if (document.visibilityState === "visible" && !taskFetchInFlight.current) fetchTasks(true);
        };
        const timer = window.setInterval(refresh, 30000);
        window.addEventListener("focus", refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", refresh);
        };
    }, [project.project_name, department.name, mode, activeTab, taskScope, departmentRequestStatus, initialTaskId]);

    useEffect(() => {
        const fetchActiveTimer = async () => {
            try {
                const res = await fetch(`${BASE_URL}/api/tasks/my_active_session/`, { headers: authHeaders() });
                if (!res.ok) return;
                const data = await res.json();
                const runningTaskId = data?.active && data?.task ? Number(data.task) : null;
                const pause = data?.active_pause;
                const breakDuration = Number(pause?.break_duration_minutes || 0) * 60;
                const breakStartedAt = pause?.start_time ? Date.parse(pause.start_time) : NaN;
                const breakTaskId = pause?.pause_type === "break" && pause?.task && breakDuration > 0 && Number.isFinite(breakStartedAt)
                    ? Number(pause.task)
                    : null;
                const breakIsRunning = breakTaskId !== null && Date.now() < breakStartedAt + breakDuration * 1000;
                setActiveBreakTimer(breakIsRunning && breakTaskId !== null
                    ? { taskId: breakTaskId, startedAt: breakStartedAt, durationSeconds: breakDuration }
                    : null);
                setActiveTimerTaskId(runningTaskId ?? (breakIsRunning ? breakTaskId : null));
            } catch {
                // Timer controls remain protected by the backend if this request fails.
            }
        };
        fetchActiveTimer();
    }, []);

    useEffect(() => {
        if (!activeBreakTimer) return;
        const interval = window.setInterval(() => {
            const now = Date.now();
            setTimerClockNow(now);
            if (now >= activeBreakTimer.startedAt + activeBreakTimer.durationSeconds * 1000) {
                setActiveBreakTimer(null);
                setActiveTimerTaskId((current) => current === activeBreakTimer.taskId ? null : current);
            }
        }, 1000);
        return () => window.clearInterval(interval);
    }, [activeBreakTimer]);

    useEffect(() => {
        fetchEmployees();
        fetchReporters();
    }, [department.name, taskScope, isTeamLead]);

    useEffect(() => {
        if (isCreatingInline && inlineInputRef.current) {
            setTimeout(() => inlineInputRef.current?.focus(), 50);
        }
    }, [isCreatingInline]);

    // Open Jira Issue Dialog and populate values
    const openTaskDetailModal = (
        task: JiraTask,
        options?: { activityTab?: "comments" | "request"; requestSubTab?: "send" | "receive" }
    ) => {
        setSelectedTask(task);
        setTaskTitleValue(task.task_name || "");
        setTaskDescValue(task.task_details || "");
        setScheduleDefinition(null);
        setEditingTitle(false);
        setEditingDesc(false);
        setActivityTab(options?.activityTab || "comments");
        setRequestSubTab(options?.requestSubTab || "send");
        setRequestCount(0);
        setIssueModalOpen(true);
        fetchComments(task.id);
        if (task.recurring_source) {
            setScheduleLoading(true);
            fetch(`${BASE_URL}/api/tasks/recurring/${task.recurring_source}/`, { headers: authHeaders() })
                .then(async (response) => {
                    if (!response.ok) throw new Error("Could not load recurring schedule");
                    setScheduleDefinition(await response.json());
                })
                .catch(() => message.error("Could not load recurring schedule"))
                .finally(() => setScheduleLoading(false));
        }
    };

    useEffect(() => {
        if (loading || !initialTaskId) return;
        const openRequestKey = `${location.key}:${initialTaskId}`;
        if (openedDeepLinkTaskId.current === openRequestKey) return;

        const searchParams = new URLSearchParams(location.search);
        const deepLinkActivity: "comments" | "request" =
            searchParams.get("activity") === "request" ? "request" : "comments";
        const deepLinkSubTab: "send" | "receive" =
            searchParams.get("request_subtab") === "receive" ? "receive" : "send";

        const clearDeepLinkParams = () => {
            const url = new URL(window.location.href);
            url.searchParams.delete("task");
            url.searchParams.delete("activity");
            url.searchParams.delete("request_subtab");
            navigate(`${url.pathname}${url.search}${url.hash}`, { replace: true });
        };

        const task = tasks.find((item) => item.id === initialTaskId);
        if (task) {
            openedDeepLinkTaskId.current = openRequestKey;
            openTaskDetailModal(task, { activityTab: deepLinkActivity, requestSubTab: deepLinkSubTab });
            clearDeepLinkParams();
            return;
        }

        // Task is not in this user's task list (e.g. cross-department task request notification):
        // fetch single task detail and open only the task modal without adding it to the list page.
        openedDeepLinkTaskId.current = openRequestKey;
        fetch(`${BASE_URL}/api/tasks/${initialTaskId}/detail/`, { headers: authHeaders() })
            .then(async (res) => {
                if (!res.ok) return null;
                return (await res.json()) as JiraTask;
            })
            .then((fetchedTask) => {
                if (fetchedTask) {
                    openTaskDetailModal(fetchedTask, {
                        activityTab: deepLinkActivity,
                        requestSubTab: deepLinkSubTab,
                    });
                }
            })
            .catch(() => {})
            .finally(() => {
                clearDeepLinkParams();
            });
    }, [loading, tasks, initialTaskId, navigate, location.key, location.search]);

    const updateRecurringSchedule = async (patch: Record<string, unknown>) => {
        if (!scheduleDefinition) return;
        setScheduleSaving(true);
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/recurring/${scheduleDefinition.id}/`, {
                method: "PATCH",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify(patch),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.detail || "Failed to update recurring schedule");
            setScheduleDefinition(result);
            fetchTasks();
        } catch (error) {
            message.error(error instanceof Error ? error.message : "Failed to update recurring schedule");
        } finally {
            setScheduleSaving(false);
        }
    };

    // Fetch comments for issue
    const fetchComments = async (taskId: number, silent = false) => {
        if (!silent) setCommentsLoading(true);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${taskId}/comments/`, { headers: authHeaders() });
            if (res.ok) {
                const data = await res.json();
                setCommentsList(data);
            }
        } catch (err) {
            console.error("Failed to fetch comments:", err);
        } finally {
            if (!silent) setCommentsLoading(false);
        }
    };

    useEffect(() => {
        if (!issueModalOpen || !selectedTask) return;
        const refresh = () => {
            if (document.visibilityState === "visible") {
                fetchComments(selectedTask.id, true);
            }
        };
        const timer = window.setInterval(refresh, 5000);
        return () => window.clearInterval(timer);
    }, [issueModalOpen, selectedTask?.id]);

    // Add comment
    const handleAddComment = async () => {
        if (!selectedTask || !commentText.trim()) return;
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${selectedTask.id}/comments/`, {
                method: "POST",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({ comment: commentText.trim() }),
            });
            if (res.ok) {
                message.success("Comment added");
                setCommentText("");
                fetchComments(selectedTask.id);
            }
        } catch {
            message.error("Failed to add comment");
        }
    };

    // Save edited task field (Title, Description, Due Date, Priority, etc.)
    const handleUpdateTaskField = async (taskId: number, patchData: Record<string, any>, taskOverride?: JiraTask) => {
        const task = taskOverride
            || (selectedTask?.id === taskId && selectedTask.assignment_id ? selectedTask : null)
            || tasks.find((item) => item.id === taskId)
            || (selectedTask?.id === taskId ? selectedTask : null);
        const onlyStatusChange = Object.keys(patchData).length === 1 && Object.prototype.hasOwnProperty.call(patchData, "task_status");
        const onlyRequestAssigneeChange = isDepartmentRequestView
            && departmentRequestStatus === "pending"
            && Object.prototype.hasOwnProperty.call(patchData, "assigned_to")
            && Object.keys(patchData).every((key) => key === "assigned_to" || key === "assigned_to_name");
        if (!canEditTask(task) && !(onlyStatusChange && isTaskMine(task)) && !onlyRequestAssigneeChange) {
            message.error("Only the task creator can edit task details.");
            return;
        }
        const requestBody = onlyRequestAssigneeChange
            ? { assigned_to: patchData.assigned_to }
            : task?.assignment_id
                ? { ...patchData, assignment_id: task.assignment_id }
                : patchData;
        const matchesTaskRow = (item: JiraTask) => item.id === taskId && (!task?.assignment_id || item.assignment_id === task.assignment_id);
        // Optimistically update
        setTasks((prev) => prev.map((t) => (matchesTaskRow(t) ? { ...t, ...patchData } : t)));
        if (selectedTask && selectedTask.id === taskId) {
            setSelectedTask({ ...selectedTask, ...patchData });
        }

        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${taskId}/edit/`, {
                method: "PATCH",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify(requestBody),
            });
            if (res.ok) {
                const updated = await res.json();
                setTasks((prev) => prev.map((t) => (matchesTaskRow(t) ? updated : t)));
                if (activeTab === "backlog" && (updated.assigned_to != null || updated.assigned_to_admin != null)) {
                    fetchTasks();
                }
                if (selectedTask && selectedTask.id === taskId) {
                    setSelectedTask(updated);
                }
                message.success("Task updated successfully");
                if (onlyStatusChange && activeTab === "completed" && updated.task_status !== "completed") fetchTasks();
            } else {
                throw new Error("Update failed");
            }
        } catch (err) {
            console.error("Failed to update task:", err);
            message.error("Failed to save changes");
            fetchTasks();
        }
    };

    // Reassign task (Screenshot 1 clone)
    const handleReassign = async (task: JiraTask, newAssigneeId: number | null) => {
        const emp = employees.find((e) => e.id === newAssigneeId);
        const newName = emp ? emp.name : null;
        setActiveAssigneeTaskId(null);

        await handleUpdateTaskField(task.id, {
            assigned_to: newAssigneeId,
            assigned_to_name: newName,
        });
    };

    const handleDepartmentRequestDecision = async (task: JiraTask, decision: "approve" | "reject") => {
        setRequestDecisionTaskId(task.id);
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/${task.id}/department-request-decision/`, {
                method: "POST",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({ decision }),
            });
            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                message.error(error.detail || `Could not ${decision} this request.`);
                return;
            }
            setTasks((current) => current.filter((item) => item.id !== task.id));
            message.success(decision === "approve" ? "Task request approved." : "Task request rejected.");
        } catch {
            message.error(`Could not ${decision} this request. Check your connection and try again.`);
        } finally {
            setRequestDecisionTaskId(null);
        }
    };

    // Quick Status Change
    const handleStatusChange = async (task: JiraTask, newStatus: string) => {
        await handleUpdateTaskField(task.id, { task_status: newStatus }, task);
    };

    // ── Timer Actions (Start, Pause, Resume, Submit) ──────────────────────────
    const handleStartTimer = async (task: JiraTask) => {
        if (!canCreateOrWork) {
            message.warning("Check in before working on tasks.");
            return;
        }
        setTimerBusyTaskId(task.id);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${task.id}/start/`, {
                method: "POST",
                headers: { ...authHeaders() },
            });
            if (res.ok) {
                const updated = await res.json();
                setActiveBreakTimer(null);
                setActiveTimerTaskId(task.id);
                setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
                if (selectedTask && selectedTask.id === task.id) setSelectedTask(updated);
                message.success(`Timer started for ${task.sub_task_id || task.task_id}`);
            } else {
                const err = await res.json().catch(() => ({}));
                message.error(err.detail || "Failed to start timer");
            }
        } catch {
            message.error("Network error starting timer");
        } finally {
            setTimerBusyTaskId(null);
        }
    };

    const handleResumeTimer = async (task: JiraTask) => {
        if (!canCreateOrWork) {
            message.warning("Check in before working on tasks.");
            return;
        }
        setTimerBusyTaskId(task.id);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${task.id}/resume/`, {
                method: "POST",
                headers: { ...authHeaders() },
            });
            if (res.ok) {
                const updated = await res.json();
                setActiveBreakTimer(null);
                setActiveTimerTaskId(task.id);
                setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
                if (selectedTask && selectedTask.id === task.id) setSelectedTask(updated);
                message.success(`Timer resumed for ${task.sub_task_id || task.task_id}`);
            } else {
                const err = await res.json().catch(() => ({}));
                // The row can be stale (for example, the timer was resumed in another tab).
                // Reconcile against the server so the active task immediately gets Pause/Submit
                // and all other tasks stay locked until it is paused or submitted.
                try {
                    const activeRes = await fetch(`${BASE_URL}/api/tasks/my_active_session/`, { headers: authHeaders() });
                    if (activeRes.ok) {
                        const active = await activeRes.json();
                        const activeId = active?.active && active?.task ? Number(active.task) : null;
                        setActiveTimerTaskId(activeId);
                        if (activeId === task.id) {
                            fetchTasks();
                            message.info("This task's timer is already running.");
                            return;
                        }
                    }
                } catch {
                    // Keep the original server error when active state cannot be refreshed.
                }
                message.error(err.detail || "Failed to resume task");
            }
        } catch {
            message.error("Network error resuming timer");
        } finally {
            setTimerBusyTaskId(null);
        }
    };

    const openSubmitModal = (task: JiraTask, resubmitting = false) => {
        setSubmitTarget(task);
        setSubmitSheetLink(resubmitting ? task.task_sheet_link || "" : "");
        setSubmitRemarks(resubmitting ? task.employee_remarks || "" : "");
        setSubmitFiles([]);
        setExistingSubmitAttachments(resubmitting ? task.attachments || [] : []);
        setDeletedSubmitAttachmentIds([]);
        setSubmitModalOpen(true);
    };

    const handleConfirmSubmit = async () => {
        if (!submitTarget) return;
        if (!canCreateOrWork) {
            message.warning("Check in before submitting task work.");
            return;
        }
        const taskLink = submitSheetLink.trim();
        if (taskLink) {
            try {
                const parsedLink = new URL(taskLink);
                if (!(parsedLink.protocol === "http:" || parsedLink.protocol === "https:") || !parsedLink.hostname) {
                    throw new Error("Invalid link");
                }
            } catch {
                message.error("Enter a valid link starting with https:// or http://.");
                return;
            }
        }
        const hasSubmissionAttachment = submitFiles.length > 0
            || existingSubmitAttachments.some((attachment) => !attachment.is_creation_attachment);
        if (!taskLink && !submitRemarks.trim() && !hasSubmissionAttachment) {
            message.error("Add a task link, remarks, or at least one attachment before submitting.");
            return;
        }
        setTimerBusyTaskId(submitTarget.id);
        try {
            const formData = new FormData();
            formData.append("task_sheet_link", submitSheetLink.trim());
            formData.append("employee_remarks", submitRemarks.trim());
            formData.append("delete_attachment_ids", JSON.stringify(deletedSubmitAttachmentIds));
            submitFiles.forEach((file) => {
                if (file.originFileObj) {
                    formData.append("attachments", file.originFileObj);
                }
            });

            const res = await fetch(`${BASE_URL}/api/tasks/${submitTarget.id}/submit/`, {
                method: "POST",
                headers: { ...authHeaders() },
                body: formData,
            });
            if (res.ok) {
                setActiveBreakTimer(null);
                setActiveTimerTaskId(null);
                message.success(`${["submitted", "resubmitted"].includes(submitTarget.task_status) ? "Task resubmitted" : "Task submitted"} ${submitTarget.sub_task_id || submitTarget.task_id} for review!`);
                setSubmitModalOpen(false);
                setSubmitFiles([]);
                setExistingSubmitAttachments([]);
                setDeletedSubmitAttachmentIds([]);
                fetchTasks();
            } else {
                const err = await res.json().catch(() => ({}));
                message.error(err.detail || "Failed to submit task");
            }
        } catch {
            message.error("Network error submitting task");
        } finally {
            setTimerBusyTaskId(null);
        }
    };

    const prepareTaskForReview = async (task: JiraTask) => {
        if (!["submitted", "resubmitted"].includes(task.task_status)) {
            message.error("This task is no longer waiting for review.");
            return false;
        }
        setReviewBusyTaskId(task.id);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${task.id}/review/start/`, {
                method: "POST",
                headers: { "Content-Type": "application/json", ...authHeaders() },
                body: JSON.stringify(task.assignment_id ? { assignment_id: task.assignment_id } : {}),
            });
            const updated = await res.json().catch(() => ({}));
            if (!res.ok) {
                message.error(updated.detail || "Could not start reviewing this task.");
                fetchTasks();
                return false;
            }
            setTasks((current) => current.map((item) => item.id === task.id && item.assignment_id === task.assignment_id ? updated : item));
            return true;
        } catch {
            message.error("Network error while starting the review.");
            return false;
        } finally {
            setReviewBusyTaskId(null);
        }
    };

    const openApproveReview = async (task: JiraTask) => {
        if (!(await prepareTaskForReview(task))) return;
        approveReviewForm.resetFields();
        setReviewTarget(task);
        setApproveReviewOpen(true);
    };

    const openReworkReview = async (task: JiraTask) => {
        if (!(await prepareTaskForReview(task))) return;
        reworkReviewForm.resetFields();
        setReviewTarget(task);
        setReworkReviewOpen(true);
    };

    const openRejectRecurringReview = async (task: JiraTask) => {
        if (!(await prepareTaskForReview(task))) return;
        rejectReviewForm.resetFields();
        setReviewTarget(task);
        setRejectReviewOpen(true);
    };

    const handleRejectRecurringTask = async () => {
        if (!reviewTarget) return;
        let values: any;
        try {
            values = await rejectReviewForm.validateFields();
        } catch {
            return;
        }
        setRejectReviewLoading(true);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${reviewTarget.id}/review/reject/`, {
                method: "POST",
                headers: { "Content-Type": "application/json", ...authHeaders() },
                body: JSON.stringify({ admin_remarks: values.admin_remarks }),
            });
            const responseData = await res.json().catch(() => ({}));
            if (!res.ok) {
                message.error(responseData.detail || "Failed to reject this occurrence.");
                return;
            }
            message.success("This date's occurrence was rejected and closed.");
            setRejectReviewOpen(false);
            setReviewTarget(null);
            fetchTasks();
            if (historyTarget) void openRecurringHistory(historyTarget);
        } catch {
            message.error("Network error while rejecting this occurrence.");
        } finally {
            setRejectReviewLoading(false);
        }
    };

    const openRecurringHistory = async (task: JiraTask) => {
        setHistoryTarget(task);
        if (!historyTarget || historyTarget.recurring_source !== task.recurring_source) setHistoryRows([]);
        setHistoryLoading(true);
        try {
            const isEmployeePersonalTasks = userRole === "employee" && taskScope === "mine";
            const url = isEmployeePersonalTasks
                ? `${BASE_URL}/api/tasks/my_tasks/?mode=recurring&bucket=all&history_source=${encodeURIComponent(String(task.recurring_source || ""))}`
                : `${BASE_URL}/api/tasks/project_tasks/?project_name=${encodeURIComponent(project?.project_name || task.project_name || "")}`
                    + `&department=${encodeURIComponent(department.name)}&mode=recurring&bucket=all&scope=${encodeURIComponent(taskScope)}`;
            const res = await fetch(url, { headers: authHeaders() });
            const data = await res.json().catch(() => []);
            if (!res.ok) {
                message.error(data.detail || "Could not load recurring history.");
                return;
            }
            const rows = (Array.isArray(data) ? data : []).filter((row: JiraTask) =>
                row.recurring_source === task.recurring_source
            ).sort((left: JiraTask, right: JiraTask) => (right.due_date || "").localeCompare(left.due_date || ""));
            setHistoryRows(rows);
        } catch {
            message.error("Network error while loading recurring history.");
        } finally {
            setHistoryLoading(false);
        }
    };

    const handleApproveReviewedTask = async () => {
        if (!reviewTarget) return;
        let values: any;
        try {
            values = await approveReviewForm.validateFields();
        } catch {
            return;
        }
        const rating = REVIEW_QUALITY_OPTIONS.find((option) => option.value === values.quality_of_task)?.rating ?? 1;
        setApproveReviewLoading(true);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${reviewTarget.id}/review/approve/`, {
                method: "POST",
                headers: { "Content-Type": "application/json", ...authHeaders() },
                body: JSON.stringify({
                    quality_of_task: values.quality_of_task,
                    rating,
                    admin_remarks: values.admin_remarks || "",
                    ...(reviewTarget.assignment_id ? { assignment_id: reviewTarget.assignment_id } : {}),
                }),
            });
            const responseData = await res.json().catch(() => ({}));
            if (!res.ok) {
                message.error(responseData.detail || "Failed to approve task.");
                return;
            }
            message.success("Task approved and marked completed.");
            setApproveReviewOpen(false);
            setReviewTarget(null);
            fetchTasks();
            if (historyTarget) void openRecurringHistory(historyTarget);
        } catch {
            message.error("Network error while approving task.");
        } finally {
            setApproveReviewLoading(false);
        }
    };

    const handleRequestTaskRework = async () => {
        if (!reviewTarget) return;
        let values: any;
        try {
            values = await reworkReviewForm.validateFields();
        } catch {
            return;
        }
        setReworkReviewLoading(true);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${reviewTarget.id}/review/rework/`, {
                method: "POST",
                headers: { "Content-Type": "application/json", ...authHeaders() },
                body: JSON.stringify({ admin_remarks: values.admin_remarks, ...(reviewTarget.assignment_id ? { assignment_id: reviewTarget.assignment_id } : {}) }),
            });
            const responseData = await res.json().catch(() => ({}));
            if (!res.ok) {
                message.error(responseData.detail || "Failed to request rework.");
                return;
            }
            message.success("Task sent back for rework.");
            setReworkReviewOpen(false);
            setReviewTarget(null);
            fetchTasks();
        } catch {
            message.error("Network error while requesting rework.");
        } finally {
            setReworkReviewLoading(false);
        }
    };

    // Helper to calculate target due date and time from start date + duration (Screenshots 2 & 3)
    const handleDurationChange = (hVal?: number | null, mVal?: number | null, baseDate?: dayjs.Dayjs | null) => {
        const h = Number(hVal !== undefined ? hVal : (createTaskForm.getFieldValue("allotted_hours") ?? 0));
        const m = Number(mVal !== undefined ? mVal : (createTaskForm.getFieldValue("allotted_minutes") ?? 0));
        const totalMinutes = h * 60 + m;
        const start = baseDate || createTaskForm.getFieldValue("start_date");
        if (totalMinutes > 0 && start) {
            const target = start.add(totalMinutes, "minute");
            createTaskForm.setFieldsValue({
                due_date: target,
                due_time: target,
            });
        }
    };

    const openCreateTaskModal = () => {
        setMultiAssigneeEnabled(false);
        setAssigneeHours({});
        setInterTeamSeriesCount(1);
        setAdopsFlowEnabled(false);
        setAdopsProjectCount(1);
        setAdopsSeriesCounts([1]);
        createTaskForm.resetFields();
        createTaskForm.setFieldsValue({
            department: department.name,
            project_name: project?.project_name || "",
            priority: "medium",
            allotted_hours: 0,
            allotted_minutes: 0,
            reporter: undefined,
            series: [{ priority: "medium", allotted_hours: 0, allotted_minutes: 0 }],
        });
        setCreateTaskModalOpen(true);
    };

    // Full Create Task Handler (Screenshots 2 & 3)
    const handleCreateTaskSubmit = async (values: any) => {
        if (!canCreateOrWork) {
            message.warning("Check in before creating a task.");
            return;
        }
        if (interTeamView) {
            if (adopsFlowEnabled) {
                const projects = (Array.isArray(values.adops_projects) ? values.adops_projects : []).map((project: any) => ({
                    project_name: project?.project_name?.trim(),
                    series: (Array.isArray(project?.series) ? project.series : []).map((step: any) => ({
                        task_name: step?.task_name?.trim(), task_details: step?.task_details?.trim() || "",
                        assigned_to: step?.assigned_to, priority: step?.priority || "medium", reporter: step?.reporter || null,
                        allotted_hours: Number(step?.allotted_hours || 0), allotted_minutes: Number(step?.allotted_minutes || 0),
                        start_date: step?.start_date ? step.start_date.format("YYYY-MM-DD") : null,
                        due_date: step?.due_date ? step.due_date.format("YYYY-MM-DD") : null,
                        due_time: step?.due_time ? step.due_time.format("HH:mm:ss") : null,
                    })),
                }));
                const final = values.adops_final_task || {};
                if (projects.length !== adopsProjectCount || projects.some((project: any, index: number) => !project.project_name || project.series.length !== (adopsSeriesCounts[index] || 1) || project.series.some((step: any) => !step.task_name || !step.assigned_to || step.allotted_hours * 60 + step.allotted_minutes <= 0))) {
                    message.error("Complete every project and series, including assignee and allotted time.");
                    return;
                }
                if (!final.task_name?.trim() || !final.assigned_to || Number(final.allotted_hours || 0) * 60 + Number(final.allotted_minutes || 0) <= 0) {
                    message.error("Complete the final task, choose one assignee, and enter allotted time.");
                    return;
                }
                const adopsPayload = {
                    department: department.name, workspace_scope: taskScope, projects,
                    final_task: {
                        task_name: final.task_name.trim(), task_details: final.task_details?.trim() || "",
                        assigned_to: final.assigned_to, priority: final.priority || "medium",
                        allotted_hours: Number(final.allotted_hours || 0), allotted_minutes: Number(final.allotted_minutes || 0),
                        start_date: final.start_date ? final.start_date.format("YYYY-MM-DD") : null,
                        due_date: final.due_date ? final.due_date.format("YYYY-MM-DD") : null,
                        due_time: final.due_time ? final.due_time.format("HH:mm:ss") : null,
                    },
                };
                setCreateTaskLoading(true);
                try {
                    const res = await fetch(`${BASE_URL}/api/tasks/interteam/adops/create/`, {
                        method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(adopsPayload),
                    });
                    const result = await res.json().catch(() => ({}));
                    if (!res.ok) { message.error(result.detail || "Failed to create Adops flow."); return; }
                    message.success(`${result.adops_id} created with ${result.projects.length} projects and a gated final task.`);
                    setCreateTaskModalOpen(false);
                    createTaskForm.resetFields();
                    setAdopsFlowEnabled(false);
                    setAdopsProjectCount(1);
                    setAdopsSeriesCounts([1]);
                    fetchTasks();
                } catch (err) {
                    console.error("Adops flow creation failed:", err);
                    message.error("Network error while creating Adops flow.");
                } finally { setCreateTaskLoading(false); }
                return;
            }
            const series = Array.isArray(values.series) ? values.series : [];
            if (!values.project_name?.trim() || series.length !== interTeamSeriesCount) {
                message.error("Enter a project name and complete every series.");
                return;
            }
            const interTeamPayload = {
                project_name: values.project_name.trim(),
                department: department.name,
                workspace_scope: taskScope,
                series: series.map((step: any) => ({
                    task_name: step?.task_name?.trim(),
                    task_details: step?.task_details?.trim() || "",
                    assigned_to: step?.assigned_to,
                    priority: step?.priority || "medium",
                    reporter: step?.reporter || null,
                    allotted_hours: Number(step?.allotted_hours || 0),
                    allotted_minutes: Number(step?.allotted_minutes || 0),
                    start_date: step?.start_date ? step.start_date.format("YYYY-MM-DD") : null,
                    due_date: step?.due_date ? step.due_date.format("YYYY-MM-DD") : null,
                    due_time: step?.due_time ? step.due_time.format("HH:mm:ss") : null,
                })),
            };
            if (interTeamPayload.series.some((step: any) => !step.task_name || !step.assigned_to || step.allotted_hours * 60 + step.allotted_minutes <= 0)) {
                message.error("Each series needs a task name, assignee, and allotted time greater than zero.");
                return;
            }
            setCreateTaskLoading(true);
            try {
                const res = await fetch(`${BASE_URL}/api/tasks/interteam/create/`, {
                    method: "POST",
                    headers: { ...authHeaders(), "Content-Type": "application/json" },
                    body: JSON.stringify(interTeamPayload),
                });
                const result = await res.json().catch(() => ({}));
                if (!res.ok) {
                    message.error(result.detail || "Failed to create Inter-Team workflow.");
                    return;
                }
                message.success(`${result.inter_team_task_id} created with ${result.total_steps} sequential series.`);
                setCreateTaskModalOpen(false);
                createTaskForm.resetFields();
                setInterTeamSeriesCount(1);
                fetchTasks();
            } catch (err) {
                console.error("Inter-Team workflow creation failed:", err);
                message.error("Network error while creating Inter-Team workflow.");
            } finally {
                setCreateTaskLoading(false);
            }
            return;
        }
        const hours = Number(values.allotted_hours || 0);
        const minutes = Number(values.allotted_minutes || 0);
        const totalMinutes = hours * 60 + minutes;
        if (totalMinutes <= 0) {
            message.error("Please enter allotted time in hours or minutes.");
            return;
        }

        const isRecurring = mode === "recurring";
        if (!isRecurring && multiAssigneeEnabled && (!Array.isArray(values.assigned_to) || values.assigned_to.length < 2)) {
            message.error("Select at least two assignees for a multi-assignee task.");
            return;
        }
        if (isRecurring && recurringWeekdays.length === 0) {
            message.error("Select at least one repeat day.");
            return;
        }
        if (isRecurring && !values.recurring_start_date) {
            message.error("Please select a recurring start date.");
            return;
        }
        setCreateTaskLoading(true);
        try {
            const isEmployee = userRole === "employee" || user?.role === "employee";
            const isDepartmentWorkspace = taskScope === "department" || taskScope === "department_mine";
            const assigneeVal = multiAssigneeEnabled && !isRecurring
                ? undefined
                : isEmployee && !isDepartmentWorkspace ? myId : values.assigned_to;
            const payload: any = {
                task_name: values.task_name?.trim(),
                task_details: values.task_details?.trim() || "",
                project_name: values.project_name?.trim() || project?.project_name || "",
                department: department.name,
                priority: values.priority || "medium",
                allotted_hours: hours,
                allotted_minutes: minutes,
                allotted_time: Math.round((hours + minutes / 60.0) * 100) / 100,
                reporter: values.reporter || null,
                workspace_scope: taskScope,
            };

            const requestUrl = isRecurring
                ? `${BASE_URL}/api/tasks/recurring/create/`
                : `${BASE_URL}/api/tasks/quick_create/`;
            if (!isRecurring && multiAssigneeEnabled) {
                payload.assignees = (values.assigned_to as number[]).map((employeeId) => ({
                    employee_id: employeeId,
                    allotted_time: Number(assigneeHours[String(employeeId)] || 0),
                }));
            }
            if (isRecurring) {
                payload.start_date = values.recurring_start_date.format("YYYY-MM-DD");
                payload.end_date = values.recurring_end_date ? values.recurring_end_date.format("YYYY-MM-DD") : null;
                payload.weekdays = recurringWeekdays;
            } else {
                payload.start_date = values.start_date ? values.start_date.format("YYYY-MM-DD") : null;
                payload.due_date = values.due_date ? values.due_date.format("YYYY-MM-DD") : null;
                payload.due_time = values.due_time ? (dayjs.isDayjs(values.due_time) ? values.due_time.format("HH:mm:ss") : values.due_time) : null;
            }

            if (assigneeVal) {
                if (typeof assigneeVal === "string" && assigneeVal.startsWith("admin_")) {
                    payload.assigned_to_admin = parseInt(assigneeVal.replace("admin_", ""), 10);
                } else {
                    payload.assigned_to = assigneeVal;
                }
            }

            const res = await fetch(requestUrl, {
                method: "POST",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (res.ok) {
                const newTask = await res.json();
                message.success(isRecurring ? "Recurring task scheduled successfully!" : `Task ${newTask.sub_task_id || newTask.task_id} created successfully!`);
                setCreateTaskModalOpen(false);
                createTaskForm.resetFields();
                setMultiAssigneeEnabled(false);
                setAssigneeHours({});
                setRecurringWeekdays([0, 1, 2, 3, 4, 5]);
                fetchTasks();
            } else {
                const errText = await res.text();
                let errDetail = "";
                try {
                    const errJson = JSON.parse(errText);
                    errDetail = errJson.detail || errJson.message || Object.values(errJson)
                        .flatMap((value: any) => Array.isArray(value) ? value : [value])
                        .find((value: any) => typeof value === "string") || "";
                } catch {
                    errDetail = errText;
                }
                message.error(errDetail || "Failed to create task");
            }
        } catch (err) {
            console.error("Task creation failed:", err);
            message.error("Network error while creating task");
        } finally {
            setCreateTaskLoading(false);
        }
    };

    const syncMultiAssigneeDuration = (assignedIds: number[], hoursByAssignee: Record<string, number>) => {
        const totalMinutes = assignedIds.reduce((total, id) => total + Math.round((hoursByAssignee[String(id)] || 0) * 60), 0);
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        createTaskForm.setFieldsValue({ allotted_hours: hours, allotted_minutes: minutes });
        handleDurationChange(hours, minutes, createTaskForm.getFieldValue("start_date"));
    };

    const handleAssigneeHoursChange = (assigneeId: number, value: number | null) => {
        const nextHours = { ...assigneeHours, [String(assigneeId)]: Number(value || 0) };
        setAssigneeHours(nextHours);
        const assignedIds = (createTaskForm.getFieldValue("assigned_to") || []) as number[];
        syncMultiAssigneeDuration(assignedIds, nextHours);
    };

    // Quick Inline Create
    const handleQuickCreate = async () => {
        if (!canCreateOrWork) {
            message.warning("Check in before creating a task.");
            return;
        }
        const title = inlineTaskName.trim();
        if (!title) {
            message.warning("Please enter a task summary");
            return;
        }

        const totalMinutes = inlineAllottedHours * 60 + inlineAllottedMinutes;
        const allotted = totalMinutes > 0 ? Math.round((inlineAllottedHours + inlineAllottedMinutes / 60.0) * 100) / 100 : 1.0;

        setCreateLoading(true);
        try {
            const isEmployee = userRole === "employee" || user?.role === "employee";
            const assigneeId = taskScope === "department" || taskScope === "department_mine"
                ? (inlineAssignee || null)
                : taskScope === "team"
                    ? (inlineAssignee || null)
                    : isEmployee
                        ? myId
                        : (inlineAssignee || null);
            const isRecurring = mode === "recurring";
            const requestUrl = isRecurring
                ? `${BASE_URL}/api/tasks/recurring/create/`
                : `${BASE_URL}/api/tasks/quick_create/`;
            const payload: Record<string, unknown> = {
                task_name: title,
                task_details: "",
                project_name: project?.project_name || "",
                department: department.name,
                priority: inlinePriority,
                task_status: "not_started",
                assigned_to: assigneeId,
                workspace_scope: taskScope,
                start_date: isRecurring ? inlineStartDate || dayjs().format("YYYY-MM-DD") : null,
                due_date: inlineDueDate || null,
                due_time: inlineDueTime || null,
                allotted_hours: inlineAllottedHours,
                allotted_minutes: inlineAllottedMinutes,
                allotted_time: allotted,
                reporter: inlineReporter || "",
            };
            if (isRecurring) {
                payload.weekdays = [0, 1, 2, 3, 4, 5];
                payload.end_date = null;
                delete payload.due_date;
                delete payload.due_time;
            }

            const res = await fetch(requestUrl, {
                method: "POST",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (res.ok) {
                const newTask = await res.json();
                if (isRecurring) {
                    message.success(isTeamLead ? "Recurring task created. You can assign a team member later." : "Recurring task created. Open it to set its assignee and schedule.");
                    await fetchTasks();
                } else {
                    if (newTask.department_request_status !== "pending" || activeTab === "external" || taskScope === "department_mine") {
                        setTasks((prev) => [newTask, ...prev]);
                    }
                    message.success(`Task ${newTask.sub_task_id || newTask.task_id} created!`);
                }
                setInlineTaskName("");
                setIsCreatingInline(false);
                setInlineAssignee(undefined);
                setInlineReporter(undefined);
                setInlinePriority("medium");
                setInlineStartDate(isRecurring ? dayjs().format("YYYY-MM-DD") : null);
                setInlineAllottedHours(0);
                setInlineAllottedMinutes(0);
                setInlineDueDate(null);
                setInlineDueTime(null);
            } else {
                const errData = await res.json().catch(() => ({}));
                message.error(errData.detail || "Failed to create task");
            }
        } catch (err) {
            console.error("Inline creation failed:", err);
            message.error("Network error while creating task");
        } finally {
            setCreateLoading(false);
        }
    };

    // Ask AI Copilot
    const handleAskAI = (q?: string) => {
        const query = q || aiQuestion;
        if (!query.trim()) return;
        setAiThinking(true);
        setAiResponse(null);

        setTimeout(() => {
            const total = tasks.length;
            const completed = tasks.filter((t) => t.task_status === "completed").length;
            const inProg = tasks.filter((t) => t.task_status === "in_progress").length;
            const rework = tasks.filter((t) => t.task_status === "rework_needed").length;
            const highPri = tasks.filter((t) => t.priority.toLowerCase() === "high").length;

            let reply = "";
            const lower = query.toLowerCase();
            if (lower.includes("summary") || lower.includes("status") || lower.includes("progress")) {
                reply = `📊 **Project Health Summary for ${project.project_name} (${mode === "recurring" ? "Recurring" : "Normal"} Mode)**:\n\n` +
                    `- **Total Work Items**: ${total} active tickets.\n` +
                    `- **Done**: ${completed} tasks (${total > 0 ? Math.round((completed / total) * 100) : 0}% completion).\n` +
                    `- **Active In Execution**: ${inProg} in progress, ${rework} rework needed.\n` +
                    `- **High Priority Items**: ${highPri} tasks requiring close management.\n\n` +
                    `💡 *Recommendation*: Prioritize review on submitted tickets to maintain fast cycle times.`;
            } else {
                reply = `🤖 **Project Insights**:\n\n` +
                    `Scope covers ${total} tasks in **${project.project_name}**.\n` +
                    `• Active Team: ${Array.from(new Set(tasks.map((t) => t.assigned_to_name).filter(Boolean))).join(", ") || "None"}\n` +
                    `• Velocity: Healthy progress at ${total > 0 ? Math.round((completed / total) * 100) : 0}%.\n` +
                    `• Action: ${tasks.filter((t) => !t.assigned_to_name).length} unassigned tickets available for delegation.`;
            }

            setAiResponse(reply);
            setAiThinking(false);
        }, 550);
    };

    // Filtered tasks
    const taskGroupLabel = (task: JiraTask) => {
        if (groupBy === "status") return normalizeStatus(task.task_status).label;
        if (groupBy === "assignee") return task.assigned_to_name || "Unassigned";
        if (groupBy === "priority") return (task.priority || "No priority").replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase());
        return "";
    };

    const toggleTaskDateSort = (sortBy: "due" | "days") => {
        if (isAdminUser && adminSortBy !== sortBy) {
            setAdminSortBy(sortBy);
            setDueSortDirection("asc");
            return;
        }
        setDueSortDirection((direction) => direction === "asc" ? "desc" : "asc");
    };

    const currentReporterKey = myId
        ? `${isAdminUser ? "admin" : "tl"}_${myId}`
        : reporters.find((reporter) =>
            reporter.type === (isAdminUser ? "admin" : "tl")
            && reporter.name.trim().toLowerCase() === user?.name?.trim().toLowerCase()
        )?.key || null;
    const isMineReporterSelection = filterReporter === "mine" || (!!currentReporterKey && filterReporter === currentReporterKey);

    const filteredTasks = useMemo(() => {
        return tasks.filter((task) => {
            if (activeTab === "backlog" && (task.assigned_to != null || task.assigned_to_admin != null)) return false;
            if (filterStartDate && task.start_date !== filterStartDate) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const searchable = [task.task_name, task.task_details, task.task_id, task.sub_task_id,
                    task.project_name, task.assigned_to_name, task.assigned_by_name, task.priority,
                    normalizeStatus(task.task_status).label, task.due_date, task.due_time];
                if (!searchable.some((field) => field?.toLowerCase().includes(q))) return false;
            }
            if (filterAssignee) {
                if (filterAssignee === "unassigned") {
                    if (task.assigned_to_name) return false;
                } else if (task.assigned_to_name !== filterAssignee) {
                    return false;
                }
            }
            if (filterPriority && task.priority.toLowerCase() !== filterPriority.toLowerCase()) {
                return false;
            }
            if (filterStatus && task.task_status !== filterStatus) {
                return false;
            }
            if ((taskScope === "team" || isAdminUser) && filterReporter) {
                if (isMineReporterSelection) {
                    const isReportedByMe = !!currentReporterKey && task.reporter_key === currentReporterKey;
                    if (!isReportedByMe) return false;
                } else if (task.reporter_key !== filterReporter) {
                    return false;
                }
            }
            return true;
        }).sort((a, b) => {
            if (interTeamView && groupBy === "none") {
                const aNumber = Number(a.sub_task_id?.match(/^IT-(\d+)$/)?.[1] || 0);
                const bNumber = Number(b.sub_task_id?.match(/^IT-(\d+)$/)?.[1] || 0);
                if (aNumber && bNumber && aNumber !== bNumber) return aNumber - bNumber;
                const workflowCompare = (a.adops_flow_id || a.inter_team_task_id || a.task_id).localeCompare(b.adops_flow_id || b.inter_team_task_id || b.task_id);
                if (workflowCompare) return workflowCompare;
                return (a.inter_team_sequence || 0) - (b.inter_team_sequence || 0);
            }
            if ((activeTab === "review" || activeTab === "completed") && a.assignment_id && b.assignment_id && a.id !== b.id) {
                return a.id - b.id;
            }
            if (groupBy !== "none") {
                const groupCompare = taskGroupLabel(a).localeCompare(taskGroupLabel(b));
                if (groupCompare) return groupCompare;
            }
            if (isAdminUser && adminSortBy === "created") return b.id - a.id;
            if (!a.due_date && !b.due_date) return a.id - b.id;
            if (!a.due_date) return 1;
            if (!b.due_date) return -1;
            const sortByDays = isAdminUser && adminSortBy === "days";
            const dueA = dayjs(`${a.due_date} ${sortByDays ? "00:00:00" : a.due_time || "23:59:59"}`).valueOf();
            const dueB = dayjs(`${b.due_date} ${sortByDays ? "00:00:00" : b.due_time || "23:59:59"}`).valueOf();
            return (dueA - dueB) * (dueSortDirection === "asc" ? 1 : -1) || a.id - b.id;
        });
    }, [tasks, searchQuery, filterAssignee, filterReporter, filterPriority, filterStatus, filterStartDate, dueSortDirection, adminSortBy, groupBy, isAdminUser, activeTab, taskScope, myId, user?.name, currentReporterKey, isMineReporterSelection, interTeamView]);

    useEffect(() => {
        setSelectedTaskIds([]);
    }, [activeTab, taskScope, mode, project?.project_name]);

    const visibleDeletableTaskIds = useMemo(
        () => Array.from(new Set(filteredTasks.filter((task) => canDeleteTask(task)).map((task) => task.id))),
        [filteredTasks, myId, userRole, user?.role],
    );

    const selectedTaskIdSet = useMemo(() => new Set(selectedTaskIds), [selectedTaskIds]);

    const selectedTasks = useMemo(() => {
        const seen = new Set<number>();
        return filteredTasks.filter((task) => {
            if (!selectedTaskIdSet.has(task.id) || seen.has(task.id)) return false;
            seen.add(task.id);
            return true;
        });
    }, [filteredTasks, selectedTaskIdSet]);

    const canBulkDelete = selectedTasks.length > 0 && selectedTasks.every((task) => canDeleteTask(task));
    const allVisibleSelected = visibleDeletableTaskIds.length > 0 && visibleDeletableTaskIds.every((id) => selectedTaskIdSet.has(id));
    const someVisibleSelected = visibleDeletableTaskIds.some((id) => selectedTaskIdSet.has(id)) && !allVisibleSelected;

    const toggleTaskSelection = (taskId: number, checked: boolean) => {
        setSelectedTaskIds((current) =>
            checked ? (current.includes(taskId) ? current : [...current, taskId]) : current.filter((id) => id !== taskId),
        );
    };

    const toggleAllVisibleTasks = (checked: boolean) => {
        setSelectedTaskIds((current) => {
            const visibleIds = new Set(visibleDeletableTaskIds);
            const retained = current.filter((id) => !visibleIds.has(id));
            return checked ? [...retained, ...visibleDeletableTaskIds] : retained;
        });
    };

    const bulkDeleteTasks = () => {
        if (!canBulkDelete || selectedTasks.length === 0) return;
        const hasRecurring = selectedTasks.some((task) => !!task.recurring_source);
        Modal.confirm({
            title: `Delete ${selectedTasks.length} selected task${selectedTasks.length === 1 ? "" : "s"}?`,
            content: hasRecurring
                ? "Selected tasks (including any recurring schedules and all of their occurrences) will be permanently deleted, including task history."
                : "All selected tasks will be permanently deleted, including their task history.",
            okText: `Delete (${selectedTasks.length})`,
            okButtonProps: { danger: true },
            cancelText: "Cancel",
            onOk: async () => {
                setBulkDeleting(true);
                try {
                    const response = await fetch(`${BASE_URL}/api/tasks/bulk-delete/`, {
                        method: "POST",
                        headers: {
                            ...authHeaders(),
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({ task_ids: selectedTasks.map((task) => task.id) }),
                    });
                    if (!response.ok) {
                        const error = await response.json().catch(() => ({}));
                        message.error(error.detail || "Could not delete selected tasks.");
                        return;
                    }
                    const payload = await response.json().catch(() => ({}));
                    const deletedIds = new Set<number>(Array.isArray(payload.deleted_task_ids) ? payload.deleted_task_ids : selectedTasks.map((t) => t.id));
                    const deletedRecurringIds = new Set<number>(Array.isArray(payload.deleted_recurring_source_ids) ? payload.deleted_recurring_source_ids : []);
                    setTasks((current) => current.filter((item) =>
                        !deletedIds.has(item.id) && !(item.recurring_source && deletedRecurringIds.has(item.recurring_source)),
                    ));
                    setSelectedTaskIds([]);
                    message.success(`Deleted ${selectedTasks.length} task${selectedTasks.length === 1 ? "" : "s"}.`);
                } catch {
                    message.error("Could not delete selected tasks. Check your connection and try again.");
                } finally {
                    setBulkDeleting(false);
                }
            },
        });
    };

    const projectMembers = useMemo(() => {
        const set = new Set<string>();
        const isPersonalEmployeeWorkspace = isEmployeeUser && taskScope !== "team";
        tasks.forEach((t) => {
            if (t.assigned_to_name) set.add(t.assigned_to_name);
            else if (isPersonalEmployeeWorkspace && myId !== null && t.assigned_to === myId && user?.name) set.add(user.name);
        });
        if (!isPersonalEmployeeWorkspace) {
            (project.assignees || []).forEach((a) => set.add(a));
            employees.forEach((e) => set.add(e.name));
        }
        return Array.from(set);
    }, [tasks, project.assignees, employees, isEmployeeUser, taskScope, myId, user?.name]);

    const showReporterFilter = taskScope === "team" || isAdminUser;
    const reporterFilterLabel = showReporterFilter && filterReporter
        ? isMineReporterSelection
            ? `Reported by ${user?.name || "me"} (me)`
            : `Reported by ${reporters.find((reporter) => reporter.key === filterReporter)?.name || "selected reporter"}`
        : null;

    const summaryTasks = useMemo(() => {
        const isEmployee = userRole === "employee" || user?.role === "employee";
        // Employee personal workspaces need a client-side assignee filter.
        // Team and department workspaces are already scoped by the API (to
        // direct reports or to tasks created by this TL), so filtering those
        // again by the TL's own assignee ID would hide delegated work.
        if (isEmployee && taskScope === "mine") {
            return tasks.filter((task) => (myId ? task.assigned_to === myId : task.assigned_to_name === user?.name));
        }
        if (isEmployee) return tasks;
        return summaryAssignee === null
            ? tasks
            : tasks.filter((task) => task.assigned_to === summaryAssignee);
    }, [tasks, summaryAssignee, userRole, user?.role, user?.name, myId, taskScope]);

    const summaryStatusData = useMemo(() => {
        const groups = [
            { name: "Completed", color: "#16A34A", statuses: ["completed"] },
            { name: "In Progress", color: "#D1479B", statuses: ["in_progress", "rework_needed"] },
            { name: "Paused", color: "#d97706", statuses: ["paused"] },
            { name: "Submitted", color: "#F59E0B", statuses: ["submitted", "resubmitted"] },
            { name: "To Do", color: "#94A3B8", statuses: ["not_started", "on_hold"] },
        ];
        return groups.map((group) => ({
            name: group.name,
            value: summaryTasks.filter((task) => group.statuses.includes(task.task_status)).length,
            fill: group.color,
        }));
    }, [summaryTasks]);

    const summaryPriorityData = useMemo(() => {
        const priorities = [
            { name: "High", value: "high", color: "#f97316" },
            { name: "Medium", value: "medium", color: "#6366f1" },
            { name: "Low", value: "low", color: "#16a34a" },
        ];
        return priorities.map((priority) => ({
            name: priority.name,
            count: summaryTasks.filter((task) => task.priority.toLowerCase() === priority.value).length,
            fill: priority.color,
        }));
    }, [summaryTasks]);

    const summaryQualityData = useMemo(() => {
        const qualities = [
            { value: "excellent", name: "Excellent", color: "#16a34a" },
            { value: "good", name: "Good", color: "#0d9488" },
            { value: "satisfactory", name: "Satisfactory", color: "#2563eb" },
            { value: "below_expectations", name: "Below Expectations", color: "#d97706" },
            { value: "unsatisfactory", name: "Unsatisfactory", color: "#dc2626" },
        ];
        return qualities.map((quality) => ({
            name: quality.name,
            count: summaryTasks.filter((task) => task.quality_of_task === quality.value).length,
            fill: quality.color,
        }));
    }, [summaryTasks]);

    // Status menu
    const getStatusMenuItems = (task: JiraTask): MenuProps["items"] => [
        { key: "not_started", label: "To Do" },
        { key: "in_progress", label: "In Progress" },
        { key: "rework_needed", label: "Rework" },
        { key: "completed", label: "Done" },
    ].map((s) => ({
        key: s.key,
        label: (
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px" }}>
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: normalizeStatus(s.key).text }} />
                <span style={{ fontWeight: task.task_status === s.key ? 700 : 500 }}>{s.label}</span>
                {task.task_status === s.key && <CheckOutlined style={{ marginLeft: "auto", color: "#16a34a" }} />}
            </div>
        ),
        onClick: () => handleStatusChange(task, s.key),
    }));

    return (
        <div
            style={{
                background: "#ffffff",
                minHeight: "calc(100vh / var(--ui-scale) - 70px)",
                padding: "20px 32px 60px",
                maxWidth: 1600,
                margin: "0 auto",
                fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                color: "#172b4d",
            }}
        >
            {/* ── STYLING SPECIFICATIONS ── */}
            <style>{`
                .jira-tab-btn {
                    padding: 8px 14px;
                    font-size: 14px;
                    font-weight: 500;
                    color: #44546f;
                    background: transparent;
                    border: none;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    gap: 7px;
                    position: relative;
                    transition: color 0.15s ease;
                }
                .jira-tab-btn:hover { color: #D14E9A; }
                .jira-tab-btn.active { color: #D14E9A; font-weight: 600; }
                .jira-tab-btn.active::after {
                    content: '';
                    position: absolute;
                    bottom: -2px;
                    left: 0;
                    right: 0;
                    height: 2px;
                    background: #D14E9A;
                    border-radius: 2px 2px 0 0;
                }
                .jira-table-row {
                    transition: background 0.12s ease;
                    border-bottom: 1px solid #f1f5f9;
                }
                .jira-table-row:hover { background: #f8fafc; }
                .jira-table-cell {
                    padding: 7px 5px;
                    font-size: 13.5px;
                    vertical-align: middle;
                }
                .jira-work-clickable {
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    border-radius: 4px;
                    padding: 2px 4px;
                    transition: background 0.15s ease;
                }
                .jira-work-clickable:hover {
                    background: #e9f2ff;
                }
                .jira-assignee-cell {
                    position: relative;
                    cursor: pointer;
                    padding: 4px 6px;
                    border-radius: 6px;
                    border: 1px solid transparent;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    transition: all 0.15s ease;
                }
                .jira-assignee-cell:hover, .jira-assignee-cell.active {
                    background: #eff6ff;
                    border-color: #3b82f6;
                }
                .jira-dialog-section-header {
                    font-size: 13px;
                    font-weight: 700;
                    color: #475569;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    margin-bottom: 10px;
                    cursor: pointer;
                    user-select: none;
                }
                .jira-dialog-tab {
                    padding: 6px 12px;
                    font-size: 13px;
                    font-weight: 600;
                    color: #64748b;
                    border: none;
                    background: transparent;
                    cursor: pointer;
                    border-bottom: 2px solid transparent;
                }
                .jira-dialog-tab.active {
                    color: #D14E9A;
                    border-bottom: 2px solid #D14E9A;
                }
                .kanban-column {
                    background: #f4f5f7;
                    border-radius: 10px;
                    padding: 12px;
                    min-height: 520px;
                    display: flex;
                    flex-direction: column;
                }
                .kanban-card {
                    background: #ffffff;
                    border-radius: 8px;
                    padding: 12px;
                    margin-bottom: 10px;
                    box-shadow: 0 1px 3px rgba(9, 30, 66, 0.12);
                    border: 1px solid #dfe1e6;
                    cursor: pointer;
                    transition: box-shadow 0.15s ease, transform 0.15s ease;
                }
                .kanban-card:hover {
                    box-shadow: 0 4px 10px rgba(9, 30, 66, 0.2);
                    transform: translateY(-2px);
                }
                .trello-board-wrapper {
                    display: flex;
                    gap: 16px;
                    overflow-x: auto;
                    padding: 14px 4px 20px;
                    align-items: flex-start;
                    min-height: 540px;
                }
                .trello-column-card {
                    width: 285px;
                    min-width: 285px;
                    max-width: 285px;
                    background: #f1f2f4;
                    border-radius: 12px;
                    border: 1px solid #dfe1e6;
                    box-shadow: 0 1px 3px rgba(9, 30, 66, 0.12);
                    display: flex;
                    flex-direction: column;
                    max-height: calc(100vh / var(--ui-scale) - 250px);
                }
                .trello-card-item {
                    background: #ffffff;
                    border-radius: 8px;
                    border: 1px solid #dfe1e6;
                    box-shadow: 0 1px 2px rgba(9, 30, 66, 0.1);
                    flex-shrink: 0;
                    cursor: pointer;
                    overflow: hidden;
                    transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
                }
                .trello-card-item:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(9, 30, 66, 0.16);
                    border-color: #cbd5e1;
                }
                .trello-add-card-btn {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 7px 10px;
                    color: #44546f;
                    font-size: 13px;
                    font-weight: 600;
                    cursor: pointer;
                    border-radius: 8px;
                    margin: 6px 8px 8px;
                    transition: background 0.15s ease, color 0.15s ease;
                }
                .trello-add-card-btn:hover {
                    background: rgba(9, 30, 66, 0.08);
                    color: #172b4d;
                }
            `}</style>

            {/* ── BREADCRUMB & TOP ACTIONS ── */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#626f86" }}>
                    {onBack && (
                        <>
                            <Button
                                type="text"
                                size="small"
                                icon={<ArrowLeftOutlined />}
                                onClick={onBack}
                                style={{ color: "#44546f", fontWeight: 600, padding: "0 6px" }}
                            >
                                Back
                            </Button>
                            <span>/</span>
                        </>
                    )}
                    <span style={{ cursor: onBack ? "pointer" : "default" }} onClick={onBack}>
                        {userRole === "employee" ? "My Workspace" : "Spaces"}
                    </span>
                    {department.name ? (
                        <>
                            <span>&gt;</span>
                            <span style={{ cursor: onBack ? "pointer" : "default" }} onClick={onBack}>
                                {department.name}
                            </span>
                        </>
                    ) : null}
                    <span>&gt;</span>
                    <Tag color={interTeamView ? "purple" : mode === "recurring" ? "green" : "blue"} style={{ margin: 0, fontWeight: 600 }}>
                        {interTeamView ? "Inter-Team Workflow" : mode === "recurring" ? "Recurring Mode" : "Normal Mode"}
                    </Tag>
                    {project?.project_name ? (
                        <>
                            <span>&gt;</span>
                            <span style={{ color: "#172b4d", fontWeight: 600 }}>{project.project_name}</span>
                        </>
                    ) : null}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Tooltip title="Share Project">
                        <Button
                            type="text"
                            icon={<ShareAltOutlined style={{ fontSize: 15, color: "#44546f" }} />}
                            onClick={() => {
                                navigator.clipboard?.writeText(window.location.href);
                                message.success("Project link copied!");
                            }}
                        />
                    </Tooltip>
                </div>
            </div>

            {/* ── PROJECT TITLE BAR ── */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                <div
                    style={{
                        width: 34,
                        height: 34,
                        borderRadius: 8,
                        background: "#D14E9A",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#fff",
                        boxShadow: "0 2px 6px rgba(209, 78, 154, 0.35)",
                        fontSize: 18,
                    }}
                >
                    {mode === "recurring" ? "🔁" : "📒"}
                </div>

                <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: "#172b4d", letterSpacing: "-0.015em" }}>
                    {customTitle || (mode === "recurring" ? "Recurring Tasks" : (project.project_name || (department.name ? `${department.name} Tasks` : "Normal Tasks")))}
                </h1>

                {(userRole === "employee" || showTaskModeSwitcher) && (
                    <div role="group" aria-label="Task type" style={{ display: "inline-flex", marginLeft: 8, padding: 3, gap: 3, borderRadius: 8, background: "#f1f2f4" }}>
                        {(["normal", "recurring"] as const).map((taskMode) => (
                            <button
                                key={taskMode}
                                type="button"
                                aria-pressed={mode === taskMode}
                                onClick={() => {
                                    const nextTab = "summary";
                                    if (onTaskModeChange) {
                                        onTaskModeChange(taskMode);
                                    } else if (taskScope === "team") {
                                        navigate(`/employee/team_tasks?mode=${taskMode}&tab=${nextTab}`);
                                    } else {
                                        navigate(`/employee/${taskMode === "recurring" ? "recurring_tasks" : "normal_tasks"}?tab=${nextTab}`);
                                    }
                                }}
                                style={{
                                    border: 0,
                                    borderRadius: 6,
                                    padding: "6px 10px",
                                    cursor: "pointer",
                                    fontSize: 12,
                                    fontWeight: 600,
                                    color: mode === taskMode ? "#fff" : "#44546f",
                                    background: mode === taskMode ? "#D14E9A" : "transparent",
                                }}
                            >
                                {taskMode === "normal" ? "Normal Tasks" : "Recurring Tasks"}
                            </button>
                        ))}
                        <button
                            type="button"
                            aria-pressed={interTeamView}
                            onClick={() => {
                                if (onTaskModeChange) {
                                    onTaskModeChange("interteam");
                                } else {
                                    navigate(taskScope === "team"
                                        ? "/employee/team_tasks?mode=interteam&tab=summary"
                                        : "/employee/interteam_tasks?tab=summary");
                                }
                            }}
                            style={{ border: 0, borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: interTeamView ? "#fff" : "#44546f", background: interTeamView ? "#D14E9A" : "transparent", whiteSpace: "nowrap" }}
                        >
                            Inter-Team Tasks
                        </button>
                    </div>
                )}

                <Tooltip title={`${projectMembers.length} ${isEmployeeUser && taskScope !== "team" ? "Task Assignees" : "Project Contributors"}`}>
                    <button
                        style={{
                            background: "#f1f2f4",
                            border: "none",
                            borderRadius: 6,
                            padding: "4px 8px",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: 13,
                            color: "#44546f",
                            cursor: "pointer",
                            fontWeight: 600,
                        }}
                        onClick={() => message.info(`${isEmployeeUser && taskScope !== "team" ? "Task assignees" : "Team members"}: ${projectMembers.join(", ") || "None"}`)}
                    >
                        👥 <span style={{ fontSize: 12 }}>{projectMembers.length}</span>
                    </button>
                </Tooltip>

                <Button type="text" icon={<MoreOutlined style={{ fontSize: 16, color: "#44546f" }} />} />
            </div>

            {/* ── TABS ── */}
            {interTeamView && <div style={{ marginBottom: 16, padding: "14px 16px", border: "1px solid #c7d2fe", borderRadius: 10, background: "#f5f3ff", color: "#4338ca" }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Sequential inter-team workflow</div>
                <div style={{ fontSize: 13, color: "#5b5b83" }}>Each series is assigned in order. Submitting one series activates the next; after the final submission, the creator can review each series. Rework returns that series to its assignee.</div>
            </div>}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    borderBottom: "1px solid #dfe1e6",
                    marginBottom: 16,
                    gap: 4,
                    overflowX: "auto",
                }}
            >
                {isDepartmentRequestView ? (
                    <button
                        className={`jira-tab-btn ${activeTab === "list" ? "active" : ""}`}
                        onClick={() => setActiveTab("list")}
                    >
                        <TableOutlined style={{ fontSize: 14 }} /> List
                    </button>
                ) : <>
                <button
                    className={`jira-tab-btn ${activeTab === "summary" ? "active" : ""}`}
                    onClick={() => setActiveTab("summary")}
                >
                    <GlobalOutlined style={{ fontSize: 14 }} /> Summary
                </button>
                <button
                    className={`jira-tab-btn ${activeTab === "backlog" ? "active" : ""}`}
                    onClick={() => setActiveTab("backlog")}
                >
                    <ProfileOutlined style={{ fontSize: 14 }} /> Backlog
                </button>
                <button
                    className={`jira-tab-btn ${activeTab === "board" ? "active" : ""}`}
                    onClick={() => setActiveTab("board")}
                >
                    <AppstoreOutlined style={{ fontSize: 14 }} /> Board
                </button>
                <button
                    className={`jira-tab-btn ${activeTab === "calendar" ? "active" : ""}`}
                    onClick={() => setActiveTab("calendar")}
                >
                    <CalendarOutlined style={{ fontSize: 14 }} /> Calendar
                </button>
                <button
                    className={`jira-tab-btn ${activeTab === "list" ? "active" : ""}`}
                    onClick={() => setActiveTab("list")}
                >
                    <TableOutlined style={{ fontSize: 14 }} /> List
                </button>
                {taskScope === "department_mine" && <>
                    <button
                        className={`jira-tab-btn ${activeTab === "approved_requests" ? "active" : ""}`}
                        onClick={() => setActiveTab("approved_requests")}
                    >
                        <CheckCircleFilled style={{ fontSize: 14 }} /> Approved
                    </button>
                    <button
                        className={`jira-tab-btn ${activeTab === "rejected_requests" ? "active" : ""}`}
                        onClick={() => setActiveTab("rejected_requests")}
                    >
                        <CloseOutlined style={{ fontSize: 14 }} /> Rejected
                    </button>
                </>}
                {isEmployeeUser && (taskScope === "mine" || taskScope === "team") && (
                    <button
                        className={`jira-tab-btn ${activeTab === "external" ? "active" : ""}`}
                        onClick={() => setActiveTab("external")}
                    >
                        <ExportOutlined style={{ fontSize: 14 }} /> External Task
                    </button>
                )}
                {isAdminUser || taskScope === "team" || taskScope === "department_mine" ? (
                    <button
                        className={`jira-tab-btn ${activeTab === "review" ? "active" : ""}`}
                        onClick={() => setActiveTab("review")}
                    >
                        <FileTextOutlined style={{ fontSize: 14 }} /> Review
                    </button>
                ) : (
                    <button
                        className={`jira-tab-btn ${activeTab === "submitted" ? "active" : ""}`}
                        onClick={() => setActiveTab("submitted")}
                    >
                        <FileTextOutlined style={{ fontSize: 14 }} /> Submitted
                    </button>
                )}
                <button
                    className={`jira-tab-btn ${activeTab === "completed" ? "active" : ""}`}
                    onClick={() => setActiveTab("completed")}
                >
                    <CheckCircleFilled style={{ fontSize: 14 }} /> Completed
                </button>
                {mode === "recurring" && !isDepartmentRequestView && (
                    <button
                        className={`jira-tab-btn ${activeTab === "schedule" ? "active" : ""}`}
                        onClick={() => setActiveTab("schedule")}
                    >
                        <CalendarOutlined style={{ fontSize: 14 }} /> Schedule
                    </button>
                )}
                {mode !== "recurring" && (
                    <button
                        className={`jira-tab-btn ${activeTab === "trello" ? "active" : ""}`}
                        onClick={() => setActiveTab("trello")}
                    >
                        <LayoutOutlined style={{ fontSize: 14 }} /> Trello
                    </button>
                )}
                </>}
            </div>

            {/* ── TOOLBAR ── */}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                    marginBottom: 16,
                }}
            >
                {isEmployeeUser && attendanceStatusLoaded && !attendanceAllowsWork && (
                    <div
                        role="status"
                        style={{
                            flex: "1 0 100%",
                            padding: "10px 13px",
                            border: "1px solid #f5d58a",
                            borderRadius: 8,
                            background: "#fffbeb",
                            color: "#8a5a00",
                            fontSize: 13,
                            fontWeight: 600,
                        }}
                    >
                        Check in before creating tasks or starting task work.
                    </div>
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <Input
                        prefix={<SearchOutlined style={{ color: "#8590a2" }} />}
                        placeholder="Search task, ID, assignee, reporter..."
                        aria-label="Search tasks by name, ID, details, assignee, reporter, priority, status, or deadline"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        allowClear
                        style={{ width: 290, borderRadius: 20, height: 34, fontSize: 13 }}
                    />

                    {/* Assignee chips are useful for admin and TL team views; personal task views are already scoped. */}
                    {(isAdminUser || taskScope === "team" || taskScope === "department_mine") && <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        {projectMembers.map((member) => {
                            const colors = getAvatarColor(member);
                            const initials = getInitials(member);
                            const isSelected = filterAssignee === member;
                            return (
                                <Tooltip key={member} title={member}>
                                    <div
                                        onClick={() => setFilterAssignee(isSelected ? null : member)}
                                        style={{
                                            width: 28,
                                            height: 28,
                                            borderRadius: "50%",
                                            background: colors.bg,
                                            color: colors.text,
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            fontSize: 11,
                                            fontWeight: 700,
                                            cursor: "pointer",
                                            outline: isSelected ? "2.5px solid #0c66e4" : "none",
                                            outlineOffset: 1,
                                        }}
                                    >
                                        {initials}
                                    </div>
                                </Tooltip>
                            );
                        })}
                        {filterAssignee && (
                            <Button
                                type="text"
                                size="small"
                                icon={<CloseOutlined style={{ fontSize: 10 }} />}
                                onClick={() => setFilterAssignee(null)}
                            />
                        )}
                    </div>}

                    {/* Filter Button */}
                    <Dropdown
                        trigger={["click"]}
                        dropdownRender={() => (
                            <div
                                style={{
                                    background: "#fff",
                                    padding: "14px 16px",
                                    borderRadius: 10,
                                    boxShadow: "0 8px 24px rgba(9, 30, 66, 0.18)",
                                    width: 260,
                                    border: "1px solid #dfe1e6",
                                }}
                            >
                                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Filter Tasks</div>
                                {showReporterFilter && (
                                    <div style={{ marginBottom: 12 }}>
                                        <div style={{ fontSize: 11, fontWeight: 600, color: "#626f86", marginBottom: 4 }}>
                                            REPORTER
                                        </div>
                                        <Select
                                            size="small"
                                            style={{ width: "100%" }}
                                            value={isMineReporterSelection ? "mine" : filterReporter || undefined}
                                            placeholder="All reporters"
                                            allowClear
                                            onChange={(value) => setFilterReporter(value || null)}
                                            options={[
                                                { value: "mine", label: `Reported by me (${isAdminUser ? "Admin" : "TL"})` },
                                                ...reporters.filter((reporter) => reporter.key !== currentReporterKey).map((reporter) => ({
                                                    value: reporter.key,
                                                    label: reporterOptionLabel(reporter),
                                                })),
                                            ]}
                                        />
                                    </div>
                                )}
                                <div style={{ marginBottom: 12 }}>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#626f86", marginBottom: 4 }}>
                                        PRIORITY
                                    </div>
                                    <Select
                                        size="small"
                                        style={{ width: "100%" }}
                                        placeholder="All Priorities"
                                        value={filterPriority}
                                        allowClear
                                        onChange={(val) => setFilterPriority(val)}
                                        options={[
                                            { value: "high", label: "High" },
                                            { value: "medium", label: "Medium" },
                                            { value: "low", label: "Low" },
                                        ]}
                                    />
                                </div>
                                <div style={{ marginBottom: 14 }}>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#626f86", marginBottom: 4 }}>
                                        STATUS
                                    </div>
                                    <Select
                                        size="small"
                                        style={{ width: "100%" }}
                                        placeholder="All Statuses"
                                        value={filterStatus}
                                        allowClear
                                        onChange={(val) => setFilterStatus(val)}
                                        options={[
                                            { value: "not_started", label: "To Do" },
                                            { value: "in_progress", label: "In Progress" },
                                            { value: "paused", label: "Paused" },
                                            { value: "rework_needed", label: "Rework" },
                                            { value: "completed", label: "Done" },
                                        ]}
                                    />
                                </div>
                                <Button
                                    size="small"
                                    type="link"
                                    onClick={() => {
                                        setFilterPriority(null);
                                        setFilterStatus(null);
                                        setFilterAssignee(null);
                                        setFilterReporter(null);
                                        setFilterStartDate(null);
                                    }}
                                >
                                    Reset filters
                                </Button>
                            </div>
                        )}
                    >
                        <button
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "6px 12px",
                                borderRadius: 6,
                                background: filterPriority || filterStatus || filterStartDate || (showReporterFilter && filterReporter) ? "#e0f2fe" : "#ffffff",
                                border: `1px solid ${filterPriority || filterStatus || filterStartDate || (showReporterFilter && filterReporter) ? "#0284c7" : "#dfe1e6"}`,
                                color: filterPriority || filterStatus || filterStartDate || (showReporterFilter && filterReporter) ? "#0284c7" : "#44546f",
                                fontSize: 13,
                                fontWeight: 500,
                                cursor: "pointer",
                            }}
                        >
                            <FilterOutlined style={{ fontSize: 12 }} /> {reporterFilterLabel || "Filter"}
                        </button>
                    </Dropdown>

                    {/* Group Button */}
                    <Dropdown
                        menu={{
                            items: [
                                { key: "none", label: "None", onClick: () => setGroupBy("none") },
                                { key: "status", label: "Group by Status", onClick: () => setGroupBy("status") },
                                { key: "assignee", label: "Group by Assignee", onClick: () => setGroupBy("assignee") },
                                { key: "priority", label: "Group by Priority", onClick: () => setGroupBy("priority") },
                            ],
                        }}
                    >
                        <button
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "6px 12px",
                                borderRadius: 6,
                                background: groupBy !== "none" ? "#f5f3ff" : "#ffffff",
                                border: `1px solid ${groupBy !== "none" ? "#7c3aed" : "#dfe1e6"}`,
                                color: groupBy !== "none" ? "#7c3aed" : "#44546f",
                                fontSize: 13,
                                fontWeight: 500,
                                cursor: "pointer",
                            }}
                        >
                            <BarsOutlined style={{ fontSize: 12 }} /> Group{groupBy !== "none" ? `: ${groupBy}` : ""}
                        </button>
                    </Dropdown>
                    <DatePicker
                        value={filterStartDate ? dayjs(filterStartDate) : null}
                        onChange={(date) => setFilterStartDate(date ? date.format("YYYY-MM-DD") : null)}
                        allowClear
                        format="DD-MM-YYYY"
                        placeholder="Start date"
                        style={{ width: 220, height: 34, borderRadius: 6, marginLeft: 4 }}
                    />
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {selectedTasks.length > 0 && (
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "#fff1f2", border: "1px solid #fecdd3", borderRadius: 6, padding: "2px 8px" }}>
                            <span style={{ fontSize: 12.5, fontWeight: 600, color: "#9f1239" }}>
                                {selectedTasks.length} selected
                            </span>
                            <Tooltip title={canBulkDelete ? "Delete all selected tasks" : "You can only delete tasks you created. Uncheck tasks created by others."}>
                                <span>
                                    <Button
                                        danger
                                        type="primary"
                                        size="small"
                                        icon={<DeleteOutlined />}
                                        disabled={!canBulkDelete}
                                        loading={bulkDeleting}
                                        onClick={bulkDeleteTasks}
                                        style={{ borderRadius: 5, fontWeight: 600 }}
                                    >
                                        Delete ({selectedTasks.length})
                                    </Button>
                                </span>
                            </Tooltip>
                            <Button
                                type="text"
                                size="small"
                                onClick={() => setSelectedTaskIds([])}
                                style={{ color: "#64748b", fontSize: 12 }}
                            >
                                Clear
                            </Button>
                        </div>
                    )}
                    {activeTab === "list" && (interTeamView || !isDepartmentRequestView) && !(userRole === "employee" && interTeamView && !isTeamLead) && (
                    <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        disabled={!canCreateOrWork}
                        title={!canCreateOrWork ? "Check in before creating a task" : undefined}
                        onClick={openCreateTaskModal}
                        style={{
                            background: "#D14E9A",
                            borderColor: "#D14E9A",
                            borderRadius: 6,
                            fontWeight: 600,
                            height: 34,
                        }}
                    >
                        Create Task
                    </Button>
                    )}
                    <Tooltip title="Refresh Tasks">
                        <Button
                            icon={<ReloadOutlined style={{ color: "#44546f" }} />}
                            onClick={() => fetchTasks()}
                            loading={loading}
                            style={{ borderRadius: 6, height: 34 }}
                        />
                    </Tooltip>
                </div>
            </div>

            {/* ── TAB CONTENT ── */}
            {loading && !hasLoadedTasks.current ? (
                <div style={{ display: "flex", justifyContent: "center", padding: "80px 0" }}>
                    <Spin size="large" tip="Loading project workspace..." />
                </div>
            ) : activeTab === "list" || activeTab === "approved_requests" || activeTab === "rejected_requests" || activeTab === "external" || activeTab === "backlog" || activeTab === "submitted" || activeTab === "review" || activeTab === "completed" ? (
                /* ══════════════════════════════════════════════════════════════════
                   1. JIRA LIST TABLE WITH ALL COLUMNS & TIMER CONTROLS
                   ══════════════════════════════════════════════════════════════════ */
                <div
                    style={{
                        border: "1px solid #dfe1e6",
                        borderRadius: 8,
                        background: "#ffffff",
                        overflowX: "auto",
                        boxShadow: "0 1px 3px rgba(9, 30, 66, 0.08)",
                    }}
                    className="jira-task-table-scroll"
                >
                    <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                        <thead>
                            <tr
                                style={{
                                    background: "#f7f8f9",
                                    borderBottom: "1px solid #dfe1e6",
                                    color: "#626f86",
                                    fontSize: 12,
                                    fontWeight: 700,
                                }}
                            >
                                <th style={{ padding: "7px 8px", width: 36, textAlign: "center" }}>
                                    <Checkbox
                                        aria-label="Select all visible tasks"
                                        checked={allVisibleSelected}
                                        indeterminate={someVisibleSelected}
                                        disabled={visibleDeletableTaskIds.length === 0}
                                        onChange={(e) => toggleAllVisibleTasks(e.target.checked)}
                                    />
                                </th>
                                <th style={{ padding: "7px 4px", width: 70 }}>Task ID</th>
                                <th style={{ padding: "7px 4px", width: 65, whiteSpace: "nowrap" }}>Sub Task<br />ID</th>
                                <th style={{ padding: "7px 4px", width: 250, minWidth: 250, maxWidth: 250 }}>
                                    Task
                                </th>
                                <th style={{ padding: "7px 4px", width: 92 }}>Assignee</th>
                                <th style={{ padding: "7px 4px", width: 70 }}>Status</th>
                                <th style={{ padding: "7px 4px", width: 76 }}>Priority</th>
                                <th style={{ padding: "7px 4px", width: 92, minWidth: 92 }}>Reporter</th>
                                {activeTab !== "completed" && <th style={{ padding: "7px 4px", width: 62, minWidth: 62 }}>Created By</th>}
                                <th style={{ padding: "7px 4px", width: 122, minWidth: 122 }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                        <span>Due Date &amp; Deadline</span>
                                        <button
                                            type="button"
                                            onClick={() => toggleTaskDateSort("due")}
                                            aria-label={`Sort due dates ${dueSortDirection === "asc" ? "descending" : "ascending"}`}
                                            title={`Currently ${dueSortDirection === "asc" ? "ascending" : "descending"}; click to reverse`}
                                            style={{ border: 0, padding: 0, background: "transparent", color: "#44546f", cursor: "pointer", fontSize: 13, fontWeight: 700 }}
                                        >
                                            {dueSortDirection === "asc" ? "↑↓" : "↓↑"}
                                        </button>
                                    </div>
                                </th>
                                <th style={{ padding: "7px 3px", width: 66, minWidth: 66 }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                                        <span>Days To Go</span>
                                        <button
                                            type="button"
                                            onClick={() => toggleTaskDateSort("days")}
                                            aria-label={`Sort days to go ${dueSortDirection === "asc" ? "descending" : "ascending"}`}
                                            title="Sort by days remaining"
                                            style={{ border: 0, padding: 0, background: "transparent", color: "#44546f", cursor: "pointer", fontSize: 13, fontWeight: 700 }}
                                        >
                                            {dueSortDirection === "asc" ? "↑↓" : "↓↑"}
                                        </button>
                                    </div>
                                </th>
                                <th style={{ padding: "7px 4px", width: 60 }}>Allotted Time</th>
                                <th style={{ padding: "7px 4px", width: 58 }}>Time Taken</th>
                                {activeTab === "review" && <>
                                    <th style={{ padding: "7px 4px", width: 88, minWidth: 88 }}>Submitted On</th>
                                    <th style={{ padding: "7px 4px", width: 72, minWidth: 72 }}>Task Sheet Link</th>
                                    <th style={{ padding: "7px 4px", width: 88, minWidth: 88 }}>Employee Remarks</th>
                                    <th style={{ padding: "7px 4px", width: 72, minWidth: 72 }}>Submitted Proofs</th>
                                </>}
                                {activeTab === "submitted" && <>
                                    <th style={{ padding: "7px 4px", width: 88, minWidth: 88 }}>Submitted On</th>
                                    <th style={{ padding: "7px 4px", width: 72, minWidth: 72 }}>Task Sheet Link</th>
                                    <th style={{ padding: "7px 4px", width: 68, minWidth: 68 }}>Attachments</th>
                                    <th style={{ padding: "7px 4px", width: 88, minWidth: 88 }}>Employee Remarks</th>
                                </>}
                                {activeTab === "completed" && <>
                                    <th style={{ padding: "7px 4px", width: 68, minWidth: 68 }}>Quality</th>
                                    <th style={{ padding: "7px 4px", width: 58 }}>Rating</th>
                                    <th style={{ padding: "7px 4px", width: 68, minWidth: 68 }}>Task Sheet Link</th>
                                    <th style={{ padding: "7px 4px", width: 66, minWidth: 66 }}>Attachments</th>
                                    <th style={{ padding: "7px 4px", width: 86, minWidth: 86 }}>Employee Remarks</th>
                                    <th style={{ padding: "7px 4px", width: 86, minWidth: 86 }}>Admin Remarks</th>
                                    <th style={{ padding: "7px 4px", width: 68 }}>Rework Count</th>
                                    <th style={{ padding: "7px 4px", width: 78, minWidth: 78 }}>Approved By</th>
                                    <th style={{ padding: "7px 4px", width: 62, minWidth: 62 }}>Created By</th>
                                    <th style={{ padding: "7px 4px", width: 88, minWidth: 88 }}>{mode === "recurring" ? "Finished On" : "Completed On"}</th>
                                </>}
                                {mode === "recurring" && <th style={{ padding: "7px 5px", width: 76 }}>History</th>}
                                <th style={{ padding: "7px 5px", width: isDepartmentRequestView ? 130 : 100 }}>{isDepartmentRequestView ? "Request Decision" : "Timer Actions"}</th>
                                <th style={{ width: 32, padding: "7px 4px", textAlign: "center" }}>
                                    <SettingOutlined style={{ color: "#8590a2" }} />
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredTasks.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={15 + (activeTab === "review" || activeTab === "submitted" ? 4 : activeTab === "completed" ? 9 : 0) + (mode === "recurring" ? 1 : 0)}
                                        style={{
                                            textAlign: "center",
                                            padding: "48px 20px",
                                            color: "#8590a2",
                                            fontSize: 14,
                                        }}
                                    >
                                        {activeTab === "external" ? "No approved external tasks to show." : activeTab === "approved_requests" ? "No approved department requests to show." : activeTab === "rejected_requests" ? "No rejected department requests to show." : activeTab === "backlog" ? "No unassigned tasks in the backlog." : activeTab === "submitted" ? "No submitted tasks to show." : <>No tasks found. Click <b>+ Create</b> below to quickly add one!</>}
                                    </td>
                                </tr>
                            ) : (
                                filteredTasks.map((task, taskIndex) => {
                                    const assigneeColors = getAvatarColor(task.assigned_to_name || "");
                                    const reporterColors = getAvatarColor(task.assigned_by_name || "");
                                    const submissionAttachments = (task.attachments || []).filter((attachment) => !attachment.is_creation_attachment);
                                    const statusMeta = normalizeStatus(task.task_status);
                                    const isAssigneeMenuOpen = activeAssigneeTaskId === task.id;
                                    const groupLabel = taskGroupLabel(task);
                                    const previousGroupLabel = taskIndex > 0 ? taskGroupLabel(filteredTasks[taskIndex - 1]) : null;
                                    const showGroupHeader = groupBy !== "none" && groupLabel !== previousGroupLabel
                                        && !(task.assignment_id && taskIndex > 0 && filteredTasks[taskIndex - 1].id === task.id);
                                    const groupCount = showGroupHeader ? filteredTasks.filter((item) => taskGroupLabel(item) === groupLabel).length : 0;
                                    const groupTitle = groupBy === "status" ? "Status" : groupBy === "assignee" ? "Assignee" : "Priority";
                                    const mergeAssignmentCells = (activeTab === "review" || activeTab === "completed") && Boolean(task.assignment_id);
                                    const firstAssignmentRow = !mergeAssignmentCells || taskIndex === 0 || filteredTasks[taskIndex - 1].id !== task.id;
                                    const assignmentRowSpan = mergeAssignmentCells && firstAssignmentRow
                                        ? Math.max(1, (() => {
                                            const nextDifferentTask = filteredTasks.slice(taskIndex).findIndex((item) => item.id !== task.id || !item.assignment_id);
                                            return nextDifferentTask === -1 ? filteredTasks.length - taskIndex : nextDifferentTask;
                                        })())
                                        : 1;
                                    const mergeInterTeamTaskId = interTeamView && groupBy === "none" && Boolean(task.inter_team_task_id);
                                    const firstInterTeamTaskIdRow = !mergeInterTeamTaskId || taskIndex === 0
                                        || filteredTasks[taskIndex - 1].inter_team_task_id !== task.inter_team_task_id;
                                    const interTeamTaskIdRowSpan = mergeInterTeamTaskId && firstInterTeamTaskIdRow
                                        ? filteredTasks.slice(taskIndex).findIndex((item) => item.inter_team_task_id !== task.inter_team_task_id) === -1
                                            ? filteredTasks.length - taskIndex
                                            : filteredTasks.slice(taskIndex).findIndex((item) => item.inter_team_task_id !== task.inter_team_task_id)
                                        : 1;
                                    const showTaskIdCell = mergeInterTeamTaskId ? firstInterTeamTaskIdRow : firstAssignmentRow;
                                    const taskIdCellRowSpan = mergeInterTeamTaskId ? interTeamTaskIdRowSpan : assignmentRowSpan;

                                    return (
                                        <Fragment key={task.assignment_id ? `assignment-${task.assignment_id}` : `task-${task.id}`}>
                                        {showGroupHeader && <tr>
                                            <td colSpan={15 + (activeTab === "review" || activeTab === "submitted" ? 4 : activeTab === "completed" ? 9 : 0) + (mode === "recurring" ? 1 : 0)} style={{ padding: "8px 14px", background: "#f7f8f9", color: "#44546f", fontSize: 12, fontWeight: 700, borderTop: "1px solid #dfe1e6" }}>
                                                {groupTitle}: {groupLabel} <span style={{ marginLeft: 6, color: "#8590a2", fontWeight: 500 }}>({groupCount})</span>
                                            </td>
                                        </tr>}
                                        <tr className="jira-table-row">
                                            {/* CHECKBOX COLUMN */}
                                            {(!mergeAssignmentCells || firstAssignmentRow) && (
                                                <td
                                                    rowSpan={mergeAssignmentCells ? assignmentRowSpan : 1}
                                                    className="jira-table-cell"
                                                    style={{ textAlign: "center", width: 36, verticalAlign: "middle" }}
                                                >
                                                    <Checkbox
                                                        aria-label={`Select task ${task.task_id}`}
                                                        checked={selectedTaskIdSet.has(task.id)}
                                                        disabled={!canDeleteTask(task)}
                                                        title={canDeleteTask(task) ? "Select task for deletion" : "Only the task creator can delete this task"}
                                                        onChange={(e) => toggleTaskSelection(task.id, e.target.checked)}
                                                    />
                                                </td>
                                            )}
                                            {/* TASK ID COLUMN */}
                                            {showTaskIdCell && <td rowSpan={taskIdCellRowSpan} className="jira-table-cell" style={{ whiteSpace: "nowrap", verticalAlign: "middle" }}>
                                                <span
                                                    style={{
                                                        fontSize: 12,
                                                        fontWeight: 700,
                                                        color: "#626f86",
                                                        background: "#f1f2f4",
                                                        padding: "3px 8px",
                                                        borderRadius: 4,
                                                        cursor: "pointer",
                                                        display: "inline-block",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                    onClick={() => openTaskDetailModal(task)}
                                                    title="Click to view details"
                                                >
                                                    <div>{task.inter_team_task_id || task.task_id || "—"}</div>
                                                    {task.adops_flow_id && task.inter_team_task_id && (
                                                        <div style={{ color: "#b42318", fontSize: 9, lineHeight: "12px", fontWeight: 800, marginTop: 2 }}>{task.adops_flow_id}</div>
                                                    )}
                                                </span>
                                            </td>}

                                            {/* SUB TASK ID COLUMN */}
                                            {firstAssignmentRow && <td rowSpan={assignmentRowSpan} className="jira-table-cell" style={{ verticalAlign: "middle" }}>
                                                <span
                                                    style={{
                                                        color: "#0c66e4",
                                                        fontWeight: 600,
                                                        textDecoration: "underline",
                                                        textUnderlineOffset: 2,
                                                        fontSize: 13,
                                                        cursor: "pointer",
                                                    }}
                                                    onClick={() => openTaskDetailModal(task)}
                                                    title="Click to view details"
                                                >
                                                    {task.sub_task_id || "—"}
                                                </span>
                                            </td>}

                                            {/* TASK COLUMN (Task Name only) */}
                                            {firstAssignmentRow && <td rowSpan={assignmentRowSpan} className="jira-table-cell" style={{ width: 250, minWidth: 250, maxWidth: 250, overflow: "hidden", verticalAlign: "middle" }}>
                                                <div
                                                    className="jira-work-clickable"
                                                    onClick={isDepartmentRequestView ? undefined : () => openTaskDetailModal(task)}
                                                    title={isDepartmentRequestView ? "Use the request actions to approve, reject, or reassign this task" : "Click to view and edit task in Jira dialog"}
                                                    style={{ display: "flex", alignItems: "center", gap: 7, cursor: isDepartmentRequestView ? "default" : "pointer" }}
                                                >
                                                    <span style={{ color: "#7c3aed", fontSize: 14, lineHeight: 1 }}>
                                                        ⚡
                                                    </span>
                                                    <span
                                                        style={{
                                                            color: "#172b4d",
                                                            fontWeight: 500,
                                                            overflow: "hidden",
                                                            textOverflow: "ellipsis",
                                                            whiteSpace: "nowrap",
                                                            maxWidth: 190,
                                                        }}
                                                        title={task.task_name || ""}
                                                    >
                                                        {task.task_name}
                                                    </span>
                                                    {task.is_recurring && (
                                                        <Tag color="green" style={{ fontSize: 10, padding: "0 5px", margin: 0 }}>
                                                            🔁 Recurring
                                                        </Tag>
                                                    )}
                                                </div>
                                            </td>}

                                            {/* ASSIGNEE COLUMN (Screenshot 1 clone: Interactive inline dropdown) */}
                                            <td className="jira-table-cell">
                                                <Dropdown
                                                    disabled={!canReassignTask(task)}
                                                    open={isAssigneeMenuOpen}
                                                    onOpenChange={(open) => setActiveAssigneeTaskId(open ? task.id : null)}
                                                    trigger={["click"]}
                                                    dropdownRender={() => (
                                                        <div
                                                            style={{
                                                                background: "#ffffff",
                                                                borderRadius: 8,
                                                                boxShadow: "0 8px 24px rgba(9, 30, 66, 0.2)",
                                                                border: "1px solid #dfe1e6",
                                                                width: 240,
                                                                padding: "6px 0",
                                                                maxHeight: 280,
                                                                overflowY: "auto",
                                                            }}
                                                        >
                                                            {!isDepartmentRequestView && <>
                                                            {/* Unassigned Option */}
                                                            <div
                                                                onClick={() => handleReassign(task, null)}
                                                                style={{
                                                                    display: "flex",
                                                                    alignItems: "center",
                                                                    gap: 10,
                                                                    padding: "8px 14px",
                                                                    cursor: "pointer",
                                                                    fontSize: 13,
                                                                    color: "#172b4d",
                                                                }}
                                                            >
                                                                <span style={{ fontSize: 14 }}>👤</span>
                                                                <span>Unassigned</span>
                                                                {!task.assigned_to_name && (
                                                                    <CheckOutlined style={{ marginLeft: "auto", color: "#16a34a" }} />
                                                                )}
                                                            </div>

                                                            {/* Automatic Option */}
                                                            <div
                                                                onClick={() => {
                                                                    if (employees.length > 0) handleReassign(task, employees[0].id);
                                                                }}
                                                                style={{
                                                                    display: "flex",
                                                                    alignItems: "center",
                                                                    gap: 10,
                                                                    padding: "8px 14px",
                                                                    cursor: "pointer",
                                                                    fontSize: 13,
                                                                    color: "#172b4d",
                                                                    borderBottom: "1px solid #f1f5f9",
                                                                }}
                                                            >
                                                                <span style={{ fontSize: 14 }}>👤</span>
                                                                <span>Automatic</span>
                                                            </div>
                                                            </>}

                                                            {/* Team Members List with colored circle avatars */}
                                                            {(isAdminUser && isDepartmentRequestView
                                                                ? employees.filter((emp) => emp.department?.trim().toLowerCase() === task.department?.trim().toLowerCase())
                                                                : employees
                                                            ).map((emp) => {
                                                                const colors = getAvatarColor(emp.name);
                                                                const isCurr = task.assigned_to === emp.id;
                                                                return (
                                                                    <div
                                                                        key={emp.id}
                                                                        onClick={() => handleReassign(task, emp.id)}
                                                                        style={{
                                                                            display: "flex",
                                                                            alignItems: "center",
                                                                            gap: 10,
                                                                            padding: "8px 14px",
                                                                            cursor: "pointer",
                                                                            fontSize: 13,
                                                                            color: "#172b4d",
                                                                            background: isCurr ? "#f0f7ff" : "transparent",
                                                                        }}
                                                                    >
                                                                        <div
                                                                            style={{
                                                                                width: 22,
                                                                                height: 22,
                                                                                borderRadius: "50%",
                                                                                background: colors.bg,
                                                                                color: colors.text,
                                                                                display: "flex",
                                                                                alignItems: "center",
                                                                                justifyContent: "center",
                                                                                fontSize: 10,
                                                                                fontWeight: 700,
                                                                            }}
                                                                        >
                                                                            {getInitials(emp.name)}
                                                                        </div>
                                                                        <span>{employeeOptionLabel(emp)}</span>
                                                                        {isCurr && (
                                                                            <CheckOutlined style={{ marginLeft: "auto", color: "#16a34a" }} />
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                >
                                                    <div className={`jira-assignee-cell ${isAssigneeMenuOpen ? "active" : ""}`}>
                                                        {task.assigned_to_name ? (
                                                            <>
                                                                <div
                                                                    style={{
                                                                        width: 24,
                                                                        height: 24,
                                                                        borderRadius: "50%",
                                                                        background: assigneeColors.bg,
                                                                        color: assigneeColors.text,
                                                                        display: "flex",
                                                                        alignItems: "center",
                                                                        justifyContent: "center",
                                                                        fontSize: 10,
                                                                        fontWeight: 700,
                                                                        flexShrink: 0,
                                                                    }}
                                                                >
                                                                    {getInitials(task.assigned_to_name)}
                                                                </div>
                                                                <span style={{ fontSize: 13, color: "#172b4d", fontWeight: 500 }}>
                                                                    {task.assigned_to_name}
                                                                </span>
                                                                {canReassignTask(task) && !isDepartmentRequestView && <CloseOutlined
                                                                    style={{ fontSize: 9, color: "#94a3b8", marginLeft: 4 }}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleReassign(task, null);
                                                                    }}
                                                                />}
                                                            </>
                                                        ) : (
                                                            <span style={{ color: "#8590a2", fontSize: 12, fontStyle: "italic" }}>
                                                                + Assign
                                                            </span>
                                                        )}
                                                    </div>
                                                </Dropdown>
                                            </td>

                                            {/* STATUS DROPDOWN PILL (Positioned after Assignee as requested) */}
                                            <td className="jira-table-cell">
                                                {task.is_adops_final_task && !task.inter_team_is_active && !["cancelled", "completed"].includes(task.task_status) ? (
                                                    <Tag color="gold" style={{ margin: 0 }} title="This task unlocks after every project in the Adops flow is approved.">Waiting for projects</Tag>
                                                ) : isAdminUser && activeTab === "review" ? (
                                                    <Tag color="purple" style={{ margin: 0 }}>
                                                        {statusMeta.label}
                                                    </Tag>
                                    ) : taskScope === "department_mine" && activeTab === "approved_requests" ? (
                                        <Tag color="green" style={{ margin: 0 }} title={`Approved${task.department_request_decided_by_name ? ` by ${task.department_request_decided_by_name}` : ""}${task.department_request_decided_at ? ` on ${new Date(task.department_request_decided_at).toLocaleString()}` : ""}`}>
                                            Approved{task.department_request_decided_by_name ? ` by ${task.department_request_decided_by_name}` : ""}
                                        </Tag>
                                    ) : taskScope === "department_mine" && activeTab === "rejected_requests" ? (
                                        <Tag color="red" style={{ margin: 0 }} title={`Rejected${task.department_request_decided_by_name ? ` by ${task.department_request_decided_by_name}` : ""}${task.department_request_decided_at ? ` on ${new Date(task.department_request_decided_at).toLocaleString()}` : ""}`}>
                                            Rejected{task.department_request_decided_by_name ? ` by ${task.department_request_decided_by_name}` : ""}
                                        </Tag>
                                    ) : taskScope === "department_mine" && task.department_request_status === "pending" ? (
                                        <Tag color="gold" style={{ margin: 0 }}>Awaiting approval</Tag>
                                    ) : canUpdateTaskStatus(task) && !interTeamView ? (
                                                    <Dropdown menu={{ items: getStatusMenuItems(task) }} trigger={["click"]}>
                                                        <button
                                                            style={{
                                                                background: statusMeta.bg,
                                                                color: statusMeta.text,
                                                                border: `1px solid ${statusMeta.border}`,
                                                                padding: "3px 10px",
                                                                borderRadius: 5,
                                                                fontSize: 12,
                                                                fontWeight: 600,
                                                                display: "inline-flex",
                                                                alignItems: "center",
                                                                gap: 5,
                                                                cursor: "pointer",
                                                            }}
                                                        >
                                                            <span>{statusMeta.label}</span>
                                                            <DownOutlined style={{ fontSize: 9 }} />
                                                        </button>
                                                    </Dropdown>
                                                ) : (
                                                    <Tag style={{ margin: 0, color: statusMeta.text, background: statusMeta.bg, borderColor: statusMeta.border }}>{statusMeta.label}</Tag>
                                                )}
                                            </td>

                                            {/* PRIORITY COLUMN (with interactive quick changer) */}
                                            <td className="jira-table-cell">
                                                <Dropdown
                                                    disabled={!canEditTask(task)}
                                                    menu={{
                                                        items: ["high", "medium", "low"].map((pr) => ({
                                                            key: pr,
                                                            label: renderPriority(pr),
                                                            onClick: () => handleUpdateTaskField(task.id, { priority: pr }),
                                                        })),
                                                    }}
                                                    trigger={["click"]}
                                                >
                                                    <span style={{ cursor: canEditTask(task) ? "pointer" : "default" }}>{renderPriority(task.priority)}</span>
                                                </Dropdown>
                                            </td>

                                            {/* REPORTER COLUMN */}
                                            <td className="jira-table-cell" title={task.assigned_by_name || ""} style={{ width: 92, maxWidth: 92, overflow: "hidden" }}>
                                        {canEditTask(task) && reporters.length > 0 ? (
                                                    <Dropdown
                                                        menu={{
                                                            items: reporters.map((r) => ({
                                                                key: r.key,
                                                                label: reporterOptionLabel(r),
                                                                onClick: () => {
                                                                    handleUpdateTaskField(task.id, {
                                                                        reporter: r.key,
                                                                        assigned_by_name: r.name,
                                                                        reporter_key: r.key,
                                                                    });
                                                                },
                                                            })),
                                                        }}
                                                        trigger={["click"]}
                                                    >
                                                        <div style={{ display: "flex", alignItems: "center", gap: 7, cursor: "pointer", whiteSpace: "nowrap" }} title="Click to change reporter">
                                                            {task.assigned_by_name && <div
                                                                style={{
                                                                    width: 22,
                                                                    height: 22,
                                                                    borderRadius: "50%",
                                                                    background: reporterColors.bg,
                                                                    color: reporterColors.text,
                                                                    display: "flex",
                                                                    alignItems: "center",
                                                                    justifyContent: "center",
                                                                    fontSize: 9,
                                                                    fontWeight: 700,
                                                                }}
                                                            >
                                                                {getInitials(task.assigned_by_name)}
                                                            </div>}
                                                            <span style={{ fontSize: 13, color: "#172b4d", whiteSpace: "nowrap" }}>
                                                                {task.assigned_by_name || "Select reporter"}
                                                            </span>
                                                            <DownOutlined style={{ fontSize: 9, color: "#94a3b8" }} />
                                                        </div>
                                                    </Dropdown>
                                                ) : (
                                                    <div style={{ display: "flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" }}>
                                                        {task.assigned_by_name ? <>
                                                        <div
                                                            style={{
                                                                width: 22,
                                                                height: 22,
                                                                borderRadius: "50%",
                                                                background: reporterColors.bg,
                                                                color: reporterColors.text,
                                                                display: "flex",
                                                                alignItems: "center",
                                                                justifyContent: "center",
                                                                fontSize: 9,
                                                                fontWeight: 700,
                                                            }}
                                                        >
                                                            {getInitials(task.assigned_by_name)}
                                                        </div>
                                                        <span style={{ fontSize: 13, color: "#172b4d", whiteSpace: "nowrap" }}>
                                                            {task.assigned_by_name}
                                                        </span>
                                                        </> : <span style={{ color: "#94a3b8" }}>—</span>}
                                                    </div>
                                                )}
                                            </td>
{activeTab !== "completed" && (<td className="jira-table-cell" title={task.created_by_name || ""} style={{ width: 62, maxWidth: 62, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#475569" }}>{task.created_by_name || "\u2014"}</td>)}

                                            {/* DUE DATE COLUMN (Interactive DatePicker) */}
                                            <td className="jira-table-cell">
                                                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                                    {canEditTask(task) ? (
                                                        <DatePicker
                                                            size="small"
                                                            value={task.due_date ? dayjs(task.due_date) : null}
                                                            onChange={(_date, dateString) => handleUpdateTaskField(task.id, { due_date: dateString || null })}
                                                            placeholder="Set due date"
                                                            style={{ width: 118, borderRadius: 6, fontSize: 12 }}
                                                        />
                                                    ) : (
                                                        <span style={{ fontSize: 12, color: "#475569" }}>{task.due_date ? dayjs(task.due_date).format("DD MMM YYYY") : "—"}</span>
                                                    )}
                                                    {task.due_time && <span style={{ fontSize: 11, color: "#dc2626", fontWeight: 600 }}>by {dayjs(`1970-01-01T${task.due_time}`).format("hh:mm A")}</span>}
                                                </div>
                                            </td>

                                            <td className="jira-table-cell">
                                                {task.due_date && !["completed", "cancelled", "submitted", "resubmitted"].includes(task.task_status) ? (() => {
                                                    const days = dayjs(task.due_date).startOf("day").diff(dayjs().startOf("day"), "day");
                                                    const label = days < 0 ? `Overdue by ${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"}` : days === 0 ? "Due today" : `${days} ${days === 1 ? "day" : "days"} to go`;
                                                    const color = days < 0 ? "#dc2626" : days === 0 ? "#d97706" : "#059669";
                                                    const bg = days < 0 ? "#fef2f2" : days === 0 ? "#fffbeb" : "#ecfdf5";
                                                    return <span style={{ color, background: bg, border: `1px solid ${color}`, borderRadius: 6, padding: "3px 8px", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>{label}</span>;
                                                })() : <span style={{ color: "#94a3b8" }}>—</span>}
                                            </td>

                                            {/* ALLOTTED TIME */}
                                            <td className="jira-table-cell">
                                                <span style={{ fontSize: 12, color: "#475569", fontWeight: 600, whiteSpace: "nowrap" }}>
                                                    {formatDuration(task.allotted_time)}
                                                </span>
                                            </td>

                                            {/* TIME TAKEN */}
                                            <td className="jira-table-cell">
                                                <span style={{ fontSize: 12, color: "#0c66e4", fontWeight: 600, whiteSpace: "nowrap" }}>
                                                    {formatDuration(task.total_time_taken ?? 0)}
                                                </span>
                                                {activeBreakTimer?.taskId === task.id && (() => {
                                                    const remaining = Math.max(0, Math.ceil((activeBreakTimer.startedAt + activeBreakTimer.durationSeconds * 1000 - timerClockNow) / 1000));
                                                    const minutes = Math.floor(remaining / 60).toString().padStart(2, "0");
                                                    const seconds = (remaining % 60).toString().padStart(2, "0");
                                                    return <div style={{ marginTop: 3, color: "#d97706", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>Break: {minutes}:{seconds} remaining</div>;
                                                })()}
                                            </td>

                                            {activeTab === "review" && <>
                                                <td className="jira-table-cell" style={{ whiteSpace: "nowrap", fontSize: 12, color: "#475569" }}>{task.submitted_date ? dayjs(task.submitted_date).format("DD MMM YYYY, HH:mm") : "—"}</td>
                                                <td className="jira-table-cell">
                                                    {task.task_sheet_link ? (
                                                        <a href={task.task_sheet_link} target="_blank" rel="noreferrer" style={{ display: "block", maxWidth: 76, overflow: "hidden", textOverflow: "ellipsis", color: "#0c66e4", fontSize: 12, whiteSpace: "nowrap" }}>
                                                            Open submission link
                                                        </a>
                                                    ) : <span style={{ color: "#94a3b8", fontSize: 12 }}>—</span>}
                                                </td>
                                                <td className="jira-table-cell" style={{ width: 88, maxWidth: 88, fontSize: 12 }}><RemarkPreview text={task.employee_remarks} label="Employee Remarks" /></td>
                                                <td className="jira-table-cell">
                                                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 5 }}>
                                                        {submissionAttachments.map((attachment) => (
                                                            <div key={attachment.id} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                                                <Button
                                                                    type="link"
                                                                    size="small"
                                                                    icon={<EyeOutlined />}
                                                                    title="Preview attachment"
                                                                    aria-label={`Preview ${attachment.name || "attachment"}`}
                                                                    onClick={() => previewAttachmentFile(attachment.id, task.id)}
                                                                    style={{ padding: 0, height: "auto" }}
                                                                />
                                                                <Button
                                                                    type="link"
                                                                    size="small"
                                                                    icon={<DownloadOutlined />}
                                                                    title="Download attachment"
                                                                    aria-label={`Download ${attachment.name || "attachment"}`}
                                                                    onClick={() => downloadAttachmentFile(attachment.file, attachment.name || "attachment", attachment.id, task.id)}
                                                                    style={{ padding: 0, height: "auto" }}
                                                                />
                                                                <span title={attachment.name || "Attachment"} style={{ maxWidth: 70, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#0c66e4" }}>{attachment.name || "Attachment"}</span>
                                                            </div>
                                                        ))}
                                                        {submissionAttachments.length === 0 && <span style={{ color: "#94a3b8", fontSize: 12 }}>No attachments</span>}
                                                    </div>
                                                </td>
                                            </>}

                                            {activeTab === "submitted" && <>
                                                <td className="jira-table-cell" style={{ whiteSpace: "nowrap", fontSize: 12, color: "#475569" }}>{task.submitted_date ? dayjs(task.submitted_date).format("DD MMM YYYY, HH:mm") : "—"}</td>
                                                <td className="jira-table-cell">
                                                    {task.task_sheet_link ? (
                                                        <a href={task.task_sheet_link} target="_blank" rel="noreferrer" style={{ display: "block", maxWidth: 76, overflow: "hidden", textOverflow: "ellipsis", color: "#0c66e4", fontSize: 12, whiteSpace: "nowrap" }}>
                                                            Open submission link
                                                        </a>
                                                    ) : <span style={{ color: "#94a3b8", fontSize: 12 }}>—</span>}
                                                </td>
                                                <td className="jira-table-cell">
                                                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 5 }}>
                                                        {submissionAttachments.map((attachment) => (
                                                            <div key={attachment.id} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                                                <Button type="link" size="small" icon={<EyeOutlined />} title="Preview attachment" aria-label={`Preview ${attachment.name || "attachment"}`} onClick={() => previewAttachmentFile(attachment.id, task.id)} style={{ padding: 0, height: "auto" }} />
                                                                <Button type="link" size="small" icon={<DownloadOutlined />} title="Download attachment" aria-label={`Download ${attachment.name || "attachment"}`} onClick={() => downloadAttachmentFile(attachment.file, attachment.name || "attachment", attachment.id, task.id)} style={{ padding: 0, height: "auto" }} />
                                                                <span title={attachment.name || "Attachment"} style={{ maxWidth: 70, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#0c66e4" }}>{attachment.name || "Attachment"}</span>
                                                            </div>
                                                        ))}
                                                        {submissionAttachments.length === 0 && <span style={{ color: "#94a3b8", fontSize: 12 }}>No attachments</span>}
                                                    </div>
                                                </td>
                                                <td className="jira-table-cell" style={{ width: 88, maxWidth: 88, fontSize: 12 }}><RemarkPreview text={task.employee_remarks} label="Employee Remarks" /></td>
                                            </>}

                                            {activeTab === "completed" && <>
                                                <td className="jira-table-cell">
                                                    <Tag color="green" style={{ margin: 0 }}>{REVIEW_QUALITY_OPTIONS.find((option) => option.value === task.quality_of_task)?.label || task.quality_of_task || "—"}</Tag>
                                                </td>
                                                <td className="jira-table-cell" style={{ whiteSpace: "nowrap" }}>
                                                    {task.rating ? <span title={`${task.rating} out of 5`} style={{ color: "#f5c400", letterSpacing: 1 }}>{"★".repeat(Math.min(5, task.rating))}</span> : <span style={{ color: "#94a3b8" }}>—</span>}
                                                </td>
                                                <td className="jira-table-cell">
                                                    {task.task_sheet_link ? <a href={task.task_sheet_link} target="_blank" rel="noreferrer" style={{ color: "#0c66e4", fontSize: 12 }}>Open</a> : <span style={{ color: "#94a3b8" }}>—</span>}
                                                </td>
                                                <td className="jira-table-cell">
                                                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 5 }}>
                                                        {submissionAttachments.map((attachment) => (
                                                            <div key={attachment.id} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                                                <Button type="link" size="small" icon={<EyeOutlined />} title="Preview attachment" aria-label={`Preview ${attachment.name || "attachment"}`} onClick={() => previewAttachmentFile(attachment.id, task.id)} style={{ padding: 0, height: "auto" }} />
                                                                <Button type="link" size="small" icon={<DownloadOutlined />} title="Download attachment" aria-label={`Download ${attachment.name || "attachment"}`} onClick={() => downloadAttachmentFile(attachment.file, attachment.name || "attachment", attachment.id, task.id)} style={{ padding: 0, height: "auto" }} />
                                                                <span title={attachment.name || "Attachment"} style={{ maxWidth: 70, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#0c66e4" }}>{attachment.name || "Attachment"}</span>
                                                            </div>
                                                        ))}
                                                        {submissionAttachments.length === 0 && <span style={{ color: "#94a3b8", fontSize: 12 }}>—</span>}
                                                    </div>
                                                </td>
                                                <td className="jira-table-cell" style={{ width: 86, maxWidth: 86, fontSize: 12 }}><RemarkPreview text={task.employee_remarks} label="Employee Remarks" /></td>
                                                <td className="jira-table-cell" style={{ width: 86, maxWidth: 86, fontSize: 12 }}><RemarkPreview text={task.admin_remarks} label="Admin Remarks" /></td>
                                                <td className="jira-table-cell" style={{ textAlign: "center" }}>{task.rework_count ?? 0}</td>
                                                <td className="jira-table-cell" title={task.approved_by_name || ""} style={{ width: 78, maxWidth: 78, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#475569" }}>{task.approved_by_name || "—"}</td>
                                                <td className="jira-table-cell" title={task.created_by_name || ""} style={{ width: 62, maxWidth: 62, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#475569" }}>{task.created_by_name || "\u2014"}</td>
                                                <td className="jira-table-cell" style={{ width: 88, maxWidth: 88, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, color: "#475569" }}>{task.reviewed_date ? dayjs(task.reviewed_date).format("DD MMM YYYY, HH:mm") : mode === "recurring" && task.due_date ? dayjs(task.due_date).format("DD MMM YYYY") : "—"}</td>
                                            </>}

                                            {mode === "recurring" && <td className="jira-table-cell" style={{ textAlign: "center" }}>
                                                <Button
                                                    type="link"
                                                    size="small"
                                                    icon={<EyeOutlined />}
                                                    onClick={() => openRecurringHistory(task)}
                                                    aria-label={`View history for ${task.task_id}`}
                                                    style={{ paddingInline: 4 }}
                                                >View</Button>
                                            </td>}

                                            {/* TIMER ACTIONS COLUMN (Start, Pause, Resume, Submit) */}
                                            <td className="jira-table-cell">
                                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                    {mode === "recurring" && activeTab === "review" ? <span style={{ color: "#94a3b8" }}>—</span> : isDepartmentRequestView ? (
                                                        departmentRequestStatus === "pending" ? <>
                                                            <Button
                                                                size="small"
                                                                type="primary"
                                                                loading={requestDecisionTaskId === task.id}
                                                                disabled={requestDecisionTaskId !== null && requestDecisionTaskId !== task.id}
                                                                onClick={() => handleDepartmentRequestDecision(task, "approve")}
                                                                style={{ background: "#16a34a", borderColor: "#16a34a", borderRadius: 6, fontSize: 11, fontWeight: 600 }}
                                                            >
                                                                Approve
                                                            </Button>
                                                            <Button
                                                                size="small"
                                                                danger
                                                                loading={requestDecisionTaskId === task.id}
                                                                disabled={requestDecisionTaskId !== null && requestDecisionTaskId !== task.id}
                                                                onClick={() => Modal.confirm({
                                                                    title: "Reject this task request?",
                                                                    content: `Are you sure you want to reject “${task.task_name}”? The requester will be notified.`,
                                                                    okText: "Reject request",
                                                                    okButtonProps: { danger: true },
                                                                    cancelText: "Cancel",
                                                                    onOk: () => handleDepartmentRequestDecision(task, "reject"),
                                                                })}
                                                                style={{ borderRadius: 6, fontSize: 11, fontWeight: 600 }}
                                                            >
                                                                Reject
                                                            </Button>
                                                        </> : <Tag color="red" style={{ margin: 0 }}>Rejected</Tag>
                                                    ) : task.department_request_status === "pending" ? (
                                                        <Tag color="gold" style={{ margin: 0 }}>Awaiting approval</Tag>
                                                    ) : mode !== "recurring" && ((isAdminUser && activeTab === "review" && ["submitted", "resubmitted"].includes(task.task_status)) || ((taskScope === "team" || taskScope === "department_mine") && activeTab === "review" && ["submitted", "resubmitted"].includes(task.task_status))) ? (
                                                        <>
                                                            <Button
                                                                size="small"
                                                                type="primary"
                                                                loading={reviewBusyTaskId === task.id}
                                                                onClick={() => openApproveReview(task)}
                                                                style={{ background: "#16a34a", borderColor: "#16a34a", borderRadius: 6, fontSize: 11, fontWeight: 600 }}
                                                            >
                                                                Approve
                                                            </Button>
                                                            <Button
                                                                size="small"
                                                                danger
                                                                loading={reviewBusyTaskId === task.id}
                                                                onClick={() => task.is_recurring ? openRejectRecurringReview(task) : openReworkReview(task)}
                                                                style={{ borderRadius: 6, fontSize: 11, fontWeight: 600 }}
                                                            >
                                                                {task.is_recurring ? "Reject" : "Rework"}
                                                            </Button>
                                                        </>
                                                    ) : isTaskMine(task) ? (
                                                        task.task_status === "not_started" ? (
                                                            <Button
                                                                size="small"
                                                                type="primary"
                                                                icon={<PlayCircleOutlined />}
                                                                loading={timerBusyTaskId === task.id}
                                                                disabled={!canCreateOrWork || (activeTimerTaskId !== null && activeTimerTaskId !== task.id)}
                                                                title={!canCreateOrWork ? "Check in before working on tasks" : activeTimerTaskId !== null && activeTimerTaskId !== task.id ? "Pause or submit your active task first" : undefined}
                                                                onClick={() => handleStartTimer(task)}
                                                                style={{
                                                                    background: "#16a34a",
                                                                    borderColor: "#16a34a",
                                                                    borderRadius: 6,
                                                                    fontSize: 11,
                                                                    fontWeight: 600,
                                                                }}
                                                            >
                                                                Start
                                                            </Button>
                                                        ) : task.task_status === "in_progress" ? (
                                                            activeTimerTaskId === task.id ? <>
                                                                <Button
                                                                    size="small"
                                                                    icon={<PauseCircleOutlined />}
                                                                    loading={timerBusyTaskId === task.id}
                                                                    disabled={!canCreateOrWork}
                                                                    onClick={() => {
                                                                        setPauseTarget(task);
                                                                        setPauseModalOpen(true);
                                                                    }}
                                                                    style={{
                                                                        borderRadius: 6,
                                                                        fontSize: 11,
                                                                        fontWeight: 600,
                                                                        borderColor: "#f59e0b",
                                                                        color: "#b45309",
                                                                    }}
                                                                >
                                                                    Pause
                                                                </Button>
                                                                <Button
                                                                    size="small"
                                                                    type="primary"
                                                                    icon={<CheckCircleOutlined />}
                                                                    loading={timerBusyTaskId === task.id}
                                                                    disabled={!canCreateOrWork}
                                                                    onClick={() => openSubmitModal(task)}
                                                                    style={{
                                                                        background: "#0c66e4",
                                                                        borderRadius: 6,
                                                                        fontSize: 11,
                                                                        fontWeight: 600,
                                                                    }}
                                                                >
                                                                    Submit
                                                                </Button>
                                                            </> : (
                                                                <Button
                                                                    size="small"
                                                                    type="primary"
                                                                    icon={<PlayCircleOutlined />}
                                                                    loading={timerBusyTaskId === task.id}
                                                                    disabled={!canCreateOrWork || (activeTimerTaskId !== null && activeTimerTaskId !== task.id)}
                                                                    title={!canCreateOrWork ? "Check in before working on tasks" : activeTimerTaskId !== null && activeTimerTaskId !== task.id ? "Pause or submit your active task first" : undefined}
                                                                    onClick={() => handleResumeTimer(task)}
                                                                    style={{ background: "#7c3aed", borderColor: "#7c3aed", borderRadius: 6, fontSize: 11, fontWeight: 600 }}
                                                                >
                                                                    Resume
                                                                </Button>
                                                            )
                                                        ) : task.task_status === "paused" || task.task_status === "rework_needed" ? (
                                                            <>
                                                                <Button
                                                                    size="small"
                                                                    type="primary"
                                                                    icon={<PlayCircleOutlined />}
                                                                    loading={timerBusyTaskId === task.id}
                                                                    disabled={!canCreateOrWork || (activeTimerTaskId !== null && activeTimerTaskId !== task.id)}
                                                                    title={!canCreateOrWork ? "Check in before working on tasks" : activeTimerTaskId !== null && activeTimerTaskId !== task.id ? "Pause or submit your active task first" : undefined}
                                                                    onClick={() => handleResumeTimer(task)}
                                                                    style={{
                                                                        background: "#7c3aed",
                                                                        borderColor: "#7c3aed",
                                                                        borderRadius: 6,
                                                                        fontSize: 11,
                                                                        fontWeight: 600,
                                                                    }}
                                                                >
                                                                    Resume
                                                                </Button>
                                                                <Button
                                                                    size="small"
                                                                    icon={<CheckCircleOutlined />}
                                                                    disabled={!canCreateOrWork}
                                                                    onClick={() => openSubmitModal(task)}
                                                                    style={{ borderRadius: 6, fontSize: 11, fontWeight: 600 }}
                                                                >
                                                                    Submit
                                                                </Button>
                                                            </>
                                                        ) : task.task_status === "completed" ? (
                                                            <Tag color="success" style={{ margin: 0, fontWeight: 600, fontSize: 11 }}>
                                                                ✓ Done
                                                            </Tag>
                                                        ) : (
                                                            <Tag color="processing" style={{ margin: 0, fontWeight: 600, fontSize: 11 }}>
                                                                In Review
                                                            </Tag>
                                                        )
                                                    ) : task.task_status === "completed" ? (
                                                        <Tag color="success" style={{ margin: 0, fontWeight: 600, fontSize: 11 }}>
                                                            ✓ Done
                                                        </Tag>
                                                    ) : task.task_status === "submitted" || task.task_status === "resubmitted" ? (
                                                        <Tag color="processing" style={{ margin: 0, fontWeight: 600, fontSize: 11 }}>
                                                            In Review
                                                        </Tag>
                                                    ) : (
                                                        <span style={{ color: "#94a3b8", fontSize: 13 }}>—</span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Config / Actions menu */}
                                            <td className="jira-table-cell" style={{ textAlign: "center" }}>
                                                <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                                                    {!(["submitted", "review", "completed"].includes(activeTab)) && canDeleteTask(task) && (
                                                        <Tooltip title="Delete task">
                                                            <Button
                                                                type="text"
                                                                danger
                                                                size="small"
                                                                aria-label={`Delete task ${task.task_id}`}
                                                                icon={<DeleteOutlined />}
                                                                onClick={() => deleteTask(task)}
                                                            />
                                                        </Tooltip>
                                                    )}
                                                    {activeTab === "submitted" && isTaskMine(task) && ["submitted", "resubmitted"].includes(task.task_status) && (
                                                        <Dropdown
                                                            menu={{
                                                                items: [{
                                                                    key: "resubmit",
                                                                    label: "Resubmit",
                                                                    onClick: () => openSubmitModal(task, true),
                                                                }],
                                                            }}
                                                        >
                                                            <Button type="text" size="small" icon={<MoreOutlined style={{ color: "#8590a2" }} />} />
                                                        </Dropdown>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                        </Fragment>
                                    );
                                })
                            )}

                            {/* ── INLINE QUICK CREATE ROW ── */}
                            {isCreatingInline && activeTab === "list" && !isDepartmentRequestView && (
                                <tr style={{ background: "#f8fafc", borderTop: "2px dashed #0c66e4", borderBottom: "1px solid #cbd5e1" }}>
                                    <td style={{ textAlign: "center", padding: "10px 12px" }}>
                                        <span style={{ color: "#7c3aed", fontSize: 14 }}>⚡</span>
                                    </td>
                                    {/* Task ID auto */}
                                    <td style={{ padding: "10px 12px" }}>
                                        <span style={{ color: "#94a3b8", fontSize: 12, fontStyle: "italic" }}>Auto</span>
                                    </td>
                                    {/* Sub Task ID auto */}
                                    <td style={{ padding: "10px 12px" }}>
                                        <span style={{ color: "#94a3b8", fontSize: 12, fontStyle: "italic" }}>Auto</span>
                                    </td>
                                    {/* Task Name */}
                                    <td style={{ padding: "10px 12px", minWidth: 280 }}>
                                        <Input.TextArea
                                            ref={inlineInputRef}
                                            placeholder="What needs to be done? (Press Enter to create)"
                                            autoSize={{ minRows: 2, maxRows: 4 }}
                                            value={inlineTaskName}
                                            onChange={(e) => setInlineTaskName(e.target.value)}
                                            onPressEnter={(e) => {
                                                if (!e.shiftKey) {
                                                    e.preventDefault();
                                                    handleQuickCreate();
                                                }
                                            }}
                                            disabled={createLoading}
                                            style={{ width: "100%", minWidth: 260, borderRadius: 6, borderColor: "#0c66e4", fontSize: 15, lineHeight: 1.5 }}
                                        />
                                    </td>
                                    <td style={{ padding: "10px 12px" }}>
                                        {isEmployeeUser && taskScope === "mine" ? (
                                            <span style={{ color: "#626f86", fontSize: 12 }}>Assigned to {user?.name || "you"}</span>
                                        ) : (
                                            <Select
                                                placeholder={taskScope === "department" || taskScope === "department_mine" ? "Assignee (optional)" : "Assignee (defaults to you)"}
                                                value={inlineAssignee}
                                                onChange={(val) => setInlineAssignee(val)}
                                                style={{ width: "100%" }}
                                                allowClear
                                                options={employees.map((e) => ({ value: e.id, label: employeeOptionLabel(e) }))}
                                            />
                                        )}
                                    </td>
                                    {/* Status (Positioned after Assignee) */}
                                    <td style={{ padding: "10px 12px" }}>
                                        <Tag color="default" style={{ margin: 0, fontSize: 11.5, padding: "2px 8px" }}>To Do</Tag>
                                    </td>
                                    {/* Priority */}
                                    <td style={{ padding: "10px 12px" }}>
                                        <Select
                                            value={inlinePriority}
                                            onChange={(val) => setInlinePriority(val)}
                                            style={{ width: "100%" }}
                                            options={[
                                                { value: "high", label: "High" },
                                                { value: "medium", label: "Medium" },
                                                { value: "low", label: "Low" },
                                            ]}
                                        />
                                    </td>
                                    {/* Reporter */}
                                    <td style={{ padding: "10px 12px" }}>
                                        <Select
                                            placeholder="Reporter (optional)"
                                            value={inlineReporter}
                                            onChange={(val) => setInlineReporter(val)}
                                            allowClear
                                            style={{ width: "100%", minWidth: 140 }}
                                            options={reporters.map((r) => ({
                                                value: r.key,
                                                label: reporterOptionLabel(r),
                                            }))}
                                        />
                                    </td>
                                    {/* Due Date & Deadline Time */}
                                    <td style={{ padding: "8px 10px" }}>
                                        {mode === "recurring" ? (
                                            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                                <DatePicker
                                                    size="small"
                                                    format="DD MMM YYYY"
                                                    value={inlineStartDate ? dayjs(inlineStartDate) : null}
                                                    disabledDate={(date) => date.isBefore(dayjs(), "day")}
                                                    onChange={(date) => setInlineStartDate(date?.format("YYYY-MM-DD") || null)}
                                                    placeholder="Start date"
                                                    style={{ width: "100%", borderRadius: 6 }}
                                                />
                                                <span style={{ color: "#64748b", fontSize: 10 }}>Repeat days are set after creation</span>
                                            </div>
                                        ) : (
                                            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                                <DatePicker
                                                    size="small"
                                                    format="DD MMM YYYY"
                                                    onChange={(_d, ds) => setInlineDueDate(typeof ds === "string" && ds ? dayjs(_d).format("YYYY-MM-DD") : null)}
                                                    placeholder="Due date"
                                                    style={{ width: "100%", borderRadius: 6 }}
                                                />
                                                <TimePicker
                                                    size="small"
                                                    format="hh:mm A"
                                                    use12Hours
                                                    placeholder="Deadline Time"
                                                    onChange={(_t) => setInlineDueTime(_t ? _t.format("HH:mm:ss") : null)}
                                                    style={{ width: "100%", borderRadius: 6 }}
                                                />
                                            </div>
                                        )}
                                    </td>
                                    {/* Allotted Time */}
                                    <td style={{ padding: "8px 10px" }}>
                                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                            <InputNumber
                                                size="small"
                                                min={0}
                                                step={1}
                                                placeholder="0"
                                                addonAfter="hrs"
                                                value={inlineAllottedHours}
                                                onChange={(h) => setInlineAllottedHours(Number(h || 0))}
                                                style={{ width: "100%" }}
                                            />
                                            <InputNumber
                                                size="small"
                                                min={0}
                                                max={59}
                                                step={5}
                                                placeholder="0"
                                                addonAfter="mins"
                                                value={inlineAllottedMinutes}
                                                onChange={(m) => setInlineAllottedMinutes(Number(m || 0))}
                                                style={{ width: "100%" }}
                                            />
                                        </div>
                                    </td>
                                    {/* Time taken */}
                                    <td style={{ padding: "10px 12px", color: "#94a3b8", fontSize: 12 }}>0.0h</td>
                                    {/* Actions */}
                                    <td colSpan={mode === "recurring" ? 3 : 2} style={{ padding: "10px 12px" }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                            <Button
                                                type="primary"
                                                onClick={handleQuickCreate}
                                                loading={createLoading}
                                                disabled={!canCreateOrWork}
                                                style={{ background: "#D14E9A", borderColor: "#D14E9A", borderRadius: 6, fontWeight: 600 }}
                                            >
                                                Create Task
                                            </Button>
                                            <Button
                                                onClick={() => {
                                                    setIsCreatingInline(false);
                                                    setInlineTaskName("");
                                                }}
                                                style={{ borderRadius: 6 }}
                                            >
                                                Cancel
                                            </Button>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>

                    {/* BOTTOM BAR: + Create Button & Item Counter */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "10px 16px",
                            background: "#ffffff",
                            borderTop: "1px solid #dfe1e6",
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            {activeTab === "list" && (interTeamView || !isDepartmentRequestView) && !(userRole === "employee" && interTeamView && !isTeamLead) && (
                            <button
                                disabled={!canCreateOrWork}
                                title={!canCreateOrWork ? "Check in before creating a task" : undefined}
                                onClick={openCreateTaskModal}
                                style={{
                                    background: "#D14E9A",
                                    border: "none",
                                    color: "#ffffff",
                                    fontWeight: 600,
                                    fontSize: 13,
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 6,
                                    padding: "6px 14px",
                                    borderRadius: 6,
                                }}
                            >
                                <PlusOutlined style={{ fontSize: 12 }} /> Create Task
                            </button>
                            )}

                            {activeTab === "list" && !isDepartmentRequestView && !interTeamView && <button
                                disabled={!canCreateOrWork}
                                title={!canCreateOrWork ? "Check in before creating a task" : undefined}
                                onClick={() => {
                                    setInlineReporter(undefined);
                                    setIsCreatingInline(true);
                                }}
                                style={{
                                    background: "transparent",
                                    border: "none",
                                    color: "#0c66e4",
                                    fontWeight: 600,
                                    fontSize: 13,
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 6,
                                    padding: "4px 8px",
                                }}
                            >
                                + Quick Inline
                            </button>}
                        </div>

                        <div style={{ color: "#626f86", fontSize: 12.5, display: "flex", alignItems: "center", gap: 6 }}>
                            <span>
                                {filteredTasks.length} of {tasks.length}
                            </span>
                            <ReloadOutlined style={{ cursor: "pointer", fontSize: 11 }} onClick={() => fetchTasks()} />
                        </div>
                    </div>
                </div>
            ) : activeTab === "schedule" && mode === "recurring" ? (
                <Upcoming_Scheduled_Tasks_Admin
                    scope={taskScope}
                    department={department.name}
                    projectName={project.project_name}
                />
            ) : activeTab === "board" ? (
                /* ══════════════════════════════════════════════════════════════════
                   2. JIRA KANBAN BOARD VIEW
                   ══════════════════════════════════════════════════════════════════ */
                <div
                    style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(6, minmax(240px, 1fr))",
                        gap: 14,
                        overflowX: "auto",
                        paddingBottom: 16,
                    }}
                >
                    {[
                        { key: "not_started", title: "TO DO", border: "#cbd5e1" },
                        { key: "in_progress", title: "IN PROGRESS", border: "#0284c7" },
                        { key: "paused", title: "PAUSED", border: "#f59e0b" },
                        { key: "submitted", title: "SUBMITTED", border: "#8b5cf6" },
                        { key: "rework_needed", title: "REWORK", border: "#ef4444" },
                        { key: "completed", title: "DONE", border: "#10b981" },
                    ].map((col) => {
                        const colTasks = filteredTasks.filter((t) => {
                            if (col.key === "not_started") return t.task_status === "not_started";
                            return t.task_status === col.key;
                        });

                        return (
                            <div key={col.key} className="kanban-column" style={{ borderTop: `3px solid ${col.border}` }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                                    <span style={{ fontSize: 12, fontWeight: 700, color: "#626f86" }}>{col.title}</span>
                                    <span style={{ background: "#e9ebf0", color: "#44546f", borderRadius: 10, padding: "1px 8px", fontSize: 11, fontWeight: 700 }}>
                                        {colTasks.length}
                                    </span>
                                </div>

                                <div style={{ flex: 1, overflowY: "auto" }}>
                                    {colTasks.map((t) => (
                                        <div key={t.id} className="kanban-card" onClick={() => openTaskDetailModal(t)}>
                                            <div style={{ fontSize: 13, fontWeight: 600, color: "#172b4d", marginBottom: 8 }}>
                                                {t.task_name}
                                            </div>
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                                    <span style={{ color: "#7c3aed", fontSize: 12 }}>⚡</span>
                                                    <span style={{ color: "#0c66e4", fontSize: 11, fontWeight: 600 }}>
                                                        {t.sub_task_id || t.task_id}
                                                    </span>
                                                    <span style={{ marginLeft: 6 }}>{renderPriority(t.priority)}</span>
                                                </div>
                                                {t.assigned_to_name && (
                                                    <div
                                                        style={{
                                                            width: 22,
                                                            height: 22,
                                                            borderRadius: "50%",
                                                            background: getAvatarColor(t.assigned_to_name).bg,
                                                            color: "#fff",
                                                            display: "flex",
                                                            alignItems: "center",
                                                            justifyContent: "center",
                                                            fontSize: 9,
                                                            fontWeight: 700,
                                                        }}
                                                    >
                                                        {getInitials(t.assigned_to_name)}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : activeTab === "summary" ? (
                /* ══════════════════════════════════════════════════════════════════
                   3. JIRA SUMMARY VIEW
                   ══════════════════════════════════════════════════════════════════ */
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
                        <div>
                            <div style={{ fontSize: 19, fontWeight: 700, color: "#172b4d" }}>Task overview</div>
                            <div style={{ color: "#64748b", fontSize: 13, marginTop: 3 }}>
                                {department.name} · {mode === "recurring" ? "Recurring tasks" : "Normal tasks"}
                                {project?.project_name ? ` · ${project.project_name}` : ""}
                            </div>
                        </div>
                        {userRole === "admin" && user?.role !== "employee" && (
                            <Select
                                value={summaryAssignee ?? "all"}
                                onChange={(value) => setSummaryAssignee(value === "all" ? null : Number(value))}
                                style={{ width: 220 }}
                                options={[
                                    { value: "all", label: "All team members" },
                                    ...employees.map((employee) => ({ value: employee.id, label: employeeOptionLabel(employee) })),
                                ]}
                            />
                        )}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
                        <div style={{ background: "#f8fafc", padding: "18px 20px", borderRadius: 12, border: "1px solid #e2e8f0" }}>
                            <div style={{ color: "#64748b", fontSize: 12, fontWeight: 600 }}>Total Work Items</div>
                            <div style={{ fontSize: 28, fontWeight: 700, color: "#0f172a", marginTop: 4 }}>{summaryTasks.length}</div>
                        </div>
                        <div style={{ background: "#f0fdf4", padding: "18px 20px", borderRadius: 12, border: "1px solid #bbf7d0" }}>
                            <div style={{ color: "#166534", fontSize: 12, fontWeight: 600 }}>Completed Items</div>
                            <div style={{ fontSize: 28, fontWeight: 700, color: "#16a34a", marginTop: 4 }}>
                                {summaryTasks.filter((t) => t.task_status === "completed").length}
                            </div>
                        </div>
                        <div style={{ background: "#eff6ff", padding: "18px 20px", borderRadius: 12, border: "1px solid #bfdbfe" }}>
                            <div style={{ color: "#1e40af", fontSize: 12, fontWeight: 600 }}>Active In-Flight</div>
                            <div style={{ fontSize: 28, fontWeight: 700, color: "#2563eb", marginTop: 4 }}>
                                {summaryTasks.filter((t) => ["in_progress", "rework_needed"].includes(t.task_status)).length}
                            </div>
                        </div>
                        <div style={{ background: "#faf5ff", padding: "18px 20px", borderRadius: 12, border: "1px solid #e9d5ff" }}>
                            <div style={{ color: "#6b21a8", fontSize: 12, fontWeight: 600 }}>Completion Percentage</div>
                            <div style={{ fontSize: 28, fontWeight: 700, color: "#7c3aed", marginTop: 4 }}>
                                {summaryTasks.length > 0
                                    ? Math.round(
                                          (summaryTasks.filter((t) => t.task_status === "completed").length / summaryTasks.length) * 100
                                      )
                                    : 0}
                                %
                            </div>
                        </div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
                        <div style={{ background: "#fff", padding: "20px 22px", borderRadius: 12, border: "1px solid #e2e8f0", minWidth: 0 }}>
                            <div style={{ fontSize: 15, fontWeight: 700, color: "#172b4d" }}>Status breakdown</div>
                            <div style={{ color: "#64748b", fontSize: 12, marginTop: 3 }}>Current work item status{summaryAssignee === null ? " across the team" : " for the selected member"}.</div>
                            {!summaryStatusData.some((item) => item.value > 0) ? (
                                <div style={{ height: 280, display: "grid", placeItems: "center", color: "#94a3b8", fontSize: 13 }}>No tasks to summarize yet.</div>
                            ) : (
                                <ResponsiveContainer width="100%" height={325}>
                                    <PieChart>
                                        <Pie data={summaryStatusData.filter((item) => item.value > 0)} dataKey="value" nameKey="name" cx="50%" cy="42%" innerRadius={52} outerRadius={78} paddingAngle={2}>
                                            {summaryStatusData.filter((entry) => entry.value > 0).map((entry, index) => (
                                                <Cell key={`status-${index}`} fill={entry.fill} />
                                            ))}
                                        </Pie>
                                        <ChartTooltip />
                                        <Legend
                                            verticalAlign="bottom"
                                            height={48}
                                            content={() => (
                                                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, max-content)", justifyContent: "center", columnGap: 16, rowGap: 5, width: "100%", padding: "0 4px" }}>
                                                    {summaryStatusData.map((entry) => (
                                                        <div key={entry.name} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, lineHeight: "18px", color: "#5f5f5f", whiteSpace: "nowrap" }}>
                                                            <span style={{ width: 12, height: 12, borderRadius: 3, background: entry.fill }} />
                                                            <span>{entry.name}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                        <div style={{ background: "#fff", padding: "20px 22px", borderRadius: 12, border: "1px solid #e2e8f0", minWidth: 0 }}>
                            <div style={{ fontSize: 15, fontWeight: 700, color: "#172b4d" }}>Priority distribution</div>
                            <div style={{ color: "#64748b", fontSize: 12, marginTop: 3 }}>Task count by priority for the same scope.</div>
                            {summaryTasks.length === 0 ? (
                                <div style={{ height: 280, display: "grid", placeItems: "center", color: "#94a3b8", fontSize: 13 }}>No tasks to summarize yet.</div>
                            ) : (
                                <ResponsiveContainer width="100%" height={280}>
                                    <BarChart data={summaryPriorityData} margin={{ top: 12, right: 18, left: -16, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <ChartTooltip />
                                        <Bar dataKey="count" name="Tasks" radius={[6, 6, 0, 0]}>
                                            {summaryPriorityData.map((entry) => <Cell key={entry.name} fill={entry.fill} />)}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                        <div style={{ background: "#fff", padding: "20px 22px", borderRadius: 12, border: "1px solid #e2e8f0", minWidth: 0 }}>
                            <div style={{ fontSize: 15, fontWeight: 700, color: "#172b4d" }}>Quality rating distribution</div>
                            <div style={{ color: "#64748b", fontSize: 12, marginTop: 3 }}>Admin review ratings for the same scope.</div>
                            {summaryQualityData.every((quality) => quality.count === 0) ? (
                                <div style={{ height: 280, display: "grid", placeItems: "center", color: "#94a3b8", fontSize: 13 }}>No rated tasks in this scope yet.</div>
                            ) : (
                                <ResponsiveContainer width="100%" height={280}>
                                    <PieChart>
                                        <Pie data={summaryQualityData.filter((quality) => quality.count > 0)} dataKey="count" nameKey="name" cx="50%" cy="48%" innerRadius={62} outerRadius={96} paddingAngle={2}>
                                            {summaryQualityData.filter((quality) => quality.count > 0).map((quality) => <Cell key={quality.name} fill={quality.fill} />)}
                                        </Pie>
                                        <ChartTooltip />
                                        <Legend
                                            verticalAlign="bottom"
                                            height={48}
                                            content={() => (
                                                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, max-content)", justifyContent: "center", columnGap: 16, rowGap: 5, width: "100%", padding: "0 4px" }}>
                                                    {summaryQualityData.filter((quality) => quality.count > 0).map((quality) => (
                                                        <div key={quality.name} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, lineHeight: "18px", color: quality.fill, whiteSpace: "nowrap" }}>
                                                            <span style={{ width: 10, height: 10, borderRadius: 2, background: quality.fill }} />
                                                            <span>{quality.name}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </div>
                </div>
            ) : activeTab === "calendar" ? (
                /* ══════════════════════════════════════════════════════════════════
                   4. JIRA CALENDAR VIEW
                   ══════════════════════════════════════════════════════════════════ */
                <div style={{ background: "#fff", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0" }}>
                    <Calendar
                        cellRender={(current, info) => {
                            if (info.type !== "date") return null;
                            const formatted = current.format("YYYY-MM-DD");
                            const dayTasks = filteredTasks.filter((t) => t.due_date === formatted || t.assigned_date === formatted);
                            return (
                                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                                    {dayTasks.map((item) => (
                                        <li key={item.id} style={{ marginBottom: 2 }}>
                                            <Badge
                                                status={item.task_status === "completed" ? "success" : "processing"}
                                                text={<span style={{ fontSize: 11, fontWeight: 500 }}>{item.sub_task_id || item.task_id}</span>}
                                            />
                                        </li>
                                    ))}
                                </ul>
                            );
                        }}
                    />
                </div>
            ) : activeTab === "timeline" ? (
                /* ══════════════════════════════════════════════════════════════════
                   5. JIRA TIMELINE VIEW
                   ══════════════════════════════════════════════════════════════════ */
                <div style={{ background: "#fff", padding: 24, borderRadius: 12, border: "1px solid #e2e8f0" }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Task Status Overview</h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        {filteredTasks.map((t) => (
                            <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 16, padding: "8px 0", borderBottom: "1px solid #f1f5f9" }}>
                                <div style={{ width: 120, fontWeight: 600, color: "#0c66e4", fontSize: 13 }}>
                                    {t.sub_task_id || t.task_id}
                                </div>
                                <div style={{ width: 240, color: "#172b4d", fontSize: 13, fontWeight: 500 }}>
                                    {t.task_name}
                                </div>
                                <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
                                    <div
                                        style={{
                                            background: normalizeStatus(t.task_status).bg,
                                            border: `1px solid ${normalizeStatus(t.task_status).border}`,
                                            borderRadius: 4,
                                            display: "flex",
                                            alignItems: "center",
                                            minWidth: 110,
                                            padding: "4px 10px",
                                            fontSize: 11,
                                            fontWeight: 600,
                                            color: normalizeStatus(t.task_status).text,
                                        }}
                                    >
                                        {normalizeStatus(t.task_status).label}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ) : activeTab === "trello" ? (
                /* ══════════════════════════════════════════════════════════════════
                   6. TRELLO TYPE BOARD (Screenshots 2 & 4)
                   Each column is a PROJECT name.
                   Tasks under each project are displayed as cards.
                   Bottom has "+ Add a card" inline composer.
                   ══════════════════════════════════════════════════════════════════ */
                <div className="trello-board-wrapper">
                    {trelloColumns.map((colProjectName) => {
                        const colTasks = filteredTasks.filter((t) => t.project_name === colProjectName);
                        const isComposing = addingCardCol === colProjectName;
                        const projectColor = getProjectColor(colProjectName);

                        return (
                            <div key={colProjectName} className="trello-column-card" style={{ borderTop: `4px solid ${projectColor.accent}`, background: projectColor.surface }}>
                                {/* Column Header (Screenshot 4: Project Name + Count + ...) */}
                                <div className="trello-col-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px 8px" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
                                        <span
                                            style={{
                                                fontSize: 13,
                                                fontWeight: 800,
                                                color: "#172b4d",
                                                textTransform: "uppercase",
                                                letterSpacing: "0.03em",
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                            }}
                                            title={colProjectName}
                                        >
                                            {colProjectName}
                                        </span>
                                        <span
                                            style={{
                                                fontSize: 11.5,
                                                fontWeight: 700,
                                                color: projectColor.accent,
                                                background: "#ffffff",
                                                border: `1px solid ${projectColor.accent}33`,
                                                padding: "1px 7px",
                                                borderRadius: 10,
                                                flexShrink: 0,
                                            }}
                                        >
                                            {colTasks.length}
                                        </span>
                                    </div>
                                    <Dropdown
                                        menu={{
                                            items: [
                                                ...[{
                                                    key: "add",
                                                    label: "+ Add Card to " + colProjectName,
                                                    onClick: () => {
                                                        setAddingCardCol(colProjectName);
                                                        setNewCardTitle("");
                                                        setInlineAssignee(undefined);
                                                        if (isEmployeeUser) setInlineReporter(undefined);
                                                    },
                                                }],
                                                ...(canDeleteDeptProject(colProjectName) ? [{
                                                    key: "delete-project",
                                                    label: "Delete this project",
                                                    danger: true,
                                                    icon: <DeleteOutlined />,
                                                    onClick: () => deleteDeptProject(colProjectName),
                                                }] : []),
                                                {
                                                    key: "switch-list",
                                                    label: "View in List",
                                                    onClick: () => setActiveTab("list"),
                                                },
                                            ],
                                        }}
                                        trigger={["click"]}
                                    >
                                        <Button
                                            type="text"
                                            size="small"
                                            icon={<MoreOutlined style={{ color: "#626f86", fontSize: 15 }} />}
                                            style={{ width: 26, height: 26 }}
                                        />
                                    </Dropdown>
                                </div>

                                {/* Cards List (Screenshot 2) */}
                                <div
                                    style={{
                                        flex: 1,
                                        overflowY: "auto",
                                        padding: "4px 8px",
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: 8,
                                        minHeight: 80,
                                    }}
                                >
                                    {colTasks.length === 0 && !isComposing ? (
                                        <div
                                            style={{
                                                padding: "24px 10px",
                                                textAlign: "center",
                                                color: "#94a3b8",
                                                fontSize: 12,
                                                fontStyle: "italic",
                                            }}
                                        >
                                            No tasks in this project yet.
                                        </div>
                                    ) : (
                                        colTasks.map((task) => {
                                            const isDone = task.task_status === "completed";
                                            const assigneeColors = getAvatarColor(task.assigned_to_name || "");

                                            return (
                                                <div
                                                    key={task.assignment_id ? `assignment-${task.assignment_id}` : `task-${task.id}`}
                                                    className="trello-card-item"
                                                    onClick={() => openTaskDetailModal(task)}
                                                    title="Click to view & edit task details"
                                                >
                                                    {/* Project color accent */}
                                                    {
                                                        <div
                                                            style={{
                                                                height: 7,
                                                                background: projectColor.accent,
                                                                borderTopLeftRadius: 7,
                                                                borderTopRightRadius: 7,
                                                            }}
                                                        />
                                                    }

                                                    <div style={{ padding: "10px 12px" }}>
                                                        {/* Task Name with Green Checkmark if done */}
                                                        <div
                                                            style={{
                                                                display: "flex",
                                                                alignItems: "flex-start",
                                                                gap: 6,
                                                                fontSize: 13,
                                                                fontWeight: 600,
                                                                color: "#172b4d",
                                                                lineHeight: 1.4,
                                                                marginBottom: 8,
                                                            }}
                                                        >
                                                            {isDone && (
                                                                <CheckCircleFilled
                                                                    style={{ color: "#16a34a", fontSize: 14, marginTop: 2, flexShrink: 0 }}
                                                                />
                                                            )}
                                                            <span style={{ wordBreak: "break-word", flex: 1 }}>{task.task_name}</span>
                                                            {canDeleteTask(task) && (
                                                                <Button
                                                                    type="text"
                                                                    danger
                                                                    size="small"
                                                                    aria-label={`Delete task ${task.task_id}`}
                                                                    icon={<DeleteOutlined />}
                                                                    onClick={(event) => {
                                                                        event.stopPropagation();
                                                                        deleteTask(task);
                                                                    }}
                                                                    style={{ flexShrink: 0, marginTop: -5, marginRight: -6 }}
                                                                />
                                                            )}
                                                        </div>

                                                        {/* Bottom Meta on Card */}
                                                        <div
                                                            style={{
                                                                display: "flex",
                                                                justifyContent: "space-between",
                                                                alignItems: "center",
                                                                flexWrap: "wrap",
                                                                gap: 6,
                                                                paddingTop: 4,
                                                                borderTop: "1px solid #f1f5f9",
                                                            }}
                                                        >
                                                            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                                                <span style={{ color: "#7c3aed", fontSize: 11 }}>⚡</span>
                                                                <span style={{ color: "#0c66e4", fontSize: 11, fontWeight: 600 }}>
                                                                    {task.sub_task_id || task.task_id}
                                                                </span>
                                                                <span style={{ transform: "scale(0.85)", transformOrigin: "left center" }}>
                                                                    {renderPriority(task.priority)}
                                                                </span>
                                                            </div>

                                                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                                {task.due_date && (
                                                                    <span style={{ fontSize: 10.5, color: "#64748b" }}>
                                                                        📅 {task.due_date}
                                                                    </span>
                                                                )}
                                                                {task.assigned_to_name ? (
                                                                    <div
                                                                        style={{
                                                                            width: 20,
                                                                            height: 20,
                                                                            borderRadius: "50%",
                                                                            background: assigneeColors.bg,
                                                                            color: "#fff",
                                                                            display: "flex",
                                                                            alignItems: "center",
                                                                            justifyContent: "center",
                                                                            fontSize: 8.5,
                                                                            fontWeight: 700,
                                                                        }}
                                                                        title={`Assigned to: ${task.assigned_to_name}`}
                                                                    >
                                                                        {getInitials(task.assigned_to_name)}
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}

                                    {/* Inline Add Card Composer */}
                                    {isComposing && (
                                        <div
                                            style={{
                                                background: "#fff",
                                                borderRadius: 8,
                                                padding: 8,
                                                border: "1px solid #0c66e4",
                                                boxShadow: "0 2px 8px rgba(12, 102, 228, 0.15)",
                                            }}
                                        >
                                            <Input.TextArea
                                                autoFocus
                                                rows={2}
                                                placeholder="Enter a title for this card..."
                                                value={newCardTitle}
                                                onChange={(e) => setNewCardTitle(e.target.value)}
                                                onPressEnter={(e) => {
                                                    if (!e.shiftKey) {
                                                        e.preventDefault();
                                                        handleAddTrelloCard(colProjectName);
                                                    }
                                                }}
                                                style={{ resize: "none", border: "none", boxShadow: "none", padding: 4, fontSize: 13 }}
                                            />
                                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                                                <Button
                                                    type="primary"
                                                    size="small"
                                                    loading={addCardLoading}
                                                    onClick={() => handleAddTrelloCard(colProjectName)}
                                                    style={{ background: "#D14E9A", borderColor: "#D14E9A", borderRadius: 6, fontWeight: 600 }}
                                                >
                                                    Add Card
                                                </Button>
                                                {isTeamLead && taskScope === "team" && (
                                                    <Select
                                                        size="small"
                                                        placeholder="Assignee (optional)"
                                                        value={inlineAssignee}
                                                        onChange={(value) => setInlineAssignee(value)}
                                                        style={{ width: 160 }}
                                                        options={employees.map((employee) => ({ value: employee.id, label: employeeOptionLabel(employee) }))}
                                                    />
                                                )}
                                                {isEmployeeUser && reporters.length > 0 && (
                                                    <Select
                                                        size="small"
                                                        placeholder="Reporter"
                                                        value={inlineReporter}
                                                        onChange={(val) => setInlineReporter(val)}
                                                        style={{ width: 140, fontSize: 11 }}
                                                        options={reporters.map((r) => ({
                                                            value: r.key,
                                                            label: reporterOptionLabel(r),
                                                        }))}
                                                    />
                                                )}
                                                <Button
                                                    type="text"
                                                    size="small"
                                                    icon={<CloseOutlined style={{ color: "#626f86" }} />}
                                                    onClick={() => {
                                                        setAddingCardCol(null);
                                                        setNewCardTitle("");
                                                        setInlineAssignee(undefined);
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Column Footer: + Add a card (Screenshot 2) */}
                                {!isComposing && (
                                    <div
                                        className="trello-add-card-btn"
                                        onClick={() => {
                                            setAddingCardCol(colProjectName);
                                            setNewCardTitle("");
                                            setInlineAssignee(undefined);
                                                    if (isEmployeeUser) setInlineReporter(undefined);
                                        }}
                                    >
                                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                            <PlusOutlined style={{ fontSize: 12 }} />
                                            <span>Add a card</span>
                                        </div>
                                        <span style={{ fontSize: 14, opacity: 0.6 }}>📋</span>
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {/* Column: + Add another project */}
                    <div
                        style={{
                            width: 260,
                            minWidth: 260,
                            borderRadius: 12,
                            background: isAddingProject ? "#f1f2f4" : "rgba(255, 255, 255, 0.6)",
                            border: "1px dashed #cbd5e1",
                            padding: isAddingProject ? "12px" : "8px 12px",
                            display: (isAdminUser || isEmployeeUser) ? "flex" : "none",
                            flexDirection: "column",
                            justifyContent: "center",
                        }}
                    >
                        {isAddingProject ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                <Input
                                    autoFocus
                                    placeholder="Enter project name..."
                                    value={newProjectName}
                                    onChange={(e) => setNewProjectName(e.target.value)}
                                    onPressEnter={createDeptProject}
                                    style={{ borderRadius: 6 }}
                                />
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <Button
                                        type="primary"
                                        size="small"
                                        onClick={createDeptProject}
                                        style={{ background: "#D14E9A", borderColor: "#D14E9A", borderRadius: 6, fontWeight: 600 }}
                                    >
                                        Add Project
                                    </Button>
                                    <Button
                                        type="text"
                                        size="small"
                                        icon={<CloseOutlined />}
                                        onClick={() => {
                                            setIsAddingProject(false);
                                            setNewProjectName("");
                                        }}
                                    />
                                </div>
                            </div>
                        ) : (
                            <Button
                                type="text"
                                icon={<PlusOutlined />}
                                onClick={() => setIsAddingProject(true)}
                                style={{
                                    height: 38,
                                    fontWeight: 600,
                                    color: "#44546f",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "flex-start",
                                    padding: 0,
                                }}
                            >
                                Add another project
                            </Button>
                        )}
                    </div>
                </div>
            ) : (
                <div style={{ background: "#fff", padding: "60px 20px", borderRadius: 12, textAlign: "center", border: "1px dashed #dfe1e6" }}>
                    <div style={{ fontSize: 32, marginBottom: 12 }}>📋</div>
                    <h3 style={{ fontSize: 18, fontWeight: 600 }}>Workspace View</h3>
                    <Button type="primary" style={{ background: "#D14E9A", borderColor: "#D14E9A", borderRadius: 6 }} onClick={() => setActiveTab("list")}>
                        Back to List
                    </Button>
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
               JIRA ISSUE MODAL DIALOG (Screenshots 2, 3, 4 Clone)
               ══════════════════════════════════════════════════════════════════ */}
            <Modal
                open={issueModalOpen}
                onCancel={() => setIssueModalOpen(false)}
                footer={null}
                width={1000}
                style={{ top: 30 }}
                styles={{ body: { padding: "18px 24px" } }}
                closable={false}
            >
                {selectedTask && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {/* Top Dialog Bar */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #f1f5f9", paddingBottom: 10 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span style={{ color: "#7c3aed", fontSize: 15 }}>⚡</span>
                                <span style={{ color: "#0c66e4", fontWeight: 700, fontSize: 14 }}>
                                    {selectedTask.sub_task_id || selectedTask.task_id}
                                </span>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <CloseOutlined style={{ cursor: "pointer", color: "#8590a2", fontSize: 16 }} onClick={() => setIssueModalOpen(false)} />
                            </div>
                        </div>

                        {/* Title and Action Buttons Header */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
                            <div style={{ flex: 1 }}>
                                {editingTitle ? (
                                    <div style={{ display: "flex", gap: 8 }}>
                                        <Input
                                            value={taskTitleValue}
                                            onChange={(e) => setTaskTitleValue(e.target.value)}
                                            onPressEnter={() => {
                                                handleUpdateTaskField(selectedTask.id, { task_name: taskTitleValue });
                                                setEditingTitle(false);
                                            }}
                                            style={{ fontSize: 20, fontWeight: 700, borderRadius: 6 }}
                                        />
                                        <Button
                                            type="primary"
                                            onClick={() => {
                                                handleUpdateTaskField(selectedTask.id, { task_name: taskTitleValue });
                                                setEditingTitle(false);
                                            }}
                                        >
                                            Save
                                        </Button>
                                    </div>
                                ) : (
                                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                        <span style={{ width: 18, height: 18, borderRadius: 4, background: "#9333ea", display: "inline-block" }} />
                                        <h2
                                            style={{
                                                fontSize: 22,
                                                fontWeight: 700,
                                                margin: 0,
                                                color: "#172b4d",
                                                cursor: canEditTask(selectedTask) ? "pointer" : "default",
                                            }}
                                            onClick={() => {
                                                if (canEditTask(selectedTask)) setEditingTitle(true);
                                            }}
                                            title={canEditTask(selectedTask) ? "Click to edit task title" : undefined}
                                        >
                                            {selectedTask.task_name}{" "}
                                            {canEditTask(selectedTask) && <EditOutlined style={{ fontSize: 14, color: "#94a3b8" }} />}
                                        </h2>
                                    </div>
                                )}
                            </div>

                            {/* Top Right Controls: Status Pill + Timer Action */}
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                {canUpdateTaskStatus(selectedTask) ? (
                                    <Dropdown menu={{ items: getStatusMenuItems(selectedTask) }} trigger={["click"]}>
                                        <button
                                            style={{
                                                background: normalizeStatus(selectedTask.task_status).bg,
                                                color: normalizeStatus(selectedTask.task_status).text,
                                                border: `1px solid ${normalizeStatus(selectedTask.task_status).border}`,
                                                padding: "5px 12px",
                                                borderRadius: 6,
                                                fontSize: 13,
                                                fontWeight: 600,
                                                cursor: "pointer",
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 6,
                                            }}
                                        >
                                            <span>{normalizeStatus(selectedTask.task_status).label}</span>
                                            <DownOutlined style={{ fontSize: 10 }} />
                                        </button>
                                    </Dropdown>
                                ) : (
                                    <span style={{ color: normalizeStatus(selectedTask.task_status).text, background: normalizeStatus(selectedTask.task_status).bg, border: `1px solid ${normalizeStatus(selectedTask.task_status).border}`, padding: "5px 12px", borderRadius: 6, fontSize: 13, fontWeight: 600 }}>
                                        {normalizeStatus(selectedTask.task_status).label}
                                    </span>
                                )}

                                {isTaskMine(selectedTask) && (
                                    selectedTask.task_status === "not_started" ? (
                                        <Button
                                            type="primary"
                                            icon={<PlayCircleOutlined />}
                                            disabled={!canCreateOrWork}
                                            onClick={() => handleStartTimer(selectedTask)}
                                            style={{ background: "#16a34a", borderColor: "#16a34a", borderRadius: 6 }}
                                        >
                                            Start Timer
                                        </Button>
                                    ) : selectedTask.task_status === "in_progress" ? (
                                        <Button
                                            icon={<PauseCircleOutlined />}
                                            disabled={!canCreateOrWork}
                                            onClick={() => {
                                                setPauseTarget(selectedTask);
                                                setPauseModalOpen(true);
                                            }}
                                            style={{ borderRadius: 6, color: "#b45309", borderColor: "#f59e0b" }}
                                        >
                                            Pause
                                        </Button>
                                    ) : ["paused", "rework_needed"].includes(selectedTask.task_status) ? (
                                        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                                            {activeBreakTimer?.taskId === selectedTask.id && (() => {
                                                const remaining = Math.max(0, Math.ceil((activeBreakTimer.startedAt + activeBreakTimer.durationSeconds * 1000 - timerClockNow) / 1000));
                                                const minutes = Math.floor(remaining / 60).toString().padStart(2, "0");
                                                const seconds = (remaining % 60).toString().padStart(2, "0");
                                                return <Tag color="orange" style={{ margin: 0 }}>Break {minutes}:{seconds}</Tag>;
                                            })()}
                                            <Button
                                                type="primary"
                                                icon={<PlayCircleOutlined />}
                                                disabled={!canCreateOrWork}
                                                onClick={() => handleResumeTimer(selectedTask)}
                                                style={{ background: "#16a34a", borderColor: "#16a34a", borderRadius: 6 }}
                                            >
                                                Resume
                                            </Button>
                                        </div>
                                    ) : null
                                )}
                            </div>
                        </div>

                        {/* Two-Column Dialog Body (Screenshots 2, 3, 4) */}
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 24, marginTop: 10 }}>
                            {/* LEFT COLUMN: Description, Attachments, Subtasks, Activity */}
                            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                                {/* 1. DESCRIPTION SECTION */}
                                <div>
                                    <div className="jira-dialog-section-header">
                                        <DownOutlined style={{ fontSize: 10 }} />
                                        <span>Description</span>
                                    </div>
                                    {editingDesc ? (
                                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                            <Input.TextArea
                                                rows={4}
                                                value={taskDescValue}
                                                onChange={(e) => setTaskDescValue(e.target.value)}
                                                placeholder="Add a more detailed description..."
                                                style={{ borderRadius: 6 }}
                                            />
                                            <div style={{ display: "flex", gap: 8 }}>
                                                <Button
                                                    type="primary"
                                                    size="small"
                                                    onClick={() => {
                                                        handleUpdateTaskField(selectedTask.id, { task_details: taskDescValue });
                                                        setEditingDesc(false);
                                                    }}
                                                >
                                                    Save
                                                </Button>
                                                <Button size="small" onClick={() => setEditingDesc(false)}>
                                                    Cancel
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div
                                            onClick={() => {
                                                if (canEditTask(selectedTask)) setEditingDesc(true);
                                            }}
                                            style={{
                                                background: "#f8fafc",
                                                padding: "10px 14px",
                                                borderRadius: 8,
                                                border: "1px solid #e2e8f0",
                                                fontSize: 13.5,
                                                color: taskDescValue ? "#1e293b" : "#94a3b8",
                                                cursor: canEditTask(selectedTask) ? "pointer" : "default",
                                                minHeight: 50,
                                            }}
                                            title={canEditTask(selectedTask) ? "Click to edit description" : undefined}
                                        >
                                            {taskDescValue || (canEditTask(selectedTask) ? "Add a description... (click to edit)" : "No description provided.")}
                                        </div>
                                    )}
                                </div>

                                {selectedTask.recurring_source && (
                                    <div style={{ padding: 14, border: "1px solid #dfe1e6", borderRadius: 8, background: "#fff" }}>
                                        <div style={{ fontSize: 14, fontWeight: 700, color: "#172b4d", marginBottom: 12 }}>Recurring Schedule</div>
                                        {scheduleLoading || !scheduleDefinition ? (
                                            <Spin size="small" />
                                        ) : (
                                            <div style={{ display: "flex", flexDirection: "column", gap: 14, opacity: scheduleDefinition.is_active ? 1 : 0.65 }}>
                                                {!scheduleDefinition.is_active && <Tag color="default" style={{ width: "fit-content", margin: 0 }}>Schedule stopped</Tag>}
                                                <div>
                                                    <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 7 }}>REPEAT ON</div>
                                                    <Checkbox.Group
                                                        disabled={!isAdminUser || scheduleSaving || !scheduleDefinition.is_active}
                                                        value={scheduleDefinition.weekdays}
                                                        options={WEEKDAY_OPTIONS}
                                                        onChange={(values) => updateRecurringSchedule({ weekdays: values })}
                                                        style={{ display: "flex", flexWrap: "wrap", gap: 8 }}
                                                    />
                                                </div>
                                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                                    <div>
                                                        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 5 }}>START DATE</div>
                                                        <DatePicker
                                                            disabled={!isAdminUser || scheduleSaving || !scheduleDefinition.is_active}
                                                            disabledDate={(date) => date.isBefore(dayjs(), "day")}
                                                            value={scheduleDefinition.start_date ? dayjs(scheduleDefinition.start_date) : null}
                                                            format="DD MMM YYYY"
                                                            onChange={(date) => date && updateRecurringSchedule({ start_date: date.format("YYYY-MM-DD") })}
                                                            style={{ width: "100%" }}
                                                        />
                                                    </div>
                                                    <div>
                                                        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 5 }}>END DATE (OPTIONAL)</div>
                                                        <DatePicker
                                                            allowClear
                                                            disabled={!isAdminUser || scheduleSaving || !scheduleDefinition.is_active}
                                                            value={scheduleDefinition.end_date ? dayjs(scheduleDefinition.end_date) : null}
                                                            format="DD MMM YYYY"
                                                            placeholder="Ongoing"
                                                            onChange={(date) => updateRecurringSchedule({ end_date: date ? date.format("YYYY-MM-DD") : null })}
                                                            style={{ width: "100%" }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {isAdminUser && activeTab === "review" && (
                                    <div style={{ padding: 14, borderRadius: 8, border: "1px solid #bfdbfe", background: "#eff6ff" }}>
                                        <div style={{ fontSize: 13, fontWeight: 700, color: "#1e3a8a", marginBottom: 10 }}>Employee Submission</div>
                                        {selectedTask.task_sheet_link && (
                                            <div style={{ marginBottom: selectedTask.employee_remarks ? 10 : 0, fontSize: 13 }}>
                                                <strong>Task Sheet / PR Link: </strong>
                                                {selectedTask.task_sheet_link.startsWith("http://") || selectedTask.task_sheet_link.startsWith("https://") ? (
                                                    <a href={selectedTask.task_sheet_link} target="_blank" rel="noreferrer">Open submission link</a>
                                                ) : selectedTask.task_sheet_link}
                                            </div>
                                        )}
                                        {selectedTask.employee_remarks && (
                                            <div style={{ fontSize: 13, color: "#334155", whiteSpace: "pre-wrap" }}>
                                                <strong>Employee Remarks: </strong>{selectedTask.employee_remarks}
                                            </div>
                                        )}
                                        {!selectedTask.task_sheet_link && !selectedTask.employee_remarks && (
                                            <div style={{ color: "#64748b", fontSize: 12 }}>No link or remarks were included. Review any attachments below.</div>
                                        )}
                                    </div>
                                )}

                                {/* 2. ATTACHMENTS SECTION */}
                                <div>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                                        <div className="jira-dialog-section-header" style={{ margin: 0 }}>
                                            <DownOutlined style={{ fontSize: 10 }} />
                                            <span>Attachments</span>
                                            <span style={{ background: "#f1f2f4", padding: "1px 8px", borderRadius: 10, fontSize: 11 }}>
                                                {(selectedTask.attachments || []).length}
                                            </span>
                                        </div>
                                        {canEditTask(selectedTask) && (
                                            <Upload
                                                showUploadList={false}
                                                accept=".png,.jpg,.jpeg,.gif,.webp,.svg,.bmp,.pdf,.docx,.doc,.ppt,.pptx,.xls,.xlsx,.csv,.txt"
                                                beforeUpload={(file) => {
                                                    const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
                                                    const videoExts = [".mp4", ".mov", ".avi", ".mkv", ".wmv", ".flv", ".webm", ".m4v", ".3gp"];
                                                    if (videoExts.includes(ext)) {
                                                        message.error("Video files are not allowed. Only images, docx, ppt, pdf, and excel files are supported.");
                                                        return Upload.LIST_IGNORE;
                                                    }
                                                    return true;
                                                }}
                                                customRequest={async ({ file, onSuccess, onError }) => {
                                                    const formData = new FormData();
                                                    const rawFile = (file as any).originFileObj || file;
                                                    formData.append("attachments", rawFile, (rawFile as any).name || (file as any).name || "attachment");
                                                    try {
                                                        const res = await fetch(`${BASE_URL}/api/tasks/${selectedTask.id}/attachments/`, {
                                                            method: "POST",
                                                            headers: { ...authHeaders() },
                                                            body: formData,
                                                        });
                                                        if (res.ok) {
                                                            const atts = await res.json();
                                                            setSelectedTask({ ...selectedTask, attachments: atts });
                                                            message.success("Attachment uploaded successfully");
                                                            onSuccess?.("ok");
                                                            fetchTasks();
                                                        } else {
                                                            const errText = await res.text();
                                                            let errDetail = "";
                                                            try {
                                                                const errJson = JSON.parse(errText);
                                                                errDetail = errJson.detail || errJson.message || "";
                                                            } catch {
                                                                const match = errText.match(/<pre class="exception_value">([\s\S]*?)<\/pre>/i) || errText.match(/<title>([\s\S]*?)<\/title>/i);
                                                                if (match) {
                                                                    errDetail = match[1].replace(/&#x27;/g, "'").replace(/<[^>]+>/g, "").trim();
                                                                } else {
                                                                    errDetail = `Upload failed (${res.status} ${res.statusText})`;
                                                                }
                                                            }
                                                            message.error(errDetail || "Failed to upload attachment");
                                                            onError?.(new Error("upload failed"));
                                                        }
                                                    } catch {
                                                        message.error("Network error uploading attachment");
                                                        onError?.(new Error("upload failed"));
                                                    }
                                                }}
                                            >
                                                <Button size="small" icon={<UploadOutlined />} style={{ borderRadius: 6, fontSize: 12 }}>
                                                    Add Attachment
                                                </Button>
                                            </Upload>
                                        )}
                                    </div>

                                    {/* Attachments List Table */}
                                    <div style={{ background: "#fff", border: "1px solid #dfe1e6", borderRadius: 8, overflow: "hidden" }}>
                                        <div style={{ display: "flex", gap: 8, padding: "8px 12px", background: "#f8fafc", borderBottom: "1px solid #dfe1e6" }}>
                                            {(["All", "Images", "Documents"] as const).map((cat) => (
                                                <button
                                                    key={cat}
                                                    onClick={() => setAttachmentCategory(cat)}
                                                    style={{
                                                        background: attachmentCategory === cat ? "#eff6ff" : "transparent",
                                                        border: attachmentCategory === cat ? "1px solid #bfdbfe" : "none",
                                                        color: attachmentCategory === cat ? "#1d4ed8" : "#64748b",
                                                        borderRadius: 12,
                                                        padding: "2px 10px",
                                                        fontSize: 11,
                                                        fontWeight: 600,
                                                        cursor: "pointer",
                                                    }}
                                                >
                                                    {cat}
                                                </button>
                                            ))}
                                        </div>

                                        <div style={{ padding: "8px 12px" }}>
                                            {(() => {
                                                const isImageFile = (name: string) => /\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(name);
                                                const isDocFile = (name: string) => /\.(pdf|docx|doc|ppt|pptx|xls|xlsx|csv|txt)$/i.test(name);
                                                const allAtts = selectedTask.attachments || [];
                                                const filteredAtts = allAtts.filter((att) => {
                                                    const fname = att.name || att.file || "";
                                                    if (attachmentCategory === "Images") return isImageFile(fname);
                                                    if (attachmentCategory === "Documents") return isDocFile(fname);
                                                    return true;
                                                });

                                                if (filteredAtts.length === 0) {
                                                    return (
                                                        <div style={{ color: "#94a3b8", fontSize: 12, padding: "10px 0", textAlign: "center" }}>
                                                            No {attachmentCategory === "All" ? "" : attachmentCategory.toLowerCase()} attachments yet.
                                                        </div>
                                                    );
                                                }

                                                return filteredAtts.map((att) => {
                                                    const fileUrl = getAttachmentUrl(att.file);
                                                    const isImg = isImageFile(att.name || att.file || "");
                                                    return (
                                                        <div
                                                            key={att.id}
                                                            style={{
                                                                display: "flex",
                                                                justifyContent: "space-between",
                                                                alignItems: "center",
                                                                padding: "8px 0",
                                                                borderBottom: "1px solid #f1f5f9",
                                                            }}
                                                        >
                                                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                                                {isImg ? (
                                                                    <img
                                                                        src={fileUrl}
                                                                        alt={att.name || "attachment"}
                                                                        style={{
                                                                            width: 32,
                                                                            height: 32,
                                                                            objectFit: "cover",
                                                                            borderRadius: 4,
                                                                            border: "1px solid #e2e8f0",
                                                                            cursor: "pointer",
                                                                        }}
                                                                        onClick={() => previewAttachmentFile(att.id, selectedTask.id)}
                                                                    />
                                                                ) : (
                                                                    <PaperClipOutlined style={{ color: "#0c66e4", fontSize: 16 }} />
                                                                )}
                                                                <a href={fileUrl} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 500, color: "#0c66e4" }}>
                                                                    {att.name || "Attachment"}
                                                                </a>
                                                            </div>
                                                            <div style={{ display: "flex", alignItems: "center", gap: 16, color: "#64748b", fontSize: 12 }}>
                                                                <span>{att.uploaded_at ? dayjs(att.uploaded_at).format("MMM DD, YYYY") : "Today"}</span>
                                                                <span>{att.size ? `${Math.round(att.size / 1024)} KB` : "File"}</span>
                                                                <a
                                                                    href={fileUrl}
                                                                    download={att.name || "download"}
                                                                    onClick={(event) => {
                                                                        event.preventDefault();
                                                                        void downloadAttachmentFile(fileUrl, att.name || "attachment", att.id);
                                                                    }}
                                                                    style={{
                                                                        display: "inline-flex",
                                                                        alignItems: "center",
                                                                        gap: 4,
                                                                        color: "#0c66e4",
                                                                        fontWeight: 600,
                                                                        fontSize: 11.5,
                                                                        background: "#f0f7ff",
                                                                        padding: "3px 8px",
                                                                        borderRadius: 6,
                                                                        textDecoration: "none",
                                                                    }}
                                                                >
                                                                    <DownloadOutlined /> Download
                                                                </a>
                                                            </div>
                                                        </div>
                                                    );
                                                });
                                            })()}
                                        </div>
                                    </div>
                                </div>

                                {/* 4. ACTIVITY, COMMENTS & REQUEST SECTION */}
                                <div>
                                    <div className="jira-dialog-section-header">
                                        <span>Activity</span>
                                    </div>
                                    <div style={{ display: "flex", gap: 6, borderBottom: "1px solid #dfe1e6", marginBottom: 14 }}>
                                        <button
                                            className={`jira-dialog-tab ${activityTab === "comments" ? "active" : ""}`}
                                            type="button"
                                            onClick={() => setActivityTab("comments")}
                                        >
                                            Comments
                                        </button>
                                        <button
                                            className={`jira-dialog-tab ${activityTab === "request" ? "active" : ""}`}
                                            type="button"
                                            onClick={() => setActivityTab("request")}
                                        >
                                            Request
                                            {requestCount > 0 && (
                                                <span
                                                    style={{
                                                        marginLeft: 6,
                                                        background: activityTab === "request" ? "#fdf2f8" : "#f1f5f9",
                                                        color: activityTab === "request" ? "#D14E9A" : "#64748b",
                                                        padding: "1px 7px",
                                                        borderRadius: 10,
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                    }}
                                                >
                                                    {requestCount}
                                                </span>
                                            )}
                                        </button>
                                    </div>

                                    {activityTab === "comments" && (
                                        <>
                                            {/* Add a Comment Input Box */}
                                            <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
                                                <div
                                                    style={{
                                                        width: 28,
                                                        height: 28,
                                                        borderRadius: "50%",
                                                        background: "#0052cc",
                                                        color: "#fff",
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    {(user?.name?.trim()?.[0] || "U").toUpperCase()}
                                                </div>
                                                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                                                    <Input.TextArea
                                                        rows={2}
                                                        placeholder="Add a comment..."
                                                        value={commentText}
                                                        onChange={(e) => setCommentText(e.target.value)}
                                                        style={{ borderRadius: 8 }}
                                                    />
                                                    {/* Quick comment suggestion chips (Screenshot 4 clone) */}
                                                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                                                        {["Status update...", "Thanks...", "Agree..."].map((chip) => (
                                                            <button
                                                                key={chip}
                                                                onClick={() => setCommentText(chip.replace("...", ""))}
                                                                style={{
                                                                    background: "#f1f2f4",
                                                                    border: "none",
                                                                    borderRadius: 12,
                                                                    padding: "3px 10px",
                                                                    fontSize: 11,
                                                                    color: "#44546f",
                                                                    cursor: "pointer",
                                                                }}
                                                            >
                                                                {chip}
                                                            </button>
                                                        ))}
                                                        <Button
                                                            type="primary"
                                                            size="small"
                                                            onClick={handleAddComment}
                                                            disabled={!commentText.trim()}
                                                            style={{ marginLeft: "auto", background: "#D14E9A", borderColor: "#D14E9A", borderRadius: 6 }}
                                                        >
                                                            Save
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Comments & Activity Timeline */}
                                            {commentsLoading ? (
                                                <Spin size="small" />
                                            ) : commentsList.length > 0 ? (
                                                commentsList.map((comm) => (
                                                    <div key={comm.id} style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                                                        <div
                                                            style={{
                                                                width: 26,
                                                                height: 26,
                                                                borderRadius: "50%",
                                                                background: getAvatarColor(comm.actor).bg,
                                                                color: "#fff",
                                                                display: "flex",
                                                                alignItems: "center",
                                                                justifyContent: "center",
                                                                fontSize: 10,
                                                                fontWeight: 700,
                                                                flexShrink: 0,
                                                            }}
                                                        >
                                                            {getInitials(comm.actor)}
                                                        </div>
                                                        <div>
                                                            <div style={{ fontSize: 12, fontWeight: 700, color: "#1e293b" }}>
                                                                {comm.actor}{" "}
                                                                <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 400 }}>
                                                                    {dayjs(comm.created_at).format("MMM DD, YYYY h:mm A")}
                                                                </span>
                                                            </div>
                                                            <div style={{ fontSize: 13, color: "#334155", marginTop: 2 }}>{comm.text}</div>
                                                        </div>
                                                    </div>
                                                ))
                                            ) : (
                                                <div style={{ color: "#94a3b8", fontSize: 12, fontStyle: "italic" }}>
                                                    No comments yet. Add one above!
                                                </div>
                                            )}
                                        </>
                                    )}
                                    <div style={{ display: activityTab === "request" ? "block" : "none" }}>
                                        <TaskRequestPanel
                                            taskId={selectedTask.id}
                                            active={issueModalOpen && activityTab === "request"}
                                            initialSubTab={requestSubTab}
                                            onCountsChange={(sent, received) => setRequestCount(sent + received)}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* RIGHT SIDEBAR: DETAILS (Screenshots 2, 3, 4 Clone) */}
                            <div
                                style={{
                                    borderLeft: "1px solid #f1f5f9",
                                    paddingLeft: 20,
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 16,
                                    pointerEvents: canEditTask(selectedTask) ? "auto" : "none",
                                }}
                            >
                                <div style={{ fontSize: 12, fontWeight: 700, color: "#626f86", display: "flex", justifyContent: "space-between" }}>
                                    <span>Details</span>
                                    <SettingOutlined />
                                </div>
                                {!canEditTask(selectedTask) && (
                                    <div style={{ fontSize: 11, color: "#8a94a6", marginTop: -10 }}>
                                        Only the task creator can edit these details.
                                    </div>
                                )}

                                {/* Shared tasks have no single assigned_to value; show every person and their own hours. */}
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 4 }}>
                                        {selectedTask.assignees && selectedTask.assignees.length > 1 ? "Assignees" : "Assignee"}
                                    </div>
                                    {selectedTask.assignees && selectedTask.assignees.length > 1 ? (
                                        <div style={{ display: "flex", flexDirection: "column", gap: 7, border: "1px solid #e2e8f0", borderRadius: 7, padding: 10, background: "#fff" }}>
                                            {selectedTask.assignees.map((assignee) => {
                                                const selectedAssignment = selectedTask.assignment_id != null && selectedTask.assignment_id === assignee.id;
                                                const colors = getAvatarColor(assignee.name);
                                                return (
                                                    <div key={assignee.id} style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between", background: selectedAssignment ? "#fdf2f8" : "transparent", borderRadius: 5, padding: selectedAssignment ? "4px 6px" : "4px 0" }}>
                                                        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "#172b4d", fontSize: 12, fontWeight: selectedAssignment ? 600 : 500 }}>
                                                            <span style={{ width: 22, height: 22, borderRadius: "50%", background: colors.bg, color: colors.text, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700 }}>{getInitials(assignee.name)}</span>
                                                            {assignee.name}
                                                        </span>
                                                        <span style={{ color: "#64748b", fontSize: 11, whiteSpace: "nowrap" }}>{Number(assignee.allotted_time || 0).toFixed(2)} hrs</span>
                                                    </div>
                                                );
                                            })}
                                            <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 7, display: "flex", justifyContent: "space-between", color: "#334155", fontSize: 11, fontWeight: 700 }}>
                                                <span>Total allotted</span>
                                                <span>{Number(selectedTask.allotted_time || 0).toFixed(2)} hrs</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <Select
                                            value={selectedTask.assigned_to || undefined}
                                            disabled={!canEditTask(selectedTask)}
                                            placeholder="Unassigned"
                                            allowClear
                                            onChange={(val) => handleReassign(selectedTask, val || null)}
                                            style={{ width: "100%" }}
                                            options={[
                                                { value: 0, label: "?? Unassigned" },
                                                ...employees.map((e) => ({
                                                    value: e.id,
                                                    label: `${getInitials(e.name)} ${employeeOptionLabel(e)}${isTaskMine(selectedTask) && e.id === selectedTask.assigned_to ? " (me)" : ""}`,
                                                })),
                                                ...(selectedTask.assigned_to && !employees.some((e) => e.id === selectedTask.assigned_to) ? [{
                                                    value: selectedTask.assigned_to,
                                                    label: `${selectedTask.assigned_to_name || `Employee ${selectedTask.assigned_to}`}${isTaskMine(selectedTask) ? " (me)" : ""}`,
                                                }] : []),
                                            ]}
                                        />
                                    )}
                                </div>

                                {/* Priority */}
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 4 }}>Priority</div>
                                    <Select
                                        value={selectedTask.priority}
                                        onChange={(val) => handleUpdateTaskField(selectedTask.id, { priority: val })}
                                        style={{ width: "100%" }}
                                        options={[
                                            { value: "high", label: "High" },
                                            { value: "medium", label: "Medium" },
                                            { value: "low", label: "Low" },
                                        ]}
                                    />
                                </div>

                                {/* SCREENSHOT 2: ALLOTTED TIME */}
                                <div>
                                    <div style={{ marginBottom: 4 }}>
                                        <span style={{ fontWeight: 700, fontSize: 11, letterSpacing: "0.5px", color: "#334155", textTransform: "uppercase" }}>
                                            <span style={{ color: "#ef4444", marginRight: 3 }}>*</span>ALLOTTED TIME
                                        </span>
                                    </div>
                                    <div style={{ display: "flex", gap: 8 }}>
                                        <InputNumber
                                            min={0}
                                            step={1}
                                            placeholder="0"
                                            addonAfter="hrs"
                                            value={Math.floor(Number(selectedTask.allotted_time || 0))}
                                            onChange={(h) => {
                                                const currentMinutes = Math.round((Number(selectedTask.allotted_time || 0) % 1) * 60);
                                                const newHours = Number(h || 0);
                                                const totalM = newHours * 60 + currentMinutes;
                                                const newAllotted = Math.round((totalM / 60.0) * 100) / 100;
                                                const patch: Record<string, any> = { allotted_time: newAllotted };
                                                if (selectedTask.start_date && totalM > 0) {
                                                    const target = dayjs(selectedTask.start_date).add(totalM, "minute");
                                                    patch.due_date = target.format("YYYY-MM-DD");
                                                    patch.due_time = target.format("HH:mm:ss");
                                                }
                                                handleUpdateTaskField(selectedTask.id, patch);
                                            }}
                                            style={{ width: "50%" }}
                                        />
                                        <InputNumber
                                            min={0}
                                            max={59}
                                            step={5}
                                            placeholder="0"
                                            addonAfter="mins"
                                            value={Math.round((Number(selectedTask.allotted_time || 0) % 1) * 60)}
                                            onChange={(m) => {
                                                const currentHours = Math.floor(Number(selectedTask.allotted_time || 0));
                                                const newMins = Number(m || 0);
                                                const totalM = currentHours * 60 + newMins;
                                                const newAllotted = Math.round((totalM / 60.0) * 100) / 100;
                                                const patch: Record<string, any> = { allotted_time: newAllotted };
                                                if (selectedTask.start_date && totalM > 0) {
                                                    const target = dayjs(selectedTask.start_date).add(totalM, "minute");
                                                    patch.due_date = target.format("YYYY-MM-DD");
                                                    patch.due_time = target.format("HH:mm:ss");
                                                }
                                                handleUpdateTaskField(selectedTask.id, patch);
                                            }}
                                            style={{ width: "50%" }}
                                        />
                                    </div>
                                </div>

                                {!selectedTask.is_recurring && <>
                                {/* SCREENSHOT 3: START DATE */}
                                <div>
                                    <div style={{ marginBottom: 4 }}>
                                        <span style={{ fontWeight: 700, fontSize: 11, letterSpacing: "0.5px", color: "#334155", textTransform: "uppercase" }}>
                                            <span style={{ color: "#ef4444", marginRight: 3 }}>*</span>START DATE
                                        </span>
                                    </div>
                                    <DatePicker
                                        value={selectedTask.start_date ? dayjs(selectedTask.start_date) : null}
                                        format="DD MMM YYYY"
                                        onChange={(_d, ds) => {
                                            const dateStr = typeof ds === "string" && ds ? dayjs(_d).format("YYYY-MM-DD") : null;
                                            const patch: Record<string, any> = { start_date: dateStr };
                                            const totalM = Math.round(Number(selectedTask.allotted_time || 0) * 60);
                                            if (dateStr && totalM > 0) {
                                                const target = dayjs(_d).add(totalM, "minute");
                                                patch.due_date = target.format("YYYY-MM-DD");
                                                patch.due_time = target.format("HH:mm:ss");
                                            }
                                            handleUpdateTaskField(selectedTask.id, patch);
                                        }}
                                        style={{ width: "100%", borderRadius: 6 }}
                                    />
                                </div>

                                {/* SCREENSHOT 3: DUE DATE */}
                                <div>
                                    <div style={{ marginBottom: 4 }}>
                                        <span style={{ fontWeight: 700, fontSize: 11, letterSpacing: "0.5px", color: "#334155", textTransform: "uppercase" }}>
                                            <span style={{ color: "#ef4444", marginRight: 3 }}>*</span>DUE DATE
                                        </span>
                                    </div>
                                    <DatePicker
                                        value={selectedTask.due_date ? dayjs(selectedTask.due_date) : null}
                                        format="DD MMM YYYY"
                                        placeholder="Select date"
                                        onChange={(_d, ds) =>
                                            handleUpdateTaskField(selectedTask.id, {
                                                due_date: typeof ds === "string" && ds ? dayjs(_d).format("YYYY-MM-DD") : null,
                                            })
                                        }
                                        style={{ width: "100%", borderRadius: 6 }}
                                    />
                                </div>

                                {/* SCREENSHOT 3: DEADLINE TIME */}
                                <div>
                                    <div style={{ marginBottom: 4 }}>
                                        <span style={{ fontWeight: 700, fontSize: 11, letterSpacing: "0.5px", color: "#334155", textTransform: "uppercase" }}>
                                            DEADLINE TIME
                                        </span>
                                    </div>
                                    <TimePicker
                                        value={selectedTask.due_time ? dayjs(selectedTask.due_time, ["HH:mm:ss", "HH:mm", "hh:mm A", "hh:mmA"]) : null}
                                        format="hh:mm A"
                                        use12Hours
                                        placeholder="e.g. 03:00 PM"
                                        onChange={(_t) =>
                                            handleUpdateTaskField(selectedTask.id, {
                                                due_time: _t ? _t.format("HH:mm:ss") : null,
                                            })
                                        }
                                        style={{ width: "100%", borderRadius: 6 }}
                                    />
                                </div>
                                </>}

                                {/* Reporter */}
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 4 }}>Reporter</div>
                                    {canEditTask(selectedTask) && reporters.length > 0 ? (
                                        <Select
                                            value={
                                                selectedTask.reporter_key ||
                                                (selectedTask.assigned_by_admin
                                                    ? `admin_${selectedTask.assigned_by_admin}`
                                                    : reporters.find((r) => r.name?.toLowerCase() === (selectedTask.assigned_by_name || "").toLowerCase())?.key)
                                            }
                                            onChange={(val) => {
                                                const repObj = reporters.find((r) => r.key === val);
                                                handleUpdateTaskField(selectedTask.id, {
                                                    reporter: val,
                                                    assigned_by_name: repObj ? repObj.name : selectedTask.assigned_by_name,
                                                    reporter_key: val,
                                                });
                                            }}
                                            placeholder="Select reporter"
                                            style={{ width: "100%" }}
                                            options={reporters.map((r) => ({
                                                value: r.key,
                                                label: reporterOptionLabel(r),
                                            }))}
                                        />
                                    ) : (
                                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                            {selectedTask.assigned_by_name ? <>
                                            <div
                                                style={{
                                                    width: 22,
                                                    height: 22,
                                                    borderRadius: "50%",
                                                    background: "#0052cc",
                                                    color: "#fff",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    fontSize: 10,
                                                    fontWeight: 700,
                                                }}
                                            >
                                                {getInitials(selectedTask.assigned_by_name)}
                                            </div>
                                            <span style={{ fontSize: 13, fontWeight: 500 }}>
                                                {selectedTask.assigned_by_name}
                                            </span>
                                            </> : <span style={{ color: "#94a3b8" }}>Not set</span>}
                                        </div>
                                    )}
                                </div>

                                {/* Time Tracking */}
                                <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: 12 }}>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 6 }}>
                                        Time Tracking
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                                        <span>Logged: <b>{formatDuration(selectedTask.total_time_taken ?? 0)}</b></span>
                                        <span>Allotted: <b>{formatDuration(selectedTask.allotted_time)}</b></span>
                                    </div>
                                    <Progress
                                        percent={
                                            selectedTask.allotted_time
                                                ? Math.min(
                                                      100,
                                                      Math.round(
                                                          (Number(selectedTask.total_time_taken || 0) /
                                                              Number(selectedTask.allotted_time)) *
                                                              100
                                                      )
                                                  )
                                                : 0
                                        }
                                        size={["100%", 6]}
                                        strokeColor="#0c66e4"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>

            {/* ── PAUSE MODAL (Task Pause Concept) ── */}
            <PauseTaskModal
                open={pauseModalOpen}
                task={pauseTarget}
                onClose={() => setPauseModalOpen(false)}
                onSuccess={(pauseData) => {
                    const breakDuration = Number(pauseData?.break_duration_minutes || 0) * 60;
                    const breakStartedAt = pauseData?.start_time ? Date.parse(pauseData.start_time) : NaN;
                    const isTimedBreak = pauseData?.pause_type === "break" && pauseTarget && breakDuration > 0 && Number.isFinite(breakStartedAt);
                    const breakIsRunning = !!isTimedBreak && Date.now() < breakStartedAt + breakDuration * 1000;
                    if (pauseTarget) {
                        setTasks((prev) => prev.map((task) => task.id === pauseTarget.id ? { ...task, task_status: "paused" } : task));
                        setSelectedTask((current) => current?.id === pauseTarget.id ? { ...current, task_status: "paused" } : current);
                    }
                    setActiveBreakTimer(breakIsRunning && pauseTarget
                        ? { taskId: pauseTarget.id, startedAt: breakStartedAt, durationSeconds: breakDuration }
                        : null);
                    setTimerClockNow(Date.now());
                    setActiveTimerTaskId(breakIsRunning && pauseTarget ? pauseTarget.id : null);
                    setPauseTarget(null);
                    fetchTasks();
                }}
            />
            {/* ── SUBMIT MODAL (Task Submit Concept) ── */}
            <Modal
                title={
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <CheckCircleOutlined style={{ color: "#16a34a" }} />
                        <span>{submitTarget && ["submitted", "resubmitted"].includes(submitTarget.task_status) ? "Resubmit Deliverable" : "Submit Deliverable"}: {submitTarget?.sub_task_id || submitTarget?.task_id}</span>
                    </div>
                }
                open={submitModalOpen}
                onCancel={() => setSubmitModalOpen(false)}
                onOk={handleConfirmSubmit}
                okButtonProps={{ disabled: !canCreateOrWork }}
                okText={submitTarget && ["submitted", "resubmitted"].includes(submitTarget.task_status) ? "Resubmit Task" : "Submit Task"}
            >
                <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 10 }}>
                    <div style={{ fontSize: 12, color: "#d9468f", fontWeight: 600 }}>
                        Add at least one item before submitting: a task link, remarks, or an attachment.
                    </div>
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                            Task Sheet / PR Link <span style={{ color: "#94a3b8", fontWeight: 400 }}>(Optional)</span>
                        </div>
                        <Input
                            type="url"
                            placeholder="Optional: https://github.com/... or Google Drive link"
                            value={submitSheetLink}
                            onChange={(e) => setSubmitSheetLink(e.target.value)}
                            allowClear
                        />
                    </div>
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                            Remarks <span style={{ color: "#94a3b8", fontWeight: 400 }}>(Optional)</span>
                        </div>
                        <Input.TextArea
                            rows={3}
                            placeholder="Optional: Add submission notes..."
                            value={submitRemarks}
                            onChange={(e) => setSubmitRemarks(e.target.value)}
                        />
                    </div>
                    {existingSubmitAttachments.length > 0 && (
                        <div>
                            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Existing Attachments</div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                {existingSubmitAttachments.map((attachment) => {
                                    const canRemove = !attachment.is_creation_attachment && attachment.uploaded_by === myId;
                                    return (
                                        <div key={attachment.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "6px 8px", border: "1px solid #e2e8f0", borderRadius: 6 }}>
                                            <a href={getAttachmentUrl(attachment.file)} target="_blank" rel="noreferrer" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                {attachment.name || "Attachment"}
                                            </a>
                                            {canRemove ? (
                                                <Button
                                                    type="text"
                                                    danger
                                                    size="small"
                                                    icon={<CloseOutlined />}
                                                    aria-label={`Remove ${attachment.name || "attachment"}`}
                                                    onClick={() => {
                                                        setDeletedSubmitAttachmentIds((ids) => ids.includes(attachment.id) ? ids : [...ids, attachment.id]);
                                                        setExistingSubmitAttachments((items) => items.filter((item) => item.id !== attachment.id));
                                                    }}
                                                >
                                                    Remove
                                                </Button>
                                            ) : <span style={{ color: "#94a3b8", fontSize: 11 }}>Not removable</span>}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                            Screenshots / Attachments <span style={{ color: "#94a3b8", fontWeight: 400 }}>(Optional - Images, Screenshots, PPT, DOCX, Excel, PDF)</span>
                        </div>
                        <Upload
                            multiple
                            accept=".png,.jpg,.jpeg,.gif,.webp,.svg,.bmp,.pdf,.docx,.doc,.ppt,.pptx,.xls,.xlsx,.csv,.txt"
                            beforeUpload={(file) => {
                                const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
                                const videoExts = [".mp4", ".mov", ".avi", ".mkv", ".wmv", ".flv", ".webm", ".m4v", ".3gp"];
                                if (videoExts.includes(ext)) {
                                    message.error("Video files are not allowed. Only screenshots, docx, ppt, pdf, and excel files are supported.");
                                    return Upload.LIST_IGNORE;
                                }
                                return false;
                            }}
                            fileList={submitFiles}
                            onChange={({ fileList }) => {
                                const valid = fileList.filter((f) => {
                                    const ext = f.name.substring(f.name.lastIndexOf(".")).toLowerCase();
                                    return ![".mp4", ".mov", ".avi", ".mkv", ".wmv", ".flv", ".webm", ".m4v", ".3gp"].includes(ext);
                                });
                                setSubmitFiles(valid);
                            }}
                        >
                            <Button icon={<UploadOutlined />}>Upload Screenshots / Files</Button>
                        </Upload>
                    </div>
                </div>
            </Modal>

            {/* ── ASK AI COPILOT MODAL ── */}
            <Modal
                title={
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span>✨</span>
                        <span style={{ fontWeight: 700, color: "#4338ca" }}>Jira AI Copilot</span>
                    </div>
                }
                open={aiModalOpen}
                onCancel={() => setAiModalOpen(false)}
                footer={null}
                width={500}
            >
                <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 6 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {["Summarize project status", "Identify high priority items", "Check blockers"].map((prompt) => (
                            <button
                                key={prompt}
                                onClick={() => {
                                    setAiQuestion(prompt);
                                    handleAskAI(prompt);
                                }}
                                style={{
                                    background: "#f0f7ff",
                                    border: "1px solid #bfdbfe",
                                    color: "#1d4ed8",
                                    borderRadius: 14,
                                    padding: "3px 10px",
                                    fontSize: 12,
                                    cursor: "pointer",
                                }}
                            >
                                {prompt}
                            </button>
                        ))}
                    </div>

                    <div style={{ minHeight: 120, background: "#f8fafc", padding: 14, borderRadius: 8, border: "1px solid #e2e8f0" }}>
                        {aiThinking ? (
                            <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#6366f1" }}>
                                <Spin size="small" /> Analyzing work items...
                            </div>
                        ) : aiResponse ? (
                            <div style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-line" }}>{aiResponse}</div>
                        ) : (
                            <div style={{ color: "#94a3b8", fontSize: 12, textAlign: "center", padding: "20px 0" }}>
                                Ask AI about velocity, team distribution, or status breakdown.
                            </div>
                        )}
                    </div>

                    <div style={{ display: "flex", gap: 8 }}>
                        <Input
                            placeholder="Ask about this project..."
                            value={aiQuestion}
                            onChange={(e) => setAiQuestion(e.target.value)}
                            onPressEnter={() => handleAskAI()}
                        />
                        <Button type="primary" onClick={() => handleAskAI()} style={{ background: "#4338ca" }}>
                            Ask
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* ── CREATE TASK MODAL (Screenshots 2 & 3 Inputs) ── */}
            <Modal
                title={
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 18, color: "#D14E9A" }}>✦</span>
                        <span style={{ fontWeight: 700, fontSize: 16 }}>{interTeamView ? "Create Inter-Team Task" : mode === "recurring" ? "Create Recurring Task" : "Create Task"}</span>
                    </div>
                }
                open={createTaskModalOpen}
                onCancel={() => {
                    setCreateTaskModalOpen(false);
                    createTaskForm.resetFields();
                    setMultiAssigneeEnabled(false);
                    setAssigneeHours({});
                    setInterTeamSeriesCount(1);
                    setAdopsFlowEnabled(false);
                    setAdopsProjectCount(1);
                    setAdopsSeriesCounts([1]);
                }}
                footer={null}
                width={interTeamView ? 1320 : 650}
                destroyOnClose
                centered
                styles={{ body: { padding: "18px 24px", maxHeight: interTeamView ? "calc(100vh - 180px)" : undefined, overflowY: interTeamView ? "auto" : undefined } }}
            >
                <Form
                    form={createTaskForm}
                    layout="vertical"
                    onFinish={handleCreateTaskSubmit}
                    initialValues={{
                        priority: "medium",
                        allotted_hours: 0,
                        allotted_minutes: 0,
                        department: department.name,
                        project_name: project?.project_name || "",
                        reporter: undefined,
                        recurring_start_date: dayjs(),
                    }}
                    style={{ marginTop: 14 }}
                >
                    {interTeamView ? (
                        <>
                            <div style={{ marginBottom: 14 }}>
                                <Checkbox checked={adopsFlowEnabled} onChange={(event) => setAdopsFlowEnabled(event.target.checked)} style={{ color: "#1e293b", fontWeight: 600 }}>Adops Team Flow</Checkbox>
                            </div>
                            {adopsFlowEnabled ? (
                                <>
                                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                                        <span style={{ fontWeight: 700, fontSize: 11.5, color: "#1e293b" }}>NUMBER OF PROJECTS</span>
                                        <InputNumber min={1} max={20} precision={0} value={adopsProjectCount} onChange={(value) => {
                                            const count = Math.max(1, Math.min(20, Number(value) || 1));
                                            setAdopsProjectCount(count);
                                            setAdopsSeriesCounts((current) => Array.from({ length: count }, (_, index) => current[index] || 1));
                                        }} style={{ width: 100 }} />
                                        <span style={{ color: "#64748b", fontSize: 12 }}>Each project has its own sequential series.</span>
                                        <span style={{ color: "#a21caf", fontSize: 12, fontWeight: 700, marginLeft: "auto" }}>TOTAL SUBTASKS INCLUDING FINAL: {adopsSeriesCounts.slice(0, adopsProjectCount).reduce((total, count) => total + count, 0) + 1}</span>
                                    </div>
                                    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14, paddingBottom: 10 }}>
                                        {Array.from({ length: adopsProjectCount }, (_, projectIndex) => (
                                            <section key={projectIndex} style={{ width: "100%", minWidth: 0, border: "1px solid #c7d2fe", borderRadius: 10, padding: 14, background: "#f8faff" }}>
                                                <div style={{ color: "#3730a3", fontWeight: 700, marginBottom: 8 }}>Project {String.fromCharCode(65 + projectIndex)}</div>
                                                <Form.Item name={["adops_projects", projectIndex, "project_name"]} label="PROJECT NAME" rules={[{ required: true, message: "Project name is required" }]}><Input placeholder="e.g. Superbae" /></Form.Item>
                                                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                                                    <span style={{ fontWeight: 700, fontSize: 11 }}>NUMBER OF SERIES</span>
                                                    <InputNumber min={1} max={20} precision={0} value={adopsSeriesCounts[projectIndex] || 1} onChange={(value) => {
                                                        const count = Math.max(1, Math.min(20, Number(value) || 1));
                                                        setAdopsSeriesCounts((current) => current.map((item, index) => index === projectIndex ? count : item));
                                                        const projects = createTaskForm.getFieldValue("adops_projects") || [];
                                                        const existing = projects[projectIndex]?.series || [];
                                                        projects[projectIndex] = { ...(projects[projectIndex] || {}), series: Array.from({ length: count }, (_, index) => existing[index] || { priority: "medium", allotted_hours: 0, allotted_minutes: 0 }) };
                                                        createTaskForm.setFieldsValue({ adops_projects: projects });
                                                    }} style={{ width: 76 }} />
                                                </div>
                                                <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
                                                    {Array.from({ length: adopsSeriesCounts[projectIndex] || 1 }, (_, seriesIndex) => (
                                                        <div key={seriesIndex} style={{ flex: "0 0 340px", width: 340, border: "1px solid #e5d4fa", borderRadius: 10, padding: 12, background: "#fcfaff" }}>
                                                            <div style={{ color: "#6d28d9", fontWeight: 700, marginBottom: 8 }}>Series {seriesIndex + 1}</div>
                                                            <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "task_name"]} label="TASK NAME" rules={[{ required: true, message: "Task name is required" }]}><Input placeholder="What needs to be done?" /></Form.Item>
                                                            <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "task_details"]} label="TASK DETAILS / DESCRIPTION"><Input.TextArea rows={3} placeholder="Add instructions or context..." /></Form.Item>
                                                            <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "assigned_to"]} label="ASSIGNEE" rules={[{ required: true, message: "Select an assignee" }]}><Select placeholder="Select assignee" allowClear options={employees.map((employee) => ({ value: employee.id, label: employeeOptionLabel(employee) }))} /></Form.Item>
                                                            <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "priority"]} label="PRIORITY" initialValue="medium"><Select options={[{ value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }]} /></Form.Item>
                                                            <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "reporter"]} label="REPORTER"><Select placeholder="Select reporter" allowClear options={reporters.map((reporter) => ({ value: reporter.key, label: reporterOptionLabel(reporter) }))} /></Form.Item>
                                                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                                                                <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "allotted_hours"]} label="HOURS"><InputNumber min={0} style={{ width: "100%" }} /></Form.Item>
                                                                <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "allotted_minutes"]} label="MINUTES"><InputNumber min={0} max={59} style={{ width: "100%" }} /></Form.Item>
                                                            </div>
                                                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5 }}>
                                                                <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "start_date"]} label="START"><DatePicker format="DD MMM YYYY" style={{ width: "100%" }} /></Form.Item>
                                                                <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "due_date"]} label="DUE DATE"><DatePicker format="DD MMM YYYY" style={{ width: "100%" }} /></Form.Item>
                                                                <Form.Item name={["adops_projects", projectIndex, "series", seriesIndex, "due_time"]} label="DEADLINE"><TimePicker format="hh:mm A" use12Hours style={{ width: "100%" }} /></Form.Item>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </section>
                                        ))}
                                    </div>
                                    <section style={{ width: "100%", border: "1px solid #f0b6d7", borderRadius: 10, padding: 16, background: "#fff8fc", marginTop: 8 }}>
                                        <div style={{ color: "#a21caf", fontWeight: 700, fontSize: 15, marginBottom: 12 }}>Final Task — released after all projects are complete</div>
                                        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(180px, 1fr) minmax(140px, 0.7fr)", gap: 12 }}>
                                            <Form.Item name={["adops_final_task", "task_name"]} label="FINAL TASK NAME" rules={[{ required: true, message: "Enter the final task name" }]}><Input placeholder="What happens after all projects finish?" /></Form.Item>
                                            <Form.Item name={["adops_final_task", "assigned_to"]} label="FINAL ASSIGNEE" rules={[{ required: true, message: "Select one final assignee" }]}><Select placeholder="Select one person" allowClear options={employees.map((employee) => ({ value: employee.id, label: employeeOptionLabel(employee) }))} /></Form.Item>
                                            <Form.Item name={["adops_final_task", "priority"]} label="PRIORITY" initialValue="medium"><Select options={[{ value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }]} /></Form.Item>
                                        </div>
                                        <Form.Item name={["adops_final_task", "task_details"]} label="TASK DETAILS / DESCRIPTION"><Input.TextArea rows={3} placeholder="Add instructions or context for the final task..." /></Form.Item>
                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                            <Form.Item name={["adops_final_task", "allotted_hours"]} label="ALLOTTED HOURS"><InputNumber min={0} max={999999} step={1} style={{ width: "100%" }} /></Form.Item>
                                            <Form.Item name={["adops_final_task", "allotted_minutes"]} label="ALLOTTED MINUTES"><InputNumber min={0} max={59} step={5} style={{ width: "100%" }} /></Form.Item>
                                        </div>
                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                                            <Form.Item name={["adops_final_task", "start_date"]} label="START DATE"><DatePicker format="DD MMM YYYY" style={{ width: "100%" }} /></Form.Item>
                                            <Form.Item name={["adops_final_task", "due_date"]} label="END / DUE DATE"><DatePicker format="DD MMM YYYY" style={{ width: "100%" }} /></Form.Item>
                                            <Form.Item name={["adops_final_task", "due_time"]} label="DEADLINE TIME"><TimePicker format="hh:mm A" use12Hours style={{ width: "100%" }} /></Form.Item>
                                        </div>
                                    </section>
                                </>
                            ) : <>
                            <Form.Item
                                name="project_name"
                                label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>PROJECT NAME</span>}
                                rules={[{ required: true, message: "Project name is required" }]}
                            >
                                <Input placeholder="e.g. Superbae" style={{ borderRadius: 6 }} />
                            </Form.Item>

                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
                                <span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>NUMBER OF SERIES</span>
                                <InputNumber
                                    min={1}
                                    max={20}
                                    precision={0}
                                    value={interTeamSeriesCount}
                                    onChange={(value) => {
                                        const nextCount = Math.max(1, Math.min(20, Number(value) || 1));
                                        const currentSeries = createTaskForm.getFieldValue("series") || [];
                                        const nextSeries = Array.from({ length: nextCount }, (_, index) => currentSeries[index] || { priority: "medium", allotted_hours: 0, allotted_minutes: 0 });
                                        createTaskForm.setFieldsValue({ series: nextSeries });
                                        setInterTeamSeriesCount(nextCount);
                                    }}
                                    style={{ width: 100 }}
                                />
                                <span style={{ color: "#64748b", fontSize: 12 }}>Each series is one sequential task step.</span>
                            </div>

                            <div style={{ display: "flex", gap: 14, overflowX: "auto", alignItems: "stretch", paddingBottom: 10 }}>
                                {Array.from({ length: interTeamSeriesCount }, (_, index) => (
                                    <div key={index} style={{ flex: "0 0 370px", width: 370, border: "1px solid #e5d4fa", borderRadius: 10, padding: 14, background: "#fcfaff" }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, color: "#6d28d9", fontSize: 14, fontWeight: 700 }}>
                                            <span style={{ width: 24, height: 24, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: "50%", background: "#ede9fe", fontSize: 12 }}>{index + 1}</span>
                                            Series {index + 1}
                                        </div>

                                        <Form.Item name={["series", index, "task_name"]} label="TASK NAME" rules={[{ required: true, message: "Task name is required" }]}>
                                            <Input placeholder="What needs to be done?" style={{ borderRadius: 6 }} />
                                        </Form.Item>
                                        <Form.Item name={["series", index, "task_details"]} label="TASK DETAILS / DESCRIPTION">
                                            <Input.TextArea rows={3} placeholder="Add instructions or context..." style={{ borderRadius: 6 }} />
                                        </Form.Item>

                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                            <Form.Item name={["series", index, "assigned_to"]} label="ASSIGNEE" rules={[{ required: true, message: "Select an assignee" }]}>
                                                <Select placeholder="Select assignee" allowClear options={employees.map((employee) => ({ value: employee.id, label: employeeOptionLabel(employee) }))} style={{ borderRadius: 6 }} />
                                            </Form.Item>
                                            <Form.Item name={["series", index, "priority"]} label="PRIORITY" rules={[{ required: true, message: "Select priority" }]}>
                                                <Select options={[{ value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }]} style={{ borderRadius: 6 }} />
                                            </Form.Item>
                                        </div>

                                        <Form.Item name={["series", index, "reporter"]} label="REPORTER">
                                            <Select placeholder="Select reporter" allowClear options={reporters.map((reporter) => ({ value: reporter.key, label: reporterOptionLabel(reporter) }))} style={{ borderRadius: 6 }} />
                                        </Form.Item>

                                        <div style={{ marginBottom: 14 }}>
                                            <div style={{ marginBottom: 5, fontWeight: 700, fontSize: 11, letterSpacing: "0.4px", color: "#334155" }}>ALLOTTED TIME</div>
                                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                                <Form.Item name={["series", index, "allotted_hours"]} noStyle><InputNumber min={0} max={999999} step={1} placeholder="0" addonAfter="hrs" style={{ width: "100%" }} /></Form.Item>
                                                <Form.Item name={["series", index, "allotted_minutes"]} noStyle><InputNumber min={0} max={59} step={5} placeholder="0" addonAfter="mins" style={{ width: "100%" }} /></Form.Item>
                                            </div>
                                        </div>

                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                                            <Form.Item name={["series", index, "start_date"]} label="START DATE">
                                                <DatePicker format="DD MMM YYYY" placeholder="Select" style={{ width: "100%" }} />
                                            </Form.Item>
                                            <Form.Item name={["series", index, "due_date"]} label="DUE DATE">
                                                <DatePicker format="DD MMM YYYY" placeholder="Select" style={{ width: "100%" }} />
                                            </Form.Item>
                                            <Form.Item name={["series", index, "due_time"]} label="DEADLINE TIME">
                                                <TimePicker format="hh:mm A" use12Hours placeholder="Select" style={{ width: "100%" }} />
                                            </Form.Item>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            </>}
                        </>
                    ) : (
                    <>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                        <Form.Item
                            name="department"
                            label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>DEPARTMENT</span>}
                        >
                            <Input disabled style={{ borderRadius: 6, color: "#475569" }} />
                        </Form.Item>
                        <Form.Item
                            name="project_name"
                            label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>PROJECT NAME</span>}
                            rules={mode === "recurring" ? [{ required: true, message: "Select or add a recurring project" }] : undefined}
                        >
                            {mode === "recurring" ? (
                                <Select
                                    showSearch
                                    optionFilterProp="label"
                                    placeholder="Select or add a project"
                                    options={[
                                        ...Array.from(new Set([
                                            ...deptProjects,
                                            ...(project?.project_name ? [project.project_name] : []),
                                        ])).map((name) => ({ value: name, label: name })),
                                        { value: "__ADD_RECURRING_PROJECT__", label: "+ Add New Project" },
                                    ]}
                                    optionRender={(option) => option.value === "__ADD_RECURRING_PROJECT__" ? (
                                        <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 -8px", padding: "10px 12px", borderRadius: 8, background: "#fff1f7", color: "#1677ff", fontWeight: 600 }}>
                                            <PlusOutlined style={{ fontSize: 15, color: "#1677ff" }} />
                                            <span>Add New Project</span>
                                        </div>
                                    ) : <span>{option.label}</span>}
                                    onChange={(value) => {
                                        if (value !== "__ADD_RECURRING_PROJECT__") return;
                                        createTaskForm.setFieldValue("project_name", undefined);
                                        setRecurringProjectName("");
                                        setRecurringProjectModalOpen(true);
                                    }}
                                    style={{ borderRadius: 6 }}
                                />
                            ) : <Input placeholder="e.g. Website Redesign" style={{ borderRadius: 6 }} />}
                        </Form.Item>
                    </div>

                    <Form.Item
                        name="task_name"
                        label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>TASK NAME</span>}
                        rules={[{ required: true, message: "Task name is required" }]}
                    >
                        <Input placeholder="What needs to be done?" style={{ borderRadius: 6 }} />
                    </Form.Item>

                    <Form.Item
                        name="task_details"
                        label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>TASK DETAILS / DESCRIPTION</span>}
                    >
                        <Input.TextArea rows={3} placeholder="Add detailed instructions, specs, or context..." style={{ borderRadius: 6 }} />
                    </Form.Item>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                      <div>
                        <Form.Item
                            name="assigned_to"
                            label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>ASSIGNEE</span>}
                        >
                            <Select
                                placeholder={mode === "recurring" ? "Assign now or later" : "Select assignee"}
                                allowClear
                                mode={multiAssigneeEnabled && mode !== "recurring" ? "multiple" : undefined}
                                maxTagCount="responsive"
                                onChange={(value) => {
                                    if (!multiAssigneeEnabled || mode === "recurring") return;
                                    const ids = (value || []) as number[];
                                    const retainedHours = Object.fromEntries(
                                        Object.entries(assigneeHours).filter(([id]) => ids.includes(Number(id))),
                                    );
                                    setAssigneeHours(retainedHours);
                                    syncMultiAssigneeDuration(ids, retainedHours);
                                }}
                                options={employees.map((e) => ({ value: e.id, label: employeeOptionLabel(e) }))}
                                style={{ borderRadius: 6 }}
                            />
                        </Form.Item>
                        {mode !== "recurring" && (
                            <div style={{ marginTop: -8, marginBottom: 8 }}>
                                <Checkbox
                                    checked={multiAssigneeEnabled}
                                    onChange={(event) => {
                                        const enabled = event.target.checked;
                                        const currentValue = createTaskForm.getFieldValue("assigned_to");
                                        const ids = enabled
                                            ? (currentValue == null ? [] : Array.isArray(currentValue) ? currentValue : [currentValue])
                                            : Array.isArray(currentValue) ? currentValue[0] : currentValue;
                                        if (enabled) {
                                            const existingMinutes = Number(createTaskForm.getFieldValue("allotted_hours") || 0) * 60
                                                + Number(createTaskForm.getFieldValue("allotted_minutes") || 0);
                                            const startingHours = ids.length === 1 && existingMinutes > 0
                                                ? { [String(ids[0])]: existingMinutes / 60 }
                                                : {};
                                            setAssigneeHours(startingHours);
                                        }
                                        setMultiAssigneeEnabled(enabled);
                                        createTaskForm.setFieldsValue({ assigned_to: ids });
                                        if (!enabled) {
                                            const remainingHours = ids == null ? {} : { [String(ids)]: assigneeHours[String(ids)] || 0 };
                                            setAssigneeHours(remainingHours);
                                            syncMultiAssigneeDuration(ids == null ? [] : [ids as number], remainingHours);
                                        }
                                    }}
                                >
                                    Assign to multiple people
                                </Checkbox>
                            </div>
                        )}
                      </div>
                        <Form.Item
                            name="priority"
                            label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>PRIORITY</span>}
                            rules={[{ required: true }]}
                        >
                            <Select
                                options={[
                                    { value: "high", label: "High" },
                                    { value: "medium", label: "Medium" },
                                    { value: "low", label: "Low" },
                                ]}
                                style={{ borderRadius: 6 }}
                            />
                        </Form.Item>
                        {mode !== "recurring" && multiAssigneeEnabled && (
                            <div style={{ gridColumn: "1 / -1", marginTop: -8, marginBottom: 8, padding: 12, border: "1px solid #f0d2e3", borderRadius: 8, background: "#fffafd" }}>
                                <div style={{ marginBottom: 10, color: "#475569", fontSize: 12 }}>Set each person's allotted hours. The task total is calculated automatically.</div>
                                {(createTaskForm.getFieldValue("assigned_to") || []).map((assigneeId: number) => {
                                    const employee = employees.find((item) => item.id === assigneeId);
                                    if (!employee) return null;
                                    return (
                                        <div key={assigneeId} style={{ display: "grid", gridTemplateColumns: "1fr 150px", gap: 12, alignItems: "center", marginTop: 8 }}>
                                            <span style={{ color: "#1e293b", fontSize: 13 }}>{employeeOptionLabel(employee)}</span>
                                            <InputNumber
                                                min={0}
                                                max={999999}
                                                step={0.25}
                                                precision={2}
                                                addonAfter="hrs"
                                                value={assigneeHours[String(assigneeId)] ?? 0}
                                                onChange={(value) => handleAssigneeHoursChange(assigneeId, value)}
                                                style={{ width: "100%" }}
                                            />
                                        </div>
                                    );
                                })}
                                {(createTaskForm.getFieldValue("assigned_to") || []).length === 0 && (
                                    <div style={{ color: "#94a3b8", fontSize: 12 }}>Select one or more people above to set their hours.</div>
                                )}
                            </div>
                        )}
                    </div>

                    <Form.Item
                        name="reporter"
                        label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>REPORTER</span>}
                    >
                        <Select
                            placeholder="Select reporter"
                            allowClear
                            options={reporters.map((r) => ({ value: r.key, label: reporterOptionLabel(r) }))}
                            style={{ borderRadius: 6 }}
                        />
                    </Form.Item>

                    {/* ── SCREENSHOT 2: ALLOTTED TIME ── */}
                    <div style={{ marginBottom: 16 }}>
                        <div style={{ marginBottom: 6 }}>
                            <span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>
                                <span style={{ color: "#ef4444", marginRight: 4 }}>*</span>ALLOTTED TIME
                            </span>
                        </div>
                        <div style={{ display: "flex", gap: 12 }}>
                            <Form.Item name="allotted_hours" noStyle>
                                <InputNumber
                                    min={0}
                                    max={999999}
                                    step={1}
                                    placeholder="0"
                                    addonAfter="hrs"
                                    disabled={multiAssigneeEnabled && mode !== "recurring"}
                                    style={{ width: "50%" }}
                                    onChange={(h) => handleDurationChange(h, createTaskForm.getFieldValue("allotted_minutes"), createTaskForm.getFieldValue("start_date"))}
                                />
                            </Form.Item>
                            <Form.Item name="allotted_minutes" noStyle>
                                <InputNumber
                                    min={0}
                                    max={59}
                                    step={5}
                                    placeholder="0"
                                    addonAfter="mins"
                                    disabled={multiAssigneeEnabled && mode !== "recurring"}
                                    style={{ width: "50%" }}
                                    onChange={(m) => handleDurationChange(createTaskForm.getFieldValue("allotted_hours"), m, createTaskForm.getFieldValue("start_date"))}
                                />
                            </Form.Item>
                        </div>
                    </div>

                    {/* ── SCREENSHOT 3: START DATE, DUE DATE, DEADLINE TIME ── */}
                    {mode === "recurring" ? (
                        <>
                            <Form.Item label="REPEAT ON" required>
                                <Checkbox.Group
                                    value={recurringWeekdays}
                                    onChange={(values) => setRecurringWeekdays(values as number[])}
                                    options={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, value) => ({ label, value }))}
                                />
                            </Form.Item>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 8 }}>
                                <Form.Item name="recurring_start_date" label="START DATE" rules={[{ required: true, message: "Required" }]}>
                                    <DatePicker
                                        onChange={(date) => {
                                            const endDate = createTaskForm.getFieldValue("recurring_end_date");
                                            if (date && endDate && endDate.isBefore(date, "day")) {
                                                createTaskForm.setFieldValue("recurring_end_date", null);
                                            }
                                        }}
                                        format="DD MMM YYYY"
                                        style={{ width: "100%" }}
                                    />
                                </Form.Item>
                                <Form.Item name="recurring_end_date" label="END DATE (OPTIONAL)" help="Leave blank to repeat until stopped manually">
                                    <DatePicker
                                        disabledDate={(date) => {
                                            const startDate = createTaskForm.getFieldValue("recurring_start_date");
                                            return Boolean(startDate && date.isBefore(startDate, "day"));
                                        }}
                                        format="DD MMM YYYY"
                                        style={{ width: "100%" }}
                                    />
                                </Form.Item>
                            </div>
                        </>
                    ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 8 }}>
                        <Form.Item
                            name="start_date"
                            label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>START DATE</span>}
                        >
                            <DatePicker
                                format="DD MMM YYYY"
                                style={{ width: "100%" }}
                                onChange={(d) => handleDurationChange(createTaskForm.getFieldValue("allotted_hours"), createTaskForm.getFieldValue("allotted_minutes"), d)}
                            />
                        </Form.Item>

                        <Form.Item
                            name="due_date"
                            label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>DUE DATE</span>}
                        >
                            <DatePicker
                                format="DD MMM YYYY"
                                placeholder="Select date"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>

                        <Form.Item
                            name="due_time"
                            label={<span style={{ fontWeight: 700, fontSize: 11.5, letterSpacing: "0.5px", color: "#1e293b", textTransform: "uppercase" }}>DEADLINE TIME</span>}
                        >
                            <TimePicker
                                format="hh:mm A"
                                use12Hours
                                placeholder="e.g. 03:00 PM"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                    </div>
                    )}
                    </>
                    )}

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
                        <Button
                            onClick={() => {
                                setCreateTaskModalOpen(false);
                                createTaskForm.resetFields();
                                setMultiAssigneeEnabled(false);
                                setAssigneeHours({});
                                setInterTeamSeriesCount(1);
                            }}
                            style={{ borderRadius: 6 }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="primary"
                            htmlType="submit"
                            loading={createTaskLoading}
                            disabled={!canCreateOrWork}
                            style={{ background: "#D14E9A", borderColor: "#D14E9A", borderRadius: 6, fontWeight: 600 }}
                        >
                            {interTeamView ? "Create Inter-Team Task" : mode === "recurring" ? "Schedule Recurring Task" : "Create Task"}
                        </Button>
                    </div>
                </Form>
            </Modal>

            <Modal
                title="Add New Recurring Project"
                open={recurringProjectModalOpen}
                onCancel={() => {
                    setRecurringProjectModalOpen(false);
                    setRecurringProjectName("");
                }}
                onOk={createRecurringProject}
                okText="Add Project"
                confirmLoading={recurringProjectSaving}
                okButtonProps={{ disabled: !recurringProjectName.trim() }}
                destroyOnClose
                centered
                zIndex={1200}
            >
                <div style={{ marginBottom: 8, color: "#64748b" }}>This project will be available for recurring tasks in {department.name}.</div>
                <Input
                    autoFocus
                    value={recurringProjectName}
                    onChange={(event) => setRecurringProjectName(event.target.value)}
                    onPressEnter={createRecurringProject}
                    placeholder="Enter project name"
                    maxLength={120}
                />
            </Modal>

            <Modal
                open={approveReviewOpen}
                onCancel={() => setApproveReviewOpen(false)}
                onOk={handleApproveReviewedTask}
                confirmLoading={approveReviewLoading}
                title="Approve Task"
                okText="Approve & Complete"
                width={520}
                zIndex={1100}
                centered
                destroyOnClose
            >
                {reviewTarget && (
                    <>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", marginBottom: 16, background: "#f1f5f9", borderRadius: 8 }}>
                            <Tag color="blue" style={{ margin: 0 }}>{reviewTarget.sub_task_id || reviewTarget.task_id}</Tag>
                            <span style={{ fontWeight: 600, color: "#172b4d" }}>{reviewTarget.task_name}</span>
                        </div>
                        <Form form={approveReviewForm} layout="vertical">
                            <Form.Item name="quality_of_task" label="Quality of Task" rules={[{ required: true, message: "Select a quality rating." }]}>
                                <Select
                                    placeholder="Select quality"
                                    options={REVIEW_QUALITY_OPTIONS.map((option) => ({
                                        value: option.value,
                                        label: option.label,
                                    }))}
                                    optionRender={(option) => {
                                        const quality = REVIEW_QUALITY_OPTIONS.find((item) => item.value === option.value);
                                        return (
                                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
                                                <span>{quality?.label}</span>
                                                <span aria-label={`${quality?.rating ?? 0} stars`} style={{ color: "#f5c400", letterSpacing: 2, whiteSpace: "nowrap" }}>
                                                    {"★".repeat(quality?.rating ?? 0)}
                                                </span>
                                            </div>
                                        );
                                    }}
                                />
                            </Form.Item>
                            <Form.Item name="admin_remarks" label="Admin Remarks">
                                <Input.TextArea rows={3} placeholder="Optional notes for the employee" />
                            </Form.Item>
                        </Form>
                    </>
                )}
            </Modal>

            <Modal
                open={reworkReviewOpen}
                onCancel={() => setReworkReviewOpen(false)}
                onOk={handleRequestTaskRework}
                confirmLoading={reworkReviewLoading}
                title="Request Rework"
                okText="Send Back for Rework"
                okButtonProps={{ danger: true }}
                width={520}
                zIndex={1100}
                centered
                destroyOnClose
            >
                {reviewTarget && (
                    <>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", marginBottom: 16, background: "#f1f5f9", borderRadius: 8 }}>
                            <Tag color="blue" style={{ margin: 0 }}>{reviewTarget.sub_task_id || reviewTarget.task_id}</Tag>
                            <span style={{ fontWeight: 600, color: "#172b4d" }}>{reviewTarget.task_name}</span>
                        </div>
                        <Form form={reworkReviewForm} layout="vertical">
                            <Form.Item name="admin_remarks" label="Reason for Rework" rules={[{ required: true, message: "Explain what needs to be changed." }]}>
                                <Input.TextArea rows={4} placeholder="Explain what needs to be fixed or redone" />
                            </Form.Item>
                        </Form>
                    </>
                )}
            </Modal>

            <Modal
                open={rejectReviewOpen}
                onCancel={() => setRejectReviewOpen(false)}
                onOk={handleRejectRecurringTask}
                confirmLoading={rejectReviewLoading}
                title="Reject This Recurring Occurrence"
                okText="Reject Occurrence"
                okButtonProps={{ danger: true }}
                width={520}
                centered
                destroyOnClose
            >
                {reviewTarget && (
                    <>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", marginBottom: 16, background: "#f1f5f9", borderRadius: 8 }}>
                            <Tag color="blue" style={{ margin: 0 }}>{reviewTarget.sub_task_id || reviewTarget.task_id}</Tag>
                            <span style={{ fontWeight: 600, color: "#172b4d" }}>{reviewTarget.task_name}</span>
                            <span style={{ marginLeft: "auto", color: "#64748b", fontSize: 12 }}>{reviewTarget.due_date ? dayjs(reviewTarget.due_date).format("DD MMM YYYY") : ""}</span>
                        </div>
                        <Form form={rejectReviewForm} layout="vertical">
                            <Form.Item name="admin_remarks" label="Reason for rejection" rules={[{ required: true, message: "Enter a reason for rejecting this occurrence." }]}>
                                <Input.TextArea rows={4} placeholder="Explain why this date's submission was rejected" />
                            </Form.Item>
                        </Form>
                        <div style={{ color: "#64748b", fontSize: 12 }}>This occurrence will be closed. It will not be sent back for rework.</div>
                    </>
                )}
            </Modal>

            <Modal
                open={!!historyTarget}
                title={historyTarget ? `Recurring History · ${historyTarget.task_id}` : "Recurring History"}
                onCancel={() => setHistoryTarget(null)}
                footer={<Button onClick={() => setHistoryTarget(null)}>Close</Button>}
                width="92vw"
                zIndex={1000}
                centered
                destroyOnClose
            >
                {historyTarget && <div style={{ marginBottom: 14, color: "#475569" }}>
                    <strong>{historyTarget.task_name}</strong>
                    <span style={{ marginLeft: 10 }}>Sub Task ID: <Tag style={{ marginInlineStart: 4 }}>{historyTarget.sub_task_id || "—"}</Tag></span>
                </div>}
                <Spin spinning={historyLoading}>
                    {!historyLoading && historyRows.length === 0 ? (
                        <div style={{ padding: 32, textAlign: "center", color: "#94a3b8" }}>No occurrence history found.</div>
                    ) : <div className="jira-task-table-scroll" style={{ border: "1px solid #dfe1e6", borderRadius: 8, background: "#fff", overflow: "auto", maxHeight: "58vh", boxShadow: "0 1px 3px rgba(9, 30, 66, 0.08)" }}>
                        <table style={{ minWidth: 1840, width: "100%", borderCollapse: "collapse", textAlign: "left", color: "#172b4d", fontFamily: "inherit", fontSize: 13.5 }}>
                            <thead><tr style={{ position: "sticky", top: 0, zIndex: 2, background: "#f7f8f9", borderBottom: "1px solid #dfe1e6", color: "#626f86", fontSize: 12, fontWeight: 700 }}>
                                <th style={{ padding: "7px 4px", width: 92 }}>Scheduled Date</th>
                                <th style={{ padding: "7px 4px", width: 70 }}>Task ID</th>
                                <th style={{ padding: "7px 4px", width: 65 }}>Sub Task<br />ID</th>
                                <th style={{ padding: "7px 4px", width: 250 }}>Task</th>
                                <th style={{ padding: "7px 4px", width: 92 }}>Assignee</th>
                                <th style={{ padding: "7px 4px", width: 70 }}>Status</th>
                                <th style={{ padding: "7px 4px", width: 76 }}>Priority</th>
                                <th style={{ padding: "7px 4px", width: 92 }}>Reporter</th>
                                {activeTab !== "completed" && <th style={{ padding: "7px 4px", width: 62 }}>Created By</th>}
                                <th style={{ padding: "7px 4px", width: 122 }}>Due Date &amp;<br />Deadline</th>
                                <th style={{ padding: "7px 3px", width: 66 }}>Days To Go</th>
                                <th style={{ padding: "7px 4px", width: 60 }}>Allotted<br />Time</th>
                                <th style={{ padding: "7px 4px", width: 58 }}>Time<br />Taken</th>
                                {activeTab === "review" && <>
                                    <th style={{ padding: "7px 4px", width: 100 }}>Submitted On</th><th style={{ padding: "7px 4px", width: 72 }}>Task Sheet<br />Link</th><th style={{ padding: "7px 4px", width: 100 }}>Employee<br />Remarks</th><th style={{ padding: "7px 4px", width: 82 }}>Submitted<br />Proofs</th>
                                </>}
                                {activeTab === "completed" && <>
                                    <th style={{ padding: "7px 4px", width: 68 }}>Quality</th><th style={{ padding: "7px 4px", width: 58 }}>Rating</th><th style={{ padding: "7px 4px", width: 72 }}>Task Sheet<br />Link</th><th style={{ padding: "7px 4px", width: 66 }}>Attachments</th><th style={{ padding: "7px 4px", width: 86 }}>Employee<br />Remarks</th><th style={{ padding: "7px 4px", width: 86 }}>Admin<br />Remarks</th><th style={{ padding: "7px 4px", width: 68 }}>Rework<br />Count</th><th style={{ padding: "7px 4px", width: 78 }}>Approved By</th><th style={{ padding: "7px 4px", width: 62 }}>Created By</th><th style={{ padding: "7px 4px", width: 100 }}>Finished On</th>
                                </>}
                                <th style={{ padding: "7px 5px", width: 100 }}>Timer Actions</th>
                                <th style={{ padding: "7px 4px", width: 32, textAlign: "center" }}><SettingOutlined style={{ color: "#8590a2" }} /></th>
                            </tr></thead>
                            <tbody>{historyRows.map((row, index) => {
                                const status = ["submitted", "resubmitted"].includes(row.task_status) ? "Awaiting review" : row.task_status === "completed" ? "Approved" : row.task_status === "rejected" ? "Rejected" : normalizeStatus(row.task_status).label;
                                const proofs = (row.attachments || []).filter((file) => !file.is_creation_attachment);
                                const days = row.due_date ? dayjs(row.due_date).startOf("day").diff(dayjs().startOf("day"), "day") : null;
                                return <tr key={row.id} className="jira-table-row" style={{ background: index % 2 === 1 ? "#f8fafc" : "#ffffff" }}>
                                    <td className="jira-table-cell" style={{ whiteSpace: "nowrap" }}>{row.due_date ? dayjs(row.due_date).format("DD MMM YYYY") : String.fromCharCode(8212)}</td>
                                    <td className="jira-table-cell" style={{ whiteSpace: "nowrap" }}><Tag style={{ margin: 0 }}>{row.task_id}</Tag></td>
                                    <td className="jira-table-cell" style={{ whiteSpace: "nowrap" }}>{row.sub_task_id || String.fromCharCode(8212)}</td>
                                    <td className="jira-table-cell" title={row.task_details || row.task_name} style={{ width: 250, maxWidth: 250, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.task_name}</td>
                                    <td className="jira-table-cell">{row.assigned_to_name || String.fromCharCode(8212)}</td>
                                    <td className="jira-table-cell"><Tag color={row.task_status === "completed" ? "green" : ["rejected", "missed"].includes(row.task_status) ? "red" : ["submitted", "resubmitted"].includes(row.task_status) ? "blue" : undefined}>{status}</Tag></td>
                                    <td className="jira-table-cell">{row.priority ? "= " + row.priority[0].toUpperCase() + row.priority.slice(1) : String.fromCharCode(8212)}</td>
                                    <td className="jira-table-cell">{row.assigned_by_name || String.fromCharCode(8212)}</td>
                                    {activeTab !== "completed" && <td className="jira-table-cell">{row.created_by_name || String.fromCharCode(8212)}</td>}
                                    <td className="jira-table-cell" style={{ whiteSpace: "nowrap" }}>{row.due_date ? dayjs(row.due_date).format("DD MMM YYYY") : String.fromCharCode(8212)}{row.due_time ? " " + String.fromCharCode(183) + " " + dayjs("1970-01-01T" + row.due_time).format("hh:mm A") : ""}</td>
                                    <td className="jira-table-cell" style={{ whiteSpace: "nowrap" }}>{days === null || ["completed", "rejected", "missed", "expired"].includes(row.task_status) ? String.fromCharCode(8212) : days < 0 ? "Overdue " + Math.abs(days) + "d" : days === 0 ? "Due today" : days + "d to go"}</td>
                                    <td className="jira-table-cell">{formatDuration(row.allotted_time)}</td>
                                    <td className="jira-table-cell">{formatDuration(row.total_time_taken)}</td>
                                    {activeTab === "review" && <>
                                        <td className="jira-table-cell" style={{ whiteSpace: "nowrap" }}>{row.submitted_date ? dayjs(row.submitted_date).format("DD MMM YYYY, HH:mm") : String.fromCharCode(8212)}</td>
                                        <td className="jira-table-cell">{row.task_sheet_link ? <a href={row.task_sheet_link} target="_blank" rel="noreferrer">Open</a> : String.fromCharCode(8212)}</td>
                                        <td className="jira-table-cell" style={{ maxWidth: 100 }}><RemarkPreview text={row.employee_remarks} label="Employee Remarks" /></td>
                                        <td className="jira-table-cell">{proofs.length ? proofs.map((file) => <Button key={file.id} type="link" size="small" icon={<EyeOutlined />} title={file.name || "View proof"} onClick={() => previewAttachmentFile(file.id, row.id)} />) : String.fromCharCode(8212)}</td>
                                    </>}
                                    {activeTab === "completed" && <>
                                        <td className="jira-table-cell"><Tag color="green">{REVIEW_QUALITY_OPTIONS.find((option) => option.value === row.quality_of_task)?.label || row.quality_of_task || String.fromCharCode(8212)}</Tag></td>
                                        <td className="jira-table-cell">{row.rating ? <span style={{ color: "#f5c400", letterSpacing: 1 }}>{String.fromCharCode(9733).repeat(Math.min(5, row.rating))}</span> : String.fromCharCode(8212)}</td>
                                        <td className="jira-table-cell">{row.task_sheet_link ? <a href={row.task_sheet_link} target="_blank" rel="noreferrer">Open</a> : String.fromCharCode(8212)}</td>
                                        <td className="jira-table-cell">{proofs.length ? proofs.map((file) => <Button key={file.id} type="link" size="small" icon={<EyeOutlined />} onClick={() => previewAttachmentFile(file.id, row.id)} />) : String.fromCharCode(8212)}</td>
                                        <td className="jira-table-cell"><RemarkPreview text={row.employee_remarks} label="Employee Remarks" /></td>
                                        <td className="jira-table-cell"><RemarkPreview text={row.admin_remarks} label="Admin Remarks" /></td><td className="jira-table-cell">{row.rework_count ?? 0}</td><td className="jira-table-cell">{row.approved_by_name || String.fromCharCode(8212)}</td><td className="jira-table-cell">{row.created_by_name || String.fromCharCode(8212)}</td><td className="jira-table-cell">{row.reviewed_date ? dayjs(row.reviewed_date).format("DD MMM YYYY, HH:mm") : String.fromCharCode(8212)}</td>
                                    </>}
                                    {isAdminUser || taskScope === "team" || taskScope === "department_mine" ? <td className="jira-table-cell" style={{ whiteSpace: "nowrap" }}>{["submitted", "resubmitted"].includes(row.task_status) ? <div style={{ display: "flex", gap: 4 }}><Button size="small" type="primary" onClick={() => { void openApproveReview(row); }}>Approve</Button><Button size="small" danger onClick={() => { void openRejectRecurringReview(row); }}>Reject</Button></div> : String.fromCharCode(8212)}</td> : <td className="jira-table-cell">{String.fromCharCode(8212)}</td>}
                                    <td className="jira-table-cell" style={{ textAlign: "center" }}>{String.fromCharCode(8212)}</td>
                                </tr>;
                            })}</tbody>
                        </table>
                    </div>}
                </Spin>
            </Modal>

            <Modal
                open={!!previewAttachment}
                title={previewAttachment?.name || "Attachment Preview"}
                onCancel={closeAttachmentPreview}
                footer={[
                    <Button key="close" onClick={closeAttachmentPreview}>Close</Button>,
                    <Button
                        key="download"
                        type="primary"
                        icon={<DownloadOutlined />}
                        onClick={() => previewAttachment && downloadAttachmentFile(
                            previewAttachment.file,
                            previewAttachment.name,
                            previewAttachment.attachmentId,
                            previewAttachment.taskId,
                        )}
                    >
                        Download
                    </Button>,
                ]}
                width={1000}
                centered
                destroyOnClose
            >
                {previewAttachment && previewAttachment.mimeType.startsWith("image/") ? (
                    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 240, maxHeight: "75vh", overflow: "auto", background: "#111827", borderRadius: 8, padding: 8 }}>
                        <img src={previewAttachment.url} alt={previewAttachment.name} style={{ display: "block", maxWidth: "100%", maxHeight: "72vh", objectFit: "contain" }} />
                    </div>
                ) : previewAttachment?.mimeType === "application/pdf" ? (
                    <iframe title={previewAttachment.name} src={previewAttachment.url} style={{ width: "100%", height: "72vh", border: 0 }} />
                ) : (
                    <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748b" }}>
                        This file type cannot be previewed in the browser. Download it to view the file.
                    </div>
                )}
            </Modal>
        </div>
    );
}
