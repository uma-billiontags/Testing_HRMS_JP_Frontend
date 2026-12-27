import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Progress, Select, Space, Table, Tabs, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { ReloadOutlined } from "@ant-design/icons";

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

type NormalWeek = {
    week_start: string;
    week_end: string;
    assigned_hours: number;
    worked_hours: number;
    assigned_tasks: number;
    completed_tasks: number;
    average_rating: number | null;
    rated_tasks: number;
    percentage: number | null;
    manual_percentage: number | null;
};
type NormalMonth = { month: string; month_label: string; average_percentage: number | null; weeks: NormalWeek[] };
type NormalRow = {
    employee: { id: number; employee_id: string; name: string };
    year_summary: { assigned_hours: number; worked_hours: number; assigned_tasks: number; completed_tasks: number; average_rating: number | null; kpi_percentage: number | null };
    months: NormalMonth[];
};
type RecurringMonth = {
    month: string;
    month_label: string;
    monthly_target: number;
    completed_count: number;
    score_percentage: number;
    incentive_percentage: number;
    outcome: "met" | "missed" | "in_progress" | "upcoming" | "paused";
};
type RecurringTarget = {
    id: number;
    project_name: string;
    metric_name: string;
    target_count: number;
    completed_count: number;
    score_percentage: number;
    status: "Active" | "Paused" | "Mixed";
    months: RecurringMonth[];
};

async function readResponse(response: Response) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || "Could not load your KPI progress.");
    return data;
}

const outcomeLabel: Record<RecurringMonth["outcome"], string> = {
    met: "Target met",
    missed: "Missed",
    in_progress: "In progress",
    upcoming: "Upcoming",
    paused: "Paused",
};

export default function MyKpiProgress() {
    const currentYear = new Date().getFullYear();
    const [year, setYear] = useState(currentYear);
    const [availableYears, setAvailableYears] = useState([currentYear, currentYear - 1, currentYear - 2, currentYear - 3]);
    const [normalRows, setNormalRows] = useState<NormalRow[]>([]);
    const [recurringTargets, setRecurringTargets] = useState<RecurringTarget[]>([]);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [normalResponse, recurringResponse] = await Promise.all([
                fetch(`${BASE_URL}/api/tasks/kpi/normal-weekly/?year=${year}`, { headers: authHeaders() }),
                fetch(`${BASE_URL}/api/tasks/kpi/recurring-targets/`, { headers: authHeaders() }),
            ]);
            const [normalData, recurringData] = await Promise.all([readResponse(normalResponse), readResponse(recurringResponse)]);
            setNormalRows(Array.isArray(normalData.data) ? normalData.data : []);
            setRecurringTargets(Array.isArray(recurringData) ? recurringData : []);
            if (Array.isArray(normalData.available_years) && normalData.available_years.length) setAvailableYears(normalData.available_years);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "Could not load your KPI progress.");
        } finally {
            setLoading(false);
        }
    }, [year]);

    useEffect(() => { void load(); }, [load]);

    const weeklyColumns: ColumnsType<NormalWeek> = [
        { title: "WEEK", key: "week", render: (_, week) => `${week.week_start} – ${week.week_end}` },
        { title: "WEEKLY KPI", key: "kpi", render: (_, week) => <Space><Typography.Text strong>{week.percentage === null ? "N/A" : `${week.percentage}%`}</Typography.Text>{week.manual_percentage !== null && <Tag color="gold">Edited</Tag>}</Space> },
        { title: "ASSIGNED HOURS", dataIndex: "assigned_hours", render: (value: number) => `${value}h` },
        { title: "WORKED HOURS", dataIndex: "worked_hours", render: (value: number) => `${value}h` },
        { title: "TASKS COMPLETED", key: "tasks", render: (_, week) => `${week.completed_tasks} / ${week.assigned_tasks}` },
        { title: "AVERAGE RATING", key: "rating", render: (_, week) => week.average_rating === null ? "N/A" : `${week.average_rating} / 5 (${week.rated_tasks} rated)` },
    ];

    const recurringColumns: ColumnsType<RecurringTarget> = [
        { title: "PROJECT", dataIndex: "project_name", key: "project", render: (value: string, row) => <div><Typography.Text strong>{value}</Typography.Text><br /><Typography.Text type="secondary">{row.metric_name}</Typography.Text></div> },
        { title: "COMPLETED / TARGET", key: "counts", render: (_, row) => <div><Typography.Text strong>{row.completed_count} / {row.target_count}</Typography.Text><Progress percent={row.score_percentage} size="small" /></div> },
        { title: "STATUS", dataIndex: "status", key: "status", render: (value: RecurringTarget["status"]) => <Tag color={value === "Active" ? "green" : value === "Mixed" ? "gold" : "default"}>{value}</Tag> },
    ];

    const recurringMonthColumns: ColumnsType<RecurringMonth> = [
        { title: "MONTH", dataIndex: "month_label", key: "month" },
        { title: "MONTHLY TARGET", dataIndex: "monthly_target", key: "target" },
        { title: "COMPLETED", dataIndex: "completed_count", key: "completed" },
        { title: "PROGRESS", key: "progress", render: (_, month) => <Progress percent={month.score_percentage} size="small" style={{ maxWidth: 180 }} /> },
        { title: "INCENTIVE %", dataIndex: "incentive_percentage", key: "incentive", render: (value: number) => `${value}%` },
        { title: "STATUS", dataIndex: "outcome", key: "status", render: (value: RecurringMonth["outcome"]) => <Tag color={value === "met" ? "green" : value === "missed" ? "red" : value === "paused" ? "default" : "blue"}>{outcomeLabel[value]}</Tag> },
    ];

    const ownRow = normalRows[0];
    return <Card
        title="My KPI Progress"
        extra={<Space><Select aria-label="KPI year" value={year} onChange={setYear} options={availableYears.map((item) => ({ value: item, label: String(item) }))} style={{ width: 100 }} /><Button icon={<ReloadOutlined />} onClick={() => void load()}>Refresh</Button></Space>}
        style={{ borderRadius: 12, marginBottom: 18, boxShadow: "var(--shadow-card)" }}
    >
        <Tabs items={[
            {
                key: "normal",
                label: "Normal Task",
                children: ownRow ? <>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
                        <KpiStat label="Assigned hours" value={`${ownRow.year_summary.assigned_hours}h`} />
                        <KpiStat label="Worked hours" value={`${ownRow.year_summary.worked_hours}h`} />
                        <KpiStat label="Tasks completed" value={`${ownRow.year_summary.completed_tasks} / ${ownRow.year_summary.assigned_tasks}`} />
                        <KpiStat label="Average rating" value={ownRow.year_summary.average_rating === null ? "N/A" : `${ownRow.year_summary.average_rating} / 5`} />
                        <KpiStat label="Annual KPI" value={ownRow.year_summary.kpi_percentage === null ? "N/A" : `${ownRow.year_summary.kpi_percentage}%`} />
                    </div>
                    <Table<NormalMonth> rowKey="month" size="small" pagination={false} loading={loading} dataSource={[...ownRow.months].reverse()} columns={[
                        { title: "MONTH", dataIndex: "month_label", key: "month" },
                        { title: "AVERAGE WEEKLY KPI", key: "score", render: (_, month) => month.average_percentage === null ? "No scored weeks" : <Progress percent={month.average_percentage} size="small" style={{ maxWidth: 220 }} /> },
                        { title: "WEEKS", key: "weeks", render: (_, month) => `${month.weeks.length} weeks` },
                    ]} expandable={{ expandedRowRender: (month) => <Table<NormalWeek> rowKey="week_start" size="small" pagination={false} dataSource={month.weeks} columns={weeklyColumns} /> }} />
                </> : <Typography.Text type="secondary">No normal or inter-team task progress is available for {year}.</Typography.Text>,
            },
            {
                key: "recurring",
                label: "Recurring Task",
                children: <Table<RecurringTarget> rowKey="id" size="small" pagination={false} loading={loading} dataSource={recurringTargets} columns={recurringColumns} expandable={{ expandedRowRender: (row) => <Table<RecurringMonth> rowKey="month" size="small" pagination={false} dataSource={[...row.months].reverse()} columns={recurringMonthColumns} /> }} locale={{ emptyText: "No recurring KPI targets are assigned to you." }} />,
            },
        ]} />
        <Alert showIcon type="info" style={{ marginTop: 14 }} message="This page shows only your own normal, inter-team, and recurring task progress." />
    </Card>;
}

function KpiStat({ label, value }: { label: string; value: string }) {
    return <div style={{ flex: "1 1 140px", minWidth: 130, padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8 }}>
        <Typography.Text type="secondary" style={{ display: "block", fontSize: 11, fontWeight: 650, textTransform: "uppercase" }}>{label}</Typography.Text>
        <Typography.Text strong style={{ fontSize: 18 }}>{value}</Typography.Text>
    </div>;
}
