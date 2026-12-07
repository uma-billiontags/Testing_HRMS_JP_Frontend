// Audit_History_Admin.tsx
// Admin-only — GET /api/activity/?task_id=&action=&employee= — sitewide
// ActivityLog feed (capped at 500 rows server-side), most recent first.

import { useEffect, useState, useCallback, useMemo } from "react";
import { Table, Button, Input, Select, DatePicker, message } from "antd";
import { SearchOutlined, ReloadOutlined } from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";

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

interface ActivityRow {
    id: number;
    task_id: string;
    sub_task_id: string | null;
    task_name: string;
    actor_name: string;
    actor_role: "admin" | "employee" | "team lead" | "system";
    action: string;
    action_label: string;
    from_status: string;
    to_status: string;
    details: Record<string, any>;
    created_at: string;
}

interface EmployeeOption { id: number; name: string; department?: string }

const ACTION_OPTIONS = [
    "created", "assigned", "started", "paused", "resumed", "submitted",
    "review_started", "approved", "rework_requested", "hold", "released_hold",
    "cancelled", "archived", "correction_requested", "correction_decided",
].map((v) => ({ value: v, label: v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) }));

// ── Same palette used across the other task screens ──
const ACTION_META: Record<string, { color: string; bg: string }> = {
    created: { color: "var(--blue)", bg: "var(--blue-bg)" },
    assigned: { color: "var(--blue)", bg: "var(--blue-bg)" },
    started: { color: "var(--blue)", bg: "var(--blue-bg)" },
    resumed: { color: "var(--blue)", bg: "var(--blue-bg)" },
    review_started: { color: "var(--purple)", bg: "var(--purple-bg)" },
    submitted: { color: "var(--purple)", bg: "var(--purple-bg)" },
    approved: { color: "var(--green)", bg: "var(--green-bg)" },
    released_hold: { color: "var(--green)", bg: "var(--green-bg)" },
    correction_decided: { color: "var(--green)", bg: "var(--green-bg)" },
    paused: { color: "var(--amber)", bg: "var(--amber-bg)" },
    hold: { color: "var(--amber)", bg: "var(--amber-bg)" },
    correction_requested: { color: "var(--amber)", bg: "var(--amber-bg)" },
    rework_requested: { color: "var(--red)", bg: "var(--red-bg)" },
    cancelled: { color: "var(--red)", bg: "var(--red-bg)" },
    archived: { color: "var(--text-muted)", bg: "var(--bg-input)" },
};

function ActionTag({ action, label }: { action: string; label: string }) {
    const meta = ACTION_META[action] ?? { color: "var(--text-secondary)", bg: "var(--bg-input)" };
    return (
        <span style={{
            fontSize: 10.5, fontWeight: 700, padding: "3px 9px", borderRadius: 10,
            color: meta.color, background: meta.bg, whiteSpace: "nowrap",
        }}>
            {label}
        </span>
    );
}

function StatCard({ label, value, changeLabel, changeType }: {
    label: string; value: number; changeLabel: string; changeType: "up" | "down" | "neutral";
}) {
    return (
        <div className="db-stat-card">
            <div className="db-stat-label">{label}</div>
            <div className="db-stat-value">{value}</div>
            <div
                className={`db-stat-change ${changeType === "neutral" ? "" : changeType}`}
                style={changeType === "neutral" ? { color: "var(--text-secondary)" } : undefined}
            >
                {changeLabel}
            </div>
        </div>
    );
}

function summarizeDetails(details: Record<string, any>): string {
    if (!details || Object.keys(details).length === 0) return "—";
    return Object.entries(details)
        .slice(0, 3)
        .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
        .join(" · ");
}

export default function Audit_History_Admin() {
    const [rows, setRows] = useState<ActivityRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [actionFilter, setActionFilter] = useState<string | undefined>(undefined);
    const [employeeFilter, setEmployeeFilter] = useState<number | undefined>(undefined);
    const [dateRange, setDateRange] = useState<[string, string] | null>(null);
    const [employees, setEmployees] = useState<EmployeeOption[]>([]);

    const fetchActivity = useCallback(() => {
        setLoading(true);
        const params = new URLSearchParams();
        if (actionFilter) params.set("action", actionFilter);
        if (employeeFilter) params.set("employee", String(employeeFilter));
        if (dateRange) {
            params.set("start_date", dateRange[0]);
            params.set("end_date", dateRange[1]);
        }
        fetch(`${BASE_URL}/api/tasks/activity/?${params.toString()}`, { headers: { ...authHeaders() } })
            .then((r) => r.json())
            .then((d) => setRows(Array.isArray(d) ? d : d.results || []))
            .catch(() => message.error("Failed to load activity log"))
            .finally(() => setLoading(false));
    }, [actionFilter, employeeFilter, dateRange]);

    useEffect(() => {
        fetch(`${BASE_URL}/api/tasks/get_all_employees/`, { headers: { ...authHeaders() } })
            .then((response) => response.ok ? response.json() : [])
            .then((data) => setEmployees(Array.isArray(data) ? data : []))
            .catch(() => message.error("Failed to load employee filter options"));
    }, []);

    useEffect(() => {
        fetchActivity();
    }, [fetchActivity]);

    const filtered = useMemo(() => {
        if (!search.trim()) return rows;
        const q = search.toLowerCase();
        return rows.filter((r) =>
            [r.task_id, r.sub_task_id, r.task_name, r.actor_name, r.action_label].some((f) => f?.toLowerCase().includes(q))
        );
    }, [rows, search]);

    const last24h = rows.filter((r) => dayjs().diff(dayjs(r.created_at), "hour") < 24).length;

    const columns: ColumnsType<ActivityRow> = [
        {
            title: "When",
            dataIndex: "created_at",
            key: "created_at",
            width: 140,
            render: (v: string) => (
                <span style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>{dayjs(v).format("DD MMM, HH:mm")}</span>
            ),
        },
        {
            title: "Task ID",
            key: "task",
            width: 200,
            render: (_: any, r: ActivityRow) => (
                <div>
                    <span style={{
                        fontSize: 11.5, fontWeight: 700, color: "var(--blue)", background: "var(--blue-bg)",
                        border: "1px solid var(--blue)", padding: "2px 10px", borderRadius: 6, whiteSpace: "nowrap",
                    }}>
                        {r.task_id}
                    </span>
                </div>
            ),
        },
                {
            title: "Sub Task ID",
            key: "sub_task_id",
            width: 200,
            render: (_: any, r: ActivityRow) => (
                <div>
                    {r.sub_task_id ? (
                        <span style={{
                            fontSize: 11.5, fontWeight: 700, color: "var(--green)", background: "var(--green-bg)",
                            border: "1px solid var(--green)", padding: "2px 10px", borderRadius: 6, whiteSpace: "nowrap",
                        }}>
                            {r.sub_task_id}
                        </span>
                    ) : (
                        <span style={{ color: "var(--text-muted)", fontSize: 12 }}>—</span>
                    )}
                    
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)", marginTop: 4 }}>
                        {r.task_name}
                    </div>
                </div>
            ),
        },
        {
            title: "Actor",
            key: "actor",
            width: 140,
            render: (_: any, r: ActivityRow) => (
                <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>{r.actor_name}</div>
                    <div style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "capitalize" }}>{r.actor_role}</div>
                </div>
            ),
        },
        {
            title: "Action",
            dataIndex: "action",
            key: "action",
            width: 150,
            render: (v: string, r: ActivityRow) => <ActionTag action={v} label={r.action_label} />,
        },
        {
            title: "Status Change",
            key: "status_change",
            width: 180,
            render: (_: any, r: ActivityRow) => (
                r.from_status || r.to_status ? (
                    <span style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                        {r.from_status ? r.from_status.replace(/_/g, " ") : "—"}{" "}
                        <span style={{ color: "var(--text-muted)" }}>→</span>{" "}
                        {r.to_status ? r.to_status.replace(/_/g, " ") : "—"}
                    </span>
                ) : <span style={{ color: "var(--text-muted)", fontSize: 12 }}>—</span>
            ),
        },
        {
            title: "Details",
            key: "details",
            width: 260,
            render: (_: any, r: ActivityRow) => (
                <div
                    style={{
                        fontSize: 11, color: "var(--text-secondary)", maxWidth: 260,
                        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}
                    title={summarizeDetails(r.details)}
                >
                    {summarizeDetails(r.details)}
                </div>
            ),
        },
    ];

    return (
        <div>
            <div className="db-stat-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
                <StatCard
                    label="Total Events (last 500)"
                    value={rows.length}
                    changeLabel="Most recent activity feed"
                    changeType="neutral"
                />
                <StatCard
                    label="In Last 24h"
                    value={last24h}
                    changeLabel="Recorded in the past day"
                    changeType="up"
                />
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
                <Input
                    placeholder="Search by task, actor, or action…"
                    prefix={<SearchOutlined style={{ color: "var(--text-muted)" }} />}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    allowClear
                    style={{
                        flex: 1, minWidth: 220, maxWidth: 320, height: 35, padding: "0 14px",
                        background: "#fff", border: "1px solid var(--accent-light)",
                        borderRadius: 9, color: "var(--text-primary)", fontSize: 13, outline: "none",
                    }}
                />
                <Select
                    placeholder="Employee"
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    value={employeeFilter}
                    onChange={setEmployeeFilter}
                    style={{ width: 190 }}
                    options={employees.map((employee) => ({ value: employee.id, label: employee.name }))}
                />
                <DatePicker.RangePicker
                    value={dateRange ? [dayjs(dateRange[0]), dayjs(dateRange[1])] : null}
                    onChange={(dates) => setDateRange(
                        dates?.[0] && dates?.[1]
                            ? [dates[0].format("YYYY-MM-DD"), dates[1].format("YYYY-MM-DD")]
                            : null
                    )}
                    format="DD MMM YYYY"
                    placeholder={["Start date", "End date"]}
                    allowEmpty={[true, true]}
                    style={{ minWidth: 280, height: 35, borderRadius: 9 }}
                />
                <Select
                    placeholder="Action"
                    allowClear
                    value={actionFilter}
                    onChange={setActionFilter}
                    style={{ width: 170 }}
                    options={ACTION_OPTIONS}
                />
                <Button
                    onClick={fetchActivity}
                    icon={<ReloadOutlined />}
                    className="db-card-action"
                    style={{ height: 35, fontSize: 12, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, paddingInline: 14 }}
                >
                    Refresh
                </Button>
                <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: "auto" }}>
                    {filtered.length} of {rows.length} events
                </span>
            </div>

            <div style={{
                background: "var(--bg-card)", borderRadius: 14, border: "1px solid var(--border)",
                overflow: "hidden", boxShadow: "var(--shadow-card)",
            }}>
                <Table
                    columns={columns}
                    dataSource={filtered}
                    rowKey="id"
                    scroll={{ x: 1300 }}
                    loading={loading}
                    pagination={{
                        pageSize: 15,
                        showSizeChanger: true,
                        pageSizeOptions: ["15", "30", "50"],
                        showTotal: (total, range) => `${range[0]}–${range[1]} of ${total}`,
                        style: { padding: "12px 16px", color: "var(--text-primary)" },
                    }}
                    rowClassName={() => "client-table-row"}
                    style={{ fontSize: 13 }}
                />
            </div>
        </div>
    );
}
