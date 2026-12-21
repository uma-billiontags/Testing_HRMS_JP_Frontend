import { useEffect, useState } from "react";
import { Alert, Button, Card, Checkbox, Col, Form, Input, InputNumber, Row, Space, TimePicker, Typography, message } from "antd";
import { ClockCircleOutlined, DeleteOutlined, EditOutlined, PlusOutlined, SaveOutlined } from "@ant-design/icons";
import dayjs, { Dayjs } from "dayjs";

const BASE_URL = import.meta.env.VITE_BASE_URL;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
type BreakRow = { name: string; start: string; end: string; duration_minutes?: number };
type Schedule = { daily_target_hours: number; shift_start: string; shift_end: string; working_days: number[]; breaks: BreakRow[] };
function headers(): HeadersInit {
    try { const auth = JSON.parse(localStorage.getItem("task_tracker_auth") || "{}"); return auth.token ? { Authorization: `Token ${auth.token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" }; }
    catch { return { "Content-Type": "application/json" }; }
}
function clock(value: string | Dayjs) { return dayjs.isDayjs(value) ? value.format("HH:mm") : value; }
function formValues(data: Schedule) {
    return { daily_target_hours: data.daily_target_hours, shift_start: dayjs(`2000-01-01T${data.shift_start}`), shift_end: dayjs(`2000-01-01T${data.shift_end}`), working_days: data.working_days, breaks: data.breaks.map((b) => ({ ...b, start: dayjs(`2000-01-01T${b.start}`), end: dayjs(`2000-01-01T${b.end}`) })) };
}

export default function WorkScheduleSettings() {
    const [form] = Form.useForm();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [schedule, setSchedule] = useState<Schedule | null>(null);
    const [isEditing, setIsEditing] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/settings/work_schedule/`, { headers: headers() });
            if (!response.ok) throw new Error("Could not load work schedule settings.");
            const data: Schedule = await response.json();
            setSchedule(data);
            form.setFieldsValue(formValues(data));
            setIsEditing(false);
        } catch (error) { message.error(error instanceof Error ? error.message : "Failed to load schedule."); }
        finally { setLoading(false); }
    };
    useEffect(() => { void load(); }, []);

    const save = async (values: any) => {
        setSaving(true);
        const payload = { daily_target_hours: values.daily_target_hours, shift_start: clock(values.shift_start), shift_end: clock(values.shift_end), working_days: values.working_days, breaks: (values.breaks || []).map((b: any) => ({ name: b.name, start: clock(b.start), end: clock(b.end) })) };
        try {
            const response = await fetch(`${BASE_URL}/api/tasks/settings/work_schedule/`, { method: "PUT", headers: headers(), body: JSON.stringify(payload) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.detail || "Could not save work schedule.");
            setSchedule(data);
            form.setFieldsValue(formValues(data));
            setIsEditing(false);
            message.success("Work schedule saved. Dashboard capacity and KPI targets will use this schedule.");
        } catch (error) { message.error(error instanceof Error ? error.message : "Failed to save schedule."); }
        finally { setSaving(false); }
    };
    const cancelEdit = () => {
        if (schedule) form.setFieldsValue(formValues(schedule));
        setIsEditing(false);
    };

    const values = Form.useWatch([], form) || {};
    const shiftStart = values.shift_start?.format?.("HH:mm") || schedule?.shift_start || "09:00";
    const shiftEnd = values.shift_end?.format?.("HH:mm") || schedule?.shift_end || "20:00";
    const breaks: BreakRow[] = (values.breaks || []).map((b: any) => ({ name: b?.name || "Break", start: b?.start?.format?.("HH:mm") || "00:00", end: b?.end?.format?.("HH:mm") || "00:00" }));
    const breakMinutes = breaks.reduce((sum, b) => sum + Math.max(0, dayjs(`2000-01-01T${b.end}`).diff(dayjs(`2000-01-01T${b.start}`), "minute")), 0);
    const shiftMinutes = Math.max(0, dayjs(`2000-01-01T${shiftEnd}`).diff(dayjs(`2000-01-01T${shiftStart}`), "minute"));

    return <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <Card loading={loading} style={{ borderRadius: 14, boxShadow: "var(--shadow-card)" }}>
            <Space align="start" style={{ marginBottom: 20 }}>
                <ClockCircleOutlined style={{ fontSize: 24, color: "var(--accent)" }} />
                <div style={{ flex: 1 }}><Typography.Title level={3} style={{ margin: 0 }}>Company Work Schedule</Typography.Title><Typography.Text type="secondary">One schedule drives work capacity charts and monthly KPI targets for admin, team leads, and employees.</Typography.Text></div>
                {!loading && !isEditing && <Button icon={<EditOutlined />} onClick={() => setIsEditing(true)}>Edit schedule</Button>}
            </Space>
            <Alert type="info" showIcon style={{ marginBottom: 22 }} message="KPI capacity target = daily target hours × configured working days in each month. Break periods are used to draw the daily timeline and calculate its break allowance." />
            <Form form={form} layout="vertical" onFinish={save} disabled={!isEditing} initialValues={{ daily_target_hours: 10, working_days: [0,1,2,3,4,5], breaks: [] }}>
                <Row gutter={18}>
                    <Col xs={24} md={8}><Form.Item label="Daily target work hours" name="daily_target_hours" rules={[{ required: true, message: "Enter the daily target." }]}><InputNumber min={0.25} max={24} step={0.25} style={{ width: "100%" }} addonAfter="hours" /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item label="Shift starts" name="shift_start" rules={[{ required: true }]}><TimePicker format="h:mm A" use12Hours style={{ width: "100%" }} /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item label="Shift ends" name="shift_end" rules={[{ required: true }]}><TimePicker format="h:mm A" use12Hours style={{ width: "100%" }} /></Form.Item></Col>
                </Row>
                <Form.Item label="Working days" name="working_days" rules={[{ required: true, type: "array", min: 1, message: "Select at least one working day." }]}><Checkbox.Group options={DAYS.map((label, value) => ({ label, value }))} /></Form.Item>

                <Card size="small" title="Break schedule" style={{ borderRadius: 10, margin: "12px 0 20px" }}>
                    <Typography.Paragraph type="secondary" style={{ marginBottom: 14 }}>Breaks must fit inside the shift and cannot overlap. Their total is the daily break allowance shown in the timeline.</Typography.Paragraph>
                    <Form.List name="breaks">
                        {(fields, { add, remove }) => <>
                            {fields.map((field) => <Row gutter={12} align="middle" key={field.key}>
                                <Col xs={24} md={8}><Form.Item {...field} name={[field.name, "name"]} label="Break name" rules={[{ required: true, whitespace: true }]}><Input placeholder="e.g. Tea break" /></Form.Item></Col>
                                <Col xs={10} md={6}><Form.Item {...field} name={[field.name, "start"]} label="Starts" rules={[{ required: true }]}><TimePicker format="h:mm A" use12Hours style={{ width: "100%" }} /></Form.Item></Col>
                                <Col xs={10} md={6}><Form.Item {...field} name={[field.name, "end"]} label="Ends" rules={[{ required: true }]}><TimePicker format="h:mm A" use12Hours style={{ width: "100%" }} /></Form.Item></Col>
                                <Col xs={4} md={4}><Button danger icon={<DeleteOutlined />} aria-label="Remove break" disabled={!isEditing} onClick={() => remove(field.name)} /></Col>
                            </Row>)}
                            <Button type="dashed" icon={<PlusOutlined />} disabled={!isEditing} onClick={() => add({ name: "", start: null, end: null })}>Add break</Button>
                        </>}
                    </Form.List>
                </Card>
                <Card size="small" style={{ background: "#f8fafc", marginBottom: 20 }}>
                    <Typography.Text strong>Schedule preview</Typography.Text>
                    <div style={{ marginTop: 8, color: "#475569" }}>Shift: {dayjs(`2000-01-01T${shiftStart}`).format("h:mm A")} – {dayjs(`2000-01-01T${shiftEnd}`).format("h:mm A")} ({(shiftMinutes / 60).toFixed(2)} hours) · Daily target: {values.daily_target_hours ?? schedule?.daily_target_hours ?? 10} hours · Break allowance: {breakMinutes} minutes · Net shift time after breaks: {Math.max(0, shiftMinutes - breakMinutes)} minutes</div>
                    {breaks.length > 0 && <div style={{ marginTop: 6, color: "#64748b" }}>{breaks.filter((b) => b.start !== "00:00" || b.end !== "00:00").map((b) => `${b.name}: ${dayjs(`2000-01-01T${b.start}`).format("h:mm A")}–${dayjs(`2000-01-01T${b.end}`).format("h:mm A")}`).join(" · ")}</div>}
                </Card>
                {isEditing && <Space><Button onClick={cancelEdit} disabled={saving}>Cancel</Button><Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>Save changes</Button></Space>}
            </Form>
        </Card>
    </div>;
}
