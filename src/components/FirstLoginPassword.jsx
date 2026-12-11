import { useState } from "react";
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
} from "lucide-react";

export default function FirstLoginPassword({
  role,
  person,
  currentPin,
  theme,
  onToggleTheme,
  onSavePassword,
  onCancel,
}) {
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showCf, setShowCf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const lenOk = newPass.length >= 6 && newPass.length <= 12;
  const diffOk = newPass.length > 0 && newPass !== currentPin;
  const matchOk = newPass.length > 0 && newPass === confirmPass;

  let score = 0;
  if (newPass.length >= 6) score += 1;
  if (newPass.length >= 8) score += 1;
  if (/[a-zA-Z]/.test(newPass) && /\d/.test(newPass)) score += 1;
  if (/[^a-zA-Z0-9]/.test(newPass)) score += 1;

  const strengthMeta = !newPass.length
    ? { w: "0%", cls: "", label: "Letters, numbers, or symbols allowed", txt: "text-dim" }
    : newPass.length < 6
    ? { w: "22%", cls: "bg-rose-500", label: "Too short — minimum 6 characters", txt: "text-rose-400" }
    : score <= 1
    ? { w: "48%", cls: "bg-amber-500", label: "Valid password (Basic)", txt: "text-amber-400" }
    : score === 2
    ? { w: "75%", cls: "bg-cyan-500", label: "Good password strength", txt: "text-cyan-400" }
    : { w: "100%", cls: "bg-emerald-500", label: "Strong password", txt: "text-emerald-400" };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!(lenOk && diffOk && matchOk)) {
      setError("Please satisfy all password rules before continuing.");
      return;
    }
    setBusy(true);
    try {
      await onSavePassword(newPass.trim());
    } catch (err) {
      setError(err.message || "Failed to save new password.");
    } finally {
      setBusy(false);
    }
  };

  const displayId = role === "faculty" ? person?.teacher_id : person?.student_id;

  return (
    <div className="relative z-10 min-h-[100dvh] flex flex-col items-center justify-center p-3 sm:p-4">
      <button
        type="button"
        onClick={onToggleTheme}
        className="no-print fixed top-3.5 right-3.5 p-2 rounded-xl portal-btn-secondary cursor-pointer"
      >
        {theme === "dark" ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4 text-blue-600" />
        )}
      </button>

      <div className="w-full max-w-[470px] glass-card rounded-3xl px-5 py-5 sm:px-7 sm:py-5 space-y-3.5">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-widest bg-amber-500/15 text-amber-400 border border-amber-500/30">
            First-Time Security Setup
          </span>
          <h2 className="text-lg font-extrabold text-main leading-tight">
            Create Your {role === "faculty" ? "Faculty" : "Student"} Password
          </h2>
          <p className="text-xs text-sub leading-snug">
            Welcome, <strong className="text-main">{person?.name}</strong> (
            <span className="font-mono-code text-blue-400">{displayId}</span>).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10.5px] font-bold text-sub uppercase tracking-wider">
                New Password
              </label>
              <span className="text-[10.5px] font-mono-code text-dim">{newPass.length} / 12</span>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showNew ? "text" : "password"}
                required
                minLength={6}
                maxLength={12}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="6 to 12 characters"
                className="portal-input w-full rounded-xl pl-10 pr-14 py-2.5 text-sm font-mono-code"
              />
              <button
                type="button"
                onClick={() => setShowNew((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-sub hover:text-main cursor-pointer"
              >
                {showNew ? "Hide" : "Show"}
              </button>
            </div>
            <div className="mt-1.5 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-chip overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${strengthMeta.cls}`}
                  style={{ width: strengthMeta.w }}
                />
              </div>
              <p className={`text-[10.5px] font-medium ${strengthMeta.txt}`}>
                {strengthMeta.label}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-[10.5px] font-bold text-sub uppercase tracking-wider mb-1">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showCf ? "text" : "password"}
                required
                minLength={6}
                maxLength={12}
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="Re-enter your new password"
                className="portal-input w-full rounded-xl pl-10 pr-14 py-2.5 text-sm font-mono-code"
              />
              <button
                type="button"
                onClick={() => setShowCf((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-sub hover:text-main cursor-pointer"
              >
                {showCf ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className="bg-chip rounded-xl px-3 py-2.5 space-y-1 text-[11px]">
            {[
              { ok: lenOk, text: "6 to 12 characters (letters, numbers, or symbols)" },
              { ok: diffOk, text: "Different from your default 6-digit PIN" },
              { ok: matchOk, text: "Both passwords match" },
            ].map((rule, idx) => (
              <div
                key={idx}
                className={`flex items-center gap-2 ${
                  rule.ok ? "text-emerald-400 font-semibold" : "text-dim"
                }`}
              >
                {rule.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-full border border-current inline-block shrink-0 opacity-60" />
                )}
                <span>{rule.text}</span>
              </div>
            ))}
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs px-3 py-2 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl portal-btn-secondary text-xs font-bold cursor-pointer"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={busy || !(lenOk && diffOk && matchOk)}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 hover:brightness-110 disabled:opacity-45 text-white text-sm font-bold transition cursor-pointer flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? "Saving..." : "Set Password & Sign In"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
