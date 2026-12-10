/* IDEA LAB public browser configuration.
 * This PR preview is isolated to the dedicated staging Supabase project.
 * Publishable keys are public; database access is protected by RLS and scoped RPCs.
 * Two-account isolation is the next required acceptance test.
 * Never place service_role, database passwords, JWT secrets, or provider secrets here.
 */
window.IDEALAB_CONFIG = Object.freeze({
  mode: "supabase",
  url: "https://qyvoukgucxazdqxndptg.supabase.co",
  anonKey: "sb_publishable_tevEcZrpUFnKxgr_TdbIoQ_Wa_o-qPB"
});
