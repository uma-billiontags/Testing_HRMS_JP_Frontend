import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Progress, Select, Space, Switch, Table, Tabs, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { EditOutlined, PlusOutlined, ReloadOutlined, TrophyOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";

const BASE_URL = import.meta.env.VITE_BASE_URL;
function headers(): HeadersInit {
    try { const auth = JSON.parse(localStorage.getItem("task_tracker_auth") || "{}"); return auth.token ? { Authorization: `Token ${auth.token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" }; }
    catch { return { "Content-Type": "application/json" }; }
}
type Employee = { id: number; employee_id?: string; name: string; department?: string; role?: string };
type TargetFrequency = "daily" | "weekly" | "monthly";
type RecurringMonth = { target_id: number; month: string; month_label: string; target_frequency: TargetFrequency; target_value: number; monthly_target: number; completed_count: number; score_percentage: number; incentive_percentage: number; calculated_incentive_percentage: number; incentive_is_manual: boolean; is_active: boolean; outcome: "met" | "missed" | "in_progress" | "upcoming" | "paused" };
type RecurringTarget = { id: number; target_ids: number[]; project_name: string; metric_name: string; employee: { id: number; employee_id?: string; name: string; department?: string; role?: string }; target_count: number; completed_count: number; score_percentage: number; is_active: boolean; status: "Active" | "Paused" | "Mixed"; months: RecurringMonth[] };
type NormalWeek = { week_start: string; week_end: string; assigned_hours: number; worked_hours: number; assigned_tasks: number; completed_tasks: number; hours_percentage: number | null; completion_percentage: number | null; average_rating: number | null; quality_percentage: number | null; rated_tasks: number; calculated_percentage: number | null; manual_percentage: number | null; percentage: number | null; outcome: "met" | "missed" | "in_progress" | "upcoming" | "no_data" };
type NormalSummary = { assigned_hours: number; worked_hours: number; assigned_tasks: number; completed_tasks: number; average_rating: number | null; hours_percentage: number | null; completion_percentage: number | null; quality_percentage: number | null; kpi_percentage: number | null; recommended_hike_percentage: number };
type NormalMonth = { month: string; month_label: string; average_percentage: number | null; weeks: NormalWeek[] };
type NormalRow = { employee: { id: number; employee_id: string; name: string; department: string }; current_week: NormalWeek | null; year_summary: NormalSummary; months: NormalMonth[] };
async function responseData(response: Response) {
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) return response.json();
    const body = await response.text();
    throw new Error(`KPI API returned HTTP ${response.status} instead of JSON. Check that the backend is running the updated code. ${body.slice(0, 100)}`);
}

function calculateMonthlyTarget(month: Dayjs | undefined, frequency: TargetFrequency, value: number) {
    if (!month || value <= 0) return null;
    if (frequency === "daily") return value * month.daysInMonth();
    if (frequency === "monthly") return value;
    const first = month.startOf("month");
    const last = month.endOf("month");
    let weekStart = first.subtract((first.day() + 6) % 7, "day");
    let weeksInMonth = 0;
    while (weekStart.isBefore(last, "day") || weekStart.isSame(last, "day")) {
        const thursday = weekStart.add(3, "day");
        if (thursday.month() === first.month() && thursday.year() === first.year()) weeksInMonth += 1;
        weekStart = weekStart.add(7, "day");
    }
    return value * weeksInMonth;
}

export default function RecurringKpiTargets() {
    const [form] = Form.useForm();
    const [targets, setTargets] = useState<RecurringTarget[]>([]);
    const [normalRows, setNormalRows] = useState<NormalRow[]>([]);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [departments, setDepartments] = useState<string[]>([]);
    const [projects, setProjects] = useState<string[]>([]);
    const [addProjectOpen, setAddProjectOpen] = useState(false);
    const [newProjectName, setNewProjectName] = useState("");
    const selectedDepartment = Form.useWatch("department", form) as string | undefined;
    const targetMonthValue = Form.useWatch("target_month", form) as Dayjs | undefined;
    const targetFrequencyValue = (Form.useWatch("target_frequency", form) || "monthly") as TargetFrequency;
    const targetCountValue = Number(Form.useWatch("target_value", form) || 0);
    const calculatedMonthlyTarget = calculateMonthlyTarget(targetMonthValue, targetFrequencyValue, targetCountValue);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [activeTab, setActiveTab] = useState("normal");
    const currentYear = new Date().getFullYear();
    const [selectedYear, setSelectedYear] = useState<number>(currentYear);
    const [availableYears, setAvailableYears] = useState<number[]>([currentYear, currentYear - 1, currentYear - 2, currentYear - 3]);
    const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | undefined>(undefined);
    const [scoreEdit, setScoreEdit] = useState<{ employee_id: number; week_start: string; percentage: number; calculated_percentage: number } | null>(null);
    const [scoreSaving, setScoreSaving] = useState(false);
    const [incentiveEdit, setIncentiveEdit] = useState<{ target_id: number; month_label: string; percentage: number; calculated_percentage: number } | null>(null);
    const [incentiveSaving, setIncentiveSaving] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [targetResponse, employeeResponse, departmentResponse, normalResponse] = await Promise.all([
                fetch(`${BASE_URL}/api/tasks/kpi/recurring-targets/`, { headers: headers() }),
                fetch(`${BASE_URL}/api/tasks/get_all_employees/`, { headers: headers() }),
                fetch(`${BASE_URL}/api/auth/employees/departments/`, { headers: headers() }),
                fetch(`${BASE_URL}/api/tasks/kpi/normal-weekly/?year=${selectedYear}`, { headers: headers() }),
            ]);
            const [targetData, employeeData, departmentData, normalData] = await Promise.all([responseData(targetResponse), responseData(employeeResponse), responseData(departmentResponse), responseData(normalResponse)]);
            if (!targetResponse.ok) throw new Error(targetData.detail || "Could not load KPI targets.");
            if (!employeeResponse.ok) throw new Error(employeeData.detail || "Could not load employees.");
            if (!departmentResponse.ok) throw new Error(departmentData.detail || "Could not load departments.");
            if (!normalResponse.ok) throw new Error(normalData.detail || "Could not load normal task KPI data.");
            setTargets(Array.isArray(targetData) ? targetData : []);
            setEmployees(Array.isArray(employeeData) ? employeeData : []);
            setDepartments(Array.isArray(departmentData) ? departmentData : []);
            setNormalRows(Array.isArray(normalData.data) ? normalData.data : []);
            if (Array.isArray(normalData.available_years) && normalData.available_years.length > 0) {
                setAvailableYears(normalData.available_years);
            }
        } catch (error) { message.error(error instanceof Error ? error.message : "Could not load KPI data."); }
        finally { setLoading(false); }
    }, [selectedYear]);
    useEffect(() => { void load(); }, [load]);

    useEffect(() => {
        if (!selectedDepartment) {
            setProjects([]);
            return;
        }
        let cancelled = false;
        const loadProjects = async () => {
            try {
                const response = await fetch(`${BASE_URL}/api/tasks/departments/projects/?department=${encodeURIComponent(selectedDepartment)}&mode=recurring`, { headers: headers() });
                const data = await responseData(response);
                if (!response.ok) throw new Error(data.detail || "Could not load projects.");
                const projectNames = [
                    ...(Array.isArray(data) ? data.map((item: { project_name?: string }) => item.project_name || "") : []),
                    ...targets.filter((target) => target.employee.department === selectedDepartment).map((target) => target.project_name),
                ].map((name) => name.trim()).filter(Boolean);
                if (!cancelled) setProjects(Array.from(new Map(projectNames.map((name) => [name.toLocaleLowerCase(), name])).values()).sort((a, b) => a.localeCompare(b)));
            } catch (error) {
                if (!cancelled) message.error(error instanceof Error ? error.message : "Could not load projects.");
            }
        };
        void loadProjects();
        return () => { cancelled = true; };
    }, [selectedDepartment, targets]);

    const createTarget = async (values: { project_name: string; metric_name: string; employee_id: number; target_month: Dayjs; target_frequency: TargetFrequency; target_value: number }) => {
        setSaving(true);
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/kpi/recurring-targets/`, { method: "POST", headers: headers(), body: JSON.stringify({ ...values, target_month: values.target_month.startOf("month").format("YYYY-MM-DD") }) });
            const data = await responseData(response);
            if (!response.ok) throw new Error(data.detail || "Could not create KPI target.");
            message.success("Monthly recurring KPI target created.");
            form.resetFields();
            await load();
        } catch (error) { message.error(error instanceof Error ? error.message : "Could not create KPI target."); }
        finally { setSaving(false); }
    };

    const toggleTarget = async (row: RecurringTarget) => {
        try {
            const nextActive = !row.is_active;
            const responses = await Promise.all(row.target_ids.map((id) => fetch(`${BASE_URL}/api/tasks/kpi/recurring-targets/${id}/`, { method: "PATCH", headers: headers(), body: JSON.stringify({ is_active: nextActive }) })));
            const failedResponse = responses.find((response) => !response.ok);
            if (failedResponse) {
                const data = await responseData(failedResponse);
                throw new Error(data.detail || "Could not update KPI target.");
            }
            await load();
        } catch (error) { message.error(error instanceof Error ? error.message : "Could not update KPI target."); }
    };

    const saveIncentive = async (reset = false) => {
        if (!incentiveEdit) return;
        setIncentiveSaving(true);
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/kpi/recurring-targets/${incentiveEdit.target_id}/`, {
                method: "PATCH",
                headers: headers(),
                body: JSON.stringify(reset ? { reset_incentive: true } : { incentive_percentage: incentiveEdit.percentage }),
            });
            const data = await responseData(response);
            if (!response.ok) throw new Error(data.detail || "Could not save the monthly incentive percentage.");
            message.success(reset ? "Monthly incentive reset to its calculated value." : "Monthly incentive percentage saved.");
            setIncentiveEdit(null);
            await load();
        } catch (error) {
            message.error(error instanceof Error ? error.message : "Could not save the monthly incentive percentage.");
        } finally {
            setIncentiveSaving(false);
        }
    };

    const saveScoreOverride = async () => {
        if (!scoreEdit) return;
        setScoreSaving(true);
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/kpi/normal-weekly/override/`, {
                method: "PUT",
                headers: headers(),
                body: JSON.stringify({ employee_id: scoreEdit.employee_id, week_start: scoreEdit.week_start, percentage: scoreEdit.percentage }),
            });
            const data = await responseData(response);
            if (!response.ok) throw new Error(data.detail || "Could not save the weekly KPI percentage.");
            message.success("Weekly KPI percentage updated.");
            setScoreEdit(null);
            await load();
        } catch (error) { message.error(error instanceof Error ? error.message : "Could not save the weekly KPI percentage."); }
        finally { setScoreSaving(false); }
    };

    const clearScoreOverride = async () => {
        if (!scoreEdit) return;
        setScoreSaving(true);
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/kpi/normal-weekly/override/`, {
                method: "DELETE",
                headers: headers(),
                body: JSON.stringify({ employee_id: scoreEdit.employee_id, week_start: scoreEdit.week_start }),
            });
            if (!response.ok) {
                const data = await responseData(response);
                throw new Error(data.detail || "Could not reset the weekly KPI percentage.");
            }
            message.success("Weekly KPI percentage reset to its calculated value.");
            setScoreEdit(null);
            await load();
        } catch (error) { message.error(error instanceof Error ? error.message : "Could not reset the weekly KPI percentage."); }
        finally { setScoreSaving(false); }
    };

    const addProject = () => {
        const name = newProjectName.trim();
        const department = form.getFieldValue("department") as string | undefined;
        if (!name) {
            message.error("Enter a project name.");
            return;
        }
        if (!department) {
            message.error("Select a department before adding a project.");
            return;
        }
        const existing = projects.find((project) => project.toLocaleLowerCase() === name.toLocaleLowerCase());
        if (existing) {
            form.setFieldsValue({ project_name: existing });
            message.info("That project is already available and has been selected.");
            setNewProjectName("");
            setAddProjectOpen(false);
        } else {
            void (async () => {
                try {
                    const response = await fetch(`${BASE_URL}/api/tasks/departments/projects/`, {
                        method: "POST",
                        headers: headers(),
                        body: JSON.stringify({ department, project_name: name, mode: "recurring" }),
                    });
                    const data = await responseData(response);
                    if (!response.ok) throw new Error(data.detail || "Could not save project.");
                    setProjects((current) => [...current, name].sort((a, b) => a.localeCompare(b)));
                    form.setFieldsValue({ project_name: name });
                    message.success(`Project ${name} added under ${department}.`);
                    setNewProjectName("");
                    setAddProjectOpen(false);
                } catch (error) {
                    message.error(error instanceof Error ? error.message : "Could not save project.");
                }
            })();
        }
    };

    const normalWeekColumns = (employeeId: number): ColumnsType<NormalWeek> => [
        { title: "WEEK", key: "week", render: (_, week) => `${week.week_start} - ${week.week_end}` },
        { title: "WEEKLY KPI", key: "percentage", render: (_, week) => <Space><Typography.Text strong>{week.percentage === null ? "N/A" : `${week.percentage}%`}</Typography.Text>{week.manual_percentage !== null && <Tag color="gold">Edited</Tag>}<Button type="text" size="small" icon={<EditOutlined />} aria-label="Edit weekly KPI percentage" onClick={() => setScoreEdit({ employee_id: employeeId, week_start: week.week_start, percentage: week.percentage ?? 0, calculated_percentage: week.calculated_percentage ?? 0 })} /></Space> },
        { title: "ASSIGNED HOURS", dataIndex: "assigned_hours", render: (value: number) => `${value}h` },
        { title: "WORKED HOURS", dataIndex: "worked_hours", render: (value: number) => `${value}h` },
        { title: "ASSIGNED TASKS", dataIndex: "assigned_tasks" },
        { title: "COMPLETED TASKS", key: "completed", render: (_, week) => `${week.completed_tasks} / ${week.assigned_tasks}` },
        { title: "AVERAGE RATING", key: "rating", render: (_, week) => week.average_rating === null ? "N/A" : `${week.average_rating} / 5 (${week.rated_tasks} rated)` },
    ];
    const filteredNormalRows = useMemo(
        () => selectedEmployeeId === undefined ? normalRows : normalRows.filter((row) => row.employee.id === selectedEmployeeId),
        [normalRows, selectedEmployeeId],
    );

    const normalColumns: ColumnsType<NormalRow> = [
        { title: "EMPLOYEE TAG ID", dataIndex: ["employee", "employee_id"], key: "employee_id" },
        { title: "EMPLOYEE", dataIndex: ["employee", "name"], key: "employee" },
        { title: "DEPARTMENT", dataIndex: ["employee", "department"], key: "department", render: (value: string) => value || "—" },
        { title: "ROLE", dataIndex: ["employee", "role"], key: "role", render: (value: string) => value || "—" },
        { title: "TOTAL ASSIGNED HOURS", key: "assigned-hours", render: (_, row) => `${row.year_summary.assigned_hours}h` },
        { title: "TOTAL WORKED HOURS", key: "worked-hours", render: (_, row) => `${row.year_summary.worked_hours}h` },
        { title: "TOTAL ASSIGNED TASKS", key: "assigned-tasks", render: (_, row) => row.year_summary.assigned_tasks },
        { title: "TOTAL COMPLETED TASKS", key: "completed-tasks", render: (_, row) => row.year_summary.completed_tasks },
        { title: "AVERAGE RATING", key: "rating", render: (_, row) => { const rating = row.year_summary.average_rating; return rating === null ? "N/A" : `${rating} / 5`; } },
        { title: "RECOMMENDED HIKE", key: "hike", render: (_, row) => <div><Typography.Text strong>{row.year_summary.recommended_hike_percentage}%</Typography.Text><br /><Typography.Text type="secondary">Annual KPI {row.year_summary.kpi_percentage === null ? "N/A" : `${row.year_summary.kpi_percentage}%`}</Typography.Text></div> },
    ];
    const recurringColumns: ColumnsType<RecurringTarget> = [
        { title: "PROJECT", dataIndex: "project_name", key: "project_name", render: (value: string, row) => <div><Typography.Text strong>{value}</Typography.Text><br /><Typography.Text type="secondary">{row.metric_name}</Typography.Text></div> },
        { title: "EMPLOYEE TAG ID", dataIndex: ["employee", "employee_id"], key: "employee_id", render: (value: string) => value || "—" },
        { title: "EMPLOYEE", dataIndex: ["employee", "name"], key: "employee" },
        { title: "DEPARTMENT", dataIndex: ["employee", "department"], key: "department", render: (value: string) => value || "—" },
        { title: "ROLE", dataIndex: ["employee", "role"], key: "role", render: (value: string) => value || "—" },
        { title: "STATUS", key: "status", render: (_, row) => <Space><Tag color={row.status === "Active" ? "green" : row.status === "Mixed" ? "gold" : "default"}>{row.status}</Tag><Switch size="small" checked={row.is_active} onChange={() => void toggleTarget(row)} /></Space> },
    ];
    return <div style={{ maxWidth: 1240, margin: "0 auto" }}>
        <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
            {
                key: "normal",
                label: "Normal Task",
                children: <Card
                    title="Normal Task Weekly KPI"
                    extra={
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                                    Year:
                                </span>
                                <Select
                                    value={selectedYear}
                                    onChange={(yr) => setSelectedYear(yr)}
                                    style={{ width: 100 }}
                                    options={availableYears.map((y) => ({
                                        value: y,
                                        label: String(y),
                                    }))}
                                />
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                                    Employee:
                                </span>
                                <Select
                                    value={selectedEmployeeId}
                                    onChange={(val) => setSelectedEmployeeId(val)}
                                    style={{ minWidth: 200 }}
                                    placeholder="All Employees"
                                    allowClear
                                    showSearch
                                    filterOption={(input, option) =>
                                        String(option?.label ?? "").toLowerCase().includes(input.toLowerCase())
                                    }
                                    options={employees.map((e) => ({
                                        value: e.id,
                                        label: `${e.name}${e.employee_id ? ` (${e.employee_id})` : ""}`,
                                    }))}
                                />
                            </div>
                            <Button icon={<ReloadOutlined />} onClick={() => void load()} style={{ borderRadius: 8 }}>
                                Refresh
                            </Button>
                        </div>
                    }
                    style={{ borderRadius: 14, boxShadow: "var(--shadow-card)" }}
                >
                    <Alert showIcon type="info" style={{ marginBottom: 18 }} message={`Normal, inter-team, and AdOps tasks only. The summary totals cover all ${selectedYear} months. Annual KPI: hours completed versus assigned (40%), completed tasks (30%), and average task rating (30%); missing components are excluded and remaining weights are scaled. Recommended hike bands: KPI below 60% → 0%, 60–69.9% → 2%, 70–79.9% → 4%, 80–89.9% → 6%, and 90%+ → 8%. This is a planning recommendation; use the weekly rows and pencil for detailed review.`} />
                    <Table<NormalRow> rowKey={(row) => row.employee.id} columns={normalColumns} dataSource={filteredNormalRows} loading={loading} pagination={{ pageSize: 10 }} scroll={{ x: 1500 }} expandable={{ expandedRowRender: (row) => <Table<NormalMonth> rowKey="month" size="small" pagination={false} dataSource={[...row.months].reverse()} columns={[
                        { title: "MONTH", dataIndex: "month_label", key: "month" },
                        { title: "AVERAGE WEEKLY KPI", key: "score", render: (_, month) => month.average_percentage === null ? "No completed/current weeks" : <Progress percent={month.average_percentage} size="small" style={{ maxWidth: 220 }} /> },
                        { title: "WEEKS", key: "weeks", render: (_, month) => `${month.weeks.length} weekly rows` },
                    ]} expandable={{ expandedRowRender: (month) => <Table<NormalWeek> rowKey="week_start" size="small" pagination={false} dataSource={month.weeks} columns={normalWeekColumns(row.employee.id)} /> }} /> }} locale={{ emptyText: "No normal, inter-team, or AdOps tasks were found for this year." }} />
                </Card>,
            },
            {
                key: "recurring",
                label: "Recurring Task",
                children: <>
                    <Card style={{ borderRadius: 14, boxShadow: "var(--shadow-card)", marginBottom: 18 }}>
                        <Space align="start" style={{ width: "100%", justifyContent: "space-between" }}>
                            <Space align="start"><TrophyOutlined style={{ fontSize: 24, color: "var(--accent)" }} /><div><Typography.Title level={3} style={{ margin: 0 }}>Recurring KPI Targets</Typography.Title><Typography.Text type="secondary">Set a weekly approved work target for an employee and project.</Typography.Text></div></Space>
                            <Button icon={<ReloadOutlined />} onClick={() => void load()}>Refresh</Button>
                        </Space>
                        <Alert showIcon type="info" style={{ margin: "20px 0" }} message="Choose a daily, weekly, or monthly target rate. The monthly target is daily rate × calendar days in the month, weekly rate × the month’s displayed weeks, or the entered monthly rate. Only future months can be selected. Monthly attainment = completed occurrences ÷ monthly target × 100. Incentive bands: below 80% = 0%, 80–89.9% = 2%, 90–99.9% = 4%, and 100% or more = 5%. The pencil lets an admin override a month’s incentive." />
                        <Typography.Title level={5}>Create KPI target</Typography.Title>
                        <Form form={form} layout="vertical" initialValues={{ target_frequency: "monthly" }} onFinish={createTarget}>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, alignItems: "end" }}>
                                <Form.Item name="department" label="Department" rules={[{ required: true, message: "Select a department" }]}><Select showSearch optionFilterProp="label" placeholder="Select department" options={departments.map((department) => ({ value: department, label: department }))} onChange={() => form.setFieldsValue({ project_name: undefined, employee_id: undefined })} /></Form.Item>
                                <Form.Item name="project_name" label="Project name" rules={[{ required: true, message: "Select or add a project" }]}><Select showSearch optionFilterProp="label" placeholder="Select or add a project" options={[...projects.map((project) => ({ value: project, label: project })), { value: "__ADD_NEW_PROJECT__", label: "Add New Project" }]} optionRender={(option) => option.value === "__ADD_NEW_PROJECT__" ? <span style={{ color: "var(--accent)", fontWeight: 650 }}>+ Add New Project</span> : <span>{option.label}</span>} onChange={(value) => { if (value === "__ADD_NEW_PROJECT__") { form.setFieldsValue({ project_name: undefined }); setNewProjectName(""); setAddProjectOpen(true); } }} /></Form.Item>
                                <Form.Item name="employee_id" label="For employee" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" placeholder="Select employee" options={employees.filter((employee) => employee.department === selectedDepartment).map((employee) => ({ value: employee.id, label: employee.name }))} /></Form.Item>
                                <Form.Item name="metric_name" label="KPI metric" rules={[{ required: true }]}><Input placeholder="e.g. Orders converted" /></Form.Item>
                                <Form.Item name="target_month" label="Target month" rules={[{ required: true, message: "Select an upcoming month" }]}><DatePicker picker="month" disabledDate={(current) => current.startOf("month").isBefore(dayjs().add(1, "month").startOf("month"))} style={{ width: "100%" }} placeholder="Select upcoming month" /></Form.Item>
                                <Form.Item name="target_frequency" label="Target frequency" rules={[{ required: true }]}><Select options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} /></Form.Item>
                                <Form.Item name="target_value" label={`Target value (${targetFrequencyValue})`} rules={[{ required: true, message: "Enter a target value" }]}><InputNumber min={1} precision={0} style={{ width: "100%" }} placeholder="e.g. 2" /></Form.Item>
                                <Form.Item label="Calculated monthly target"><Input value={calculatedMonthlyTarget === null ? "Select a month and enter a target" : `${calculatedMonthlyTarget} approved tasks`} readOnly /></Form.Item>
                                <Form.Item label=" "><Button type="primary" htmlType="submit" icon={<PlusOutlined />} loading={saving} block>Create target</Button></Form.Item>
                            </div>
                        </Form>
                    </Card>
                    <Card title="Monthly progress by project" style={{ borderRadius: 14, boxShadow: "var(--shadow-card)" }}>
                        <Table<RecurringTarget> rowKey="id" columns={recurringColumns} dataSource={targets} loading={loading} pagination={{ pageSize: 10 }} scroll={{ x: 950 }} expandable={{ expandedRowRender: (row) => <Table<RecurringMonth> rowKey="month" size="small" pagination={false} dataSource={[...row.months].reverse()} columns={[
                            { title: "MONTH", dataIndex: "month_label", key: "month" },
                            { title: "TARGET RATE", key: "rate", render: (_, month) => `${month.target_value} / ${month.target_frequency === "daily" ? "day" : month.target_frequency === "weekly" ? "week" : "month"}` },
                            { title: "MONTHLY TARGET", dataIndex: "monthly_target", key: "target" },
                            { title: "COMPLETED", dataIndex: "completed_count", key: "completed" },
                            { title: "PROGRESS", key: "score", render: (_, month) => <Progress percent={month.score_percentage} size="small" style={{ maxWidth: 180 }} /> },
                            { title: "INCENTIVE %", key: "incentive", render: (_, month) => <Space><Typography.Text>{month.incentive_percentage}%</Typography.Text>{month.incentive_is_manual && <Tag color="gold">Edited</Tag>}<Button type="text" size="small" icon={<EditOutlined />} aria-label={`Edit ${month.month_label} incentive percentage`} onClick={() => setIncentiveEdit({ target_id: month.target_id, month_label: month.month_label, percentage: month.incentive_percentage, calculated_percentage: month.calculated_incentive_percentage })} /></Space> },
                            { title: "STATUS", key: "status", render: (_, month) => <Tag color={month.outcome === "met" ? "green" : month.outcome === "missed" ? "red" : month.outcome === "paused" ? "default" : "blue"}>{month.outcome === "in_progress" ? "In progress" : month.outcome === "upcoming" ? "Upcoming" : month.outcome === "met" ? "Target met" : month.outcome === "paused" ? "Paused" : "Missed"}</Tag> },
                        ]} /> }} locale={{ emptyText: "No recurring KPI targets yet. Choose an upcoming month and create a target above." }} />
                    </Card>
                </>,
            },
        ]} />
        <Modal open={scoreEdit !== null} title="Edit weekly KPI percentage" onCancel={() => setScoreEdit(null)} confirmLoading={scoreSaving} onOk={() => void saveScoreOverride()} okText="Save percentage" footer={(_, { OkBtn, CancelBtn }) => <Space><Button onClick={() => void clearScoreOverride()} loading={scoreSaving}>Reset to calculated</Button><CancelBtn /><OkBtn /></Space>}>
            <Typography.Paragraph type="secondary">Calculated score: {scoreEdit?.calculated_percentage ?? 0}%. Enter the weekly percentage to display. This override will be saved with this employee and week.</Typography.Paragraph>
            <InputNumber min={0} max={100} precision={2} value={scoreEdit?.percentage ?? 0} onChange={(value) => setScoreEdit((current) => current && value !== null ? { ...current, percentage: value } : current)} addonAfter="%" style={{ width: "100%" }} />
        </Modal>
        <Modal open={incentiveEdit !== null} title={`Edit incentive percentage${incentiveEdit ? ` · ${incentiveEdit.month_label}` : ""}`} onCancel={() => setIncentiveEdit(null)} confirmLoading={incentiveSaving} onOk={() => void saveIncentive()} okText="Save percentage" footer={(_, { OkBtn, CancelBtn }) => <Space><Button onClick={() => void saveIncentive(true)} loading={incentiveSaving}>Reset to calculated ({incentiveEdit?.calculated_percentage ?? 0}%)</Button><CancelBtn /><OkBtn /></Space>}>
            <Typography.Paragraph type="secondary">Calculated recommendation: {incentiveEdit?.calculated_percentage ?? 0}%. Enter the incentive percentage for this project and month.</Typography.Paragraph>
            <InputNumber min={0} max={100} precision={2} value={incentiveEdit?.percentage ?? 0} onChange={(value) => setIncentiveEdit((current) => current && value !== null ? { ...current, percentage: value } : current)} addonAfter="%" style={{ width: "100%" }} />
        </Modal>
        <Modal
            open={addProjectOpen}
            onCancel={() => { setAddProjectOpen(false); setNewProjectName(""); }}
            title="Add New Project"
            okText="Add Project"
            centered
            onOk={addProject}
        >
            <Form layout="vertical">
                <Form.Item label="Project name" required>
                    <Input autoFocus placeholder="e.g. June Sales Operations" value={newProjectName} onChange={(event) => setNewProjectName(event.target.value)} onPressEnter={addProject} />
                </Form.Item>
            </Form>
            <Typography.Text type="secondary">The project will be added to the selected department recurring projects. Select the same project when creating the employee recurring task.</Typography.Text>
        </Modal>
    </div>;
}
