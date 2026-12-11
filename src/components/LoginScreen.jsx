import { useState } from "react";
import {
  User,
  GraduationCap,
  Users,
  IdCard,
  KeyRound,
  Phone,
  Sun,
  Moon,
  AlertCircle,
  Loader2,
  Mail,
  CheckCircle2,
  ChevronLeft,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import { callEdgeFunction, formatSyncTime } from "../lib/supabase";

const ROLES = [
  { id: "student", label: "Student", icon: User, accent: "from-blue-600 to-cyan-600" },
  { id: "faculty", label: "Faculty", icon: GraduationCap, accent: "from-indigo-600 to-cyan-600" },
  { id: "parent", label: "Parent", icon: Users, accent: "from-emerald-600 to-teal-600" },
];

export default function LoginScreen({
  branding,
  theme,
  onToggleTheme,
  initialRole = "student",
  initialId = "",
  onLoginSubmit,
}) {
  const [role, setRole] = useState(initialRole);
  const [identifier, setIdentifier] = useState(initialId);
  const [secret, setSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Forgot Password Sub-view (Student email recovery)
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotId, setForgotId] = useState(initialId);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotErr, setForgotErr] = useState("");
  const [forgotOk, setForgotOk] = useState("");

  const activeRoleObj = ROLES.find((r) => r.id === role) || ROLES[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!identifier.trim() || !secret.trim()) {
      setError("Please fill in both fields.");
      return;
    }
    setBusy(true);
    try {
      await onLoginSubmit({
        role,
        identifier: identifier.trim(),
        secret: secret.trim(),
        remember,
      });
    } catch (err) {
      setError(err.message || "Sign in failed. Please check your credentials.");
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setForgotErr("");
    setForgotOk("");
    if (!forgotId.trim()) {
      setForgotErr("Please enter your Student ID.");
      return;
    }
    setForgotBusy(true);
    try {
      const res = await callEdgeFunction("send-password-recovery", {
        student_id: forgotId.trim(),
      });
      if (!res || !res.ok) {
        throw new Error(
          res?.error || "Unable to send recovery email. Contact your department office."
        );
      }
      setForgotOk(
        res.message ||
          "Your credentials have been emailed to your registered address. Please check Inbox or Spam."
      );
    } catch (err) {
      setForgotErr(err.message);
    } finally {
      setForgotBusy(false);
    }
  };

  const orgDeptLine = branding?.org_department
    ? `${branding.org_short_name || "Smart Attendance"} • ${branding.org_department}`
    : branding?.org_short_name || "Smart Attendance";

  return (
    <div className="relative z-10 min-h-[100dvh] flex flex-col items-center justify-center p-3 sm:p-4">
      <button
        type="button"
        onClick={onToggleTheme}
        title="Switch Light / Dark Mode"
        className="no-print fixed top-3.5 right-3.5 p-2 rounded-xl portal-btn-secondary cursor-pointer"
      >
        {theme === "dark" ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4 text-blue-600" />
        )}
      </button>

      {!forgotMode ? (
        <div className="w-full max-w-[470px] glass-card rounded-3xl px-5 py-5 sm:px-7 sm:py-5 space-y-3.5">
          {/* Compact Balanced Brand Header */}
          <div className="text-center space-y-1.5">
            <div className="flex justify-center">
              <BrandLogo logoUrl={branding?.org_logo_url} size="md" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Unified Campus Portal
              </span>
              <h1 className="text-xl font-extrabold text-main tracking-tight mt-1 leading-tight">
                Smart Attendance
              </h1>
              <p className="text-xs font-bold text-blue-400 leading-tight mt-0.5">
                {orgDeptLine}
              </p>
              {branding?.org_full_name && (
                <p className="text-[11px] text-sub leading-tight mt-0.5 truncate">
                  {branding.org_full_name}
                </p>
              )}
            </div>
          </div>

          {/* 3-Role Unified Switcher */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-chip">
            {ROLES.map((r) => {
              const Icon = r.icon;
              const active = role === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setRole(r.id);
                    setError("");
                    setSecret("");
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    active
                      ? `bg-gradient-to-r ${r.accent} text-white shadow-md`
                      : "text-sub hover:text-main"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{r.label}</span>
                </button>
              );
            })}
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-[10.5px] font-bold text-sub uppercase tracking-wider mb-1">
                {role === "faculty" ? "Teacher ID or Short Code" : "Student ID"}
              </label>
              <div className="relative">
                <IdCard className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    role === "faculty" ? "e.g. EEE-T01 or MMR" : "Enter your Student ID"
                  }
                  className="portal-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm font-mono-code font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-bold text-sub uppercase tracking-wider mb-1">
                {role === "parent"
                  ? "Guardian Phone Number"
                  : "Portal Password / 6-Digit PIN"}
              </label>
              <div className="relative">
                {role === "parent" ? (
                  <Phone className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                ) : (
                  <KeyRound className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
                <input
                  type={role === "parent" ? "tel" : showSecret ? "text" : "password"}
                  required
                  maxLength={role === "parent" ? 18 : 16}
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder={
                    role === "parent"
                      ? "e.g. 017XXXXXXXX"
                      : "Password or 6-digit default PIN"
                  }
                  className="portal-input w-full rounded-xl pl-10 pr-14 py-2.5 text-sm font-mono-code tracking-wider"
                />
                {role !== "parent" && (
                  <button
                    type="button"
                    onClick={() => setShowSecret((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-sub hover:text-main px-1.5 py-0.5 cursor-pointer"
                  >
                    {showSecret ? "Hide" : "Show"}
                  </button>
                )}
              </div>
            </div>

            {/* Remember Me + Forgot Password on one clean line */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 text-sub cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-3.5 h-3.5 accent-blue-600 rounded cursor-pointer"
                />
                <span>Keep me signed in</span>
              </label>

              {role === "student" && (
                <button
                  type="button"
                  onClick={() => {
                    setForgotId(identifier);
                    setForgotErr("");
                    setForgotOk("");
                    setForgotMode(true);
                  }}
                  className="font-bold text-blue-400 hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              )}
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs px-3 py-2 flex items-start gap-2 leading-snug">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${activeRoleObj.accent} hover:brightness-110 disabled:opacity-50 text-white text-sm font-bold transition shadow-lg shadow-blue-600/20 cursor-pointer flex items-center justify-center gap-2`}
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy
                ? "Verifying Credentials..."
                : role === "faculty"
                ? "Sign In to Faculty Portal"
                : role === "parent"
                ? "Open Guardian Read-Only View"
                : "Sign In to Student Portal"}
            </button>
          </form>

          {/* Compact Footer */}
          <div className="pt-2.5 border-t border-line text-center space-y-0.5">
            <p className="text-[10.5px] font-mono-code text-dim">
              {branding?.last_synced_at
                ? `Cloud Synced: ${formatSyncTime(branding.last_synced_at)}`
                : "Cloud Portal Connected"}
            </p>
            <p className="text-[10.5px] text-dim">
              {role === "parent"
                ? "Read-only access using Student ID & registered Guardian Phone."
                : "First-time users sign in with their 6-digit default PIN."}
            </p>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-[470px] glass-card rounded-3xl px-5 py-5 sm:px-7 sm:py-6 space-y-4">
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-blue-600/25 to-cyan-500/20 border border-blue-500/35 flex items-center justify-center text-cyan-400">
              <Mail className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-extrabold text-main">Recover Portal Password</h2>
            <p className="text-xs text-sub leading-relaxed">
              Enter your Student ID below. Your credentials will be emailed to your registered address.
            </p>
          </div>

          <form onSubmit={handleForgotSubmit} className="space-y-3.5">
            <div>
              <label className="block text-[10.5px] font-bold text-sub uppercase tracking-wider mb-1">
                Student ID
              </label>
              <input
                type="text"
                required
                value={forgotId}
                onChange={(e) => setForgotId(e.target.value)}
                placeholder="Enter your Student ID"
                className="portal-input w-full rounded-xl px-4 py-2.5 text-sm font-mono-code"
              />
            </div>

            {forgotErr && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs px-3 py-2 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{forgotErr}</span>
              </div>
            )}

            {forgotOk && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs px-3 py-2 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{forgotOk}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={forgotBusy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:brightness-110 disabled:opacity-50 text-white text-sm font-bold transition cursor-pointer flex items-center justify-center gap-2"
            >
              {forgotBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              {forgotBusy ? "Sending Email..." : "Request Password"}
            </button>

            <button
              type="button"
              onClick={() => setForgotMode(false)}
              className="w-full py-2 rounded-xl portal-btn-secondary text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
