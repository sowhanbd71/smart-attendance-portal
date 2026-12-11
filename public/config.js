// Default campus configuration + Optional Multi-Tenant Registry (v3.2.0)
// Any additional university/department can either:
//  (1) Be added under TENANTS below and opened via ?org=slug
//  (2) Open zero-config via ?sb=<project-ref>&key=<anon-key> (no code edit needed!)
window.PORTAL_CONFIG = {
  SUPABASE_URL: "https://pyyuceqlhdftnfegdark.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_LhES_UN3n4CrLif5nvFYKQ_ti1-gXN2",
  TENANTS: {
    "baust-eee": {
      SUPABASE_URL: "https://pyyuceqlhdftnfegdark.supabase.co",
      SUPABASE_ANON_KEY: "sb_publishable_LhES_UN3n4CrLif5nvFYKQ_ti1-gXN2",
    },
  },
};
