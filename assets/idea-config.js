/* IDEA LAB public browser configuration.
 * Vercel Preview deployments use the isolated staging Supabase project.
 * Production hosts retain the production Supabase project.
 * Publishable keys are public by design; private tables remain protected by RLS and scoped RPCs.
 * Two-account isolation is the next required acceptance test.
 * Never place service_role, database passwords, JWT secrets, or provider secrets here.
 */
(function () {
  "use strict";
  const host = window.location && window.location.hostname ? window.location.hostname : "";
  const isIdeaLabPreview = /^idea-lab-preview-[a-z0-9-]+\.vercel\.app$/i.test(host) ||
    /^deploy-preview-\d+--idea-lab-9kpi\.netlify\.app$/i.test(host);
  const production = {
    mode: "supabase",
    environment: "production",
    url: "https://hfxkiudvlmibpffrppzc.supabase.co",
    anonKey: "sb_publishable_KoLvG97lhYOuDGxTZH9D4A_Slz3gGjJ"
  };
  const staging = {
    mode: "supabase",
    environment: "staging",
    url: "https://qyvoukgucxazdqxndptg.supabase.co",
    anonKey: "sb_publishable_tevEcZrpUFnKxgr_TdbIoQ_Wa_o-qPB"
  };
  window.IDEALAB_ENVIRONMENT = isIdeaLabPreview ? "staging" : "production";
  window.IDEALAB_CONFIG = Object.freeze(isIdeaLabPreview ? staging : production);
})();
