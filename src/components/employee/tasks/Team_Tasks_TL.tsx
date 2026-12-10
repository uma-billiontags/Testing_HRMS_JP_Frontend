import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Spin } from "antd";
import JiraProjectView from "../../admin/JiraProjectView";
import { useAuth } from "../../AuthContext";

const BASE_URL = import.meta.env.VITE_BASE_URL;
const TASK_TABS = ["trello", "list", "external", "submitted", "review", "completed", "board", "summary", "calendar", "backlog"] as const;
type TaskTab = typeof TASK_TABS[number];

export default function Team_Tasks_TL() {
    const { user } = useAuth();
    const [searchParams] = useSearchParams();
    const [departmentName, setDepartmentName] = useState("");
    const [loading, setLoading] = useState(true);
    const mode = searchParams.get("mode") === "recurring" ? "recurring" : "normal";
    const requestedTab = searchParams.get("tab");
    const requestedTaskId = Number(searchParams.get("task"));
    const initialTaskId = Number.isInteger(requestedTaskId) && requestedTaskId > 0 ? requestedTaskId : null;
    // Team Leads review their reports' submissions, so map the old submitted
    // route to the new Review tab and land there by default.
    const teamTab = requestedTab === "submitted" ? "review" : requestedTab;
    const initialTab: TaskTab = TASK_TABS.includes(teamTab as TaskTab)
        ? teamTab as TaskTab
        : "summary";

    useEffect(() => {
        let mounted = true;
        const tokenRaw = localStorage.getItem("task_tracker_auth");
        const token = tokenRaw ? JSON.parse(tokenRaw).token : null;
        const headers: HeadersInit = token ? { Authorization: `Token ${token}` } : {};

        fetch(`${BASE_URL}/api/auth/me/`, { headers })
            .then(async (response) => {
                if (!response.ok) throw new Error("Unable to load profile");
                return response.json();
            })
            .then((profile) => {
                if (mounted) setDepartmentName(profile.department || "");
            })
            .catch(() => {
                if (mounted) setDepartmentName("");
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });

        return () => { mounted = false; };
    }, [user?.token]);

    if (user?.is_tl === false) return <Navigate to="/employee/dashboard" replace />;
    if (loading || user?.is_tl === undefined) {
        return <div style={{ display: "grid", placeItems: "center", minHeight: "60vh" }}><Spin size="large" tip="Loading team workspace..." /></div>;
    }

    return (
        <JiraProjectView
            key={`team-${mode}`}
            project={{ project_name: "", department: departmentName }}
            department={{ name: departmentName }}
            mode={mode}
            userRole="employee"
            taskScope="team"
            initialTab={initialTab}
            resetTabOnMount
            initialTaskId={initialTaskId}
            customTitle={mode === "recurring" ? "Recurring Tasks" : "Normal Tasks"}
        />
    );
}
