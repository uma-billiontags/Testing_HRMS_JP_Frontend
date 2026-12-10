import { useEffect, useState, useCallback, useMemo } from "react";
import {
    Card,
    DatePicker,
    Select,
    Button,
    Tag,
    Spin,
    Tooltip as AntTooltip,
} from "antd";
import {
    LeftOutlined,
    RightOutlined,
    ReloadOutlined,
    CalendarOutlined,
    ClockCircleOutlined,
    CheckCircleOutlined,
    WarningOutlined,
    UserOutlined,
    TeamOutlined,
} from "@ant-design/icons";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
    Cell,
    LabelList,
} from "recharts";
import dayjs, { Dayjs } from "dayjs";

const BASE_URL = import.meta.env.VITE_BASE_URL;
const PROGRESS_COLORS = ["#d14e9a", "#6366f1", "#16a34a"];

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

interface TaskSummary {
    id: number;
    task_id: string;
    sub_task_id: string | null;
    task_name: string;
    allotted_time: number;
    assignee_name: string | null;
    priority: string | null;
    status: string;
}

interface DayTracking {
    date: string;
    day_name: string;
    full_day_name: string;
    formatted_date: string;
    is_working_day: boolean;
    is_sunday: boolean;
    target_work_hours: number;
    team_target_work_hours?: number;
    assigned_hours: number;
    average_assigned_hours?: number;
    available_hours: number;
    overtime_hours: number;
    task_count: number;
    tasks: TaskSummary[];
}

interface MonthTracking {
    year: number;
    month: number;
    month_name: string;
    total_days: number;
    sundays_count: number;
    working_days: number;
    daily_work_hours: number;
    total_working_hours: number;
    total_team_working_hours?: number;
    assigned_hours: number;
    average_assigned_hours?: number;
    capacity_percentage: number;
    remaining_hours: number;
    task_count: number;
}

interface WeekTracking {
    week_start: string;
    week_end: string;
    week_label: string;
    week_number: number;
    total_week_working_days: number;
    total_week_working_hours: number;
    total_team_week_hours?: number;
    total_week_assigned_hours: number;
    average_week_assigned_hours?: number;
    week_capacity_percentage: number;
    days: DayTracking[];
}

interface EmployeeDayTracking {
    employee_id: number;
    employee_name: string;
    department: string;
    date: string;
    day_name: string;
    full_day_name: string;
    is_sunday: boolean;
    assigned_hours: number;
    target_hours: number;
    task_count: number;
    tasks: TaskSummary[];
}

interface ActorInfo {
    name: string;
    role: string;
    id: any;
    is_aggregate?: boolean;
    active_employees_count?: number;
}

interface EmployeeOption {
    id: number;
    name: string;
    department?: string;
}

interface Props {
    role: "admin" | "employee";
    isTeamLead?: boolean;
    initialEmployeeId?: number;
    selectedEmployeeIdProp?: string | number;
    onEmployeeChange?: (id: string | number) => void;
}

export default function WeeklyTaskAllocationChart({
    role,
    isTeamLead = false,
    initialEmployeeId,
    selectedEmployeeIdProp,
    onEmployeeChange,
}: Props) {
    const [selectedDate, setSelectedDate] = useState<Dayjs>(dayjs());
    const [selectedEmployeeIdInternal, setSelectedEmployeeIdInternal] = useState<string | number>(
        role === "admin" ? (initialEmployeeId ? String(initialEmployeeId) : "all") : ""
    );
    const selectedEmployeeId = selectedEmployeeIdProp !== undefined ? selectedEmployeeIdProp : selectedEmployeeIdInternal;

    const handleSelectEmployee = (val: string | number) => {
        setSelectedEmployeeIdInternal(val);
        onEmployeeChange?.(val);
    };

    const [employeesList, setEmployeesList] = useState<EmployeeOption[]>([]);
    const [loading, setLoading] = useState(true);

    // View mode when All Employees is active: "average" (per employee average) vs "team_total" (total across everyone)
    const metricMode = "average" as const;

    const [monthData, setMonthData] = useState<MonthTracking | null>(null);
    const [weekData, setWeekData] = useState<WeekTracking | null>(null);
    const [employeeWeekData, setEmployeeWeekData] = useState<EmployeeDayTracking[]>([]);
    const [actorInfo, setActorInfo] = useState<ActorInfo | null>(null);


    const isAllEmployees = role === "admin" && (selectedEmployeeId === "all" || !selectedEmployeeId);
    const isTeamAggregate = isTeamLead && selectedEmployeeId === "team";
    const isDailyView = role === "admin" || isTeamLead;
    const isAggregate = isAllEmployees || isTeamAggregate;
    const employeeCount = actorInfo?.active_employees_count || 1;

    // Fetch tracking data from backend with retry logic
    const fetchData = useCallback((retryCount = 0) => {
        setLoading(true);
        const weekDateStr = selectedDate.format("YYYY-MM-DD");

        let url = `${BASE_URL}/api/tasks/reports/assigned_hours_tracking/?week_date=${weekDateStr}`;

        if (role === "admin" && selectedEmployeeId && selectedEmployeeId !== "all") {
            url += `&employee_id=${selectedEmployeeId}`;
        } else if (isTeamLead && selectedEmployeeId) {
            url += `&employee_id=${selectedEmployeeId}`;
        }

        fetch(url, { headers: { ...authHeaders() } })
            .then((r) => {
                if (!r.ok) throw new Error("Failed to load tracking data");
                return r.json();
            })
            .then((res) => {
                setMonthData(res.month_tracking || null);
                setWeekData(res.week_tracking || null);
                setEmployeeWeekData(res.employee_week_tracking || []);
                setActorInfo(res.actor || null);
                if (Array.isArray(res.employees)) {
                    setEmployeesList(res.employees);
                }
            })
            .catch((err) => {
                console.warn("Assigned hours tracking error:", err);
                if (retryCount < 1) {
                    setTimeout(() => fetchData(retryCount + 1), 1200);
                    return;
                }
            })
            .finally(() => setLoading(false));
    }, [selectedDate, selectedEmployeeId, role, isTeamLead]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Navigation helpers
    const handlePrevDate = () => {
        setSelectedDate((prev) => prev.subtract(1, isDailyView ? "day" : "week"));
    };

    const handleNextDate = () => {
        setSelectedDate((prev) => prev.add(1, isDailyView ? "day" : "week"));
    };

    const handleCurrentPeriod = () => {
        setSelectedDate(dayjs());
    };

    const employeeColorIndex = useMemo(() => {
        const sourceEmployees = employeesList.length
            ? employeesList
            : employeeWeekData.map(({ employee_id, employee_name }) => ({ id: employee_id, name: employee_name }));
        const uniqueEmployees = Array.from(new Map(sourceEmployees.map((employee) => [String(employee.id), employee])).values())
            .sort((a, b) => a.name.localeCompare(b.name));
        return new Map(uniqueEmployees.map((employee, index) => [String(employee.id), index % PROGRESS_COLORS.length]));
    }, [employeesList, employeeWeekData]);

    const progressData = useMemo(() => employeeWeekData
        .filter((entry) => !isDailyView || entry.date === selectedDate.format("YYYY-MM-DD"))
        .map((entry, index) => ({
            ...entry,
            chartKey: `${entry.employee_id}-${entry.date}-${index}`,
            label: isAggregate ? entry.employee_name : entry.day_name,
            hours: entry.assigned_hours,
            target: entry.target_hours,
            color: PROGRESS_COLORS[isDailyView
                ? (employeeColorIndex.get(String(entry.employee_id)) ?? index) % PROGRESS_COLORS.length
                : dayjs(entry.date).day() % PROGRESS_COLORS.length],
        })), [employeeWeekData, employeeColorIndex, isAggregate, isDailyView, selectedDate]);
    const targetDaysMet = (weekData?.days || []).filter((day) => !day.is_sunday &&
        (isAggregate ? (day.average_assigned_hours ?? day.assigned_hours / employeeCount) : day.assigned_hours) >= 8
    ).length;
    const targetWorkdays = weekData?.total_week_working_days ?? 6;

    return (
        <Card
            className="db-chart-card"
            style={{
                borderRadius: "var(--radius-card, 12px)",
                    border: "1px solid var(--border, #e2e8f0)",
                    boxShadow: "0 8px 24px rgba(15, 23, 42, 0.05)",
                marginBottom: 20,
            }}
            bodyStyle={{ padding: "18px 20px" }}
        >
            {/* â”€â”€ Top Header & Filter Controls â”€â”€ */}
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    gap: 12,
                    marginBottom: 16,
                }}
            >
                <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <h2
                            style={{
                                fontSize: 15,
                                fontWeight: 700,
                                color: "var(--text-primary, #0f172a)",
                                margin: 0,
                                display: "flex",
                                alignItems: "center",
                                gap: 7,
                            }}
                        >
                            <ClockCircleOutlined style={{ color: "var(--accent, #2563eb)" }} />
                            {isDailyView ? "Daily Task Hours Allocation" : "Weekly Task Hours Allocation"}
                        </h2>
                        <Tag color="cyan" style={{ fontSize: 10.5, fontWeight: 600, borderRadius: 6, margin: 0 }}>
                            {isDailyView ? "8h per employee" : "6 Workdays (Mon-Sat, 8h/day)"}
                        </Tag>
                    </div>
                    <p style={{ fontSize: 11, color: "var(--text-muted, #64748b)", margin: "4px 0 0" }}>
                        {isDailyView ? "Daily task hours assigned out of an 8h workday" : "Tracking weekly task hours assigned out of standard workday | Sunday is weekly off"} | Viewing:{" "}
                        <strong>{actorInfo?.name || "All Employees"}</strong>
                        {isAggregate
                            ? ` (${employeeCount} ${isAllEmployees ? "active staff" : "team members"}, displaying individual daily progress)`
                            : ""}
                    </p>
                </div>

                {/* Right controls */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {/* View Mode Toggle when viewing All Employees */}
                    {(role === "admin" || isTeamLead) && (
                        <Select
                            value={selectedEmployeeId || (isTeamLead ? "team" : "all")}
                            onChange={(val) => handleSelectEmployee(val)}
                            style={{ width: 175, fontSize: 12 }}
                            placeholder="Filter by employee"
                        >
                            <Select.Option value={isTeamLead ? "team" : "all"}>
                                <TeamOutlined style={{ marginRight: 6 }} />
                                {isTeamLead ? "My Team" : "All Employees"}
                            </Select.Option>
                            {employeesList.map((emp) => (
                                <Select.Option key={emp.id} value={String(emp.id)}>
                                    <UserOutlined style={{ marginRight: 6 }} />
                                    {emp.name} {emp.department ? `(${emp.department})` : ""}
                                </Select.Option>
                            ))}
                        </Select>
                    )}

                    {/* Date Navigation */}
                    <div style={{ display: "flex", alignItems: "center", gap: 3, background: "var(--bg-stat, #f8fafc)", padding: "3px 4px", borderRadius: 8, border: "1px solid var(--border, #e2e8f0)" }}>
                        <AntTooltip title={isDailyView ? "Previous day" : "Previous week"}>
                            <Button
                                size="small"
                                icon={<LeftOutlined />}
                                onClick={handlePrevDate}
                                style={{ border: "none", background: "transparent", height: 26, width: 26, display: "flex", alignItems: "center", justifyContent: "center" }}
                            />
                        </AntTooltip>

                        <DatePicker
                            picker={isDailyView ? "date" : "week"}
                            value={selectedDate}
                            onChange={(d) => d && setSelectedDate(d)}
                            allowClear={false}
                            format={isDailyView ? "DD MMM YYYY" : () => weekData?.week_label || selectedDate.format("DD MMM YYYY")}
                            style={{ width: isDailyView ? 145 : 185, height: 26, fontSize: 11.5, fontWeight: 600, border: "none", background: "transparent", textAlign: "center" }}
                        />

                        <AntTooltip title={isDailyView ? "Next day" : "Next week"}>
                            <Button
                                size="small"
                                icon={<RightOutlined />}
                                onClick={handleNextDate}
                                style={{ border: "none", background: "transparent", height: 26, width: 26, display: "flex", alignItems: "center", justifyContent: "center" }}
                            />
                        </AntTooltip>
                    </div>

                    <Button
                        size="small"
                        onClick={handleCurrentPeriod}
                        style={{ fontSize: 11, fontWeight: 600, height: 32, borderRadius: 7 }}
                    >
                        {isDailyView ? "Today" : "This Week"}
                    </Button>

                    <Button
                        size="small"
                        icon={<ReloadOutlined />}
                        onClick={() => fetchData()}
                        loading={loading}
                        style={{ height: 32, width: 32, borderRadius: 7 }}
                    />
                </div>
            </div>

            {/* â”€â”€ Key Summary Metric Cards Banner â”€â”€ */}
            <div
                style={{
                    gap: 12,
                    display: isDailyView ? "none" : "grid",
                    background: "transparent",
                    padding: 0,
                    borderRadius: 10,
                    border: "none",
                    marginBottom: 16,
                    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                }}
            >
                {/* 1. Week Work Assigned */}
                <div className="wta-metric-card">
                    <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted, #64748b)", display: "flex", alignItems: "center", gap: 5 }}>
                        <ClockCircleOutlined /> Week Assigned Hours
                    </div>
                    {isAggregate && metricMode === "average" ? (
                        <>
                            <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary, #0f172a)", marginTop: 2 }}>
                                {weekData?.average_week_assigned_hours ?? 0}{" "}
                                <span style={{ fontSize: 12, fontWeight: 500, color: "#64748b" }}>/ 48 hrs (Avg/Person)</span>
                            </div>
                            <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
                                Team Total: {weekData?.total_week_assigned_hours ?? 0}h / {weekData?.total_team_week_hours ?? 144}h ({employeeCount} staff)
                            </div>
                        </>
                    ) : (
                        <>
                            <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary, #0f172a)", marginTop: 2 }}>
                                {weekData?.total_week_assigned_hours ?? 0}{" "}
                                <span style={{ fontSize: 12, fontWeight: 500, color: "#64748b" }}>
                                    / {isAggregate ? `${weekData?.total_team_week_hours ?? 144} hrs (Team)` : "48 hrs"}
                                </span>
                            </div>
                            <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
                                {weekData?.week_capacity_percentage ?? 0}% capacity utilized this week
                            </div>
                        </>
                    )}
                </div>

                {/* 2. Monthly Work Assigned */}
                <div className="wta-metric-card">
                    <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted, #64748b)", display: "flex", alignItems: "center", gap: 5 }}>
                        <CalendarOutlined /> Month Work Assigned ({monthData?.month_name || "Current Month"})
                    </div>
                    {isAggregate && metricMode === "average" ? (
                        <>
                            <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary, #0f172a)", marginTop: 2 }}>
                                {monthData?.average_assigned_hours ?? 0}{" "}
                                <span style={{ fontSize: 12, fontWeight: 500, color: "#64748b" }}>/ {monthData?.total_working_hours ?? 216} hrs (Avg/Person)</span>
                            </div>
                            <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
                                Team Total: {monthData?.assigned_hours ?? 0}h / {monthData?.total_team_working_hours ?? 648}h ({monthData?.capacity_percentage ?? 0}%)
                            </div>
                        </>
                    ) : (
                        <>
                            <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary, #0f172a)", marginTop: 2 }}>
                                {monthData?.assigned_hours ?? 0}{" "}
                                <span style={{ fontSize: 12, fontWeight: 500, color: "#64748b" }}>
                                    / {isAggregate ? `${monthData?.total_team_working_hours ?? 648} hrs (Team)` : `${monthData?.total_working_hours ?? 216} hrs`}
                                </span>
                            </div>
                            <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
                                {monthData?.capacity_percentage ?? 0}% capacity ({monthData?.working_days ?? 0} working days @ 8h/day)
                            </div>
                        </>
                    )}
                </div>

                {/* 3. Monthly Workdays & Schedule Policy */}
                <div className="wta-metric-card">
                    <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted, #64748b)", display: "flex", alignItems: "center", gap: 5 }}>
                        <CheckCircleOutlined style={{ color: "#10b981" }} /> Work Policy & Schedule
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary, #0f172a)", marginTop: 4 }}>
                        Mon &ndash; Sat Working (6 Days)
                    </div>
                    <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
                        Sundays ({monthData?.sundays_count ?? 4} days) are weekly off holidays
                    </div>
                </div>

                {/* 4. Overtime / Balance Status */}
                <div className="wta-metric-card">
                    <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted, #64748b)", display: "flex", alignItems: "center", gap: 5 }}>
                        <WarningOutlined style={{ color: (monthData?.remaining_hours ?? 0) <= 0 ? "#ef4444" : "#3b82f6" }} /> Month Balance Hours
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: (monthData?.remaining_hours ?? 0) > 0 ? "#2563eb" : "#ef4444", marginTop: 2 }}>
                        {isAggregate && metricMode === "average"
                            ? `${Math.round(Math.max(0, (monthData?.total_working_hours ?? 216) - (monthData?.average_assigned_hours ?? 0)) * 100) / 100} hrs`
                            : `${monthData?.remaining_hours ?? 0} hrs`}
                    </div>
                    <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
                        Available capacity left in {monthData?.month_name || "this month"}
                    </div>
                </div>
                <div className="wta-metric-card">
                    <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted, #64748b)", display: "flex", alignItems: "center", gap: 5 }}>
                        <CheckCircleOutlined style={{ color: "#10b981" }} /> Days Meeting Target
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary, #0f172a)", marginTop: 2 }}>
                        {targetDaysMet} <span style={{ fontSize: 12, fontWeight: 500, color: "#64748b" }}>/ {targetWorkdays} workdays</span>
                    </div>
                    <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
                        At least 8 assigned hours per day
                    </div>
                </div>
            </div>

            {/* â”€â”€ Main Chart Section â”€â”€ */}
            <Spin spinning={loading} tip={isDailyView ? "Loading daily progress..." : "Loading weekly schedule..."}>
                <div style={{ height: Math.max(150, progressData.length * (isAggregate ? 26 : 30)), width: "100%", marginTop: 8 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={progressData} layout="vertical" margin={{ top: 8, right: 65, left: 12, bottom: 8 }}>
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                            <XAxis type="number" tickLine={false} stroke="#94a3b8" fontSize={11} domain={[0, (max: number) => Math.max(8, Math.ceil(max))]} tickFormatter={(value) => `${value}h`} />
                            <YAxis type="category" dataKey="label" stroke="#64748b" fontSize={11} width={isAggregate ? 190 : 75} tickLine={false} />
                            <RechartsTooltip content={({ active, payload }: any) => {
                                const d = payload?.[0]?.payload as EmployeeDayTracking | undefined;
                                if (!active || !d) return null;
                                return <div style={{ background: "white", border: "1px solid #e2e8f0", borderRadius: 9, padding: 12, boxShadow: "0 8px 24px #0002", maxWidth: 340 }}>
                                    <strong>{d.employee_name} - {d.full_day_name}, {dayjs(d.date).format("DD MMM YYYY")}</strong>
                                    <div style={{ color: "#2563eb", fontWeight: 700, margin: "6px 0" }}>{d.is_sunday ? "Weekly off" : `${d.assigned_hours} / 8 hrs`}</div>
                                    <div style={{ color: "#64748b", fontSize: 11, marginBottom: 5 }}>{d.task_count} task{d.task_count === 1 ? "" : "s"}</div>
                                    {d.tasks?.length ? d.tasks.map((task) => <div key={task.id} style={{ fontSize: 11, padding: "3px 0", borderTop: "1px solid #f1f5f9" }}>{task.sub_task_id || task.task_id}: {task.task_name} <b style={{ float: "right" }}>{task.allotted_time}h</b></div>) : <span style={{ color: "#94a3b8", fontSize: 11 }}>No tasks scheduled</span>}
                                </div>;
                            }} />
                            <Bar dataKey="hours" radius={[0, 6, 6, 0]} maxBarSize={22} isAnimationActive={false}>
                                {progressData.map((entry) => <Cell key={entry.chartKey} fill={entry.is_sunday ? "#a1a1aa" : entry.color} />)}
                                <LabelList dataKey="hours" position="right" content={(props: any) => {
                                    const row = progressData[props.index];
                                    return row ? <text x={props.x + props.width + 7} y={props.y + props.height / 2} fill="#475569" fontSize={11} dominantBaseline="middle">{row.is_sunday ? "Off" : `${row.hours}/8`}</text> : null;
                                }} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </Spin>
        </Card>
    );
}
