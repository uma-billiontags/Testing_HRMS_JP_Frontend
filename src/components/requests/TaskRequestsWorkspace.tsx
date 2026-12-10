import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, Empty, Input, Modal, Popconfirm, Spin, Table, Tabs, Tag, Tooltip, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { CheckCircleOutlined, CloseCircleOutlined, DownloadOutlined, EyeOutlined, InboxOutlined, PaperClipOutlined, SendOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useSearchParams } from "react-router-dom";

const BASE_URL = import.meta.env.VITE_BASE_URL;
type Direction = "sent" | "received";
type Bucket = "pending" | "completed";
type FileItem = { id: number | null; name: string; size: number; url: string; is_legacy?: boolean };
interface RequestHistoryEntry {
    round_number: number;
    rework_content: string;
    rework_attachments: FileItem[];
    response_content: string;
    response_attachments: FileItem[];
    responded_at: string | null;
}
interface RequestRow {
    id: number;
    task: number;
    task_id_label: string;
    task_sub_task_id: string;
    task_name: string;
    created_by_name: string;
    created_by_department: string;
    recipient_name: string;
    recipient_department: string;
    content: string;
    attachments?: FileItem[];
    attachment_name: string;
    response_content: string;
    response_attachments?: FileItem[];
    response_attachment_name: string;
    responded_at: string | null;
    decision_status: "pending" | "accepted" | "rejected";
    rejection_reason: string;
    history: RequestHistoryEntry[];
    rework_count: number;
    awaiting_response: boolean;
    created_at: string;
};

function authHeaders(): HeadersInit {
    try {
        const token = JSON.parse(localStorage.getItem("task_tracker_auth") || "{}").token;
        return token ? { Authorization: `Token ${token}` } : {};
    } catch {
        return {};
    }
}

function isImage(name: string) {
    return /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(name);
}

export default function TaskRequestsWorkspace() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [direction, setDirection] = useState<Direction>(searchParams.get("tab") === "external" ? "received" : "sent");
    const [bucket, setBucket] = useState<Bucket>(searchParams.get("bucket") === "completed" ? "completed" : "pending");
    const [rows, setRows] = useState<RequestRow[]>([]);
    const [unseenReceivedCount, setUnseenReceivedCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [submittingId, setSubmittingId] = useState<number | null>(null);
    const [responseDrafts, setResponseDrafts] = useState<Record<number, string>>({});
    const [responseFiles, setResponseFiles] = useState<Record<number, File[]>>({});
    const [decisionDialog, setDecisionDialog] = useState<{ row: RequestRow; step: "choose" | "rework" | "close" } | null>(null);
    const [reworkContent, setReworkContent] = useState("");
    const [reworkAttachments, setReworkAttachments] = useState<File[]>([]);
    const [closeReason, setCloseReason] = useState("");
    const [preview, setPreview] = useState<{ url: string; name: string; endpoint: string } | null>(null);

    const getInboxSeenStorageKey = () => {
        try {
            const email = JSON.parse(localStorage.getItem("task_tracker_auth") || "{}").email || "current-user";
            return `task_request_inbox_seen_at:${String(email).toLowerCase()}`;
        } catch {
            return "task_request_inbox_seen_at:current-user";
        }
    };

    const markReceivedPendingViewed = useCallback(() => {
        localStorage.setItem(getInboxSeenStorageKey(), new Date().toISOString());
        setUnseenReceivedCount(0);
    }, []);

    const fetchRows = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const params = new URLSearchParams({ direction, bucket });
            const response = await fetch(`${BASE_URL}/api/tasks/requests/?${params}`, { headers: authHeaders() });
            const data = await response.json().catch(() => []);
            if (!response.ok) throw new Error(data?.detail || "Could not load requests.");
            setRows(Array.isArray(data) ? data : []);
        } catch (error) {
            if (!silent) message.error(error instanceof Error ? error.message : "Could not load requests.");
        } finally {
            if (!silent) setLoading(false);
        }
    }, [direction, bucket]);

    useEffect(() => { void fetchRows(); }, [fetchRows]);
    useEffect(() => {
        setDirection(searchParams.get("tab") === "external" ? "received" : "sent");
        setBucket(searchParams.get("bucket") === "completed" ? "completed" : "pending");
    }, [searchParams]);
    useEffect(() => {
        const timer = window.setInterval(() => {
            if (document.visibilityState === "visible") void fetchRows(true);
        }, 10000);
        return () => window.clearInterval(timer);
    }, [fetchRows]);
    useEffect(() => {
        let cancelled = false;
        const refreshIncomingCount = async () => {
            try {
                const params = new URLSearchParams({ direction: "received", bucket: "pending" });
                const response = await fetch(`${BASE_URL}/api/tasks/requests/?${params}`, { headers: authHeaders() });
                const data = await response.json().catch(() => []);
                if (!response.ok || cancelled) return;
                if (direction === "received" && bucket === "pending") {
                    markReceivedPendingViewed();
                    return;
                }
                const seenAt = Date.parse(localStorage.getItem(getInboxSeenStorageKey()) || "1970-01-01T00:00:00.000Z");
                const unseenCount = (Array.isArray(data) ? data : []).filter((row: RequestRow) => {
                    const createdAt = Date.parse(row.created_at);
                    return Number.isFinite(createdAt) && createdAt > seenAt;
                }).length;
                setUnseenReceivedCount(unseenCount);
            } catch {
                if (!cancelled) setUnseenReceivedCount(0);
            }
        };
        void refreshIncomingCount();
        const timer = window.setInterval(() => {
            if (document.visibilityState === "visible") void refreshIncomingCount();
        }, 10000);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [direction, bucket, markReceivedPendingViewed]);
    useEffect(() => () => { if (preview?.url) URL.revokeObjectURL(preview.url); }, [preview]);

    const switchDirection = (next: Direction) => {
        setDirection(next);
        if (next === "received" && bucket === "pending") markReceivedPendingViewed();
        setSearchParams((prev) => {
            const params = new URLSearchParams(prev);
            params.set("tab", next === "sent" ? "my" : "external");
            return params;
        });
    };

    const switchBucket = (next: Bucket) => {
        setBucket(next);
        if (direction === "received" && next === "pending") markReceivedPendingViewed();
        setSearchParams((prev) => {
            const params = new URLSearchParams(prev);
            params.set("bucket", next);
            return params;
        });
    };

    const resolveFiles = (row: RequestRow, responseFilesList = false): FileItem[] => {
        const listed = responseFilesList ? row.response_attachments : row.attachments;
        if (listed?.length) return listed;
        if (responseFilesList && row.history?.length) return [];
        const legacyName = responseFilesList ? row.response_attachment_name : row.attachment_name;
        return legacyName ? [{ id: null, name: legacyName, size: 0, url: "", is_legacy: true }] : [];
    };

    const fileEndpoint = (row: RequestRow, file: FileItem, responseFile: boolean) => file.id
        ? `${BASE_URL}/api/tasks/${row.task}/requests/${row.id}/files/${file.id}/download/`
        : `${BASE_URL}/api/tasks/${row.task}/requests/${row.id}/${responseFile ? "download_response" : "download"}/`;

    const getFile = async (endpoint: string, name: string, previewImage = false) => {
        try {
            const response = await fetch(endpoint, { headers: authHeaders() });
            if (!response.ok) throw new Error();
            const blobUrl = URL.createObjectURL(await response.blob());
            if (previewImage) {
                if (preview?.url) URL.revokeObjectURL(preview.url);
                setPreview({ url: blobUrl, name, endpoint });
                return;
            }
            const anchor = document.createElement("a");
            anchor.href = blobUrl;
            anchor.download = name || "attachment";
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        } catch {
            message.error("Could not open that attachment.");
        }
    };

    const renderFileItems = (row: RequestRow, files: FileItem[], color: "blue" | "green" | "red") => {
        if (!files.length) return null;
        const fileColors = color === "green"
            ? { text: "#07845b", border: "#86dfbb", background: "#effcf6" }
            : color === "red"
                ? { text: "#b42318", border: "#f2a6a0", background: "#fff3f2" }
                : { text: "#1764d1", border: "#b8d3ff", background: "#f4f8ff" };
        return <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 5, marginTop: 6 }}>
            {files.map((file) => {
                const endpoint = fileEndpoint(row, file, color !== "blue");
                return <div key={`${file.id ?? "old"}-${file.name}`} style={{ display: "flex", alignItems: "center", gap: 5, width: "fit-content", maxWidth: "100%", minWidth: 0, padding: "2px 7px", border: `1px solid ${fileColors.border}`, borderRadius: 7, background: fileColors.background, color: fileColors.text, fontSize: 11.5 }}>
                    <PaperClipOutlined style={{ flexShrink: 0, fontSize: 11 }} />
                    <span title={file.name} style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: fileColors.text, fontWeight: 600 }}>{file.name}</span>
                    {isImage(file.name) && <Tooltip title="Preview image"><Button size="small" type="text" icon={<EyeOutlined />} aria-label={`Preview ${file.name}`} onClick={() => void getFile(endpoint, file.name, true)} style={{ color: fileColors.text, padding: "0 2px", width: 18, minWidth: 18, height: 20 }} /></Tooltip>}
                    <Tooltip title="Download"><Button size="small" type="text" icon={<DownloadOutlined />} aria-label={`Download ${file.name}`} onClick={() => void getFile(endpoint, file.name)} style={{ color: fileColors.text, padding: "0 2px", width: 18, minWidth: 18, height: 20 }} /></Tooltip>
                </div>;
            })}
        </div>;
    };

    const renderFiles = (row: RequestRow, responseFile = false) =>
        renderFileItems(row, resolveFiles(row, responseFile), responseFile ? "green" : "blue");

    const renderRequestHistory = (row: RequestRow) => <div style={{ display: "grid", gap: 7 }}>
        <div><div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.content}</div>{renderFiles(row)}</div>
        {(row.history || []).filter((entry) => entry.round_number > 0).map((entry) => (
            <div key={`rework-${entry.round_number}`} style={{ padding: 7, border: "1px solid #f2a6a0", borderRadius: 6, background: "#fff3f2", color: "#b42318" }}>
                <div style={{ fontWeight: 700, marginBottom: 3 }}>Rework:</div>
                <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{entry.rework_content}</div>
                {renderFileItems(row, entry.rework_attachments || [], "red")}
            </div>
        ))}
    </div>;

    const renderResponseHistory = (row: RequestRow) => {
        const history = row.history || [];
        const entries = history.filter((entry) => entry.response_content || entry.response_attachments?.length);
        if (!entries.length && (row.response_content || resolveFiles(row, true).length)) {
            return <div style={{ padding: 8, borderRadius: 6, background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                <div style={{ whiteSpace: "pre-wrap", color: "#166534" }}>{row.response_content}</div>{renderFiles(row, true)}
            </div>;
        }
        return <div style={{ display: "grid", gap: 7 }}>
            {entries.map((entry) => {
                const isRework = entry.round_number > 0;
                return <div key={`response-${entry.round_number}`} style={{ padding: 8, borderRadius: 6, background: isRework ? "#fff3f2" : "#f0fdf4", border: `1px solid ${isRework ? "#f2a6a0" : "#bbf7d0"}`, color: isRework ? "#b42318" : "#166534" }}>
                    {isRework && <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>Rework:</div>}
                    <div style={{ whiteSpace: "pre-wrap" }}>{entry.response_content}</div>
                    {renderFileItems(row, entry.response_attachments || [], isRework ? "red" : "green")}
                    {entry.responded_at && <small style={{ display: "block", color: isRework ? "#b42318" : "#4b8b69", marginTop: 4 }}>Submitted {dayjs(entry.responded_at).format("DD MMM YYYY, h:mm A")}</small>}
                </div>;
            })}
        </div>;
    };

    const decide = async (
        row: RequestRow,
        decision: "accept" | "rework" | "reject",
        text = "",
        files: File[] = [],
    ) => {
        setSubmittingId(row.id);
        try {
            const body = decision === "rework" ? new FormData() : JSON.stringify({ decision, reason: text });
            if (body instanceof FormData) {
                body.append("decision", decision);
                body.append("rework_content", text.trim());
                files.forEach((file) => body.append("attachments", file, file.name));
            }
            const response = await fetch(`${BASE_URL}/api/tasks/requests/${row.id}/decision/`, {
                method: "POST",
                headers: body instanceof FormData ? authHeaders() : { ...authHeaders(), "Content-Type": "application/json" },
                body,
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.detail || `Could not ${decision} request.`);
            message.success(decision === "accept" ? "Response accepted." : decision === "rework" ? "Rework request sent." : "Request closed.");
            setDecisionDialog(null);
            setReworkContent("");
            setReworkAttachments([]);
            setCloseReason("");
            await fetchRows(true);
        } catch (error) {
            message.error(error instanceof Error ? error.message : `Could not ${decision} request.`);
        } finally {
            setSubmittingId(null);
        }
    };

    const submitResponse = async (row: RequestRow) => {
        if (!row.awaiting_response) {
            message.info("Wait for the requester to review your submitted response.");
            return;
        }
        const text = (responseDrafts[row.id] || "").trim();
        const files = responseFiles[row.id] || [];
        if (!text && files.length === 0 && !row.response_content && resolveFiles(row, true).length === 0) {
            message.warning("Enter a response or attach at least one file.");
            return;
        }
        setSubmittingId(row.id);
        try {
            const body = new FormData();
            if (text) body.append("response_content", text);
            files.forEach((file) => body.append("response_attachments", file, file.name));
            const response = await fetch(`${BASE_URL}/api/tasks/${row.task}/requests/${row.id}/submit_requirement/`, {
                method: "POST", headers: authHeaders(), body,
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.detail || "Could not submit response.");
            setResponseDrafts((current) => ({ ...current, [row.id]: "" }));
            setResponseFiles((current) => ({ ...current, [row.id]: [] }));
            message.success("Response submitted.");
            await fetchRows(true);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "Could not submit response.");
        } finally {
            setSubmittingId(null);
        }
    };

    const columns = useMemo<ColumnsType<RequestRow>>(() => [
        { title: "Task ID", dataIndex: "task_id_label", width: 125, render: (value: string, row: RequestRow) => <div style={{ display: "grid", justifyItems: "start", gap: 4 }}><Tag style={{ margin: 0, color: "#2962ff", background: "#eef4ff", borderColor: "#8db5ff", borderRadius: 8, fontWeight: 700, padding: "2px 10px" }}>{value}</Tag>{row.rework_count > 0 && <span style={{ color: "#b42318", fontSize: 10.5, fontWeight: 700 }}>Rework-{row.rework_count}</span>}</div> },
        { title: "Sub Task ID", dataIndex: "task_sub_task_id", width: 120, render: (value: string) => <Tag style={{ margin: 0, color: "#079669", background: "#e9fbf3", borderColor: "#65d6ad", borderRadius: 8, fontWeight: 700, padding: "2px 10px" }}>{value || "—"}</Tag> },
        { title: "Task Name", dataIndex: "task_name", width: 190, render: (value: string) => <b>{value}</b> },
        { title: direction === "sent" ? "Sent To" : "Created By", width: 175, render: (_, row) => {
            const personName = direction === "sent" ? row.recipient_name : row.created_by_name;
            const departmentName = direction === "sent" ? row.recipient_department : row.created_by_department;
            return <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
                <b>{personName}</b>
                <Tag style={{ margin: 0, color: "#bd7000", background: "#fff7e8", borderColor: "#ffbb55", borderRadius: 8, fontWeight: 700, padding: "1px 9px" }}>{departmentName || "Admin"}</Tag>
            </div>;
        } },
        { title: "Content / Attachment", width: 230, render: (_, row) => renderRequestHistory(row) },
        { title: "Submit", width: 260, render: (_, row) => {
            const responseHistory = renderResponseHistory(row);
            if (direction === "sent" || bucket === "completed") {
                return <div style={{ display: "grid", gap: 6 }}>
                    {responseHistory}
                    {row.awaiting_response && direction === "sent" && <small style={{ color: "#94a3b8" }}>Awaiting recipient response</small>}
                </div>;
            }
            if (!row.awaiting_response) {
                return <div style={{ display: "grid", gap: 6 }}>{responseHistory}<small style={{ color: "#64748b" }}>Awaiting requester review</small></div>;
            }
            return <div style={{ display: "grid", gap: 6 }}>
                {responseHistory}
                <Input.TextArea
                    rows={2}
                    placeholder={row.rework_count > 0 ? "Submit rework response..." : "Submit response / requirement..."}
                    value={responseDrafts[row.id] || ""}
                    onChange={(event) => setResponseDrafts((current) => ({ ...current, [row.id]: event.target.value }))}
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="off"
                    data-gramm="false"
                    data-gramm_editor="false"
                    data-lt-active="false"
                    data-prowritingaid="false"
                />
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input id={`request-response-files-${row.id}`} type="file" multiple hidden onChange={(event) => { const picked = Array.from(event.target.files || []); setResponseFiles((current) => ({ ...current, [row.id]: [...(current[row.id] || []), ...picked] })); event.target.value = ""; }} />
                    <Button size="small" icon={<PaperClipOutlined />} onClick={() => document.getElementById(`request-response-files-${row.id}`)?.click()}>Attach</Button>
                    <Button size="small" type="primary" loading={submittingId === row.id} onClick={() => void submitResponse(row)}>{row.rework_count > 0 ? "Submit rework" : "Submit"}</Button>
                    {(responseFiles[row.id] || []).length > 0 && <span style={{ color: "#718096", fontSize: 11 }}>{responseFiles[row.id].length} file(s)</span>}
                </div>
            </div>;
        } },
        ...(direction === "received" && bucket === "pending" ? [] : [{ title: "Actions", width: 90, render: (_: unknown, row: RequestRow) => {
            if (row.decision_status === "rejected") return <Tooltip title={`Rejected${row.rejection_reason ? `: ${row.rejection_reason}` : ""}`}><CloseCircleOutlined aria-label="Rejected" style={{ color: "#ef4444", fontSize: 20 }} /></Tooltip>;
            if (row.decision_status === "accepted") return <Tooltip title="Accepted"><CheckCircleOutlined aria-label="Accepted" style={{ color: "#16a34a", fontSize: 20 }} /></Tooltip>;
            if (row.awaiting_response) return <Tag color="gold">Awaiting response</Tag>;
            return <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Popconfirm title="Accept the submitted response?" onConfirm={() => void decide(row, "accept")} okText="Accept" cancelText="Cancel">
                    <Button title="Accept response" aria-label="Accept response" size="small" type="text" icon={<CheckCircleOutlined style={{ color: "#16a34a", fontSize: 19 }} />} loading={submittingId === row.id} style={{ width: 30, height: 30, padding: 0 }} />
                </Popconfirm>
                <Tooltip title="Reject or request rework"><Button aria-label="Reject or request rework" size="small" type="text" icon={<CloseCircleOutlined style={{ color: "#ef4444", fontSize: 19 }} />} loading={submittingId === row.id} onClick={() => { setDecisionDialog({ row, step: "choose" }); setReworkContent(""); setReworkAttachments([]); setCloseReason(""); }} style={{ width: 30, height: 30, padding: 0 }} /></Tooltip>
            </div>;
        } }]),
    ], [direction, bucket, responseDrafts, responseFiles, submittingId]);

    const topTabs = [
        { key: "my", label: <span><SendOutlined /> My Request</span> },
        { key: "external", label: <span><InboxOutlined /> External Request{direction === "sent" && unseenReceivedCount > 0 ? ` (${unseenReceivedCount})` : ""}</span> },
    ];

    return <div style={{ padding: "18px 22px", minHeight: "100%", background: "#f7f8fa" }}>
        <Card bordered={false} style={{ minHeight: 560, borderRadius: 12, boxShadow: "0 2px 10px rgba(16,24,40,.06)" }} bodyStyle={{ padding: 22 }}>
            <div style={{ marginBottom: 18 }}>
                <h1 style={{ margin: 0, color: "#192b4d", fontSize: 20, fontWeight: 700, lineHeight: 1.35 }}>Requests</h1>
                <div style={{ color: "#8994a6", fontSize: 12, letterSpacing: ".04em" }}>SEND, RECEIVE, AND TRACK TASK REQUIREMENTS</div>
            </div>
            <Tabs
                activeKey={direction === "sent" ? "my" : "external"}
                onChange={(key) => switchDirection(key === "my" ? "sent" : "received")}
                items={topTabs.map((tab) => ({ ...tab, children: null }))}
            />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, margin: "6px 0 16px", flexWrap: "wrap" }}>
                <Tabs
                    activeKey={bucket}
                    onChange={(key) => switchBucket(key as Bucket)}
                    items={[{ key: "pending", label: <span>Pending{direction === "received" && unseenReceivedCount > 0 ? ` (${unseenReceivedCount})` : ""}</span> }, { key: "completed", label: "Completed" }]}
                    style={{ marginBottom: -16, minWidth: 210 }}
                />
                <Button onClick={() => void fetchRows()} loading={loading}>Refresh</Button>
            </div>
            {loading ? <div style={{ display: "grid", placeItems: "center", minHeight: 240 }}><Spin /></div> : <Table<RequestRow>
                rowKey="id"
                columns={columns}
                dataSource={rows}
                size="middle"
                scroll={{ x: 1250 }}
                pagination={{ pageSize: 10, showSizeChanger: true, showTotal: (total) => `${total} request${total === 1 ? "" : "s"}` }}
                locale={{ emptyText: <Empty description={`No ${bucket} ${direction === "sent" ? "requests sent" : "requests received"}.`} /> }}
            />}
        </Card>
        <Modal open={!!preview} title={preview?.name || "Image Preview"} onCancel={() => { if (preview?.url) URL.revokeObjectURL(preview.url); setPreview(null); }} footer={[
            <Button key="download" icon={<DownloadOutlined />} onClick={() => preview && void getFile(preview.endpoint, preview.name)}>Download</Button>,
            <Button key="close" type="primary" onClick={() => { if (preview?.url) URL.revokeObjectURL(preview.url); setPreview(null); }}>Close</Button>,
        ]} width={760} centered>
            {preview && <img src={preview.url} alt={preview.name} style={{ display: "block", maxWidth: "100%", maxHeight: "65vh", margin: "0 auto", objectFit: "contain" }} />}
        </Modal>
        <Modal
            open={!!decisionDialog}
            title={decisionDialog?.step === "choose" ? "Reject the submitted response?" : decisionDialog?.step === "rework" ? "Send response for rework" : "Close this request?"}
            onCancel={() => setDecisionDialog(null)}
            footer={decisionDialog?.step === "choose" ? [
                <Button key="cancel" onClick={() => setDecisionDialog(null)}>Cancel</Button>,
                <Button key="rework" type="primary" onClick={() => setDecisionDialog((current) => current ? { ...current, step: "rework" } : current)}>Rework</Button>,
                <Button key="close" danger type="primary" onClick={() => setDecisionDialog((current) => current ? { ...current, step: "close" } : current)}>Close this request</Button>,
            ] : decisionDialog?.step === "rework" ? [
                <Button key="back" onClick={() => setDecisionDialog((current) => current ? { ...current, step: "choose" } : current)}>Back</Button>,
                <Button key="send" type="primary" loading={submittingId === decisionDialog.row.id} disabled={!reworkContent.trim()} onClick={() => void decide(decisionDialog.row, "rework", reworkContent, reworkAttachments)}>Send for rework</Button>,
            ] : [
                <Button key="back" onClick={() => setDecisionDialog((current) => current ? { ...current, step: "choose" } : current)}>Back</Button>,
                <Button key="close" danger type="primary" loading={Boolean(decisionDialog && submittingId === decisionDialog.row.id)} disabled={!closeReason.trim()} onClick={() => decisionDialog && void decide(decisionDialog.row, "reject", closeReason)}>Close request</Button>,
            ]}
            centered
            width={520}
        >
            {decisionDialog?.step === "choose" && <div style={{ color: "#64748b" }}>Choose whether to ask the recipient for changes or close the request.</div>}
            {decisionDialog?.step === "rework" && <div style={{ display: "grid", gap: 10 }}>
                <Input.TextArea rows={4} autoFocus value={reworkContent} onChange={(event) => setReworkContent(event.target.value)} placeholder="Describe the changes required..." />
                <input id="request-rework-attachments" type="file" multiple hidden onChange={(event) => { const added = Array.from(event.target.files || []); setReworkAttachments((current) => [...current, ...added]); event.target.value = ""; }} />
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Button icon={<PaperClipOutlined />} onClick={() => document.getElementById("request-rework-attachments")?.click()}>Attach files</Button>
                    {reworkAttachments.map((file, index) => <Tag key={`${file.name}-${index}`} closable onClose={() => setReworkAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index))}>{file.name}</Tag>)}
                </div>
            </div>}
            {decisionDialog?.step === "close" && <div style={{ display: "grid", gap: 8 }}>
                <div style={{ color: "#64748b" }}>This permanently closes the request. Add a reason for the recipient.</div>
                <Input.TextArea rows={3} autoFocus value={closeReason} onChange={(event) => setCloseReason(event.target.value)} placeholder="Reason for closing this request..." />
            </div>}
        </Modal>
    </div>;
}
