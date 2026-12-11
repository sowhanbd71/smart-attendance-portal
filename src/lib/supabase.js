const TENANT_STORAGE_KEY = "sa_portal_active_tenant_v32";

function normalizeSupabaseUrl(raw) {
  const s = String(raw || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  if (s.startsWith("https://") || s.startsWith("http://")) return s;
  // Short Supabase project ref (e.g. pyyuceqlhdftnfegdark)
  if (/^[a-z0-9-]{8,40}$/i.test(s)) return `https://${s}.supabase.co`;
  return "";
}

export function resolveTenantFromUrl() {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const baseCfg = window.PORTAL_CONFIG || {};
    const tenants = baseCfg.TENANTS || {};

    // Explicit reset to default tenant
    if (params.get("reset_tenant") === "1" || params.get("org") === "default") {
      localStorage.removeItem(TENANT_STORAGE_KEY);
      return null;
    }

    // 1. Named tenant slug (?org=baust-eee)
    const orgSlug = (params.get("org") || "").trim().toLowerCase();
    if (orgSlug && tenants[orgSlug]) {
      const t = {
        slug: orgSlug,
        SUPABASE_URL: normalizeSupabaseUrl(tenants[orgSlug].SUPABASE_URL),
        SUPABASE_ANON_KEY: String(tenants[orgSlug].SUPABASE_ANON_KEY || "").trim(),
      };
      if (t.SUPABASE_URL && t.SUPABASE_ANON_KEY) {
        localStorage.setItem(TENANT_STORAGE_KEY, JSON.stringify(t));
        return t;
      }
    }

    // 2. Zero-config portable URL (?sb=<ref_or_url>&key=<anon_key>)
    const sbParam = (params.get("sb") || "").trim();
    const keyParam = (params.get("key") || "").trim();
    if (sbParam && keyParam) {
      const url = normalizeSupabaseUrl(sbParam);
      if (url) {
        const t = { slug: sbParam, SUPABASE_URL: url, SUPABASE_ANON_KEY: keyParam };
        localStorage.setItem(TENANT_STORAGE_KEY, JSON.stringify(t));
        return t;
      }
    }

    // 3. Previously saved tenant (for installed PWA launches)
    const savedRaw = localStorage.getItem(TENANT_STORAGE_KEY);
    if (savedRaw) {
      const saved = JSON.parse(savedRaw);
      if (saved?.SUPABASE_URL && saved?.SUPABASE_ANON_KEY) {
        return saved;
      }
    }
  } catch {
    // ignore storage/URL errors
  }
  return null;
}

export function getPortalConfig() {
  const tenant = resolveTenantFromUrl();
  if (tenant && tenant.SUPABASE_URL && tenant.SUPABASE_ANON_KEY) {
    return {
      SUPABASE_URL: tenant.SUPABASE_URL.trim().replace(/\/+$/, ""),
      SUPABASE_ANON_KEY: tenant.SUPABASE_ANON_KEY.trim(),
      TENANT_SLUG: tenant.slug || "custom",
      IS_CUSTOM_TENANT: true,
    };
  }
  const cfg = (typeof window !== "undefined" && window.PORTAL_CONFIG) || {};
  return {
    SUPABASE_URL: normalizeSupabaseUrl(cfg.SUPABASE_URL),
    SUPABASE_ANON_KEY: (cfg.SUPABASE_ANON_KEY || "").trim(),
    TENANT_SLUG: "default",
    IS_CUSTOM_TENANT: false,
  };
}

export function getTenantStoragePrefix() {
  const { SUPABASE_URL } = getPortalConfig();
  try {
    const host = new URL(SUPABASE_URL).hostname.split(".")[0];
    return `sa_v32_${host || "default"}`;
  } catch {
    return "sa_v32_default";
  }
}

export async function callRpc(fnName, body = {}) {
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = getPortalConfig();
  if (!SUPABASE_URL.startsWith("https://") || !SUPABASE_ANON_KEY) {
    throw new Error("Portal config missing. Check public/config.js.");
  }

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.message || data?.hint || `Cloud request failed (${res.status})`);
  }
  return data;
}

export async function callEdgeFunction(fnName, body = {}) {
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = getPortalConfig();
  if (!SUPABASE_URL.startsWith("https://") || !SUPABASE_ANON_KEY) {
    throw new Error("Portal config missing. Check public/config.js.");
  }

  const res = await fetch(`${SUPABASE_URL}/functions/v1/${fnName}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      data?.error ||
        data?.message ||
        "Email recovery service is not active yet. Please contact your department office."
    );
  }
  return data;
}

export function formatSyncTime(iso) {
  if (!iso) return "Not synced yet";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(iso);
  }
}

export function computePrediction(course, collegiatePct = 75) {
  const total = Number(course.total_classes || 0);
  const present = Number(course.present || 0);
  const late = Number(course.late || 0);
  const leave = Number(course.leave || 0);
  const penalty = Number(course.late_penalty_absents || 0);
  const pct = Number(course.percentage || 0);

  if (total <= 0) {
    return { tone: "neutral", text: "Waiting for class attendance logs" };
  }

  const effective = Math.max(0, present + late + leave - penalty);
  const R = Math.max(0.01, Math.min(1, Number(collegiatePct || 75) / 100));

  if (pct >= collegiatePct) {
    const canMiss = Math.floor(effective / R - total + 1e-9);
    if (canMiss > 0) {
      return {
        tone: "safe",
        text: `Safe buffer: can miss up to ${canMiss} class${canMiss > 1 ? "es" : ""}`,
      };
    }
    return {
      tone: "warn",
      text: `On edge: attend next class to stay ≥ ${collegiatePct}%`,
    };
  }

  if (R >= 1) {
    return { tone: "danger", text: "Requires 100% attendance target" };
  }

  const needed = Math.max(1, Math.ceil((R * total - effective) / (1 - R) - 1e-9));
  return {
    tone: "danger",
    text: `Attend next ${needed} class${needed > 1 ? "es" : ""} straight to reach ${collegiatePct}%`,
  };
}

export function getStatusMeta(pct, config = {}) {
  const col = Number(config.collegiate_threshold ?? 75);
  const non = Number(config.non_collegiate_threshold ?? 60);

  if (pct === null || Number.isNaN(pct)) {
    return {
      label: "No Classes Yet",
      short: "Pending",
      stroke: "#64748b",
      badge: "bg-slate-500/15 text-slate-400 border-slate-500/30",
      text: "text-sub",
    };
  }
  if (pct >= col) {
    return {
      label: "Collegiate (Eligible)",
      short: "Collegiate",
      stroke: "#10b981",
      badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
      text: "text-emerald-400",
    };
  }
  if (pct >= non) {
    return {
      label: "Non-Collegiate (Warning)",
      short: "Non-Collegiate",
      stroke: "#f59e0b",
      badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",
      text: "text-amber-400",
    };
  }
  return {
    label: "Dis-Collegiate (Shortage)",
    short: "Dis-Collegiate",
    stroke: "#f43f5e",
    badge: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    text: "text-rose-400",
  };
}

export function readUrlPrefill() {
  try {
    const params = new URLSearchParams(window.location.search);
    const roleParam = (params.get("role") || "").trim().toLowerCase();
    const idParam = (params.get("id") || "").trim();
    const role = ["student", "faculty", "parent"].includes(roleParam) ? roleParam : "student";
    return { role, id: idParam };
  } catch {
    return { role: "student", id: "" };
  }
}

export const DAYS_ORDER = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
