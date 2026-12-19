/* IDEA LAB public browser configuration — isolated LiveKit staging preview.
 * This branch is for test accounts only. Do not merge this config into production.
 * Publishable key is public; private provider secrets remain in Supabase Edge Function secrets.
 * Two-account isolation is the next required acceptance test.
 * Never place service_role, database passwords, JWT secrets, or provider secrets here.
 */
window.IDEALAB_CONFIG = Object.freeze({
  mode: "supabase",
  url: "https://qyvoukgucxazdqxndptg.supabase.co",
  anonKey: "sb_publishable_tevEcZrpUFnKxgr_TdbIoQ_Wa_o-qPB"
});
