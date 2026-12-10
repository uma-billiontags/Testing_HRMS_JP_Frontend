import { useEffect, useRef, useState } from "react";
import { Button, Input, Modal, Popconfirm, Select, Spin, Tooltip, message } from "antd";
import {
    CheckCircleOutlined,
    CloseCircleOutlined,
    CloseOutlined,
    DownloadOutlined,
    EyeOutlined,
    PaperClipOutlined,
} from "@ant-design/icons";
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

export interface TaskRequestFileItem {
    id: number | null;
    name: string;
    size: number;
    url: string;
    is_legacy?: boolean;
}

interface TaskRequestHistoryEntry {
    round_number: number;
    rework_content: string;
    rework_attachments: TaskRequestFileItem[];
    response_content: string;
    response_attachments: TaskRequestFileItem[];
    responded_at: string | null;
}

export interface TaskRequestItem {
    id: number;
    task: number;
    created_by_admin: number | null;
    created_by_employee: number | null;
    created_by_name: string;
    created_by_role: "admin" | "employee" | null;
    created_by_department: string;
    recipient_department: string;
    recipient_admin: number | null;
    recipient_employee: number | null;
    recipient_name: string;
    recipient_role: "admin" | "employee" | null;
    content: string;
    attachment_name: string;
    attachment_size: number | null;
    attachment_url: string;
    attachments?: TaskRequestFileItem[];
    response_content: string;
    response_attachment_name: string;
    response_attachment_size: number | null;
    response_attachment_url: string;
    response_attachments?: TaskRequestFileItem[];
    history?: TaskRequestHistoryEntry[];
    rework_count?: number;
    awaiting_response?: boolean;
    decision_status?: "pending" | "accepted" | "rejected";
    rejection_reason?: string;
    responded_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface RequestRecipientOption {
    id: number;
    key: string;
    actor_type: "employee" | "admin";
    name: string;
    role: string;
    display_role?: string;
    team_lead_slot?: number | null;
    department: string;
}

interface TaskRequestPanelProps {
    taskId: number;
    active: boolean;
    initialSubTab?: "send" | "receive";
    onCountsChange?: (sentCount: number, receivedCount: number) => void;
}

const isImageFileName = (name?: string) => /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(name || "");

function appendUniqueFiles(existing: File[], incoming: FileList | null): File[] {
    if (!incoming || incoming.length === 0) return existing;
    const next = [...existing];
    const seen = new Set(existing.map((f) => `${f.name}:${f.size}:${f.lastModified}`));
    Array.from(incoming).forEach((file) => {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (!seen.has(key)) {
            seen.add(key);
            next.push(file);
        }
    });
    return next;
}

export default function TaskRequestPanel({
    taskId,
    active,
    initialSubTab = "send",
    onCountsChange,
}: TaskRequestPanelProps) {
    const [requestSubTab, setRequestSubTab] = useState<"send" | "receive">(initialSubTab);
    const [requestDepartments, setRequestDepartments] = useState<string[]>([]);
    const [selectedRequestDepartment, setSelectedRequestDepartment] = useState<string | undefined>(undefined);
    const [requestRecipients, setRequestRecipients] = useState<RequestRecipientOption[]>([]);
    const [requestRecipientsLoading, setRequestRecipientsLoading] = useState(false);
    const [selectedRequestRecipientKey, setSelectedRequestRecipientKey] = useState<string | undefined>(undefined);
    const [requestContent, setRequestContent] = useState("");
    const [requestAttachmentFiles, setRequestAttachmentFiles] = useState<File[]>([]);
    const [requestSending, setRequestSending] = useState(false);

    const [sentTaskRequests, setSentTaskRequests] = useState<TaskRequestItem[]>([]);
    const [receivedTaskRequests, setReceivedTaskRequests] = useState<TaskRequestItem[]>([]);
    const [taskRequestsLoading, setTaskRequestsLoading] = useState(false);

    const [responseDrafts, setResponseDrafts] = useState<Record<number, string>>({});
    const [responseFileDrafts, setResponseFileDrafts] = useState<Record<number, File[]>>({});
    const [deletedResponseFileIds, setDeletedResponseFileIds] = useState<Record<number, number[]>>({});
    const [responseSubmittingId, setResponseSubmittingId] = useState<number | null>(null);
    const [decisionDialog, setDecisionDialog] = useState<{ row: TaskRequestItem; step: "choose" | "rework" | "close" } | null>(null);
    const [decisionText, setDecisionText] = useState("");
    const [decisionFiles, setDecisionFiles] = useState<File[]>([]);
    const [decisionSaving, setDecisionSaving] = useState(false);

    const [previewImage, setPreviewImage] = useState<{
        url: string;
        name: string;
        downloadEndpoint: string;
    } | null>(null);

    const requestFileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        setRequestSubTab(initialSubTab);
    }, [initialSubTab, taskId]);

    useEffect(() => {
        setSelectedRequestDepartment(undefined);
        setSelectedRequestRecipientKey(undefined);
        setRequestContent("");
        setRequestAttachmentFiles([]);
        setResponseDrafts({});
        setResponseFileDrafts({});
        setDeletedResponseFileIds({});
        if (requestFileInputRef.current) requestFileInputRef.current.value = "";
        fetchTaskRequests(taskId);
        fetchRequestDepartments();
        fetchRequestRecipients("");
    }, [taskId]);

    useEffect(() => {
        if (!active) return;
        const refresh = () => {
            if (document.visibilityState === "visible") {
                fetchTaskRequests(taskId, true);
            }
        };
        const timer = window.setInterval(refresh, 5000);
        return () => window.clearInterval(timer);
    }, [active, taskId]);

    useEffect(() => {
        return () => {
            if (previewImage?.url) window.URL.revokeObjectURL(previewImage.url);
        };
    }, [previewImage]);

    const fetchTaskRequests = async (id: number, silent = false) => {
        if (!silent) setTaskRequestsLoading(true);
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/${id}/requests/`, { headers: authHeaders() });
            if (res.ok) {
                const data = await res.json();
                const sent = Array.isArray(data?.sent) ? data.sent : [];
                const received = Array.isArray(data?.received) ? data.received : [];
                setSentTaskRequests(sent);
                setReceivedTaskRequests(received);
                onCountsChange?.(sent.length, received.length);
            }
        } catch (err) {
            console.error("Failed to fetch task requests:", err);
        } finally {
            if (!silent) setTaskRequestsLoading(false);
        }
    };

    const fetchRequestDepartments = async () => {
        try {
            const res = await fetch(`${BASE_URL}/api/tasks/request_departments/`, { headers: authHeaders() });
            if (res.ok) {
                const data = await res.json();
                const names = Array.isArray(data)
                    ? data.map((d: any) => (typeof d === "string" ? d : d?.name)).filter(Boolean)
                    : [];
                setRequestDepartments(names);
            }
        } catch (err) {
            console.error("Failed to fetch request departments:", err);
        }
    };

    const fetchRequestRecipients = async (deptName?: string) => {
        setRequestRecipientsLoading(true);
        try {
            const deptQuery = deptName ? `?department=${encodeURIComponent(deptName)}` : "";
            const res = await fetch(`${BASE_URL}/api/tasks/request_recipients/${deptQuery}`, {
                headers: authHeaders(),
            });
            if (res.ok) {
                const data = await res.json();
                setRequestRecipients(Array.isArray(data) ? data : []);
            } else {
                setRequestRecipients([]);
            }
        } catch {
            setRequestRecipients([]);
        } finally {
            setRequestRecipientsLoading(false);
        }
    };

    const handleSendTaskRequest = async () => {
        if (!selectedRequestRecipientKey) {
            message.warning("Please select a user.");
            return;
        }
        if (!requestContent.trim()) {
            message.warning("Please enter request content.");
            return;
        }
        const chosenRecipient = requestRecipients.find((u) => u.key === selectedRequestRecipientKey);
        const deptToSend = selectedRequestDepartment || chosenRecipient?.department || "";
        setRequestSending(true);
        try {
            const formData = new FormData();
            if (deptToSend) {
                formData.append("recipient_department", deptToSend);
            }
            formData.append("recipient_key", selectedRequestRecipientKey);
            formData.append("content", requestContent.trim());
            requestAttachmentFiles.forEach((f) => {
                formData.append("attachments", f, f.name);
            });
            const res = await fetch(`${BASE_URL}/api/tasks/${taskId}/requests/`, {
                method: "POST",
                headers: { ...authHeaders() },
                body: formData,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                message.error(data.detail || "Failed to send request");
                return;
            }
            message.success("Request sent");
            setRequestContent("");
            setRequestAttachmentFiles([]);
            if (requestFileInputRef.current) requestFileInputRef.current.value = "";
            fetchTaskRequests(taskId);
        } catch {
            message.error("Network error sending request");
        } finally {
            setRequestSending(false);
        }
    };

    const handleSubmitRequirement = async (reqItem: TaskRequestItem) => {
        if (reqItem.awaiting_response === false) return;
        const draftText = (responseDrafts[reqItem.id] ?? "").trim();
        const draftFiles = responseFileDrafts[reqItem.id] || [];
        const deletedIds = deletedResponseFileIds[reqItem.id] || [];
        const existingFiles = (reqItem.response_attachments || []).filter(
            (f) => f.id === null || !deletedIds.includes(f.id)
        );
        if (!draftText && draftFiles.length === 0 && existingFiles.length === 0) {
            message.warning("Please enter requirement content or attach at least one file.");
            return;
        }
        setResponseSubmittingId(reqItem.id);
        try {
            const formData = new FormData();
            if (draftText) {
                formData.append("response_content", draftText);
            }
            draftFiles.forEach((f) => {
                formData.append("response_attachments", f, f.name);
            });
            if (deletedIds.length > 0) {
                formData.append("delete_response_file_ids", JSON.stringify(deletedIds));
            }
            const res = await fetch(
                `${BASE_URL}/api/tasks/${reqItem.task}/requests/${reqItem.id}/submit_requirement/`,
                {
                    method: "POST",
                    headers: { ...authHeaders() },
                    body: formData,
                }
            );
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                message.error(data.detail || "Failed to submit requirement");
                return;
            }
            message.success("Requirement submitted");
            setResponseDrafts((prev) => {
                const next = { ...prev };
                delete next[reqItem.id];
                return next;
            });
            setResponseFileDrafts((prev) => {
                const next = { ...prev };
                delete next[reqItem.id];
                return next;
            });
            setDeletedResponseFileIds((prev) => {
                const next = { ...prev };
                delete next[reqItem.id];
                return next;
            });
            fetchTaskRequests(reqItem.task);
        } catch {
            message.error("Network error submitting requirement");
        } finally {
            setResponseSubmittingId(null);
        }
    };

    const handleRequestDecision = async (decision: "accept" | "rework" | "reject", requestRow?: TaskRequestItem) => {
        const targetRow = requestRow || decisionDialog?.row;
        if (!targetRow) return;
        if ((decision === "rework" || decision === "reject") && !decisionText.trim()) {
            message.warning(decision === "rework" ? "Enter the changes required." : "Enter a reason for closing this request.");
            return;
        }
        setDecisionSaving(true);
        try {
            const body = new FormData();
            body.append("decision", decision);
            if (decision === "rework") {
                body.append("rework_content", decisionText.trim());
                decisionFiles.forEach((file) => body.append("attachments", file, file.name));
            }
            if (decision === "reject") body.append("reason", decisionText.trim());
            const res = await fetch(`${BASE_URL}/api/tasks/requests/${targetRow.id}/decision/`, {
                method: "POST", headers: authHeaders(), body,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                message.error(data.detail || "Could not update this request.");
                return;
            }
            message.success(decision === "accept" ? "Response accepted" : decision === "rework" ? "Rework requested" : "Request closed");
            setDecisionDialog(null);
            setDecisionText("");
            setDecisionFiles([]);
            fetchTaskRequests(taskId);
        } catch {
            message.error("Network error updating request.");
        } finally {
            setDecisionSaving(false);
        }
    };

    const getFileDownloadEndpoint = (
        reqItem: TaskRequestItem,
        fileItem: TaskRequestFileItem,
        isResponse: boolean
    ) => {
        if (fileItem.id) {
            return `${BASE_URL}/api/tasks/${reqItem.task}/requests/${reqItem.id}/files/${fileItem.id}/download/`;
        }
        return `${BASE_URL}/api/tasks/${reqItem.task}/requests/${reqItem.id}/${
            isResponse ? "download_response" : "download"
        }/`;
    };

    const downloadFileFromEndpoint = async (endpoint: string, fileName: string) => {
        try {
            const res = await fetch(endpoint, { headers: { ...authHeaders() } });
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
            message.error("Could not download this file. Please try again.");
        }
    };

    const previewImageFromEndpoint = async (endpoint: string, fileName: string) => {
        try {
            const res = await fetch(endpoint, { headers: { ...authHeaders() } });
            if (!res.ok) throw new Error("Preview failed");
            const blob = await res.blob();
            if (previewImage?.url) window.URL.revokeObjectURL(previewImage.url);
            setPreviewImage({
                url: window.URL.createObjectURL(blob),
                name: fileName || "Image Preview",
                downloadEndpoint: endpoint,
            });
        } catch {
            message.error("Could not preview this image. You can download it instead.");
        }
    };

    const getRequestFiles = (reqItem: TaskRequestItem): TaskRequestFileItem[] => {
        if (reqItem.attachments && reqItem.attachments.length > 0) return reqItem.attachments;
        if (reqItem.attachment_name) {
            return [
                {
                    id: null,
                    name: reqItem.attachment_name,
                    size: reqItem.attachment_size || 0,
                    url: reqItem.attachment_url,
                    is_legacy: true,
                },
            ];
        }
        return [];
    };

    const getResponseFiles = (reqItem: TaskRequestItem): TaskRequestFileItem[] => {
        if (reqItem.response_attachments && reqItem.response_attachments.length > 0) {
            return reqItem.response_attachments;
        }
        if (reqItem.response_attachment_name) {
            return [
                {
                    id: null,
                    name: reqItem.response_attachment_name,
                    size: reqItem.response_attachment_size || 0,
                    url: reqItem.response_attachment_url,
                    is_legacy: true,
                },
            ];
        }
        return [];
    };

    const renderAttachmentList = (
        reqItem: TaskRequestItem,
        files: TaskRequestFileItem[],
        isResponse: boolean,
        isRework = false
    ) => {
        if (files.length === 0) return null;
        const bg = isRework ? "#fff1f2" : isResponse ? "#ecfdf5" : "#f0f7ff";
        const border = isRework ? "#fecdd3" : isResponse ? "#a7f3d0" : "#bfdbfe";
        const color = isRework ? "#be123c" : isResponse ? "#047857" : "#0c66e4";
        return (
            <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
                {files.map((fileItem, idx) => {
                    const endpoint = getFileDownloadEndpoint(reqItem, fileItem, isResponse);
                    const isImg = isImageFileName(fileItem.name);
                    return (
                        <div
                            key={`${fileItem.id ?? "legacy"}-${idx}-${fileItem.name}`}
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                background: bg,
                                border: `1px solid ${border}`,
                                color,
                                borderRadius: 6,
                                padding: "3px 8px",
                                fontSize: 11,
                                fontWeight: 600,
                                maxWidth: "100%",
                            }}
                        >
                            <PaperClipOutlined style={{ flexShrink: 0 }} />
                            <span
                                style={{
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    flex: 1,
                                    minWidth: 0,
                                }}
                                title={fileItem.name}
                            >
                                {fileItem.name}
                            </span>
                            {isImg && (
                                <Tooltip title="Preview image">
                                    <button
                                        type="button"
                                        onClick={() => void previewImageFromEndpoint(endpoint, fileItem.name)}
                                        style={{
                                            border: "none",
                                            background: "transparent",
                                            color,
                                            cursor: "pointer",
                                            padding: "0 2px",
                                            display: "inline-flex",
                                            alignItems: "center",
                                        }}
                                        aria-label={`Preview ${fileItem.name}`}
                                    >
                                        <EyeOutlined />
                                    </button>
                                </Tooltip>
                            )}
                            <Tooltip title="Download file">
                                <button
                                    type="button"
                                    onClick={() => void downloadFileFromEndpoint(endpoint, fileItem.name)}
                                    style={{
                                        border: "none",
                                        background: "transparent",
                                        color,
                                        cursor: "pointer",
                                        padding: "0 2px",
                                        display: "inline-flex",
                                        alignItems: "center",
                                    }}
                                    aria-label={`Download ${fileItem.name}`}
                                >
                                    <DownloadOutlined />
                                </button>
                            </Tooltip>
                        </div>
                    );
                })}
            </div>
        );
    };

    const renderRequestHistory = (reqItem: TaskRequestItem, response = false) => {
        const history = reqItem.history || [];
        const entries = response
            ? history.filter((entry) => entry.response_content || entry.response_attachments?.length)
            : history.filter((entry) => entry.round_number > 0);
        return <>
            {!response && <><div style={{ whiteSpace: "pre-wrap" }}>{reqItem.content}</div>{renderAttachmentList(reqItem, getRequestFiles(reqItem), false)}</>}
            {entries.map((entry) => {
                const rework = entry.round_number > 0;
                const content = response ? entry.response_content : entry.rework_content;
                const files = response ? entry.response_attachments : entry.rework_attachments;
                if (!content && !files?.length) return null;
                return <div key={`${response ? "response" : "request"}-${entry.round_number}`} style={{ marginTop: 7, padding: 7, border: `1px solid ${rework ? "#fecdd3" : "#a7f3d0"}`, borderRadius: 7, background: rework ? "#fff1f2" : "#ecfdf5", color: rework ? "#be123c" : "#047857" }}>
                    {rework && <strong>Rework: </strong>}
                    {content && <div style={{ whiteSpace: "pre-wrap" }}>{content}</div>}
                    {renderAttachmentList(reqItem, files || [], response, rework)}
                    {response && entry.responded_at && <div style={{ fontSize: 10.5, marginTop: 4 }}>Submitted {dayjs(entry.responded_at).format("MMM DD, h:mm A")}</div>}
                </div>;
            })}
        </>;
    };

    return (
        <div>
            {/* Request sub-tabs: Send Request / Receive Request */}
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                <button
                    type="button"
                    onClick={() => setRequestSubTab("send")}
                    style={{
                        padding: "5px 14px",
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                        border: requestSubTab === "send" ? "1px solid #D14E9A" : "1px solid #e2e8f0",
                        background: requestSubTab === "send" ? "#fdf2f8" : "#f8fafc",
                        color: requestSubTab === "send" ? "#D14E9A" : "#475569",
                    }}
                >
                    Send Request ({sentTaskRequests.length})
                </button>
                <button
                    type="button"
                    onClick={() => setRequestSubTab("receive")}
                    style={{
                        padding: "5px 14px",
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                        border: requestSubTab === "receive" ? "1px solid #D14E9A" : "1px solid #e2e8f0",
                        background: requestSubTab === "receive" ? "#fdf2f8" : "#f8fafc",
                        color: requestSubTab === "receive" ? "#D14E9A" : "#475569",
                    }}
                >
                    Receive Request ({receivedTaskRequests.length})
                </button>
            </div>

            {requestSubTab === "send" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <div style={{ border: "1px solid #dfe1e6", borderRadius: 8, overflow: "hidden", background: "#fff" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
                            <thead>
                                <tr style={{ background: "#f8fafc", borderBottom: "1px solid #dfe1e6" }}>
                                    <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "18%" }}>
                                        Department
                                    </th>
                                    <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "22%" }}>
                                        Users
                                    </th>
                                    <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "33%" }}>
                                        Content
                                    </th>
                                        <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "27%" }}>
                                        Submit Requirement
                                    </th>
                                    <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "14%" }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr style={{ borderBottom: sentTaskRequests.length > 0 ? "1px solid #e2e8f0" : "none" }}>
                                    <td style={{ padding: "10px", verticalAlign: "top", borderRight: "1px solid #f1f5f9" }}>
                                        <Select
                                            showSearch
                                            allowClear
                                            placeholder="All departments"
                                            value={selectedRequestDepartment}
                                            onChange={(val) => {
                                                const nextDept = val || undefined;
                                                setSelectedRequestDepartment(nextDept);
                                                setSelectedRequestRecipientKey(undefined);
                                                fetchRequestRecipients(nextDept || "");
                                            }}
                                            style={{ width: "100%" }}
                                            size="small"
                                            options={requestDepartments.map((dept) => ({
                                                value: dept,
                                                label: dept,
                                            }))}
                                            filterOption={(input, option) =>
                                                String(option?.label || "").toLowerCase().includes(input.toLowerCase())
                                            }
                                        />
                                    </td>
                                    <td style={{ padding: "10px", verticalAlign: "top", borderRight: "1px solid #f1f5f9" }}>
                                        <Select
                                            showSearch
                                            allowClear
                                            placeholder="Select user"
                                            loading={requestRecipientsLoading}
                                            value={selectedRequestRecipientKey}
                                            onChange={(val) => setSelectedRequestRecipientKey(val || undefined)}
                                            style={{ width: "100%" }}
                                            size="small"
                                            optionFilterProp="label"
                                            options={requestRecipients.map((u) => {
                                                const roleText = u.display_role || u.role;
                                                const deptSuffix = !selectedRequestDepartment && u.department ? ` · ${u.department}` : "";
                                                return {
                                                    value: u.key,
                                                    label: roleText ? `${u.name} (${roleText}${deptSuffix})` : u.name,
                                                };
                                            })}
                                            notFoundContent={requestRecipientsLoading ? "Loading..." : "No users found"}
                                        />
                                    </td>
                                    <td style={{ padding: "10px", verticalAlign: "top", borderRight: "1px solid #f1f5f9" }}>
                                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                            <Input.TextArea
                                                rows={2}
                                                placeholder="Type your request message..."
                                                value={requestContent}
                                                onChange={(e) => setRequestContent(e.target.value)}
                                                spellCheck={false}
                                                autoCorrect="off"
                                                autoCapitalize="off"
                                                data-gramm="false"
                                                data-gramm_editor="false"
                                                data-lt-active="false"
                                                data-prowritingaid="false"
                                                style={{ borderRadius: 6, fontSize: 12.5, resize: "none" }}
                                            />
                                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                                <input
                                                    ref={requestFileInputRef}
                                                    type="file"
                                                    multiple
                                                    style={{ display: "none" }}
                                                    onChange={(e) => {
                                                        setRequestAttachmentFiles((prev) =>
                                                            appendUniqueFiles(prev, e.target.files)
                                                        );
                                                        e.target.value = "";
                                                    }}
                                                />
                                                <Button
                                                    size="small"
                                                    icon={<PaperClipOutlined />}
                                                    onClick={() => requestFileInputRef.current?.click()}
                                                    style={{ borderRadius: 6, fontSize: 11.5 }}
                                                >
                                                    Attach File
                                                </Button>
                                                <Button
                                                    type="primary"
                                                    size="small"
                                                    loading={requestSending}
                                                    onClick={handleSendTaskRequest}
                                                    disabled={!selectedRequestRecipientKey || !requestContent.trim()}
                                                    style={{
                                                        marginLeft: "auto",
                                                        background: "#D14E9A",
                                                        borderColor: "#D14E9A",
                                                        borderRadius: 6,
                                                    }}
                                                >
                                                    Send
                                                </Button>
                                            </div>
                                            {requestAttachmentFiles.length > 0 && (
                                                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                                    {requestAttachmentFiles.map((file, idx) => (
                                                        <span
                                                            key={`${file.name}-${file.size}-${idx}`}
                                                            style={{
                                                                display: "inline-flex",
                                                                alignItems: "center",
                                                                gap: 4,
                                                                background: "#f1f5f9",
                                                                color: "#334155",
                                                                padding: "2px 8px",
                                                                borderRadius: 10,
                                                                fontSize: 11,
                                                                maxWidth: 160,
                                                            }}
                                                        >
                                                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={file.name}>
                                                                {file.name}
                                                            </span>
                                                            <CloseOutlined
                                                                style={{ fontSize: 10, cursor: "pointer", color: "#64748b" }}
                                                                onClick={() =>
                                                                    setRequestAttachmentFiles((prev) => prev.filter((_, i) => i !== idx))
                                                                }
                                                            />
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                    <td style={{ padding: "10px", verticalAlign: "top", fontSize: 11.5, color: "#94a3b8", fontStyle: "italic" }}>
                                        Receiver submits requirement here
                                    </td>
                                    <td />
                                </tr>

                                {taskRequestsLoading ? (
                                    <tr>
                                        <td colSpan={5} style={{ padding: "12px", textAlign: "center" }}>
                                            <Spin size="small" />
                                        </td>
                                    </tr>
                                ) : (
                                    sentTaskRequests.map((reqItem) => {
                                        const respFiles = getResponseFiles(reqItem);
                                        const hasResponseHistory = (reqItem.history || []).some((entry) => entry.response_content || entry.response_attachments?.length);
                                        return (
                                            <tr key={reqItem.id} style={{ borderBottom: "1px solid #f1f5f9", background: "#fcfcfd" }}>
                                                <td style={{ padding: "8px 10px", fontSize: 12, color: "#334155", verticalAlign: "top", borderRight: "1px solid #f1f5f9" }}>
                                                    {reqItem.recipient_department || "-"}
                                                </td>
                                                <td style={{ padding: "8px 10px", fontSize: 12, color: "#1e293b", verticalAlign: "top", borderRight: "1px solid #f1f5f9" }}>
                                                    <div style={{ fontWeight: 600 }}>{reqItem.recipient_name}</div>
                                                    <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 2 }}>
                                                        {dayjs(reqItem.created_at).format("MMM DD, h:mm A")}
                                                    </div>
                                                </td>
                                                <td style={{ padding: "8px 10px", fontSize: 12.5, color: "#334155", verticalAlign: "top", borderRight: "1px solid #f1f5f9", wordBreak: "break-word" }}>
                                                    {renderRequestHistory(reqItem)}
                                                </td>
                                                <td style={{ padding: "8px 10px", fontSize: 12, color: "#334155", verticalAlign: "top", wordBreak: "break-word" }}>
                                                    {reqItem.responded_at || reqItem.response_content || respFiles.length > 0 || hasResponseHistory ? (
                                                        <div>
                                                            {renderRequestHistory(reqItem, true)}
                                                            {reqItem.awaiting_response && <span style={{ color: "#94a3b8", fontSize: 11.5 }}>Awaiting recipient response</span>}
                                                        </div>
                                                    ) : (
                                                        <span style={{ color: "#94a3b8", fontSize: 11.5, fontStyle: "italic" }}>
                                                            Pending from receiver
                                                        </span>
                                                    )}
                                                </td>
                                                <td style={{ padding: "8px 10px", verticalAlign: "top" }}>
                                                    {reqItem.decision_status === "pending" && !reqItem.awaiting_response && (reqItem.responded_at || reqItem.response_content || respFiles.length > 0) ? <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                                                        <Popconfirm
                                                            title="Accept the submitted response?"
                                                            onConfirm={() => void handleRequestDecision("accept", reqItem)}
                                                            okText="Accept"
                                                            cancelText="Cancel"
                                                        >
                                                            <Button title="Accept response" aria-label="Accept response" size="small" type="text" icon={<CheckCircleOutlined style={{ color: "#16a34a", fontSize: 19 }} />} loading={decisionSaving} style={{ width: 30, height: 30, padding: 0 }} />
                                                        </Popconfirm>
                                                        <Tooltip title="Reject or request rework"><Button aria-label="Reject or request rework" size="small" type="text" icon={<CloseCircleOutlined style={{ color: "#ef4444", fontSize: 19 }} />} onClick={() => { setDecisionDialog({ row: reqItem, step: "choose" }); setDecisionText(""); setDecisionFiles([]); }} style={{ width: 30, height: 30, padding: 0 }} /></Tooltip>
                                                    </div> : reqItem.decision_status === "accepted" ? <Tooltip title="Accepted"><CheckCircleOutlined aria-label="Accepted" style={{ color: "#16a34a", fontSize: 20 }} /></Tooltip> : reqItem.decision_status === "rejected" ? <Tooltip title={`Closed${reqItem.rejection_reason ? `: ${reqItem.rejection_reason}` : ""}`}><CloseCircleOutlined aria-label="Closed" style={{ color: "#ef4444", fontSize: 20 }} /></Tooltip> : <span style={{ color: "#94a3b8" }}>—</span>}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div>
                    {taskRequestsLoading ? (
                        <Spin size="small" />
                    ) : receivedTaskRequests.length > 0 ? (
                        <div style={{ border: "1px solid #dfe1e6", borderRadius: 8, overflow: "hidden", background: "#fff" }}>
                            <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
                                <thead>
                                    <tr style={{ background: "#f8fafc", borderBottom: "1px solid #dfe1e6" }}>
                                        <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "16%" }}>
                                            Department
                                        </th>
                                        <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "20%" }}>
                                            From User
                                        </th>
                                        <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "30%" }}>
                                            Content
                                        </th>
                                        <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", width: "34%" }}>
                                            Submit Requirement
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {receivedTaskRequests.map((reqItem) => {
                                        const respFiles = getResponseFiles(reqItem);
                                        const hasSubmitted = Boolean(
                                            reqItem.responded_at ||
                                            reqItem.response_content ||
                                            respFiles.length > 0
                                        );
                                        const isEditingResponse = reqItem.awaiting_response !== false && (!hasSubmitted || reqItem.awaiting_response === true);
                                        const draftText = responseDrafts[reqItem.id] ?? "";
                                        const draftFiles = responseFileDrafts[reqItem.id] || [];
                                        const deletedIds = deletedResponseFileIds[reqItem.id] || [];
                                        const keptExistingRespFiles = respFiles.filter(
                                            (f) => f.id === null || !deletedIds.includes(f.id)
                                        );

                                        return (
                                            <tr key={reqItem.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                                <td style={{ padding: "8px 10px", fontSize: 12, color: "#334155", verticalAlign: "top", borderRight: "1px solid #f1f5f9" }}>
                                                    {reqItem.created_by_department || "-"}
                                                </td>
                                                <td style={{ padding: "8px 10px", fontSize: 12, color: "#1e293b", verticalAlign: "top", borderRight: "1px solid #f1f5f9" }}>
                                                    <div style={{ fontWeight: 600 }}>{reqItem.created_by_name}</div>
                                                    <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 2 }}>
                                                        {dayjs(reqItem.created_at).format("MMM DD, h:mm A")}
                                                    </div>
                                                </td>
                                                <td style={{ padding: "8px 10px", fontSize: 12.5, color: "#334155", verticalAlign: "top", borderRight: "1px solid #f1f5f9", wordBreak: "break-word" }}>
                                                    {renderRequestHistory(reqItem)}
                                                </td>
                                                <td style={{ padding: "8px 10px", fontSize: 12, color: "#334155", verticalAlign: "top", wordBreak: "break-word" }}>
                                                    {!isEditingResponse ? (
                                                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                                            {renderRequestHistory(reqItem, true)}
                                                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                                                                <span style={{ fontSize: 10.5, color: "#64748b" }}>
                                                                    {reqItem.responded_at ? `Submitted ${dayjs(reqItem.responded_at).format("MMM DD, h:mm A")}` : "Submitted"}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                                            <Input.TextArea
                                                                rows={2}
                                                                placeholder="Submit requirement content..."
                                                                value={draftText}
                                                                onChange={(e) =>
                                                                    setResponseDrafts((prev) => ({
                                                                        ...prev,
                                                                        [reqItem.id]: e.target.value,
                                                                    }))
                                                                }
                                                                spellCheck={false}
                                                                autoCorrect="off"
                                                                autoCapitalize="off"
                                                                data-gramm="false"
                                                                data-gramm_editor="false"
                                                                data-lt-active="false"
                                                                data-prowritingaid="false"
                                                                style={{ borderRadius: 6, fontSize: 12 }}
                                                            />
                                                            {hasSubmitted && keptExistingRespFiles.length > 0 && (
                                                                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                                                    {keptExistingRespFiles.map((fItem, idx) => (
                                                                        <span
                                                                            key={`existing-${fItem.id ?? idx}`}
                                                                            style={{
                                                                                display: "inline-flex",
                                                                                alignItems: "center",
                                                                                gap: 4,
                                                                                background: "#ecfdf5",
                                                                                color: "#047857",
                                                                                padding: "2px 7px",
                                                                                borderRadius: 10,
                                                                                fontSize: 10.5,
                                                                                maxWidth: 140,
                                                                            }}
                                                                        >
                                                                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                                                {fItem.name}
                                                                            </span>
                                                                            {fItem.id && (
                                                                                <CloseOutlined
                                                                                    style={{ fontSize: 9, cursor: "pointer" }}
                                                                                    onClick={() =>
                                                                                        setDeletedResponseFileIds((prev) => ({
                                                                                            ...prev,
                                                                                            [reqItem.id]: [...(prev[reqItem.id] || []), fItem.id as number],
                                                                                        }))
                                                                                    }
                                                                                />
                                                                            )}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}
                                                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                                                <input
                                                                    id={`req-response-file-${reqItem.id}`}
                                                                    type="file"
                                                                    multiple
                                                                    style={{ display: "none" }}
                                                                    onChange={(e) => {
                                                                        const files = e.target.files;
                                                                        setResponseFileDrafts((prev) => ({
                                                                            ...prev,
                                                                            [reqItem.id]: appendUniqueFiles(prev[reqItem.id] || [], files),
                                                                        }));
                                                                        e.target.value = "";
                                                                    }}
                                                                />
                                                                <Button
                                                                    size="small"
                                                                    icon={<PaperClipOutlined />}
                                                                    onClick={() =>
                                                                        document.getElementById(`req-response-file-${reqItem.id}`)?.click()
                                                                    }
                                                                    style={{ borderRadius: 6, fontSize: 11 }}
                                                                >
                                                                    Attach File
                                                                </Button>
                                                                <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
                                                                    {hasSubmitted && (
                                                                        <Button
                                                                            size="small"
                                                                            onClick={() => {
                                                                                setResponseFileDrafts((prev) => ({
                                                                                    ...prev,
                                                                                    [reqItem.id]: [],
                                                                                }));
                                                                                setDeletedResponseFileIds((prev) => ({
                                                                                    ...prev,
                                                                                    [reqItem.id]: [],
                                                                                }));
                                                                            }}
                                                                            style={{ borderRadius: 6, fontSize: 11 }}
                                                                        >
                                                                            Cancel
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        type="primary"
                                                                        size="small"
                                                                        loading={responseSubmittingId === reqItem.id}
                                                                        disabled={
                                                                            !draftText.trim() &&
                                                                            draftFiles.length === 0 &&
                                                                            keptExistingRespFiles.length === 0
                                                                        }
                                                                        onClick={() => void handleSubmitRequirement(reqItem)}
                                                                        style={{
                                                                            background: "#D14E9A",
                                                                            borderColor: "#D14E9A",
                                                                            borderRadius: 6,
                                                                            fontSize: 11.5,
                                                                        }}
                                                                    >
                                                                        Submit
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                            {draftFiles.length > 0 && (
                                                                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                                                    {draftFiles.map((df, idx) => (
                                                                        <span
                                                                            key={`${df.name}-${df.size}-${idx}`}
                                                                            style={{
                                                                                display: "inline-flex",
                                                                                alignItems: "center",
                                                                                gap: 4,
                                                                                background: "#f1f5f9",
                                                                                color: "#334155",
                                                                                padding: "2px 7px",
                                                                                borderRadius: 10,
                                                                                fontSize: 10.5,
                                                                                maxWidth: 140,
                                                                            }}
                                                                        >
                                                                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={df.name}>
                                                                                {df.name}
                                                                            </span>
                                                                            <CloseOutlined
                                                                                style={{ fontSize: 9, cursor: "pointer", color: "#64748b" }}
                                                                                onClick={() =>
                                                                                    setResponseFileDrafts((prev) => ({
                                                                                        ...prev,
                                                                                        [reqItem.id]: (prev[reqItem.id] || []).filter((_, i) => i !== idx),
                                                                                    }))
                                                                                }
                                                                            />
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div style={{ color: "#94a3b8", fontSize: 12, fontStyle: "italic" }}>
                            No requests received for this task yet.
                        </div>
                    )}
                </div>
            )}

            <Modal
                open={!!decisionDialog}
                title={decisionDialog?.step === "choose" ? "Reject the submitted response?" : decisionDialog?.step === "rework" ? "Send response for rework" : "Close this request?"}
                onCancel={() => setDecisionDialog(null)}
                footer={decisionDialog?.step === "choose" ? [
                    <Button key="cancel" onClick={() => setDecisionDialog(null)}>Cancel</Button>,
                    <Button key="rework" type="primary" onClick={() => { setDecisionText(""); setDecisionFiles([]); setDecisionDialog((current) => current ? { ...current, step: "rework" } : current); }}>Rework</Button>,
                    <Button key="close" danger type="primary" onClick={() => { setDecisionText(""); setDecisionDialog((current) => current ? { ...current, step: "close" } : current); }}>Close this request</Button>,
                ] : decisionDialog?.step === "rework" ? [
                    <Button key="back" onClick={() => setDecisionDialog((current) => current ? { ...current, step: "choose" } : current)}>Back</Button>,
                    <Button key="send" type="primary" loading={decisionSaving} disabled={!decisionText.trim()} onClick={() => void handleRequestDecision("rework")}>Send for rework</Button>,
                ] : [
                    <Button key="back" onClick={() => setDecisionDialog((current) => current ? { ...current, step: "choose" } : current)}>Back</Button>,
                    <Button key="close" danger type="primary" loading={decisionSaving} disabled={!decisionText.trim()} onClick={() => void handleRequestDecision("reject")}>Close request</Button>,
                ]}
                centered
                width={520}
            >
                {decisionDialog?.step === "choose" && <div style={{ color: "#64748b" }}>Choose whether the recipient should rework this response or the request should be closed.</div>}
                {decisionDialog?.step === "rework" && <div style={{ display: "grid", gap: 10 }}>
                    <Input.TextArea rows={4} autoFocus value={decisionText} onChange={(event) => setDecisionText(event.target.value)} placeholder="Describe the changes required..." spellCheck={false} autoCorrect="off" autoCapitalize="off" data-gramm="false" data-gramm_editor="false" data-lt-active="false" data-prowritingaid="false" />
                    <input id="task-request-rework-files" type="file" multiple hidden onChange={(event) => { setDecisionFiles((current) => appendUniqueFiles(current, event.target.files)); event.target.value = ""; }} />
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <Button icon={<PaperClipOutlined />} onClick={() => document.getElementById("task-request-rework-files")?.click()}>Attach files</Button>
                        {decisionFiles.map((file, index) => <span key={`${file.name}-${index}`} style={{ color: "#be123c", background: "#fff1f2", border: "1px solid #fecdd3", borderRadius: 6, padding: "3px 8px", fontSize: 12 }}>{file.name}<CloseOutlined style={{ marginLeft: 6, cursor: "pointer" }} onClick={() => setDecisionFiles((current) => current.filter((_, i) => i !== index))} /></span>)}
                    </div>
                </div>}
                {decisionDialog?.step === "close" && <Input.TextArea rows={3} autoFocus value={decisionText} onChange={(event) => setDecisionText(event.target.value)} placeholder="Reason for closing this request..." spellCheck={false} autoCorrect="off" autoCapitalize="off" data-gramm="false" data-gramm_editor="false" data-lt-active="false" data-prowritingaid="false" />}
            </Modal>

            {/* Image Preview Modal */}
            <Modal
                open={!!previewImage}
                title={previewImage?.name || "Image Preview"}
                onCancel={() => {
                    if (previewImage?.url) window.URL.revokeObjectURL(previewImage.url);
                    setPreviewImage(null);
                }}
                footer={[
                    <Button
                        key="download"
                        icon={<DownloadOutlined />}
                        onClick={() => {
                            if (previewImage) {
                                void downloadFileFromEndpoint(previewImage.downloadEndpoint, previewImage.name);
                            }
                        }}
                    >
                        Download
                    </Button>,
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
        </div>
    );
}
