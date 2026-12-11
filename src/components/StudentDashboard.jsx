import { useMemo, useState } from "react";
import {
  RefreshCw,
  Printer,
  Sun,
  Moon,
  LogOut,
  IdCard,
  Cloud,
  CheckCircle2,
  Timer,
  Ban,
  BookOpen,
  GraduationCap,
  CalendarDays,
  History,
  LayoutDashboard,
  Search,
  ShieldCheck,
  AlertCircle,
  TrendingUp,
  Clock,
  MapPin,
  Mail,
  Phone,
  Eye,
  ChevronLeft,
  ChevronRight,
  Send,
  FileText,
  X,
  Loader2,
  Sliders,
  Trash2,
  ClipboardCheck,
  Grid,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import {
  DAYS_ORDER,
  callRpc,
  computePrediction,
  formatSyncTime,
  getStatusMeta,
} from "../lib/supabase";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function getTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function StudentDashboard({
  data,
  session,
  onToast,
  isParent = false,
  semesterId,
  onChangeSemester,
  onRefresh,
  refreshing,
  theme,
  onToggleTheme,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState("overview"); // 'overview' | 'courses' | 'calendar' | 'routine' | 'requests' | 'history'
  const [logCourse, setLogCourse] = useState("ALL");
  const [logStatus, setLogStatus] = useState("ALL");
  const [logSearch, setLogSearch] = useState("");
  const [avatarErr, setAvatarErr] = useState(false);

  // Digital Smart ID Modal & Selected Exam Visual Seat Map
  const [idCardOpen, setIdCardOpen] = useState(false);
  const [selectedExamForMap, setSelectedExamForMap] = useState(null);

  // Safe-Bunk What-If Simulator State
  const [simCourseCode, setSimCourseCode] = useState("");
  const [simAttendNext, setSimAttendNext] = useState(0);
  const [simMissNext, setSimMissNext] = useState(0);

  // Monthly Attendance Heatmap State
  const nowDate = new Date();
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth()); // 0..11
  const [selectedDayIso, setSelectedDayIso] = useState(getTodayIso());

  // 2-Way Leave & Dispute Request Form State
  const [reqType, setReqType] = useState("LEAVE"); // 'LEAVE' | 'DISPUTE'
  const [reqCourse, setReqCourse] = useState("ALL");
  const [reqDate, setReqDate] = useState(getTodayIso());
  const [reqReason, setReqReason] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [reqError, setReqError] = useState("");

  const student = data?.student || {};
  const config = data?.config || {};
  const semesters = data?.semesters || [];
  const courses = data?.courses || [];
  const routine = data?.routine || [];
  const holidays = data?.holidays || [];
  const leaveDisputes = data?.leave_disputes || [];
  const exams = data?.exams || [];
  const recentLogs = data?.recent_logs || [];
  const advisor = student?.advisor || null;

  const totals = useMemo(() => {
    let classes = 0, present = 0, late = 0, leave = 0, absent = 0, penalty = 0, eligible = 0;
    for (const c of courses) {
      classes += Number(c.total_classes || 0);
      present += Number(c.present || 0);
      late += Number(c.late || 0);
      leave += Number(c.leave || 0);
      absent += Number(c.absent || 0);
      penalty += Number(c.late_penalty_absents || 0);
      if (Number(c.percentage || 0) >= Number(config.collegiate_threshold ?? 75)) {
        eligible += 1;
      }
    }
    const eff = Math.max(0, present + late + leave - penalty);
    const pct = classes > 0 ? (eff / classes) * 100 : null;
    return { classes, present, late, leave, absent, penalty, eligible, eff, pct };
  }, [courses, config.collegiate_threshold]);

  const overallMeta = getStatusMeta(totals.pct, config);
  const circ = 2 * Math.PI * 54;
  const ringOffset =
    totals.pct === null
      ? circ
      : circ - (Math.min(100, Math.max(0, totals.pct)) / 100) * circ;

  const allCourseCodes = useMemo(() => {
    const s = new Set();
    for (const c of courses) if (c.course_code) s.add(c.course_code);
    for (const r of routine) if (r.course_code) s.add(r.course_code);
    return Array.from(s).sort();
  }, [courses, routine]);

  const simCourse = useMemo(() => {
    if (!courses.length) return null;
    return courses.find((c) => c.course_code === simCourseCode) || courses[0];
  }, [courses, simCourseCode]);

  const simProjection = useMemo(() => {
    if (!simCourse) return null;
    const baseTotal = Number(simCourse.total_classes || 0);
    const baseEff = Math.max(
      0,
      Number(simCourse.present || 0) +
        Number(simCourse.late || 0) +
        Number(simCourse.leave || 0) -
        Number(simCourse.late_penalty_absents || 0)
    );
    const newTotal = baseTotal + simAttendNext + simMissNext;
    const newEff = baseEff + simAttendNext;
    const pct = newTotal > 0 ? (newEff / newTotal) * 100 : 0;
    const meta = getStatusMeta(newTotal > 0 ? pct : null, config);
    return { newTotal, newEff, pct, meta };
  }, [simCourse, simAttendNext, simMissNext, config]);

  const logsByDate = useMemo(() => {
    const map = {};
    for (const l of recentLogs) {
      if (!l.date) continue;
      if (!map[l.date]) map[l.date] = [];
      map[l.date].push(l);
    }
    return map;
  }, [recentLogs]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const dayLogs = logsByDate[iso] || [];
      const holiday = holidays.find((h) => h.start_date <= iso && iso <= h.end_date) || null;
      let tone = "empty";
      if (dayLogs.length > 0) {
        const hasA = dayLogs.some((l) => l.status === "A");
        const hasL = dayLogs.some((l) => l.status === "L");
        const hasLV = dayLogs.some((l) => l.status === "LV");
        const hasP = dayLogs.some((l) => l.status === "P");
        if (hasP && !hasL && !hasA) tone = "present";
        else if (hasL && !hasA) tone = "late";
        else if (hasLV && !hasA) tone = "leave";
        else if (hasA) tone = "absent";
        else tone = "present";
      } else if (holiday) {
        tone = "holiday";
      }
      cells.push({ day: d, iso, dayLogs, holiday, tone });
    }
    return cells;
  }, [calYear, calMonth, logsByDate, holidays]);

  const selectedDayLogs = logsByDate[selectedDayIso] || [];
  const selectedDayHoliday = holidays.find((h) => h.start_date <= selectedDayIso && selectedDayIso <= h.end_date) || null;

  const shiftMonth = (delta) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const uniqueLogCourses = useMemo(
    () => [...new Set(recentLogs.map((l) => l.course_code))].sort(),
    [recentLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return recentLogs.filter((l) => {
      if (logCourse !== "ALL" && l.course_code !== logCourse) return false;
      if (logStatus !== "ALL" && l.status !== logStatus) return false;
      if (q) {
        const hay = `${l.date} ${l.course_code} ${l.course_title || ""} ${l.room_name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recentLogs, logCourse, logStatus, logSearch]);

  const routineByDay = useMemo(() => {
    const map = {};
    for (const r of routine) {
      if (!map[r.day]) map[r.day] = [];
      map[r.day].push(r);
    }
    return DAYS_ORDER.filter((d) => map[d]?.length > 0).map((d) => ({
      day: d,
      slots: map[d],
    }));
  }, [routine]);

  const pendingReqCount = leaveDisputes.filter((d) => d.status === "PENDING").length;

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (isParent || !session) return;
    setReqError("");
    if (reqReason.trim().length < 5) {
      setReqError("Please provide a brief explanation (at least 5 characters).");
      return;
    }
    setSubmittingReq(true);
    try {
      const res = await callRpc("student_submit_leave_dispute", {
        p_student_id: session.identifier,
        p_pin: session.secret,
        p_request_type: reqType,
        p_course_code: reqCourse || "ALL",
        p_target_date: reqDate,
        p_reason: reqReason.trim(),
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || "Could not submit request.");
      }
      setReqReason("");
      onToast?.(
        reqType === "LEAVE"
          ? "Leave application submitted! Awaiting Admin/Advisor review."
          : "Attendance dispute submitted! Awaiting verification."
      );
      await onRefresh?.();
    } catch (err) {
      setReqError(err.message);
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleCancelRequest = async (id) => {
    if (isParent || !session) return;
    setCancellingId(id);
    try {
      const res = await callRpc("student_cancel_leave_dispute", {
        p_student_id: session.identifier,
        p_pin: session.secret,
        p_request_id: id,
      });
      if (!res || !res.ok) throw new Error(res?.error || "Unable to cancel request.");
      onToast?.("Pending request cancelled.");
      await onRefresh?.();
    } catch (err) {
      setReqError(err.message);
    } finally {
      setCancellingId(null);
    }
  };

  const deptLine = config.org_department
    ? `${config.org_short_name || ""} • ${config.org_department}`
    : config.org_short_name || "Smart Attendance";

  const statusPill = (st) => {
    if (st === "P") return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    if (st === "L") return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    if (st === "LV") return "bg-cyan-500/15 text-cyan-400 border-cyan-500/30";
    return "bg-rose-500/15 text-rose-400 border-rose-500/30";
  };

  const initials = (student.name || "ST")
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div className="relative z-10 min-h-screen-safe pb-24 md:pb-12">
      {/* Official Print Header */}
      <div className="print-only max-w-6xl mx-auto px-4 pt-4 pb-3 border-b-2 border-slate-800 mb-4">
        <h1 className="text-xl font-extrabold text-slate-900">
          {config.org_full_name || "Smart Attendance"}
        </h1>
        <div className="flex items-center justify-between text-xs text-slate-600 mt-1">
          <span>{deptLine} — Official Student Attendance Statement</span>
          <span className="font-mono-code">Generated: {new Date().toLocaleString()}</span>
        </div>
      </div>

      {/* Sticky Glass Header */}
      <header className="no-print sticky top-0 z-30 glass-header">
        <div className="portal-container max-w-6xl mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo logoUrl={config.org_logo_url} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs sm:text-sm font-extrabold text-main truncate">
                  Smart Attendance
                </h2>
                {isParent && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[9.5px] font-bold uppercase">
                    <Eye className="w-2.5 h-2.5" />
                    Parent
                  </span>
                )}
              </div>
              <p className="text-[10.5px] font-semibold text-blue-400 truncate">{deptLine}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
            <select
              value={semesterId ?? ""}
              onChange={(e) => onChangeSemester(e.target.value ? Number(e.target.value) : null)}
              className="portal-input rounded-xl px-2 sm:px-2.5 py-1.5 text-xs font-semibold cursor-pointer max-w-[115px] sm:max-w-[180px] truncate"
            >
              <option value="">All Semesters</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.is_active ? " (Active)" : ""}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setIdCardOpen(true)}
              title="Open Digital Smart Student ID Card"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/35 text-xs font-bold transition cursor-pointer shrink-0"
            >
              <IdCard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Digital ID</span>
            </button>

            <button
              type="button"
              disabled={refreshing}
              onClick={onRefresh}
              title="Refresh Cloud Data"
              className="p-2 rounded-xl portal-btn-secondary cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${refreshing ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              title="Print / Save PDF Statement"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl portal-btn-secondary text-xs font-semibold cursor-pointer shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-blue-400" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title="Switch Theme"
              className="p-2 rounded-xl portal-btn-secondary cursor-pointer shrink-0"
            >
              {theme === "dark" ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-blue-600" />
              )}
            </button>

            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/30 text-xs font-bold transition cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Desktop & Tablet Sub-Navigation Bar */}
      <div className="no-print hidden md:block portal-container max-w-6xl mx-auto px-5 pt-5">
        <div className="glass-card rounded-2xl p-1.5 flex flex-wrap items-center gap-1.5">
          {[
            { id: "overview", label: "Overview & Courses", icon: LayoutDashboard },
            { id: "calendar", label: "Heatmap Calendar", icon: CalendarDays },
            { id: "routine", label: `Routine (${routine.length})`, icon: Clock },
            { id: "exams", label: `Exams & Seat (${exams.length})`, icon: ClipboardCheck },
            { id: "requests", label: "Leave & Disputes", icon: FileText, badge: pendingReqCount },
            { id: "history", label: `History (${recentLogs.length})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id || (t.id === "overview" && activeTab === "courses");
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                    : "text-sub hover:text-main"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {t.badge > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500/25 text-amber-300 text-[10px] font-mono-code">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <main className="portal-container max-w-6xl mx-auto px-3.5 sm:px-5 pt-4 sm:pt-5 space-y-5">
        {/* ==================== OVERVIEW HERO + KPIS ==================== */}
        <section
          className={`space-y-4 ${
            activeTab !== "overview" ? "hidden md:block" : ""
          } ${["calendar", "routine", "exams", "requests", "history"].includes(activeTab) ? "md:hidden" : ""}`}
        >
          {/* Hero Card */}
          <div className="glass-card rounded-3xl p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-8 flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
              {student.avatar_url && !avatarErr ? (
                <img
                  src={student.avatar_url}
                  alt={student.name}
                  onError={() => setAvatarErr(true)}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-blue-500/40 shadow-lg shrink-0"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600/25 to-cyan-500/20 border-2 border-blue-500/35 flex items-center justify-center text-xl font-extrabold text-blue-400 shrink-0">
                  {initials}
                </div>
              )}

              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                    Batch {student.batch} • Sec {student.section || "A"}
                  </span>
                  {student.level_term && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
                      {student.level_term}
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                    {config.active_session_name || "Active Session"}
                  </span>
                </div>

                <div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-main tracking-tight break-words">
                    {student.name}
                  </h3>
                  <p className="text-xs font-mono-code text-sub mt-0.5 flex items-center justify-center sm:justify-start gap-1.5">
                    <IdCard className="w-3.5 h-3.5 text-blue-400" />
                    <span>{student.student_id}</span>
                  </p>
                </div>

                <div className="pt-1 space-y-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${overallMeta.badge}`}
                  >
                    {overallMeta.label}
                  </span>
                  <p className="text-[11px] text-dim pt-0.5">
                    Policy:{" "}
                    {config.late_penalty_count > 0
                      ? `${config.late_penalty_count} Late = 1 Absent`
                      : "No Late Penalty"}{" "}
                    • Collegiate ≥ {config.collegiate_threshold ?? 75}% • Non-Collegiate ≥{" "}
                    {config.non_collegiate_threshold ?? 60}%
                  </p>
                  <p className="text-[11px] font-mono-code text-dim flex items-center justify-center sm:justify-start gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Synced: {formatSyncTime(config.last_synced_at)}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Overall Attendance Ring */}
            <div className="md:col-span-4 flex flex-col items-center justify-center">
              <div className="relative w-32 h-32 sm:w-36 sm:h-36 flex items-center justify-center">
                <svg className="w-full h-full" viewBox="0 0 128 128">
                  <circle className="ring-track" cx="64" cy="64" r="54" fill="none" strokeWidth="10" />
                  <circle
                    className="ring-progress"
                    cx="64"
                    cy="64"
                    r="54"
                    fill="none"
                    stroke={overallMeta.stroke}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circ.toFixed(2)}
                    strokeDashoffset={ringOffset.toFixed(2)}
                  />
                </svg>
                <div className="absolute text-center">
                  <p className="text-2xl font-extrabold font-mono-code text-main">
                    {totals.pct !== null ? `${totals.pct.toFixed(1)}%` : "N/A"}
                  </p>
                  <p className="text-[10px] font-semibold text-dim uppercase tracking-wider mt-0.5">
                    {totals.pct !== null ? `${totals.eff}/${totals.classes} eff.` : "No logs"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sub">Present / Leave</span>
                <span className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono-code text-emerald-400 mt-2">
                {totals.present + totals.leave}
              </p>
              <p className="text-[11px] text-dim mt-1">Approved Leave: {totals.leave}</p>
            </div>

            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sub">Late Arrivals</span>
                <span className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400">
                  <Timer className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono-code text-amber-400 mt-2">
                {totals.late}
              </p>
              <p className="text-[11px] text-dim mt-1">Penalty Absents: {totals.penalty}</p>
            </div>

            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sub">Absent Classes</span>
                <span className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400">
                  <Ban className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono-code text-rose-400 mt-2">
                {totals.absent}
              </p>
              <p className="text-[11px] text-dim mt-1">Total Held: {totals.classes}</p>
            </div>

            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sub">Active Courses</span>
                <span className="p-1.5 rounded-lg bg-blue-500/15 text-blue-400">
                  <BookOpen className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono-code text-main mt-2">
                {courses.length}
              </p>
              <p className="text-[11px] text-dim mt-1">
                {courses.length > 0 ? `${totals.eligible}/${courses.length} Collegiate` : "No active courses"}
              </p>
            </div>
          </div>

          {/* Batch Course Advisor Card */}
          {advisor && (
            <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border border-indigo-500/30">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    Batch {student.batch} Course Advisor
                  </p>
                  <p className="text-sm font-bold text-main truncate">
                    {advisor.name}
                    {advisor.short_code ? ` (${advisor.short_code})` : ""}
                  </p>
                  <p className="text-xs text-sub">{advisor.designation}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono-code text-sub">
                {advisor.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    {advisor.phone}
                  </span>
                )}
                {advisor.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-cyan-400" />
                    {advisor.email}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Mobile Quick Shortcuts (Exams, History & PDF Print) */}
          <div className="md:hidden no-print grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("exams")}
              className="glass-card rounded-2xl p-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-main cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 text-indigo-400" />
              <span>Exams ({exams.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className="glass-card rounded-2xl p-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-main cursor-pointer"
            >
              <History className="w-4 h-4 text-blue-400" />
              <span>Logs ({recentLogs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="glass-card rounded-2xl p-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-main cursor-pointer"
            >
              <Printer className="w-4 h-4 text-cyan-400" />
              <span>Print PDF</span>
            </button>
          </div>
        </section>

        {/* ==================== COURSES + INTERACTIVE SAFE-BUNK SIMULATOR ==================== */}
        <section
          className={`space-y-4 ${
            ["calendar", "routine", "exams", "requests", "history"].includes(activeTab) ? "hidden" : ""
          } ${activeTab === "overview" ? "hidden md:block" : ""}`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-cyan-400" />
              <h4 className="text-sm font-extrabold text-main uppercase tracking-wider">
                Course-Wise Progress &amp; Safe-Bunk Simulator
              </h4>
            </div>
            <span className="text-xs font-mono-code text-dim">
              {courses.length} course{courses.length === 1 ? "" : "s"}
            </span>
          </div>

          {courses.length === 0 ? (
            <div className="glass-card rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-bold text-main">No Attendance Synced Yet</p>
              <p className="text-xs text-sub max-w-md mx-auto">
                Once classes are recorded for Batch {student.batch} and synced from Smart Attendance desktop, course progress will appear here automatically.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {courses.map((c) => {
                  const pct = Number(c.percentage || 0);
                  const meta = getStatusMeta(c.total_classes > 0 ? pct : null, config);
                  const pred = computePrediction(c, config.collegiate_threshold ?? 75);
                  const r = 23;
                  const cc = 2 * Math.PI * r;
                  const off = cc - (Math.min(100, Math.max(0, pct)) / 100) * cc;
                  const predCls =
                    pred.tone === "safe"
                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                      : pred.tone === "warn"
                      ? "bg-amber-500/10 border-amber-500/25 text-amber-400"
                      : pred.tone === "danger"
                      ? "bg-rose-500/10 border-rose-500/25 text-rose-400"
                      : "bg-chip text-sub";

                  return (
                    <div
                      key={c.course_code}
                      className="glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h5 className="text-base font-extrabold text-main font-mono-code">
                              {c.course_code}
                            </h5>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${meta.badge}`}
                            >
                              {c.eligibility || meta.short}
                            </span>
                          </div>
                          {c.course_title && (
                            <p className="text-xs text-sub mt-0.5 truncate" title={c.course_title}>
                              {c.course_title}
                            </p>
                          )}
                          <p className="text-[11px] text-dim mt-1">
                            Held: <strong className="text-main font-mono-code">{c.total_classes}</strong>
                            {c.late_penalty_absents > 0 && (
                              <span className="text-amber-400 ml-1.5">
                                • Penalty: -{c.late_penalty_absents}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                          <svg className="w-14 h-14" viewBox="0 0 56 56">
                            <circle className="ring-track" cx="28" cy="28" r={r} fill="none" strokeWidth="4.5" />
                            <circle
                              className="ring-progress"
                              cx="28"
                              cy="28"
                              r={r}
                              fill="none"
                              stroke={meta.stroke}
                              strokeWidth="4.5"
                              strokeLinecap="round"
                              strokeDasharray={cc.toFixed(2)}
                              strokeDashoffset={off.toFixed(2)}
                            />
                          </svg>
                          <span className="absolute text-[11px] font-extrabold font-mono-code text-main">
                            {pct.toFixed(0)}%
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div className="bg-chip rounded-xl py-2 px-1">
                          <p className="text-[10px] uppercase text-dim font-semibold">Present</p>
                          <p className="text-sm font-extrabold font-mono-code text-emerald-400 mt-0.5">
                            {c.present}
                          </p>
                        </div>
                        <div className="bg-chip rounded-xl py-2 px-1">
                          <p className="text-[10px] uppercase text-dim font-semibold">Late</p>
                          <p className="text-sm font-extrabold font-mono-code text-amber-400 mt-0.5">
                            {c.late}
                          </p>
                        </div>
                        <div className="bg-chip rounded-xl py-2 px-1">
                          <p className="text-[10px] uppercase text-dim font-semibold">Leave</p>
                          <p className="text-sm font-extrabold font-mono-code text-cyan-400 mt-0.5">
                            {c.leave}
                          </p>
                        </div>
                        <div className="bg-chip rounded-xl py-2 px-1">
                          <p className="text-[10px] uppercase text-dim font-semibold">Absent</p>
                          <p className="text-sm font-extrabold font-mono-code text-rose-400 mt-0.5">
                            {c.absent}
                          </p>
                        </div>
                      </div>

                      <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium ${predCls}`}>
                        {pred.tone === "safe" ? (
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        ) : pred.tone === "danger" ? (
                          <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{pred.text}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Interactive What-If Safe Bunk / Recovery Simulator */}
              {simCourse && simProjection && (
                <div className="no-print glass-card rounded-2xl p-4 sm:p-5 space-y-4 border border-cyan-500/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-cyan-400" />
                      <div>
                        <h5 className="text-xs font-extrabold uppercase tracking-wider text-main">
                          Interactive Safe-Bunk &amp; Recovery Simulator
                        </h5>
                        <p className="text-[11px] text-sub">
                          Test how attending or missing upcoming classes changes your exam eligibility
                        </p>
                      </div>
                    </div>
                    <select
                      value={simCourse.course_code}
                      onChange={(e) => {
                        setSimCourseCode(e.target.value);
                        setSimAttendNext(0);
                        setSimMissNext(0);
                      }}
                      className="portal-input rounded-xl px-3 py-1.5 text-xs font-mono-code font-bold cursor-pointer"
                    >
                      {courses.map((c) => (
                        <option key={c.course_code} value={c.course_code}>
                          {c.course_code} ({Number(c.percentage || 0).toFixed(0)}%)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-4 space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-emerald-400 font-bold">If I attend next:</span>
                        <span className="font-mono-code font-extrabold text-main">+{simAttendNext} class(es)</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="20"
                        value={simAttendNext}
                        onChange={(e) => setSimAttendNext(Number(e.target.value))}
                        className="w-full accent-emerald-500 cursor-pointer"
                      />
                    </div>

                    <div className="md:col-span-4 space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-rose-400 font-bold">If I miss next:</span>
                        <span className="font-mono-code font-extrabold text-main">+{simMissNext} class(es)</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="15"
                        value={simMissNext}
                        onChange={(e) => setSimMissNext(Number(e.target.value))}
                        className="w-full accent-rose-500 cursor-pointer"
                      />
                    </div>

                    <div className="md:col-span-4 bg-chip rounded-2xl p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-dim">Projected Attendance</p>
                        <p className={`text-2xl font-mono-code font-extrabold ${simProjection.meta.text}`}>
                          {simProjection.pct.toFixed(1)}%
                        </p>
                        <p className="text-[10.5px] font-mono-code text-dim">
                          {simProjection.newEff} / {simProjection.newTotal} eff.
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${simProjection.meta.badge}`}
                      >
                        {simProjection.meta.short}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* ==================== ATTENDANCE HEATMAP CALENDAR ==================== */}
        {activeTab === "calendar" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 glass-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-extrabold text-main">
                    {MONTH_NAMES[calMonth]} {calYear} — Attendance Heatmap
                  </h4>
                  <p className="text-[11px] text-sub">
                    Tap any date to inspect your classes and verification method
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="p-2 rounded-xl portal-btn-secondary cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      setCalYear(d.getFullYear());
                      setCalMonth(d.getMonth());
                      setSelectedDayIso(getTodayIso());
                    }}
                    className="px-2.5 py-1.5 rounded-xl portal-btn-secondary text-xs font-bold cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="p-2 rounded-xl portal-btn-secondary cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[10.5px] font-bold uppercase text-dim">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, idx) => {
                  if (!cell) return <div key={`blank-${idx}`} className="aspect-square" />;
                  const isSelected = cell.iso === selectedDayIso;
                  const isToday = cell.iso === getTodayIso();
                  const toneCls =
                    cell.tone === "present"
                      ? "bg-emerald-500/20 border-emerald-500/45 text-emerald-300"
                      : cell.tone === "late"
                      ? "bg-amber-500/20 border-amber-500/45 text-amber-300"
                      : cell.tone === "leave"
                      ? "bg-cyan-500/20 border-cyan-500/45 text-cyan-300"
                      : cell.tone === "absent"
                      ? "bg-rose-500/20 border-rose-500/45 text-rose-300"
                      : cell.tone === "holiday"
                      ? "bg-violet-500/15 border-violet-500/35 text-violet-300"
                      : "bg-chip text-sub";

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedDayIso(cell.iso)}
                      className={`aspect-square rounded-xl border flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${toneCls} ${
                        isSelected ? "ring-2 ring-blue-500 scale-[1.03]" : ""
                      }`}
                    >
                      <span
                        className={`text-xs font-mono-code font-bold ${
                          isToday ? "underline decoration-blue-400 underline-offset-2" : ""
                        }`}
                      >
                        {cell.day}
                      </span>
                      {cell.dayLogs.length > 0 && (
                        <span className="text-[9px] font-mono-code opacity-85">
                          {cell.dayLogs.length}c
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-line text-[11px] text-sub">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-emerald-500/40 border border-emerald-500" />
                  Present
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-amber-500/40 border border-amber-500" />
                  Late
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-cyan-500/40 border border-cyan-500" />
                  Leave (LV)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-rose-500/40 border border-rose-500" />
                  Absent
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-violet-500/30 border border-violet-500" />
                  Holiday / Exam
                </span>
              </div>
            </div>

            <div className="lg:col-span-4 glass-card rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="pb-2 border-b border-line">
                <p className="text-[10.5px] font-bold uppercase text-cyan-400">Selected Date</p>
                <h5 className="text-base font-mono-code font-extrabold text-main">
                  {selectedDayIso}
                </h5>
              </div>

              {selectedDayHoliday && (
                <div className="rounded-xl bg-violet-500/15 border border-violet-500/35 p-3 text-xs text-violet-300">
                  <p className="font-bold">{selectedDayHoliday.title}</p>
                  <p className="text-[11px] opacity-80 mt-0.5">{selectedDayHoliday.category}</p>
                </div>
              )}

              {selectedDayLogs.length === 0 ? (
                <p className="text-xs text-dim py-6 text-center">
                  No attendance logs recorded on {selectedDayIso}.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedDayLogs.map((l, i) => (
                    <div key={i} className="bg-chip rounded-xl p-3 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-mono-code font-extrabold text-main">{l.course_code}</p>
                        <p className="text-[11px] text-dim mt-0.5">
                          {l.room_name || "Classroom"} • {l.marked_time || "—"}
                        </p>
                        {l.remarks && (
                          <p className="text-[10.5px] text-amber-400 mt-1">{l.remarks}</p>
                        )}
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border shrink-0 ${statusPill(l.status)}`}>
                        {l.status === "P" ? "Present" : l.status === "L" ? "Late" : l.status === "LV" ? "Leave" : l.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== WEEKLY ROUTINE ==================== */}
        {activeTab === "routine" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-blue-400" />
                <h4 className="text-sm font-extrabold text-main uppercase tracking-wider">
                  Batch {student.batch} Weekly Class Routine
                </h4>
              </div>
              <span className="text-xs font-mono-code text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
                Break: {config.routine_break_start || "10:55"} – {config.routine_break_end || "11:30"}
              </span>
            </div>

            {routineByDay.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center text-xs text-sub">
                No routine synced for Batch {student.batch} yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {routineByDay.map(({ day, slots }) => (
                  <div key={day} className="glass-card rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between pb-2 border-b border-line">
                      <h5 className="text-sm font-extrabold text-main">{day}</h5>
                      <span className="text-[11px] font-mono-code text-dim">
                        {slots.length} class{slots.length > 1 ? "es" : ""}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {slots.map((s) => (
                        <div
                          key={s.id}
                          className="bg-chip rounded-xl p-3 flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono-code font-extrabold text-cyan-400">
                                {s.course_code}
                              </span>
                              {s.teacher_short_code && (
                                <span className="px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-400 font-mono-code text-[10px] font-bold">
                                  {s.teacher_short_code}
                                </span>
                              )}
                              {s.today_sub_short_code && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 font-mono-code text-[10px] font-bold">
                                  Sub: {s.today_sub_short_code}
                                </span>
                              )}
                            </div>
                            {s.course_title && (
                              <p className="text-[11px] text-sub truncate mt-0.5">{s.course_title}</p>
                            )}
                            {s.room_name && (
                              <p className="text-[10.5px] text-dim mt-1 flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                                {s.room_name}
                              </p>
                            )}
                          </div>
                          <span className="font-mono-code text-[11px] text-main bg-blue-500/10 border border-blue-500/25 px-2 py-1 rounded-lg shrink-0 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-blue-400" />
                            {s.start_time}–{s.end_time}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}


        {/* ==================== EXAMS & VISUAL BENCH/SEAT MAP ==================== */}
        {activeTab === "exams" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-indigo-400" />
                <h4 className="text-sm font-extrabold text-main uppercase tracking-wider">
                  Exam Schedule, Eligibility Gate &amp; My Seat Map
                </h4>
              </div>
              <span className="text-xs font-mono-code text-dim">
                {exams.length} scheduled exam{exams.length === 1 ? "" : "s"}
              </span>
            </div>

            {exams.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center space-y-1.5">
                <ClipboardCheck className="w-8 h-8 text-dim mx-auto" />
                <p className="text-sm font-bold text-main">No Upcoming Exams Published Yet</p>
                <p className="text-xs text-sub">
                  Once your department publishes the exam routine &amp; seat plan and syncs to Cloud, your exact room, row, and column will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {exams.map((ex) => {
                  const hasSeat = ex.seat_row != null && ex.seat_col != null;
                  const isElig = ex.eligible !== false;
                  const isMapOpen = selectedExamForMap?.exam_id === ex.exam_id;
                  return (
                    <div
                      key={ex.exam_id}
                      className={`glass-card rounded-2xl p-4 sm:p-5 space-y-3 border ${
                        !isElig ? "border-rose-500/45" : isMapOpen ? "border-cyan-500/50" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                            {ex.exam_name} • {ex.slot}
                          </span>
                          <h5 className="text-base font-mono-code font-extrabold text-main mt-0.5">
                            {ex.course_code}
                          </h5>
                          {ex.course_title && (
                            <p className="text-xs text-sub truncate">{ex.course_title}</p>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border shrink-0 ${
                            isElig
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                              : "bg-rose-500/15 text-rose-400 border-rose-500/35"
                          }`}
                        >
                          {isElig ? ex.eligibility_label || "Eligible" : "Dis-Collegiate (Flagged)"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="bg-chip rounded-xl p-2.5">
                          <p className="text-[10px] uppercase text-dim font-bold">Date &amp; Time</p>
                          <p className="font-mono-code font-bold text-main mt-0.5">{ex.exam_date}</p>
                          <p className="font-mono-code text-[11px] text-sub">
                            {ex.start_time} – {ex.end_time}
                          </p>
                        </div>
                        <div className="bg-chip rounded-xl p-2.5">
                          <p className="text-[10px] uppercase text-dim font-bold">Hall &amp; Seat</p>
                          <p className="font-semibold text-emerald-400 truncate mt-0.5">
                            {ex.room_name || "TBA"}
                          </p>
                          <p className="font-mono-code text-[11px] font-extrabold text-cyan-400">
                            {hasSeat ? `Row ${ex.seat_row} • Col ${ex.seat_col}` : "Seat Pending"}
                          </p>
                        </div>
                      </div>

                      {!isElig && (
                        <p className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                          Attendance below minimum eligibility threshold ({Number(ex.attendance_pct || 0).toFixed(1)}%). Contact your Course Advisor or Dept. Office.
                        </p>
                      )}

                      {hasSeat && (
                        <button
                          type="button"
                          onClick={() => setSelectedExamForMap(isMapOpen ? null : ex)}
                          className="w-full py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/35 text-xs font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <Grid className="w-3.5 h-3.5" />
                          {isMapOpen ? "Hide Visual Bench Map" : "View Visual Bench / Seat Map"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {selectedExamForMap && (
              <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4 border border-cyan-500/40">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
                  <div>
                    <h5 className="text-sm font-extrabold text-main">
                      {selectedExamForMap.room_name} — {selectedExamForMap.course_code} ({selectedExamForMap.exam_date})
                    </h5>
                    <p className="text-xs text-cyan-400 font-mono-code mt-0.5">
                      Your Highlighted Seat: Row {selectedExamForMap.seat_row}, Column {selectedExamForMap.seat_col}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedExamForMap(null)}
                    className="p-1.5 rounded-lg portal-btn-secondary cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-center py-1.5 rounded-xl bg-chip text-[10.5px] font-bold uppercase tracking-widest text-cyan-400">
                  Front of Exam Hall • Whiteboard &amp; Invigilator Desk
                </div>

                <div className="overflow-x-auto pb-1">
                  {(() => {
                    const rowsC = Number(selectedExamForMap.rows_count || 6);
                    const colsC = Number(selectedExamForMap.cols_count || 5);
                    const lk = {};
                    for (const s of selectedExamForMap.room_seats || []) {
                      lk[`${s.seat_row}_${s.seat_col}`] = s;
                    }
                    return (
                      <div
                        className="grid gap-2 min-w-[520px]"
                        style={{ gridTemplateColumns: `repeat(${colsC}, minmax(0, 1fr))` }}
                      >
                        {Array.from({ length: rowsC }).map((_, rIdx) => {
                          const r = rIdx + 1;
                          return Array.from({ length: colsC }).map((__, cIdx) => {
                            const c = cIdx + 1;
                            const cell = lk[`${r}_${c}`];
                            const isMe =
                              cell?.is_me ||
                              (r === Number(selectedExamForMap.seat_row) &&
                                c === Number(selectedExamForMap.seat_col));
                            return (
                              <div
                                key={`${r}_${c}`}
                                className={`rounded-xl border p-2 text-center min-h-[60px] flex flex-col items-center justify-center transition ${
                                  isMe
                                    ? "bg-gradient-to-br from-cyan-600/35 to-blue-600/35 border-cyan-400 ring-2 ring-cyan-400/60 shadow-lg"
                                    : cell
                                    ? "bg-chip text-sub"
                                    : "border-dashed border-line opacity-45"
                                }`}
                              >
                                <span className="text-[9.5px] font-mono-code font-bold text-dim">
                                  R{r}-C{c}
                                </span>
                                {isMe ? (
                                  <span className="text-[10.5px] font-extrabold text-cyan-300 mt-0.5">
                                    YOUR SEAT
                                  </span>
                                ) : cell ? (
                                  <span className="text-[10px] font-mono-code text-sub mt-0.5">
                                    {cell.seat_label}
                                  </span>
                                ) : (
                                  <span className="text-[9.5px] text-dim mt-0.5">—</span>
                                )}
                              </div>
                            );
                          });
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ==================== 2-WAY LEAVE & DISPUTE REQUESTS ==================== */}
        {activeTab === "requests" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {!isParent && (
              <form
                onSubmit={handleSubmitRequest}
                className="lg:col-span-5 glass-card rounded-2xl p-4 sm:p-5 space-y-3.5 h-fit"
              >
                <div className="flex items-center gap-2 pb-2 border-b border-line">
                  <Send className="w-4 h-4 text-cyan-400" />
                  <div>
                    <h4 className="text-sm font-extrabold text-main">
                      Submit Leave or Attendance Dispute
                    </h4>
                    <p className="text-[11px] text-sub">
                      Synced 2-way with Department Admin &amp; Course Advisor
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-chip">
                  <button
                    type="button"
                    onClick={() => setReqType("LEAVE")}
                    className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                      reqType === "LEAVE" ? "bg-cyan-600 text-white" : "text-sub hover:text-main"
                    }`}
                  >
                    Approved Leave (LV)
                  </button>
                  <button
                    type="button"
                    onClick={() => setReqType("DISPUTE")}
                    className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                      reqType === "DISPUTE" ? "bg-violet-600 text-white" : "text-sub hover:text-main"
                    }`}
                  >
                    Attendance Dispute
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] font-bold uppercase text-sub mb-1">
                      Target Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={reqDate}
                      onChange={(e) => setReqDate(e.target.value)}
                      className="portal-input w-full rounded-xl px-3 py-2 text-xs font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold uppercase text-sub mb-1">
                      Course
                    </label>
                    <select
                      value={reqCourse}
                      onChange={(e) => setReqCourse(e.target.value)}
                      className="portal-input w-full rounded-xl px-3 py-2 text-xs cursor-pointer"
                    >
                      <option value="ALL">All Scheduled Classes</option>
                      {allCourseCodes.map((cc) => (
                        <option key={cc} value={cc}>
                          {cc}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-sub mb-1">
                    Reason / Explanation *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                    placeholder={
                      reqType === "LEAVE"
                        ? "e.g. Medical rest advised by doctor / Official robotics competition..."
                        : "e.g. I was present in Room 203 during 09:00 class, camera missed my seat..."
                    }
                    className="portal-input w-full rounded-xl px-3.5 py-2.5 text-xs resize-none"
                  />
                </div>

                {reqError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs px-3 py-2 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{reqError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingReq}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:brightness-110 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
                >
                  {submittingReq ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  {submittingReq ? "Submitting..." : `Submit ${reqType === "LEAVE" ? "Leave Request" : "Dispute"}`}
                </button>
              </form>
            )}

            <div
              className={`${
                isParent ? "lg:col-span-12" : "lg:col-span-7"
              } glass-card rounded-2xl p-4 sm:p-5 space-y-3`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-line">
                <h4 className="text-sm font-extrabold text-main">
                  My Request History ({leaveDisputes.length})
                </h4>
                {isParent && (
                  <span className="text-[11px] text-emerald-400 font-semibold">
                    Read-Only Parent View
                  </span>
                )}
              </div>

              {leaveDisputes.length === 0 ? (
                <p className="py-10 text-center text-xs text-dim">
                  No leave or dispute requests submitted yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {leaveDisputes.map((d) => (
                    <div key={d.id} className="bg-chip rounded-xl p-3.5 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                              d.request_type === "LEAVE"
                                ? "bg-cyan-500/15 text-cyan-400 border-cyan-500/30"
                                : "bg-violet-500/15 text-violet-300 border-violet-500/30"
                            }`}
                          >
                            {d.request_type}
                          </span>
                          <span className="font-mono-code font-bold text-main">{d.target_date}</span>
                          <span className="font-mono-code text-sub">
                            • {d.course_code || "All Classes"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              d.status === "APPROVED"
                                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                : d.status === "REJECTED"
                                ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                                : d.status === "CANCELLED"
                                ? "bg-slate-500/15 text-slate-400 border-slate-500/30"
                                : "bg-amber-500/15 text-amber-400 border-amber-500/30"
                            }`}
                          >
                            {d.status}
                          </span>
                          {!isParent && d.status === "PENDING" && (
                            <button
                              type="button"
                              disabled={cancellingId === d.id}
                              onClick={() => handleCancelRequest(d.id)}
                              title="Cancel pending request"
                              className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-sub leading-relaxed">{d.reason}</p>
                      {d.review_note && (
                        <p className="text-[11px] text-emerald-400 pt-1 border-t border-line">
                          Admin Note ({d.reviewed_by || "Office"}): {d.review_note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== ATTENDANCE HISTORY (Desktop Table + Mobile Cards) ==================== */}
        {activeTab === "history" && (
          <section className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-blue-400" />
                <div>
                  <h4 className="text-sm font-extrabold text-main">Attendance History</h4>
                  <p className="text-[11px] font-mono-code text-dim">
                    {filteredLogs.length} record{filteredLogs.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="no-print grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative col-span-2 sm:col-span-1">
                  <Search className="w-3.5 h-3.5 text-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Date, course, room..."
                    className="portal-input w-full sm:w-44 rounded-xl pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={logCourse}
                  onChange={(e) => setLogCourse(e.target.value)}
                  className="portal-input w-full sm:w-auto rounded-xl px-2.5 py-1.5 text-xs cursor-pointer"
                >
                  <option value="ALL">All Courses</option>
                  {uniqueLogCourses.map((cc) => (
                    <option key={cc} value={cc}>
                      {cc}
                    </option>
                  ))}
                </select>
                <select
                  value={logStatus}
                  onChange={(e) => setLogStatus(e.target.value)}
                  className="portal-input w-full sm:w-auto rounded-xl px-2.5 py-1.5 text-xs cursor-pointer"
                >
                  <option value="ALL">All Status</option>
                  <option value="P">Present</option>
                  <option value="L">Late</option>
                  <option value="LV">Leave</option>
                </select>
              </div>
            </div>

            <div className="hidden sm:block overflow-x-auto border border-line rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-chip text-dim uppercase border-b border-line">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4">Room</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="py-10 text-center text-dim">
                        No attendance records match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((l, idx) => (
                      <tr key={`${l.date}-${l.course_code}-${idx}`} className="hover:bg-blue-500/5">
                        <td className="py-3 px-4 font-mono-code text-main whitespace-nowrap">
                          {l.date}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono-code font-bold text-main">
                            {l.course_code}
                          </span>
                          {l.remarks && (
                            <p className="text-[10.5px] text-amber-400 mt-0.5">{l.remarks}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-sub whitespace-nowrap">
                          {l.room_name || "—"}
                        </td>
                        <td className="py-3 px-4 font-mono-code text-sub whitespace-nowrap">
                          {l.marked_time || "—"}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusPill(l.status)}`}>
                            {l.status === "P" ? "Present" : l.status === "L" ? "Late" : l.status === "LV" ? "Leave" : l.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="sm:hidden space-y-2">
              {filteredLogs.length === 0 ? (
                <p className="py-8 text-center text-xs text-dim">
                  No attendance records match the selected filter.
                </p>
              ) : (
                filteredLogs.map((l, idx) => (
                  <div key={idx} className="bg-chip rounded-xl p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-code text-xs font-extrabold text-main">
                          {l.course_code}
                        </span>
                        <span className="text-dim">•</span>
                        <span className="font-mono-code text-[11px] text-sub">{l.date}</span>
                      </div>
                      <p className="text-[11px] text-dim mt-0.5 truncate">
                        {l.room_name || "Classroom"} • {l.marked_time || "—"}
                      </p>
                      {l.remarks && (
                        <p className="text-[10.5px] text-amber-400 mt-0.5 truncate">{l.remarks}</p>
                      )}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border shrink-0 ${statusPill(l.status)}`}>
                      {l.status === "P" ? "Present" : l.status === "L" ? "Late" : l.status === "LV" ? "Leave" : l.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </main>

      {/* ==================== DIGITAL SMART STUDENT ID CARD MODAL ==================== */}
      {idCardOpen && (
        <div
          onClick={() => setIdCardOpen(false)}
          className="no-print fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border border-blue-500/40 bg-slate-950 text-white"
          >
            <div className="bg-gradient-to-r from-blue-800 via-indigo-800 to-cyan-700 px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <BrandLogo logoUrl={config.org_logo_url} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold tracking-wide uppercase truncate">
                    {deptLine}
                  </p>
                  <p className="text-[10.5px] text-blue-100 truncate">
                    {config.org_full_name || "Digital Student Identity Pass"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIdCardOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-4">
                {student.avatar_url && !avatarErr ? (
                  <img
                    src={student.avatar_url}
                    alt={student.name}
                    className="w-20 h-24 rounded-2xl object-cover border-2 border-cyan-400/50 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-24 rounded-2xl bg-slate-900 border-2 border-blue-500/40 flex items-center justify-center text-xl font-extrabold text-cyan-400 shrink-0">
                    {initials}
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-500/35 text-[10px] font-bold uppercase">
                    Verified Digital Student ID
                  </span>
                  <h4 className="text-base font-extrabold text-white leading-snug break-words">
                    {student.name}
                  </h4>
                  <p className="font-mono-code text-xs font-bold text-blue-300">
                    ID: {student.student_id}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    Batch {student.batch} • Sec {student.section || "A"}
                    {student.level_term ? ` • ${student.level_term}` : ""}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[11px] bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5">
                <div>
                  <p className="text-slate-500 uppercase text-[9.5px] font-bold">Program</p>
                  <p className="text-slate-200 font-semibold mt-0.5">
                    {student.program || `Dept. of ${config.org_department || "EEE"}`}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 uppercase text-[9.5px] font-bold">Eligibility Status</p>
                  <p className={`font-bold mt-0.5 ${overallMeta.text}`}>
                    {overallMeta.short} ({totals.pct !== null ? `${totals.pct.toFixed(1)}%` : "N/A"})
                  </p>
                </div>
                {student.reg_no && (
                  <div>
                    <p className="text-slate-500 uppercase text-[9.5px] font-bold">Reg No</p>
                    <p className="font-mono-code text-slate-200 mt-0.5">{student.reg_no}</p>
                  </div>
                )}
                {advisor && (
                  <div>
                    <p className="text-slate-500 uppercase text-[9.5px] font-bold">Course Advisor</p>
                    <p className="text-slate-200 font-semibold mt-0.5 truncate">{advisor.name}</p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[10.5px] text-slate-400 pt-1 border-t border-slate-800">
                <span>Session: {config.active_session_name || "Active"}</span>
                <span>AKS Vision Technologies</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Navigation (5 Compact Tabs) */}
      <nav className="md:hidden no-print mobile-bottom-nav fixed bottom-0 left-0 right-0 z-40">
        <div className="grid grid-cols-5 max-w-md mx-auto px-1.5 py-1.5">
          {[
            { id: "overview", label: "Home", icon: LayoutDashboard },
            { id: "courses", label: "Courses", icon: GraduationCap },
            { id: "calendar", label: "Heatmap", icon: CalendarDays },
            { id: "routine", label: "Routine", icon: Clock },
            { id: "requests", label: "Leave", icon: FileText },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
                  active ? "text-blue-400" : "text-dim"
                }`}
              >
                <span className={`px-2.5 py-1 rounded-full ${active ? "bg-blue-500/15" : ""}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-[9.5px] font-bold">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
