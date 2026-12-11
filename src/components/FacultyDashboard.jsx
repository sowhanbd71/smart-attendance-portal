import { useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Sun,
  Moon,
  LogOut,
  CalendarDays,
  Clock,
  MapPin,
  Users,
  Repeat,
  Lock,
  CheckCircle2,
  BookOpen,
  Cloud,
  ClipboardCheck,
  FileSpreadsheet,
  Download,
  Printer,
  Search,
  Save,
  Loader2,
  AlertCircle,
  ShieldCheck,
  FileText,
  Check,
  X,
  Grid,
  Plus,
  Trash2,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import { DAYS_ORDER, callRpc, formatSyncTime } from "../lib/supabase";

function getTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const QUICK_REASONS = [
  "Present in class — AI missed",
  "Late arrival verified",
  "Medical / official leave approved",
  "Camera obstruction during entry",
  "Corrected mistaken AI mark",
];

export default function FacultyDashboard({
  data,
  session,
  onToast,
  onRefresh,
  refreshing,
  theme,
  onToggleTheme,
  onLogout,
}) {
  const [tab, setTab] = useState("today"); // 'today' | 'override' | 'sheets' | 'routine' | 'advised'
  const [avatarErr, setAvatarErr] = useState(false);

  const teacher = data?.teacher || {};
  const config = data?.config || {};
  const semesters = data?.semesters || [];
  const routine = data?.routine || [];
  const colleagues = data?.colleagues || [];
  const outgoingSubstitutes = data?.outgoing_substitutes || [];
  const substitutes = data?.substitutes || [];

  // ---------- Temporary Substitute Manager State (2-Way Sync) ----------
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subForm, setSubForm] = useState({
    routine_id: "",
    sub_date: getTodayIso(),
    substitute_teacher_id: "",
    reason: "",
  });
  const [savingSub, setSavingSub] = useState(false);
  const [deletingSubId, setDeletingSubId] = useState(null);
  const [subError, setSubError] = useState("");

  const availableColleagues = useMemo(
    () => colleagues.filter((c) => c.teacher_id !== teacher.teacher_id),
    [colleagues, teacher.teacher_id]
  );

  const openAssignSubModal = (slot = null) => {
    setSubError("");
    const defaultSlotId = slot?.id
      ? String(slot.id)
      : routine[0]?.id
      ? String(routine[0].id)
      : "";
    setSubForm({
      routine_id: defaultSlotId,
      sub_date: getTodayIso(),
      substitute_teacher_id: availableColleagues[0]?.teacher_id || "",
      reason: "",
    });
    setSubModalOpen(true);
  };

  const handleAssignSubstitute = async (e) => {
    e.preventDefault();
    if (!session) return;
    if (!subForm.routine_id || !subForm.substitute_teacher_id) {
      setSubError("Please select both a Class Slot and a Substitute Teacher.");
      return;
    }
    setSavingSub(true);
    setSubError("");
    try {
      const res = await callRpc("faculty_create_substitute", {
        p_teacher_id: session.identifier,
        p_pin: session.secret,
        p_routine_id: Number(subForm.routine_id),
        p_sub_date: subForm.sub_date,
        p_substitute_teacher_id: subForm.substitute_teacher_id,
        p_reason: subForm.reason.trim(),
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || "Failed to assign substitute.");
      }
      setSubModalOpen(false);
      onToast?.(
        `Assigned ${res.substitute_teacher_name} as substitute on ${res.sub_date}!`
      );
      await onRefresh?.();
    } catch (err) {
      setSubError(err.message);
    } finally {
      setSavingSub(false);
    }
  };

  const handleDeleteSubstitute = async (subItem) => {
    if (!session) return;
    setDeletingSubId(subItem.id);
    try {
      const res = await callRpc("faculty_delete_substitute", {
        p_teacher_id: session.identifier,
        p_pin: session.secret,
        p_sub_id: subItem.id,
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || "Failed to cancel substitute.");
      }
      onToast?.("Cancelled temporary substitute assignment.");
      await onRefresh?.();
    } catch (err) {
      onToast?.(err.message);
    } finally {
      setDeletingSubId(null);
    }
  };
  const advisedBatches = data?.advised_batches || [];
  const recentSessions = data?.recent_sessions || [];
  const leaveDisputes = data?.leave_disputes || [];
  const facExams = data?.exams || [];
  const [selectedFacExamId, setSelectedFacExamId] = useState("");
  const activeFacExam = useMemo(() => {
    if (!facExams.length) return null;
    return facExams.find((e) => String(e.exam_id) === String(selectedFacExamId)) || facExams[0];
  }, [facExams, selectedFacExamId]);
  const pendingDisputesCount = useMemo(
    () => leaveDisputes.filter((d) => String(d.status || "").toUpperCase() === "PENDING").length,
    [leaveDisputes]
  );

  // ---------- Student Leave & Dispute Review State ----------
  const [reqFilter, setReqFilter] = useState("ALL");
  const [reqSearch, setReqSearch] = useState("");
  const [reviewNotes, setReviewNotes] = useState({});
  const [reviewingReqId, setReviewingReqId] = useState(null);
  const [reviewErr, setReviewErr] = useState("");

  const todayWeekday = DAYS_ORDER[new Date().getDay()];
  const todayIso = getTodayIso();

  // Build deduplicated list of (batch, course_code) pairs this faculty teaches or substitutes
  const assignedPairs = useMemo(() => {
    const map = new Map();
    for (const r of routine) {
      const k = `${r.batch}__${r.course_code}`;
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          batch: r.batch,
          section: r.section || "A",
          course_code: r.course_code,
          course_title: r.course_title || "",
          room_name: r.room_name || "",
          start_time: r.start_time || "08:00",
          role: r.role || "Primary",
        });
      }
    }
    for (const s of substitutes) {
      const k = `${s.batch}__${s.course_code}`;
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          batch: s.batch,
          section: s.section || "A",
          course_code: s.course_code,
          course_title: s.course_title || "",
          room_name: s.room_name || "",
          start_time: s.start_time || "08:00",
          role: "Substitute",
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.course_code.localeCompare(b.course_code) || String(a.batch).localeCompare(String(b.batch))
    );
  }, [routine, substitutes]);

  // ---------- 1-Tap Override & Lecture Topic State ----------
  const [selectedPairKey, setSelectedPairKey] = useState("");
  const [rosterDate, setRosterDate] = useState(todayIso);
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterData, setRosterData] = useState(null);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [rosterError, setRosterError] = useState("");

  const [overrideReason, setOverrideReason] = useState(QUICK_REASONS[0]);
  const [savingStudentId, setSavingStudentId] = useState("");

  const [topicText, setTopicText] = useState("");
  const [sessionRemarks, setSessionRemarks] = useState("");
  const [savingTopic, setSavingTopic] = useState(false);

  // ---------- Course Sheet & Export State ----------
  const [sheetPairKey, setSheetPairKey] = useState("");
  const [sheetSemId, setSheetSemId] = useState("");
  const [sheetData, setSheetData] = useState(null);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [sheetSearch, setSheetSearch] = useState("");

  // Default pair selection when assignedPairs loads
  useEffect(() => {
    if (assignedPairs.length > 0) {
      if (!selectedPairKey) setSelectedPairKey(assignedPairs[0].key);
      if (!sheetPairKey) setSheetPairKey(assignedPairs[0].key);
    }
  }, [assignedPairs]);

  const selectedPair = useMemo(
    () => assignedPairs.find((p) => p.key === selectedPairKey) || assignedPairs[0] || null,
    [assignedPairs, selectedPairKey]
  );

  const sheetPair = useMemo(
    () => assignedPairs.find((p) => p.key === sheetPairKey) || assignedPairs[0] || null,
    [assignedPairs, sheetPairKey]
  );

  const loadRoster = async (pairObj = selectedPair, dt = rosterDate) => {
    if (!pairObj || !session) return;
    setLoadingRoster(true);
    setRosterError("");
    try {
      const res = await callRpc("faculty_get_course_roster", {
        p_teacher_id: session.identifier,
        p_pin: session.secret,
        p_batch: pairObj.batch,
        p_course_code: pairObj.course_code,
        p_date: dt,
        p_section: "ALL",
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || "Failed to load course roster.");
      }
      setRosterData(res);
      setTopicText(res.session?.topic_covered || "");
      setSessionRemarks(res.session?.remarks || "");
    } catch (err) {
      setRosterError(err.message);
    } finally {
      setLoadingRoster(false);
    }
  };

  const loadCourseSheet = async (pairObj = sheetPair, semId = sheetSemId) => {
    if (!pairObj || !session) return;
    setLoadingSheet(true);
    setSheetError("");
    try {
      const res = await callRpc("faculty_get_course_sheet", {
        p_teacher_id: session.identifier,
        p_pin: session.secret,
        p_batch: pairObj.batch,
        p_course_code: pairObj.course_code,
        p_semester_id: semId ? Number(semId) : null,
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || "Failed to load course sheet.");
      }
      setSheetData(res);
    } catch (err) {
      setSheetError(err.message);
    } finally {
      setLoadingSheet(false);
    }
  };

  useEffect(() => {
    if (tab === "override" && selectedPair) {
      loadRoster(selectedPair, rosterDate);
    }
  }, [tab, selectedPairKey, rosterDate]);

  useEffect(() => {
    if (tab === "sheets" && sheetPair) {
      loadCourseSheet(sheetPair, sheetSemId);
    }
  }, [tab, sheetPairKey, sheetSemId]);


  const filteredDisputes = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return leaveDisputes.filter((d) => {
      if (reqFilter !== "ALL" && String(d.status || "").toUpperCase() !== reqFilter) return false;
      if (q) {
        const hay = `${d.student_id} ${d.student_name || ""} ${d.course_code || ""} ${d.reason || ""} ${d.target_date || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leaveDisputes, reqFilter, reqSearch]);

  const handleReviewDispute = async (item, decision) => {
    if (!session) return;
    setReviewErr("");
    setReviewingReqId(item.id);
    try {
      const res = await callRpc("faculty_review_leave_dispute", {
        p_teacher_id: session.identifier,
        p_pin: session.secret,
        p_request_id: item.id,
        p_decision: decision,
        p_review_note: (reviewNotes[item.id] || "").trim(),
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || "Failed to review student request.");
      }
      const marked = Array.isArray(res.marked_courses) && res.marked_courses.length
        ? ` • Auto-marked ${res.marked_courses.join(", ")}`
        : "";
      onToast?.(
        `${decision === "APPROVED" ? "Approved" : "Rejected"} ${item.student_name}${marked}`
      );
      await onRefresh?.();
    } catch (err) {
      setReviewErr(err.message);
    } finally {
      setReviewingReqId(null);
    }
  };

  const jumpToOverride = (slot, customDate = todayIso) => {
    const k = `${slot.batch}__${slot.course_code}`;
    setSelectedPairKey(k);
    setRosterDate(customDate);
    setTab("override");
  };

  const handleOneTapOverride = async (student, nextStatus) => {
    if (!selectedPair || !session) return;
    if (rosterData?.override_locked) {
      onToast?.(rosterData.lock_message || "Override window is locked for this date.");
      return;
    }
    const reasonClean = overrideReason.trim();
    if (reasonClean.length < 3) {
      setRosterError("Please enter a short override reason (min 3 characters) above before tapping.");
      return;
    }

    setSavingStudentId(student.student_id);
    setRosterError("");
    try {
      const res = await callRpc("faculty_override_attendance", {
        p_teacher_id: session.identifier,
        p_pin: session.secret,
        p_student_id: student.student_id,
        p_batch: selectedPair.batch,
        p_course_code: selectedPair.course_code,
        p_date: rosterDate,
        p_status: nextStatus,
        p_reason: reasonClean,
        p_room_name: selectedPair.room_name || "Faculty Portal",
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || "Override failed.");
      }

      // Optimistic live update on roster row
      setRosterData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          roster: (prev.roster || []).map((st) =>
            st.student_id === student.student_id
              ? {
                  ...st,
                  status: res.status,
                  method: "OVERRIDE",
                  remarks: res.remarks,
                  modified_by: res.modified_by,
                  marked_time: res.marked_time,
                }
              : st
          ),
        };
      });
      const labelMap = { P: "Present", L: "Late", LV: "Approved Leave", A: "Absent" };
      onToast?.(`Marked ${student.name} as ${labelMap[nextStatus] || nextStatus}`);
    } catch (err) {
      setRosterError(err.message);
    } finally {
      setSavingStudentId("");
    }
  };

  const handleSaveTopic = async (e) => {
    e.preventDefault();
    if (!selectedPair || !session) return;
    if (topicText.trim().length < 2) {
      setRosterError("Please enter the Lecture Topic Covered.");
      return;
    }
    setSavingTopic(true);
    setRosterError("");
    try {
      const res = await callRpc("faculty_save_class_session", {
        p_teacher_id: session.identifier,
        p_pin: session.secret,
        p_batch: selectedPair.batch,
        p_section: selectedPair.section || "A",
        p_course_code: selectedPair.course_code,
        p_date: rosterDate,
        p_start_time: selectedPair.start_time || "08:00",
        p_room_name: selectedPair.room_name || "",
        p_topic_covered: topicText.trim(),
        p_remarks: sessionRemarks.trim(),
      });
      if (!res || !res.ok) {
        throw new Error(res?.error || "Failed to save lecture topic.");
      }
      onToast?.(`Saved lecture topic for ${selectedPair.course_code} (${rosterDate})`);
      onRefresh?.();
    } catch (err) {
      setRosterError(err.message);
    } finally {
      setSavingTopic(false);
    }
  };

  const handleExportCourseCsv = () => {
    if (!sheetData?.students?.length) return;
    const headers = [
      "Student_ID",
      "Name",
      "Section",
      "Type",
      "Total_Classes",
      "Present",
      "Late",
      "Leave",
      "Penalty_Absents",
      "Effective_Present",
      "Absent",
      "Percentage",
      "Eligibility",
    ];
    const csvRows = [headers.join(",")];
    for (const s of sheetData.students) {
      const vals = [
        s.student_id,
        `"${String(s.name || "").replace(/"/g, '""')}"`,
        s.section,
        s.student_type,
        s.total_classes,
        s.present,
        s.late,
        s.leave,
        s.late_penalty_absents,
        s.effective_present,
        s.absent,
        `${s.percentage}%`,
        s.eligibility,
      ];
      csvRows.push(vals.join(","));
    }
    const blob = new Blob(["\uFEFF" + csvRows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sheetData.course_code.replace(/\s+/g, "_")}_Batch_${sheetData.batch}_Attendance.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast?.("Downloaded official course attendance CSV!");
  };

  // ---------- Derived Views ----------
  const todayClasses = useMemo(() => {
    const regular = routine.filter((r) => r.day === todayWeekday);
    const todaySubs = substitutes
      .filter((s) => s.sub_date === todayIso)
      .map((s) => ({ ...s, role: "Substitute", isSub: true }));
    return [...regular, ...todaySubs].sort((a, b) =>
      String(a.start_time || "").localeCompare(String(b.start_time || ""))
    );
  }, [routine, substitutes, todayWeekday, todayIso]);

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

  const filteredRoster = useMemo(() => {
    const list = rosterData?.roster || [];
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.student_id.toLowerCase().includes(q) ||
        (s.name || "").toLowerCase().includes(q)
    );
  }, [rosterData, rosterSearch]);

  const rosterCounts = useMemo(() => {
    const list = rosterData?.roster || [];
    return {
      total: list.length,
      present: list.filter((s) => s.status === "P").length,
      late: list.filter((s) => s.status === "L").length,
      leave: list.filter((s) => s.status === "LV").length,
      absent: list.filter((s) => s.status === "A" || !s.status).length,
    };
  }, [rosterData]);

  const filteredSheetStudents = useMemo(() => {
    const list = sheetData?.students || [];
    const q = sheetSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.student_id.toLowerCase().includes(q) ||
        (s.name || "").toLowerCase().includes(q) ||
        (s.eligibility || "").toLowerCase().includes(q)
    );
  }, [sheetData, sheetSearch]);

  const deptLine = config.org_department
    ? `${config.org_short_name || ""} • ${config.org_department}`
    : config.org_short_name || "Smart Attendance";

  const eligBadge = (el) => {
    if (el === "Collegiate")
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    if (el === "Non-Collegiate")
      return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    if (el === "Dis-Collegiate")
      return "bg-rose-500/15 text-rose-400 border-rose-500/30";
    return "bg-slate-500/15 text-slate-400 border-slate-500/30";
  };

  return (
    <div className="relative z-10 min-h-screen-safe pb-24 md:pb-14">
      {/* Official Print Header (Used when printing Course Sheet PDF) */}
      <div className="print-only max-w-6xl mx-auto px-4 pt-4 pb-3 border-b-2 border-slate-800 mb-4">
        <h1 className="text-xl font-extrabold text-slate-900">
          {config.org_full_name || "Smart Attendance"}
        </h1>
        <div className="flex items-center justify-between text-xs text-slate-600 mt-1">
          <span>
            {deptLine} — Faculty Course Attendance Sheet ({teacher.name})
          </span>
          <span className="font-mono-code">Generated: {new Date().toLocaleString()}</span>
        </div>
      </div>

      {/* Header */}
      <header className="no-print sticky top-0 z-30 glass-header">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo logoUrl={config.org_logo_url} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs sm:text-sm font-extrabold text-main truncate">
                  Faculty Web Portal Pro
                </h2>
                <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[9.5px] font-bold uppercase">
                  {teacher.short_code || "FACULTY"}
                </span>
              </div>
              <p className="text-[10.5px] font-semibold text-blue-400 truncate">
                {deptLine}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
            <button
              type="button"
              disabled={refreshing}
              onClick={onRefresh}
              className="p-2 rounded-xl portal-btn-secondary cursor-pointer"
              title="Refresh Cloud Data"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-cyan-400 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl portal-btn-secondary cursor-pointer"
              title="Switch Theme"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/30 text-xs font-bold transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3.5 sm:px-5 pt-5 space-y-5">
        {/* Faculty Profile Hero */}
        <div className="no-print glass-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {teacher.avatar_url && !avatarErr ? (
              <img
                src={teacher.avatar_url}
                alt={teacher.name}
                onError={() => setAvatarErr(true)}
                className="w-18 h-18 rounded-2xl object-cover border-2 border-cyan-500/45 shadow-lg shrink-0"
              />
            ) : (
              <div className="w-18 h-18 rounded-2xl bg-gradient-to-br from-indigo-600/25 to-cyan-500/20 border-2 border-cyan-500/35 flex items-center justify-center text-lg font-extrabold text-cyan-400 shrink-0">
                {(teacher.short_code || teacher.name || "TR").slice(0, 3).toUpperCase()}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono-code font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                  {teacher.teacher_id}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  {teacher.faculty_type || "Permanent"}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Override Lock:{" "}
                  {Number(config.override_lock_hours || 0) === 0
                    ? "Unlimited"
                    : `${config.override_lock_hours}h`}
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-main truncate">
                {teacher.name}
              </h3>
              <p className="text-xs font-semibold text-cyan-400">{teacher.designation}</p>
              <p className="text-[11px] font-mono-code text-dim flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                <span>Synced: {formatSyncTime(config.last_synced_at)}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center shrink-0">
            <div className="bg-chip rounded-2xl px-4 py-3">
              <p className="text-[10px] uppercase text-dim font-bold">Today</p>
              <p className="text-2xl font-mono-code font-extrabold text-cyan-400 mt-0.5">
                {todayClasses.length}
              </p>
            </div>
            <div className="bg-chip rounded-2xl px-4 py-3">
              <p className="text-[10px] uppercase text-dim font-bold">Courses</p>
              <p className="text-2xl font-mono-code font-extrabold text-main mt-0.5">
                {assignedPairs.length}
              </p>
            </div>
            <div className="bg-chip rounded-2xl px-4 py-3">
              <p className="text-[10px] uppercase text-dim font-bold">Advised</p>
              <p className="text-2xl font-mono-code font-extrabold text-indigo-300 mt-0.5">
                {advisedBatches.length}
              </p>
            </div>
          </div>
        </div>

        {/* 6 Pro Sub-Tabs (Single Row on Desktop/Tablet — Mobile uses Sticky Bottom Nav) */}
        <div className="no-print hidden md:grid grid-cols-6 glass-card rounded-2xl p-1.5 gap-1.5">
          {[
            { id: "today", label: `Today (${todayClasses.length})`, icon: Clock },
            { id: "override", label: "Override & Topic", icon: ClipboardCheck },
            { id: "requests", label: "Leave & Disputes", icon: FileText, badge: pendingDisputesCount },
            { id: "sheets", label: "Course Sheets", icon: FileSpreadsheet },
            { id: "routine", label: "Weekly Routine", icon: CalendarDays },
            { id: "advised", label: "Advised & Exams", icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-w-0 inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                    : "text-sub hover:text-main"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
                {t.badge > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500/25 text-amber-300 text-[10px] font-mono-code font-extrabold shrink-0">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Pending Student Leave/Dispute Alert Strip */}
        {pendingDisputesCount > 0 && tab !== "requests" && (
          <div className="no-print glass-card rounded-2xl px-4 py-3 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-400 font-semibold">
              <FileText className="w-4 h-4 shrink-0" />
              <span>
                You have <strong className="font-mono-code">{pendingDisputesCount}</strong> pending student Leave / Attendance Dispute request{pendingDisputesCount > 1 ? "s" : ""} for your course(s).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTab("requests")}
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition cursor-pointer"
            >
              Review Now
            </button>
          </div>
        )}

        {/* ============================================================
            TAB 1: TODAY'S CLASSES + SUBSTITUTES
           ============================================================ */}
        {tab === "today" && (
          <div className="space-y-4">
            {todayClasses.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center space-y-2">
                <CalendarDays className="w-8 h-8 text-dim mx-auto" />
                <p className="text-sm font-bold text-main">
                  No Classes Scheduled for {todayWeekday} ({todayIso})
                </p>
                <p className="text-xs text-sub">
                  Use &quot;1-Tap Override &amp; Topic&quot; to manage any recent class or &quot;Course Sheets&quot; to export attendance.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {todayClasses.map((c, idx) => (
                  <div
                    key={`${c.id}-${idx}`}
                    className={`glass-card rounded-2xl p-5 space-y-3 border ${
                      c.isSub ? "border-amber-500/40" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono-code text-base font-extrabold text-cyan-400">
                            {c.course_code}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-400 text-[10.5px] font-bold">
                            Batch {c.batch} ({c.section || "A"})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                              c.isSub
                                ? "bg-amber-500/20 text-amber-400"
                                : "bg-emerald-500/15 text-emerald-400"
                            }`}
                          >
                            {c.role}
                          </span>
                        </div>
                        {c.course_title && (
                          <p className="text-xs text-sub mt-1">{c.course_title}</p>
                        )}
                      </div>
                      <span className="font-mono-code text-xs font-bold text-main bg-chip px-2.5 py-1 rounded-lg shrink-0">
                        {c.start_time} – {c.end_time}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-xs">
                      <span className="inline-flex items-center gap-1 text-sub">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                        {c.room_name || "Assigned Room"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {!c.isSub && (
                          <button
                            type="button"
                            onClick={() => openAssignSubModal(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-600 text-amber-400 hover:text-white border border-amber-500/35 text-xs font-bold transition cursor-pointer"
                          >
                            <Repeat className="w-3.5 h-3.5" />
                            Assign Sub
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => jumpToOverride(c, todayIso)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition cursor-pointer"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          Override &amp; Topic
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {substitutes.length > 0 && (
              <div className="glass-card rounded-2xl p-5 space-y-3 border border-amber-500/30">
                <h4 className="text-xs font-bold uppercase text-amber-400 flex items-center gap-1.5">
                  <Repeat className="w-4 h-4" />
                  Upcoming Temporary Substitute Assignments ({substitutes.length})
                </h4>
                <div className="space-y-2">
                  {substitutes.map((s) => (
                    <div
                      key={s.id}
                      className="bg-chip rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono-code font-bold text-amber-400">{s.sub_date}</span>
                        <span className="mx-2 text-dim">•</span>
                        <strong className="text-main">{s.course_code}</strong> (Batch {s.batch}, {s.start_time}–{s.end_time})
                        {s.original_teacher_name && (
                          <span className="text-sub ml-1.5">for {s.original_teacher_name}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToOverride(s, s.sub_date)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500 text-amber-400 hover:text-white border border-amber-500/35 text-[11px] font-bold transition cursor-pointer"
                      >
                        Open Roster
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 2: 1-TAP ATTENDANCE OVERRIDE & LECTURE TOPIC LOGGER
           ============================================================ */}
        {tab === "override" && (
          <div className="space-y-4">
            {assignedPairs.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center text-xs text-sub">
                No courses are assigned to your faculty profile in Class Routine yet. Ask Admin to assign your courses in the desktop app and sync to Cloud.
              </div>
            ) : (
              <>
                {/* Selector & Time-Lock Bar */}
                <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
                    <select
                      value={selectedPairKey}
                      onChange={(e) => setSelectedPairKey(e.target.value)}
                      className="portal-input rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer w-full sm:w-auto sm:min-w-[200px]"
                    >
                      {assignedPairs.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.course_code} • Batch {p.batch} ({p.role})
                        </option>
                      ))}
                    </select>

                    <input
                      type="date"
                      max={todayIso}
                      value={rosterDate}
                      onChange={(e) => setRosterDate(e.target.value)}
                      className="portal-input rounded-xl px-3 py-2 text-xs font-mono-code"
                    />

                    <button
                      type="button"
                      disabled={loadingRoster}
                      onClick={() => loadRoster(selectedPair, rosterDate)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl portal-btn-secondary text-xs font-bold cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loadingRoster ? "animate-spin" : ""}`} />
                      Reload
                    </button>
                  </div>

                  {rosterData && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                        rosterData.override_locked
                          ? "bg-rose-500/15 text-rose-400 border-rose-500/35"
                          : "bg-emerald-500/15 text-emerald-400 border-emerald-500/35"
                      }`}
                    >
                      {rosterData.override_locked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                      {rosterData.override_locked
                        ? "Time-Locked"
                        : Number(rosterData.override_lock_hours || 0) === 0
                        ? "Override Open (Unlimited)"
                        : `Override Open (${rosterData.override_lock_hours}h Policy)`}
                    </span>
                  )}
                </div>

                {rosterData?.override_locked && rosterData?.lock_message && (
                  <div className="rounded-2xl bg-rose-500/10 border border-rose-500/35 text-rose-400 px-4 py-3 text-xs flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>{rosterData.lock_message}</span>
                  </div>
                )}

                {rosterError && (
                  <div className="rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 px-4 py-3 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{rosterError}</span>
                  </div>
                )}

                {/* Lecture Topic Logger Card */}
                <form
                  onSubmit={handleSaveTopic}
                  className="glass-card rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-cyan-400" />
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-main">
                        Lecture Topic &amp; Session Log ({rosterDate})
                      </h4>
                    </div>
                    {rosterData?.session?.ai_teacher_verified && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                        AI Presence Verified ({rosterData.session.verified_time})
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                    <input
                      type="text"
                      value={topicText}
                      onChange={(e) => setTopicText(e.target.value)}
                      placeholder="Lecture Topic Covered (e.g. Ch-4: Operational Amplifier Inverting Mode)"
                      className="md:col-span-6 portal-input rounded-xl px-3.5 py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={sessionRemarks}
                      onChange={(e) => setSessionRemarks(e.target.value)}
                      placeholder="Optional class remarks / assignment note..."
                      className="md:col-span-4 portal-input rounded-xl px-3.5 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={savingTopic}
                      className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {savingTopic ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Save Topic
                    </button>
                  </div>
                </form>

                {/* Override Reason + Roster KPI + Search */}
                <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-7 space-y-1.5">
                      <label className="block text-[10.5px] font-bold uppercase tracking-wider text-sub">
                        Audit Reason for 1-Tap Override (Required)
                      </label>
                      <input
                        type="text"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="Enter reason saved to Admin Override Audit Trail..."
                        className="portal-input w-full rounded-xl px-3.5 py-2 text-xs"
                      />
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {QUICK_REASONS.map((qr) => (
                          <button
                            key={qr}
                            type="button"
                            onClick={() => setOverrideReason(qr)}
                            className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border transition cursor-pointer ${
                              overrideReason === qr
                                ? "bg-blue-600/20 text-blue-400 border-blue-500/40"
                                : "bg-chip text-dim hover:text-main"
                            }`}
                          >
                            {qr}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-end gap-1.5 text-[11px] font-mono-code">
                        <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold">
                          P: {rosterCounts.present}
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-400 font-bold">
                          L: {rosterCounts.late}
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-cyan-500/15 text-cyan-400 font-bold">
                          LV: {rosterCounts.leave}
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-400 font-bold">
                          A: {rosterCounts.absent}
                        </span>
                      </div>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={rosterSearch}
                          onChange={(e) => setRosterSearch(e.target.value)}
                          placeholder="Filter student by ID or Name..."
                          className="portal-input w-full rounded-xl pl-8 pr-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Roster List with 1-Tap P / L / LV / A Buttons */}
                  {loadingRoster ? (
                    <div className="py-10 text-center text-xs text-sub flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                      Loading Batch {selectedPair?.batch} roster...
                    </div>
                  ) : filteredRoster.length === 0 ? (
                    <p className="py-8 text-center text-xs text-dim">No matching students found.</p>
                  ) : (
                    <div className="divide-y divide-slate-800/40 border border-line rounded-xl overflow-hidden">
                      {filteredRoster.map((st) => {
                        const busyRow = savingStudentId === st.student_id;
                        const locked = Boolean(rosterData?.override_locked);
                        return (
                          <div
                            key={st.student_id}
                            className="p-3 sm:px-4 flex flex-wrap items-center justify-between gap-3 hover:bg-blue-500/5 transition"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              {st.avatar_url ? (
                                <img
                                  src={st.avatar_url}
                                  alt={st.name}
                                  className="w-9 h-9 rounded-xl object-cover border border-line shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-xl bg-chip flex items-center justify-center text-[11px] font-bold text-blue-400 shrink-0">
                                  {(st.name || "ST").slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-xs font-bold text-main truncate">{st.name}</p>
                                  {st.method === "OVERRIDE" && (
                                    <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[9.5px] font-bold">
                                      OVERRIDE
                                    </span>
                                  )}
                                  {st.method === "AI" && (
                                    <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[9.5px] font-bold">
                                      AI
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] font-mono-code text-dim truncate">
                                  {st.student_id}
                                  {st.marked_time ? ` • ${st.marked_time}` : ""}
                                  {st.remarks ? ` • "${st.remarks}"` : ""}
                                </p>
                              </div>
                            </div>

                            {/* 1-Tap Status Pills */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              {[
                                { code: "P", label: "P", active: "bg-emerald-600 text-white border-emerald-500", idle: "text-emerald-400 hover:bg-emerald-500/15 border-line" },
                                { code: "L", label: "L", active: "bg-amber-600 text-white border-amber-500", idle: "text-amber-400 hover:bg-amber-500/15 border-line" },
                                { code: "LV", label: "LV", active: "bg-cyan-600 text-white border-cyan-500", idle: "text-cyan-400 hover:bg-cyan-500/15 border-line" },
                                { code: "A", label: "A", active: "bg-rose-600 text-white border-rose-500", idle: "text-rose-400 hover:bg-rose-500/15 border-line" },
                              ].map((opt) => {
                                const isCurrent = st.status === opt.code;
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    disabled={busyRow || locked}
                                    onClick={() => handleOneTapOverride(st, opt.code)}
                                    className={`min-w-[36px] px-2.5 py-1.5 rounded-lg text-xs font-mono-code font-extrabold border transition cursor-pointer disabled:opacity-45 ${
                                      isCurrent ? opt.active : `bg-chip ${opt.idle}`
                                    }`}
                                  >
                                    {busyRow && isCurrent ? "..." : opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}


        {/* ============================================================
            TAB: STUDENT LEAVE & ATTENDANCE DISPUTE INBOX (COURSE-ROUTED)
           ============================================================ */}
        {tab === "requests" && (
          <div className="space-y-4">
            <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                <select
                  value={reqFilter}
                  onChange={(e) => setReqFilter(e.target.value)}
                  className="portal-input rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                >
                  <option value="ALL">All Requests ({leaveDisputes.length})</option>
                  <option value="PENDING">Pending ({pendingDisputesCount})</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                </select>
                <div className="relative flex-1 min-w-[160px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    placeholder="Search ID, Name, Course..."
                    className="portal-input w-full rounded-xl pl-8 pr-3 py-2 text-xs"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={refreshing}
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl portal-btn-secondary text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${refreshing ? "animate-spin" : ""}`} />
                Refresh Inbox
              </button>
            </div>

            {reviewErr && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 px-4 py-3 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{reviewErr}</span>
              </div>
            )}

            {filteredDisputes.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center space-y-1.5">
                <FileText className="w-8 h-8 text-dim mx-auto" />
                <p className="text-sm font-bold text-main">No Leave or Dispute Requests</p>
                <p className="text-xs text-sub">
                  Student requests submitted for your assigned courses or advised batches appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredDisputes.map((item) => {
                  const isPending = String(item.status || "").toUpperCase() === "PENDING";
                  const isLeave = String(item.request_type || "").toUpperCase() === "LEAVE";
                  const isBusy = reviewingReqId === item.id;

                  return (
                    <div
                      key={item.id}
                      className={`glass-card rounded-2xl p-4 sm:p-5 space-y-3 border text-xs ${
                        isPending ? "border-amber-500/40" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {item.student_avatar ? (
                            <img
                              src={item.student_avatar}
                              alt={item.student_name}
                              className="w-10 h-10 rounded-xl object-cover border border-line shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-chip flex items-center justify-center text-xs font-bold text-blue-400 shrink-0">
                              {(item.student_name || "ST").slice(0, 2).toUpperCase()}
                            </div>
                          )}

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                                  isLeave
                                    ? "bg-cyan-500/15 text-cyan-400 border-cyan-500/35"
                                    : "bg-violet-500/15 text-violet-300 border-violet-500/35"
                                }`}
                              >
                                {isLeave ? "Leave (LV)" : "Dispute (P)"}
                              </span>
                              <span className="font-bold text-main">{item.student_name}</span>
                              <span className="font-mono-code text-dim">
                                {item.student_id} • Batch {item.batch} ({item.section || "A"})
                              </span>
                            </div>

                            <p className="font-mono-code text-[11px] text-cyan-400">
                              Date: {item.target_date} • Course:{" "}
                              {item.course_code === "ALL" ? "All Scheduled Classes" : item.course_code}
                            </p>

                            <p className="text-sub leading-relaxed">
                              <strong className="text-main">Reason:</strong> {item.reason}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold uppercase border shrink-0 ${
                            item.status === "APPROVED"
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                              : item.status === "REJECTED"
                              ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                              : item.status === "CANCELLED"
                              ? "bg-slate-500/15 text-slate-400 border-slate-500/30"
                              : "bg-amber-500/15 text-amber-400 border-amber-500/35"
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>

                      {isPending ? (
                        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-line">
                          <input
                            type="text"
                            value={reviewNotes[item.id] || ""}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Optional faculty review note (visible to student)..."
                            className="flex-1 min-w-[180px] portal-input rounded-xl px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReviewDispute(item, "APPROVED")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
                          >
                            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            Approve ({isLeave ? "Mark LV" : "Mark P"})
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReviewDispute(item, "REJECTED")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 disabled:opacity-50 text-rose-400 hover:text-white border border-rose-500/35 text-xs font-bold transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-dim pt-2 border-t border-line">
                          Reviewed by <strong className="text-main">{item.reviewed_by || "Office"}</strong>
                          {item.review_note ? ` — "${item.review_note}"` : ""}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 3: COURSE ATTENDANCE SHEETS & CSV / PDF EXPORT
           ============================================================ */}
        {tab === "sheets" && (
          <div className="space-y-4">
            <div className="no-print glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={sheetPairKey}
                  onChange={(e) => setSheetPairKey(e.target.value)}
                  className="portal-input rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer w-full sm:w-auto sm:min-w-[200px]"
                >
                  {assignedPairs.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.course_code} • Batch {p.batch}
                    </option>
                  ))}
                </select>

                <select
                  value={sheetSemId}
                  onChange={(e) => setSheetSemId(e.target.value)}
                  className="portal-input rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                >
                  <option value="">All Semesters</option>
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.is_active ? " (Active)" : ""}
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={sheetSearch}
                    onChange={(e) => setSheetSearch(e.target.value)}
                    placeholder="Search ID, Name, Status..."
                    className="portal-input rounded-xl pl-8 pr-3 py-2 text-xs w-full sm:w-48"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!sheetData?.students?.length}
                  onClick={handleExportCourseCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  disabled={!sheetData?.students?.length}
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl portal-btn-secondary text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-blue-400" />
                  Print / PDF
                </button>
              </div>
            </div>

            {sheetError && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 px-4 py-3 text-xs">
                {sheetError}
              </div>
            )}

            {sheetData && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="glass-card rounded-2xl p-3.5">
                    <p className="text-[10px] font-bold uppercase text-dim">Classes Held</p>
                    <p className="text-xl font-mono-code font-extrabold text-main mt-1">
                      {sheetData.summary?.total_classes ?? 0}
                    </p>
                  </div>
                  <div className="glass-card rounded-2xl p-3.5">
                    <p className="text-[10px] font-bold uppercase text-cyan-400">Class Average</p>
                    <p className="text-xl font-mono-code font-extrabold text-cyan-400 mt-1">
                      {sheetData.summary?.average_pct ?? 0}%
                    </p>
                  </div>
                  <div className="glass-card rounded-2xl p-3.5">
                    <p className="text-[10px] font-bold uppercase text-emerald-400">Collegiate</p>
                    <p className="text-xl font-mono-code font-extrabold text-emerald-400 mt-1">
                      {sheetData.summary?.collegiate ?? 0}
                    </p>
                  </div>
                  <div className="glass-card rounded-2xl p-3.5">
                    <p className="text-[10px] font-bold uppercase text-amber-400">Non-Collegiate</p>
                    <p className="text-xl font-mono-code font-extrabold text-amber-400 mt-1">
                      {sheetData.summary?.non_collegiate ?? 0}
                    </p>
                  </div>
                  <div className="glass-card rounded-2xl p-3.5">
                    <p className="text-[10px] font-bold uppercase text-rose-400">Dis-Collegiate</p>
                    <p className="text-xl font-mono-code font-extrabold text-rose-400 mt-1">
                      {sheetData.summary?.dis_collegiate ?? 0}
                    </p>
                  </div>
                </div>

                <div className="glass-card rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-main font-mono-code">
                        {sheetData.course_code} — Batch {sheetData.batch}
                      </h4>
                      {sheetData.course_title && (
                        <p className="text-xs text-sub">{sheetData.course_title}</p>
                      )}
                    </div>
                    <span className="text-xs font-mono-code text-dim">
                      {filteredSheetStudents.length} students
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-chip text-dim uppercase border-b border-line">
                        <tr>
                          <th className="py-3 px-4">Student ID</th>
                          <th className="py-3 px-4">Student Name</th>
                          <th className="py-3 px-3 text-center">P</th>
                          <th className="py-3 px-3 text-center">L</th>
                          <th className="py-3 px-3 text-center">LV</th>
                          <th className="py-3 px-3 text-center">A</th>
                          <th className="py-3 px-4 text-right">Attendance</th>
                          <th className="py-3 px-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/40">
                        {loadingSheet ? (
                          <tr>
                            <td colSpan="8" className="py-10 text-center text-dim">
                              Loading course eligibility sheet...
                            </td>
                          </tr>
                        ) : filteredSheetStudents.length === 0 ? (
                          <tr>
                            <td colSpan="8" className="py-10 text-center text-dim">
                              No students match the current filter.
                            </td>
                          </tr>
                        ) : (
                          filteredSheetStudents.map((s) => (
                            <tr key={s.student_id} className="hover:bg-blue-500/5">
                              <td className="py-2.5 px-4 font-mono-code font-bold text-main whitespace-nowrap">
                                {s.student_id}
                              </td>
                              <td className="py-2.5 px-4 text-main font-medium">{s.name}</td>
                              <td className="py-2.5 px-3 text-center font-mono-code text-emerald-400 font-bold">
                                {s.present}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono-code text-amber-400">
                                {s.late}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono-code text-cyan-400">
                                {s.leave}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono-code text-rose-400">
                                {s.absent}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono-code font-extrabold text-main">
                                {s.percentage}%
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${eligBadge(
                                    s.eligibility
                                  )}`}
                                >
                                  {s.eligibility}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 4: WEEKLY ROUTINE & TEMPORARY SUBSTITUTES (2-WAY SYNC)
           ============================================================ */}
        {tab === "routine" && (
          <div className="space-y-5">
            {/* Temporary Substitutes Manager Card */}
            <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4 border border-amber-500/30">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                    <Repeat className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-main">
                      Temporary Substitutes (Auto-Syncs with Desktop App)
                    </h4>
                    <p className="text-[11px] text-sub">
                      Assign any active colleague to cover your scheduled class on a specific date — auto-expires after that date
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={routine.length === 0}
                  onClick={() => openAssignSubModal(null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign Substitute
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Outgoing: Substitutes Arranged for My Classes */}
                <div className="bg-chip rounded-2xl p-3.5 space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    Substitutes Arranged for My Classes ({outgoingSubstitutes.length})
                  </p>
                  {outgoingSubstitutes.length === 0 ? (
                    <p className="text-xs text-dim py-3">
                      No upcoming substitutes arranged for your classes.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {outgoingSubstitutes.map((s) => (
                        <div
                          key={s.id}
                          className="glass-card rounded-xl p-3 flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-code font-bold text-amber-400">
                                {s.sub_date}
                              </span>
                              <span className="font-mono-code font-bold text-cyan-400">
                                {s.course_code}
                              </span>
                              <span className="text-[10.5px] text-dim">
                                B-{s.batch} ({s.start_time}–{s.end_time})
                              </span>
                            </div>
                            <p className="text-main font-semibold">
                              Covered by: {s.substitute_teacher_name}
                              {s.substitute_short_code ? ` (${s.substitute_short_code})` : ""}
                            </p>
                            {s.reason && (
                              <p className="text-[11px] text-sub">Reason: {s.reason}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={deletingSubId === s.id}
                            onClick={() => handleDeleteSubstitute(s)}
                            title="Cancel substitute assignment"
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0"
                          >
                            {deletingSubId === s.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Incoming: Classes I'm Covering for Colleagues */}
                <div className="bg-chip rounded-2xl p-3.5 space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                    Classes I Am Covering as Substitute ({substitutes.length})
                  </p>
                  {substitutes.length === 0 ? (
                    <p className="text-xs text-dim py-3">
                      You have no upcoming substitute cover duties assigned.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {substitutes.map((s) => (
                        <div
                          key={s.id}
                          className="glass-card rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-code font-bold text-amber-400">
                                {s.sub_date}
                              </span>
                              <span className="font-mono-code font-bold text-cyan-400">
                                {s.course_code}
                              </span>
                              <span className="text-[10.5px] text-dim">
                                B-{s.batch} ({s.start_time}–{s.end_time})
                              </span>
                            </div>
                            <p className="text-sub">
                              Covering for <strong className="text-main">{s.original_teacher_name || "Colleague"}</strong>
                              {s.room_name ? ` • ${s.room_name}` : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => jumpToOverride(s, s.sub_date)}
                            className="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600 text-cyan-400 hover:text-white border border-cyan-500/35 text-[11px] font-bold transition cursor-pointer shrink-0"
                          >
                            Roster
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Weekly Routine Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {routineByDay.length === 0 ? (
                <div className="md:col-span-2 glass-card rounded-2xl p-10 text-center text-xs text-sub">
                  No weekly routine slots assigned to you yet.
                </div>
              ) : (
                routineByDay.map(({ day, slots }) => (
                  <div key={day} className="glass-card rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between pb-2 border-b border-line">
                      <h5 className="text-sm font-extrabold text-main">{day}</h5>
                      <span className="text-[11px] font-mono-code text-dim">
                        {slots.length} slot{slots.length > 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {slots.map((s) => (
                        <div
                          key={s.id}
                          className="bg-chip rounded-xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono-code font-extrabold text-cyan-400">
                                {s.course_code}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-400 text-[10px] font-bold">
                                B-{s.batch} ({s.section})
                              </span>
                              <span className="text-[10px] text-dim">{s.role}</span>
                            </div>
                            {s.room_name && (
                              <p className="text-[10.5px] text-sub mt-1">{s.room_name}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono-code text-[11px] text-main">
                              {s.start_time}–{s.end_time}
                            </span>
                            <button
                              type="button"
                              onClick={() => openAssignSubModal(s)}
                              title="Assign Temporary Substitute for this class"
                              className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-600 text-amber-400 hover:text-white text-[10.5px] font-bold transition cursor-pointer"
                            >
                              Sub
                            </button>
                            <button
                              type="button"
                              onClick={() => jumpToOverride(s, todayIso)}
                              className="px-2 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white text-[10.5px] font-bold transition cursor-pointer"
                            >
                              Roster
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 5: ADVISED BATCHES & VERIFIED SESSIONS
           ============================================================ */}
        {tab === "advised" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {advisedBatches.length === 0 ? (
                <div className="sm:col-span-2 lg:col-span-3 glass-card rounded-2xl p-8 text-center text-xs text-sub">
                  You are not assigned as Course Advisor for any batch yet.
                </div>
              ) : (
                advisedBatches.map((b) => (
                  <div
                    key={b.batch}
                    className="glass-card rounded-2xl p-5 space-y-2 border border-indigo-500/30"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-extrabold text-main">Batch {b.batch}</span>
                      {b.level_term && (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-xs font-mono-code font-bold">
                          {b.level_term}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-sub">{b.program || "Undergraduate Batch"}</p>
                    <p className="text-xs font-mono-code text-emerald-400 pt-1">
                      {b.student_count} Enrolled Students
                    </p>
                  </div>
                ))
              )}
            </div>


            {/* Invigilator Exam Hall Visual Seat Map */}
            <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Grid className="w-4 h-4 text-cyan-400" />
                  <div>
                    <h4 className="text-sm font-extrabold text-main">
                      Exam Hall Invigilator Seat Map ({facExams.length})
                    </h4>
                    <p className="text-[11px] text-sub">
                      Inspect seating &amp; Dis-Collegiate Eligibility Gate flags directly inside the exam hall
                    </p>
                  </div>
                </div>
                {facExams.length > 0 && (
                  <select
                    value={activeFacExam?.exam_id ?? ""}
                    onChange={(e) => setSelectedFacExamId(e.target.value)}
                    className="portal-input rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer w-full sm:w-auto sm:min-w-[230px]"
                  >
                    {facExams.map((ex) => (
                      <option key={ex.exam_id} value={ex.exam_id}>
                        {ex.exam_date} ({ex.slot}) • {ex.room_name} • {ex.course_code} (B-{ex.batch})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {!activeFacExam ? (
                <p className="text-xs text-sub py-6 text-center">
                  No exam seat plans synced to Cloud yet.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="text-center py-1.5 rounded-xl bg-chip text-[10.5px] font-bold uppercase tracking-widest text-cyan-400">
                    {activeFacExam.room_name} • {activeFacExam.exam_name} ({activeFacExam.start_time}–{activeFacExam.end_time})
                  </div>

                  <div className="overflow-x-auto pb-1">
                    {(() => {
                      const rowsC = Number(activeFacExam.rows_count || 6);
                      const colsC = Number(activeFacExam.cols_count || 5);
                      const lk = {};
                      for (const s of activeFacExam.seats || []) {
                        lk[`${s.seat_row}_${s.seat_col}`] = s;
                      }
                      return (
                        <div
                          className="grid gap-2 min-w-[600px]"
                          style={{ gridTemplateColumns: `repeat(${colsC}, minmax(0, 1fr))` }}
                        >
                          {Array.from({ length: rowsC }).map((_, rIdx) => {
                            const r = rIdx + 1;
                            return Array.from({ length: colsC }).map((__, cIdx) => {
                              const c = cIdx + 1;
                              const s = lk[`${r}_${c}`];
                              if (!s) {
                                return (
                                  <div
                                    key={`${r}_${c}`}
                                    className="rounded-xl border border-dashed border-line p-2 text-center min-h-[68px] flex flex-col items-center justify-center opacity-45"
                                  >
                                    <span className="text-[9.5px] font-mono-code text-dim">R{r}-C{c}</span>
                                    <span className="text-[9.5px] text-dim">—</span>
                                  </div>
                                );
                              }
                              const isElig = s.eligible !== false;
                              return (
                                <div
                                  key={`${r}_${c}`}
                                  className={`rounded-xl border p-2 flex flex-col justify-between min-h-[68px] text-[10px] ${
                                    isElig
                                      ? "bg-chip border-blue-500/30"
                                      : "bg-rose-500/15 border-rose-500/50"
                                  }`}
                                >
                                  <div className="flex justify-between font-mono-code text-[9.5px] text-dim">
                                    <span>R{r}-C{c}</span>
                                    <span className="font-bold text-cyan-400">B-{s.batch}</span>
                                  </div>
                                  <p className="font-mono-code font-extrabold text-main truncate">
                                    {s.student_id}
                                  </p>
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-sub truncate">{s.student_name}</span>
                                    {!isElig && (
                                      <span className="px-1 rounded bg-rose-600 text-white text-[8.5px] font-bold shrink-0">
                                        DIS-COL
                                      </span>
                                    )}
                                  </div>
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
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-bold text-main flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Recent Conducted &amp; AI-Verified Sessions ({recentSessions.length})
              </h4>
              {recentSessions.length === 0 ? (
                <p className="text-xs text-sub py-6 text-center">
                  No verified class sessions synced yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {recentSessions.map((s) => (
                    <div
                      key={s.id}
                      className="bg-chip rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono-code font-bold text-cyan-400">
                          {s.course_code}
                        </span>
                        <span className="mx-2 text-dim">•</span>
                        <span className="text-main font-semibold">
                          Batch {s.batch} ({s.section})
                        </span>
                        <span className="ml-2 font-mono-code text-dim">
                          {s.date} {s.start_time}
                        </span>
                        {s.topic_covered && (
                          <p className="text-[11px] text-sub mt-0.5">Topic: {s.topic_covered}</p>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          s.ai_teacher_verified
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : "bg-blue-500/15 text-blue-400 border-blue-500/30"
                        }`}
                      >
                        {s.ai_teacher_verified ? "AI VERIFIED" : "TOPIC LOGGED"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Assign Temporary Substitute Modal */}
      {subModalOpen && (
        <div
          onClick={() => setSubModalOpen(false)}
          className="no-print fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md glass-card rounded-3xl p-5 sm:p-6 space-y-4 border border-amber-500/40"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Repeat className="w-4 h-4 text-amber-400" />
                <h4 className="text-base font-extrabold text-main">
                  Assign Temporary Substitute
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSubModalOpen(false)}
                className="p-1.5 rounded-lg portal-btn-secondary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignSubstitute} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[10.5px] font-bold uppercase text-sub mb-1">
                  My Scheduled Class *
                </label>
                <select
                  required
                  value={subForm.routine_id}
                  onChange={(e) => setSubForm({ ...subForm, routine_id: e.target.value })}
                  className="portal-input w-full rounded-xl px-3 py-2.5 text-xs cursor-pointer"
                >
                  {routine.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.day} {r.start_time}–{r.end_time} • {r.course_code} (B-{r.batch} {r.section})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-sub mb-1">
                  Substitute Date *
                </label>
                <input
                  type="date"
                  required
                  min={todayIso}
                  value={subForm.sub_date}
                  onChange={(e) => setSubForm({ ...subForm, sub_date: e.target.value })}
                  className="portal-input w-full rounded-xl px-3 py-2.5 text-xs font-mono-code"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-sub mb-1">
                  Substitute Teacher *
                </label>
                <select
                  required
                  value={subForm.substitute_teacher_id}
                  onChange={(e) =>
                    setSubForm({ ...subForm, substitute_teacher_id: e.target.value })
                  }
                  className="portal-input w-full rounded-xl px-3 py-2.5 text-xs cursor-pointer"
                >
                  <option value="">Select colleague...</option>
                  {availableColleagues.map((c) => (
                    <option key={c.teacher_id} value={c.teacher_id}>
                      {c.teacher_id} {c.short_code ? `(${c.short_code})` : ""} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-sub mb-1">
                  Reason (Optional)
                </label>
                <input
                  type="text"
                  value={subForm.reason}
                  onChange={(e) => setSubForm({ ...subForm, reason: e.target.value })}
                  placeholder="e.g. Official meeting / Medical leave / Conference"
                  className="portal-input w-full rounded-xl px-3 py-2.5 text-xs"
                />
              </div>

              {subError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 px-3 py-2 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{subError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSubModalOpen(false)}
                  className="px-4 py-2 rounded-xl portal-btn-secondary text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSub}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  {savingSub && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {savingSub ? "Assigning..." : "Confirm Substitute"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Navigation (Faculty Pro — Responsive for Phones) */}
      <nav className="md:hidden no-print mobile-bottom-nav fixed bottom-0 left-0 right-0 z-40">
        <div className="grid grid-cols-5 max-w-md mx-auto px-1.5 py-1.5">
          {[
            { id: "today", label: "Today", icon: Clock },
            { id: "override", label: "Override", icon: ClipboardCheck },
            { id: "requests", label: "Requests", icon: FileText, badge: pendingDisputesCount },
            { id: "sheets", label: "Sheets", icon: FileSpreadsheet },
            { id: "routine", label: "Routine", icon: CalendarDays },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative flex flex-col items-center gap-0.5 py-1 cursor-pointer ${
                  active ? "text-blue-400" : "text-dim"
                }`}
              >
                <span className={`relative px-2.5 py-1 rounded-full ${active ? "bg-blue-500/15" : ""}`}>
                  <Icon className="w-4 h-4" />
                  {t.badge > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-mono-code font-extrabold flex items-center justify-center">
                      {t.badge}
                    </span>
                  )}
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
