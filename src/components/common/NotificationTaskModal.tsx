import { useEffect, useState } from "react";
import { Button, Input, Modal, Spin, Tooltip, message } from "antd";
import {
    CloseOutlined,
    DownloadOutlined,
    EyeOutlined,
    PaperClipOutlined,
    SettingOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { useAuth } from "../AuthContext";
import TaskRequestPanel from "./TaskRequestPanel";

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

const isImageFileName = (name?: string) => /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(name || "");

function normalizeStatusBadge(status: string) {
    const key = (status || "").toLowerCase();
    const map: Record<string, { label: string; bg: string; text: string; border: string }> = {
        not_started: { label: "Not Started", bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" },
        in_progress: { label: "In Progress", bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
        paused: { label: "Paused", bg: "#fff7ed", text: "#c2410c", border: "#fed7aa" },
        submitted: { label: "Submitted", bg: "#faf5ff", text: "#7e22ce", border: "#e9d5ff" },
        resubmitted: { label: "Resubmitted", bg: "#faf5ff", text: "#7e22ce", border: "#e9d5ff" },
        rework_needed: { label: "Rework Needed", bg: "#fef2f2", text: "#b91c1c", border: "#fecaca" },
        completed: { label: "Completed", bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
        missed: { label: "Missed", bg: "#fff1f2", text: "#be123c", border: "#fecdd3" },
        expired: { label: "Expired", bg: "#fff7ed", text: "#c2410c", border: "#fed7aa" },
        rejected: { label: "Rejected", bg: "#fef2f2", text: "#b91c1c", border: "#fecaca" },
        on_hold: { label: "On Hold", bg: "#fefce8", text: "#a16207", border: "#fde68a" },
        cancelled: { label: "Cancelled", bg: "#f8fafc", text: "#64748b", border: "#e2e8f0" },
    };
    return map[key] || { label: status || "Unknown", bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" };
}

function formatDurationHours(hoursVal?: string | number | null) {
    const num = Number(hoursVal || 0);
    if (!Number.isFinite(num) || num <= 0) return "0m";
    const totalMins = Math.round(num * 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
    if (hrs > 0) return `${hrs}h`;
    return `${mins}m`;
}

interface NotificationTaskModalProps {
    open: boolean;
    taskId: number | null;
    initialActivityTab?: "comments" | "request";
    initialRequestSubTab?: "send" | "receive";
    onClose: () => void;
}

export default function NotificationTaskModal({
    open,
    taskId,
    initialActivityTab = "request",
    initialRequestSubTab = "receive",
    onClose,
}: NotificationTaskModalProps) {
    const { user } = useAuth();
    const [loading, setLoading] = useState(false);
    const [task, setTask] = useState<any | null>(null);
    const [activityTab, setActivityTab] = useState<"comments" | "request">(initialActivityTab);
    const [requestCount, setRequestCount] = useState(0);

    const [commentsList, setCommentsList] = useState<Array<{ id: number; actor: string; text: string; created_at: string }>>([]);
    const [commentsLoading, setCommentsLoading] = useState(false);
    const [commentText, setCommentText] = useState("");

    const [previewImage, setPreviewImage] = useState<{ url: string; name: string; endpoint: string } | null>(null);

    useEffect(() => {
        setActivityTab(initialActivityTab);
    }, [initialActivityTab, taskId, open]);

    useEffect(() => {
        if (!open || !taskId) {
            setTask(null);
            setCommentsList([]);
            setCommentText("");
            setRequestCount(0);
            return;
        }
        let cancelled = false;
        setLoading(true);
        fetch(`${BASE_URL}/api/tasks/${taskId}/detail/`, { headers: authHeaders() })
            .then(async (res) => {
                if (!res.ok) throw new Error("Unable to load task details");
                return res.json();
            })
            .then((data) => {
                if (!cancelled) setTask(data);
            })
            .catch(() => {
                if (!cancelled) {
                    message.error("Could not load task details.");
                    onClose();
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        fetchComments(taskId);
        return () => {
            cancelled = true;
        };
    }, [open, taskId]);

    useEffect(() => {
        return () => {
            if (previewImage?.url) window.URL.revokeObjectURL(previewImage.url);
        };
    }, [previewImage]);

    const fetchComments = async (id: number) => {
        setCommentsLoading(true);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${id}/comments/`, { headers: authHeaders() });
            if (res.ok) {
                const data = await res.json();
                setCommentsList(Array.isArray(data) ? data : []);
            }
        } catch {
            // Comments may be restricted for cross-department request recipients.
        } finally {
            setCommentsLoading(false);
        }
    };

    const handleAddComment = async () => {
        if (!task || !commentText.trim()) return;
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${task.id}/comments/`, {
                method: "POST",
                headers: { ...authHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({ comment: commentText.trim() }),
            });
            if (res.ok) {
                message.success("Comment added");
                setCommentText("");
                fetchComments(task.id);
            } else {
                const err = await res.json().catch(() => ({}));
                message.error(err.detail || "Unable to add comment");
            }
        } catch {
            message.error("Failed to add comment");
        }
    };

    const downloadTaskAttachment = async (attId: number, fileName: string) => {
        if (!task) return;
        try {
            const endpoint = `${BASE_URL}/api/tasks/${task.id}/attachments/${attId}/download/`;
            const res = await fetch(endpoint, { headers: authHeaders() });
            if (!res.ok) throw new Error("Download failed");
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
            message.error("Could not download attachment.");
        }
    };

    const previewTaskAttachmentImage = async (attId: number, fileName: string) => {
        if (!task) return;
        try {
            const endpoint = `${BASE_URL}/api/tasks/${task.id}/attachments/${attId}/download/`;
            const res = await fetch(endpoint, { headers: authHeaders() });
            if (!res.ok) throw new Error("Preview failed");
            const blob = await res.blob();
            if (previewImage?.url) window.URL.revokeObjectURL(previewImage.url);
            setPreviewImage({
                url: window.URL.createObjectURL(blob),
                name: fileName || "Image Preview",
                endpoint,
            });
        } catch {
            message.error("Could not preview image.");
        }
    };

    const statusMeta = normalizeStatusBadge(task?.task_status || "");
    const allottedHours = Number(task?.allotted_time || 0);
    const takenHours = Number(task?.total_time_taken || 0);
    const pct = allottedHours > 0 ? Math.min(100, Math.round((takenHours / allottedHours) * 100)) : 0;

    return (
        <>
            <Modal
                open={open}
                onCancel={onClose}
                footer={null}
                width={1000}
                style={{ top: 30 }}
                styles={{ body: { padding: "18px 24px" } }}
                closable={false}
                destroyOnHidden
            >
                {loading || !task ? (
                    <div style={{ display: "grid", placeItems: "center", minHeight: 260 }}>
                        <Spin size="large" tip="Loading task..." />
                    </div>
                ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {/* Top Dialog Bar */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #f1f5f9", paddingBottom: 10 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span style={{ color: "#7c3aed", fontSize: 15 }}>⚡</span>
                                <span style={{ color: "#0c66e4", fontWeight: 700, fontSize: 14 }}>
                                    {task.sub_task_id || task.task_id}
                                </span>
                                {task.department_name && (
                                    <span style={{ fontSize: 11.5, color: "#64748b", background: "#f1f5f9", padding: "2px 8px", borderRadius: 10 }}>
                                        {task.department_name}
                                    </span>
                                )}
                            </div>
                            <CloseOutlined style={{ cursor: "pointer", color: "#8590a2", fontSize: 16 }} onClick={onClose} />
                        </div>

                        {/* Title + Status */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
                                <span style={{ width: 18, height: 18, borderRadius: 4, background: "#9333ea", display: "inline-block", flexShrink: 0 }} />
                                <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: "#172b4d" }}>
                                    {task.task_name}
                                </h2>
                            </div>
                            <span
                                style={{
                                    color: statusMeta.text,
                                    background: statusMeta.bg,
                                    border: `1px solid ${statusMeta.border}`,
                                    padding: "5px 12px",
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                }}
                            >
                                {statusMeta.label}
                            </span>
                        </div>

                        {/* Two-column body */}
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 310px", gap: 24, alignItems: "start" }}>
                            {/* Left Column */}
                            <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
                                {/* Description */}
                                <div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: "#475569", marginBottom: 8 }}>Description</div>
                                    <div
                                        style={{
                                            border: "1px solid #e2e8f0",
                                            borderRadius: 8,
                                            padding: "10px 14px",
                                            background: "#fafafa",
                                            fontSize: 13.5,
                                            color: task.task_details ? "#334155" : "#94a3b8",
                                            whiteSpace: "pre-wrap",
                                        }}
                                    >
                                        {task.task_details || "No description provided."}
                                    </div>
                                </div>

                                {/* Attachments */}
                                <div>
                                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                                        <span style={{ fontSize: 13, fontWeight: 700, color: "#475569" }}>Attachments</span>
                                        <span style={{ background: "#f1f2f4", padding: "1px 8px", borderRadius: 10, fontSize: 11, fontWeight: 700 }}>
                                            {(task.attachments || []).length}
                                        </span>
                                    </div>
                                    <div style={{ background: "#fff", border: "1px solid #dfe1e6", borderRadius: 8, padding: "8px 12px" }}>
                                        {(task.attachments || []).length === 0 ? (
                                            <div style={{ color: "#94a3b8", fontSize: 12, padding: "8px 0", textAlign: "center" }}>
                                                No attachments yet.
                                            </div>
                                        ) : (
                                            (task.attachments || []).map((att: any) => {
                                                const fname = att.name || att.file || "Attachment";
                                                const isImg = isImageFileName(fname);
                                                return (
                                                    <div
                                                        key={att.id}
                                                        style={{
                                                            display: "flex",
                                                            justifyContent: "space-between",
                                                            alignItems: "center",
                                                            padding: "7px 0",
                                                            borderBottom: "1px solid #f1f5f9",
                                                            gap: 10,
                                                        }}
                                                    >
                                                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                                                            <PaperClipOutlined style={{ color: "#0c66e4", fontSize: 14 }} />
                                                            <span style={{ fontSize: 13, fontWeight: 500, color: "#0c66e4", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                                {fname}
                                                            </span>
                                                        </div>
                                                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                                                            {isImg && (
                                                                <Tooltip title="Preview image">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => void previewTaskAttachmentImage(att.id, fname)}
                                                                        style={{
                                                                            display: "inline-flex",
                                                                            alignItems: "center",
                                                                            gap: 4,
                                                                            color: "#0c66e4",
                                                                            background: "#f0f7ff",
                                                                            border: "none",
                                                                            padding: "3px 8px",
                                                                            borderRadius: 6,
                                                                            cursor: "pointer",
                                                                            fontSize: 11.5,
                                                                            fontWeight: 600,
                                                                        }}
                                                                    >
                                                                        <EyeOutlined />
                                                                    </button>
                                                                </Tooltip>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => void downloadTaskAttachment(att.id, fname)}
                                                                style={{
                                                                    display: "inline-flex",
                                                                    alignItems: "center",
                                                                    gap: 4,
                                                                    color: "#0c66e4",
                                                                    fontWeight: 600,
                                                                    fontSize: 11.5,
                                                                    background: "#f0f7ff",
                                                                    border: "none",
                                                                    padding: "3px 8px",
                                                                    borderRadius: 6,
                                                                    cursor: "pointer",
                                                                }}
                                                            >
                                                                <DownloadOutlined /> Download
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                {/* Activity: Comments & Request */}
                                <div>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: "#475569", marginBottom: 8 }}>Activity</div>
                                    <div style={{ display: "flex", gap: 6, borderBottom: "1px solid #dfe1e6", marginBottom: 14 }}>
                                        <button
                                            type="button"
                                            onClick={() => setActivityTab("comments")}
                                            style={{
                                                padding: "6px 12px",
                                                fontSize: 13,
                                                fontWeight: 600,
                                                color: activityTab === "comments" ? "#D14E9A" : "#64748b",
                                                border: "none",
                                                background: "transparent",
                                                cursor: "pointer",
                                                borderBottom: activityTab === "comments" ? "2px solid #D14E9A" : "2px solid transparent",
                                            }}
                                        >
                                            Comments
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setActivityTab("request")}
                                            style={{
                                                padding: "6px 12px",
                                                fontSize: 13,
                                                fontWeight: 600,
                                                color: activityTab === "request" ? "#D14E9A" : "#64748b",
                                                border: "none",
                                                background: "transparent",
                                                cursor: "pointer",
                                                borderBottom: activityTab === "request" ? "2px solid #D14E9A" : "2px solid transparent",
                                            }}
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
                                        <div>
                                            <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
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
                                                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                                                        <Button
                                                            type="primary"
                                                            size="small"
                                                            onClick={handleAddComment}
                                                            disabled={!commentText.trim()}
                                                            style={{ background: "#D14E9A", borderColor: "#D14E9A", borderRadius: 6 }}
                                                        >
                                                            Save
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                            {commentsLoading ? (
                                                <Spin size="small" />
                                            ) : commentsList.length > 0 ? (
                                                commentsList.map((comm) => (
                                                    <div key={comm.id} style={{ marginBottom: 10, paddingBottom: 8, borderBottom: "1px solid #f1f5f9" }}>
                                                        <div style={{ fontSize: 12, fontWeight: 700, color: "#1e293b" }}>
                                                            {comm.actor}{" "}
                                                            <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 400 }}>
                                                                {dayjs(comm.created_at).format("MMM DD, YYYY h:mm A")}
                                                            </span>
                                                        </div>
                                                        <div style={{ fontSize: 13, color: "#334155", marginTop: 2 }}>{comm.text}</div>
                                                    </div>
                                                ))
                                            ) : (
                                                <div style={{ color: "#94a3b8", fontSize: 12, fontStyle: "italic" }}>
                                                    No comments yet.
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    <div style={{ display: activityTab === "request" ? "block" : "none" }}>
                                        <TaskRequestPanel
                                            taskId={task.id}
                                            active={open && activityTab === "request"}
                                            initialSubTab={initialRequestSubTab}
                                            onCountsChange={(sent, received) => setRequestCount(sent + received)}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Right Details Sidebar (read-only view) */}
                            <div style={{ borderLeft: "1px solid #f1f5f9", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 14 }}>
                                <div style={{ fontSize: 12, fontWeight: 700, color: "#626f86", display: "flex", justifyContent: "space-between" }}>
                                    <span>Details</span>
                                    <SettingOutlined />
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 2 }}>Assignee</div>
                                    <div style={{ fontSize: 13, color: "#1e293b", fontWeight: 600 }}>{task.assigned_to_name || "Unassigned"}</div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 2 }}>Priority</div>
                                    <div style={{ fontSize: 13, color: "#1e293b", textTransform: "capitalize", fontWeight: 600 }}>
                                        {task.priority || "Medium"}
                                    </div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 2 }}>Allotted Time</div>
                                    <div style={{ fontSize: 13, color: "#1e293b" }}>{formatDurationHours(task.allotted_time)}</div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 2 }}>Start Date</div>
                                    <div style={{ fontSize: 13, color: "#1e293b" }}>
                                        {task.start_date ? dayjs(task.start_date).format("MMM DD, YYYY") : "Not set"}
                                    </div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 2 }}>Due Date</div>
                                    <div style={{ fontSize: 13, color: "#1e293b" }}>
                                        {task.due_date ? dayjs(task.due_date).format("MMM DD, YYYY") : "Not set"}
                                    </div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 2 }}>Deadline Time</div>
                                    <div style={{ fontSize: 13, color: "#1e293b" }}>{task.due_time || "Not set"}</div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 2 }}>Reporter</div>
                                    <div style={{ fontSize: 13, color: "#1e293b" }}>{task.assigned_by_name || task.created_by_name || "Not set"}</div>
                                </div>
                                <div>
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginBottom: 4 }}>Time Tracking</div>
                                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#475569", marginBottom: 4 }}>
                                        <span>Logged: <strong>{formatDurationHours(task.total_time_taken)}</strong></span>
                                        <span>Allotted: <strong>{formatDurationHours(task.allotted_time)}</strong></span>
                                    </div>
                                    <div style={{ height: 6, background: "#f1f5f9", borderRadius: 4, overflow: "hidden" }}>
                                        <div style={{ width: `${pct}%`, height: "100%", background: "#0c66e4" }} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal
                open={!!previewImage}
                title={previewImage?.name || "Image Preview"}
                onCancel={() => {
                    if (previewImage?.url) window.URL.revokeObjectURL(previewImage.url);
                    setPreviewImage(null);
                }}
                footer={[
                    <Button
                        key="close"
                        type="primary"
                        onClick={() => {
                            if (previewImage?.url) window.URL.revokeObjectURL(previewImage.url);
                            setPreviewImage(null);
                        }}
                    >
                        Close
                    </Button>,
                ]}
                width={760}
                centered
                zIndex={1200}
            >
                {previewImage && (
                    <div style={{ textAlign: "center", padding: "8px 0" }}>
                        <img
                            src={previewImage.url}
                            alt={previewImage.name}
                            style={{
                                display: "block",
                                maxWidth: "100%",
                                maxHeight: "65vh",
                                margin: "0 auto",
                                borderRadius: 6,
                                objectFit: "contain",
                            }}
                        />
                    </div>
                )}
            </Modal>
        </>
    );
}
