import { useEffect, useState } from "react";
import { CheckCircle2, CloudOff, Download, X } from "lucide-react";
import {
  callRpc,
  getTenantStoragePrefix,
  readUrlPrefill,
} from "./lib/supabase";
import LoginScreen from "./components/LoginScreen";
import FirstLoginPassword from "./components/FirstLoginPassword";
import StudentDashboard from "./components/StudentDashboard";
import FacultyDashboard from "./components/FacultyDashboard";

const THEME_KEY = "sa_portal_theme";
const INSTALL_DISMISSED_KEY = "sa_pwa_install_dismissed";

export default function App() {
  const storagePrefix = getTenantStoragePrefix();
  const SESSION_KEY = `${storagePrefix}_session`;
  const CACHE_KEY = `${storagePrefix}_offline_snapshot`;
  const BRANDING_CACHE_KEY = `${storagePrefix}_branding`;

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || "dark";
    } catch {
      return "dark";
    }
  });

  const [branding, setBranding] = useState(() => {
    try {
      const raw = localStorage.getItem(BRANDING_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [view, setView] = useState("login"); // 'login' | 'change_password' | 'student' | 'faculty' | 'parent'
  const [session, setSession] = useState(null);
  const [pendingPerson, setPendingPerson] = useState(null);
  const [portalData, setPortalData] = useState(null);
  const [semesterId, setSemesterId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState("");

  // Offline PWA & Native Install Prompt State
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [showingCachedSnapshot, setShowingCachedSnapshot] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [installDismissed, setInstallDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(INSTALL_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  const prefill = readUrlPrefill();

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", theme === "light" ? "#e2e8f0" : "#0b1120");
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Listen for Online / Offline transitions & PWA Install Prompt
  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      showToast("Back online! Tap Refresh for live updates.");
    };
    const onOffline = () => {
      setIsOffline(true);
    };
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null);
      showToast("Smart Attendance Portal installed on your device!");
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  const saveOfflineSnapshot = (role, identifier, data) => {
    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          role,
          identifier,
          cached_at: new Date().toISOString(),
          data,
        })
      );
    } catch {
      // ignore quota errors
    }
  };

  const restoreOfflineSnapshotIfMatching = (role, identifier) => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      if (snap?.role === role && snap?.identifier === identifier && snap?.data) {
        return snap;
      }
    } catch {
      // ignore
    }
    return null;
  };

  const fetchRoleData = async ({ role, identifier, secret, remember }, semId = null) => {
    if (role === "student") {
      const res = await callRpc("get_student_portal_data", {
        p_student_id: identifier,
        p_pin: secret,
        p_semester_id: semId,
      });
      if (!res || !res.ok) throw new Error(res?.error || "Invalid Student ID or Password.");
      if (res.must_change_password) {
        setSession({ role, identifier, secret, remember });
        setPendingPerson(res.student);
        setView("change_password");
        return;
      }
      setSession({ role, identifier, secret, remember });
      setPortalData(res);
      setShowingCachedSnapshot(false);
      setView("student");
      saveOfflineSnapshot("student", identifier, res);
      if (remember) {
        try {
          localStorage.setItem(SESSION_KEY, JSON.stringify({ role, identifier, secret }));
        } catch {}
      }
      return;
    }

    if (role === "faculty") {
      const res = await callRpc("get_faculty_portal_data", {
        p_teacher_id: identifier,
        p_pin: secret,
        p_semester_id: semId,
      });
      if (!res || !res.ok) throw new Error(res?.error || "Invalid Faculty ID or Password.");
      if (res.must_change_password) {
        setSession({ role, identifier: res.teacher?.teacher_id || identifier, secret, remember });
        setPendingPerson(res.teacher);
        setView("change_password");
        return;
      }
      const canonicalId = res.teacher?.teacher_id || identifier;
      setSession({ role, identifier: canonicalId, secret, remember });
      setPortalData(res);
      setShowingCachedSnapshot(false);
      setView("faculty");
      saveOfflineSnapshot("faculty", canonicalId, res);
      if (remember) {
        try {
          localStorage.setItem(SESSION_KEY, JSON.stringify({ role, identifier: canonicalId, secret }));
        } catch {}
      }
      return;
    }

    // Parent Read-Only View
    const res = await callRpc("get_parent_portal_data", {
      p_student_id: identifier,
      p_guardian_phone: secret,
      p_semester_id: semId,
    });
    if (!res || !res.ok) {
      throw new Error(res?.error || "Invalid Student ID or Guardian Phone.");
    }
    setSession({ role: "parent", identifier, secret, remember });
    setPortalData(res);
    setShowingCachedSnapshot(false);
    setView("parent");
    saveOfflineSnapshot("parent", identifier, res);
    if (remember) {
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ role: "parent", identifier, secret }));
      } catch {}
    }
  };

  useEffect(() => {
    callRpc("get_portal_branding", {})
      .then((b) => {
        setBranding(b);
        try {
          localStorage.setItem(BRANDING_CACHE_KEY, JSON.stringify(b));
        } catch {}
        if (b?.org_short_name) {
          document.title = `${b.org_short_name} — Smart Attendance Portal`;
        }
      })
      .catch(() => {});

    // Auto-restore saved session (with seamless Offline PWA Snapshot fallback!)
    if (!prefill.id) {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved?.role && saved?.identifier && saved?.secret) {
            fetchRoleData({ ...saved, remember: true }, null).catch((err) => {
              const isNetErr =
                !navigator.onLine ||
                err instanceof TypeError ||
                /fetch|network|offline/i.test(String(err?.message || ""));
              if (isNetErr) {
                const snap = restoreOfflineSnapshotIfMatching(saved.role, saved.identifier);
                if (snap) {
                  setSession({ ...saved, remember: true });
                  setPortalData(snap.data);
                  setShowingCachedSnapshot(true);
                  setView(saved.role);
                  return;
                }
              }
              localStorage.removeItem(SESSION_KEY);
            });
          }
        }
      } catch {}
    }
  }, []);

  const handleSaveFirstPassword = async (newPassword) => {
    if (!session) return;
    if (session.role === "faculty") {
      const res = await callRpc("change_faculty_portal_password", {
        p_teacher_id: session.identifier,
        p_current_pin: session.secret,
        p_new_password: newPassword,
      });
      if (!res || !res.ok) throw new Error(res?.error || "Could not save faculty password.");
    } else {
      const res = await callRpc("change_student_portal_password", {
        p_student_id: session.identifier,
        p_current_pin: session.secret,
        p_new_password: newPassword,
      });
      if (!res || !res.ok) throw new Error(res?.error || "Could not save student password.");
    }

    await fetchRoleData({ ...session, secret: newPassword }, null);
    showToast("New password saved! Welcome to Smart Attendance Portal.");
  };

  const handleRefresh = async () => {
    if (!session) return;
    setRefreshing(true);
    try {
      await fetchRoleData(session, semesterId);
      showToast("Synced latest cloud records");
    } catch (err) {
      if (!navigator.onLine) {
        setIsOffline(true);
        showToast("You are offline — showing saved snapshot.");
      } else {
        showToast(err.message);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleChangeSemester = async (nextSemId) => {
    setSemesterId(nextSemId);
    if (!session) return;
    setRefreshing(true);
    try {
      await fetchRoleData(session, nextSemId);
      showToast("Semester view updated");
    } catch (err) {
      showToast(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = () => {
    setSession(null);
    setPortalData(null);
    setPendingPerson(null);
    setSemesterId(null);
    setShowingCachedSnapshot(false);
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(CACHE_KEY);
    } catch {}
    setView("login");
  };

  const handleTriggerInstall = async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") {
      setDeferredInstallPrompt(null);
    }
  };

  const handleDismissInstall = () => {
    setInstallDismissed(true);
    try {
      sessionStorage.setItem(INSTALL_DISMISSED_KEY, "1");
    } catch {}
  };

  return (
    <div className="min-h-screen relative">
      <div className="aurora-blob-1" aria-hidden="true" />
      <div className="aurora-blob-2" aria-hidden="true" />

      {/* Offline Mode / Cached Snapshot Status Bar */}
      {(isOffline || showingCachedSnapshot) && (
        <div className="no-print sticky top-0 z-50 bg-amber-600/95 text-slate-950 px-4 py-1.5 text-xs font-bold flex items-center justify-center gap-2 shadow-md">
          <CloudOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            Offline Mode — Viewing saved snapshot (Routine, Digital ID &amp; Attendance available offline)
          </span>
        </div>
      )}

      {/* Floating Toast */}
      {toast && (
        <div className="no-print fixed top-4 right-4 z-50 glass-card px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-main border border-cyan-500/40">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Installable Offline PWA Prompt Pill */}
      {deferredInstallPrompt && !installDismissed && (
        <div className="no-print fixed bottom-20 md:bottom-5 right-4 z-50 glass-card rounded-2xl px-3.5 py-2.5 border border-blue-500/45 flex items-center gap-2.5 shadow-2xl">
          <button
            type="button"
            onClick={handleTriggerInstall}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:brightness-110 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Install Portal App
          </button>
          <button
            type="button"
            onClick={handleDismissInstall}
            title="Dismiss"
            className="p-1 text-dim hover:text-main cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {view === "login" && (
        <LoginScreen
          branding={branding}
          theme={theme}
          onToggleTheme={toggleTheme}
          initialRole={prefill.role}
          initialId={prefill.id}
          onLoginSubmit={(creds) => fetchRoleData(creds, null)}
        />
      )}

      {view === "change_password" && (
        <FirstLoginPassword
          role={session?.role || "student"}
          person={pendingPerson}
          currentPin={session?.secret || ""}
          theme={theme}
          onToggleTheme={toggleTheme}
          onSavePassword={handleSaveFirstPassword}
          onCancel={handleLogout}
        />
      )}

      {(view === "student" || view === "parent") && portalData && (
        <StudentDashboard
          data={portalData}
          session={session}
          onToast={showToast}
          isParent={view === "parent"}
          semesterId={semesterId}
          onChangeSemester={handleChangeSemester}
          onRefresh={handleRefresh}
          refreshing={refreshing}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
        />
      )}

      {view === "faculty" && portalData && (
        <FacultyDashboard
          data={portalData}
          session={session}
          onToast={showToast}
          onRefresh={handleRefresh}
          refreshing={refreshing}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
