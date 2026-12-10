import { useSearchParams } from "react-router-dom";
import JiraProjectView from "./JiraProjectView";

const TASK_TABS = ["trello", "list", "submitted", "review", "completed", "board", "summary", "calendar", "backlog"] as const;
type TaskTab = typeof TASK_TABS[number];

export default function AdminTaskWorkspace() {
    const [searchParams] = useSearchParams();
    const requestedTab = searchParams.get("tab");
    const initialTab: TaskTab = TASK_TABS.includes(requestedTab as TaskTab)
        ? requestedTab as TaskTab
        : "summary";
    const requestedTaskId = Number(searchParams.get("task"));
    const initialTaskId = Number.isInteger(requestedTaskId) && requestedTaskId > 0 ? requestedTaskId : null;

    return (
        <JiraProjectView
            project={{ project_name: "", department: "" }}
            department={{ name: "" }}
            userRole="admin"
            initialTab={initialTab}
            initialTaskId={initialTaskId}
            resetTabOnMount
            customTitle="Task Workspace"
        />
    );
}
