/* IDEA LAB Education — teacher identity request linked to Super Admin review. */
(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const stateNode = byId("teacher-identity-state");
  const description = byId("teacher-identity-description");
  const noteNode = byId("teacher-identity-note");
  const button = byId("teacher-identity-submit");
  const feedback = byId("teacher-identity-feedback");
  if (!stateNode || !description || !noteNode || !button || !feedback) return;

  const labels = {
    unverified: "Ariza yuborilmagan",
    pending: "Super Admin tekshiruvida",
    verified: "Shaxs tasdiqlangan",
    rejected: "Ariza rad etilgan"
  };
  let client = null;
  let busy = false;

  async function load() {
    button.disabled = true;
    feedback.textContent = "Shaxs tasdig‘i holati serverdan olinmoqda…";
    try {
      const auth = window.IDEALAB_AUTH;
      client = auth && typeof auth.getClient === "function" ? auth.getClient() : null;
      if (!client) throw new Error("Akkaunt xizmati ulanmagan. Sahifani yangilang.");
      const [reviewResult, accountResult] = await Promise.all([
        client.rpc("idea_lab_get_my_education_teacher_identity_review"),
        client.rpc("idea_lab_get_my_education_teacher_account_verification_status")
      ]);
      if (reviewResult.error) throw reviewResult.error;
      if (accountResult.error) throw accountResult.error;
      const review = reviewResult.data || {};
      const status = labels[review.status] ? review.status : "unverified";
      stateNode.textContent = labels[status];
      noteNode.hidden = !review.note;
      noteNode.textContent = review.note ? "Admin izohi: " + review.note : "";
      if (status === "pending") {
        description.textContent = "Arizangiz Super Admin navbatiga tushgan. Qaror chiqqach shu yerda ko‘rasiz.";
        feedback.textContent = review.submitted_at ? "Yuborilgan: " + new Date(review.submitted_at).toLocaleString("uz-UZ") : "Ariza yuborilgan.";
      } else if (status === "verified") {
        description.textContent = "Super Admin shaxsni tasdiqlagan. Ushbu holatni foydalanuvchi o‘zgartira olmaydi.";
        feedback.textContent = review.reviewed_at ? "Tekshirilgan: " + new Date(review.reviewed_at).toLocaleString("uz-UZ") : "Tasdiq serverda qayd etilgan.";
      } else if (status === "rejected") {
        description.textContent = "Ariza rad etilgan. Admin izohini o‘qing, ma’lumotlarni to‘g‘rilab qayta yuborishingiz mumkin.";
        feedback.textContent = "Qayta ariza yuborish mumkin.";
      } else {
        description.textContent = "Ariza yuborish uchun avval o‘qituvchi profilingizni to‘liq saqlang.";
        feedback.textContent = accountResult.data === "verified"
          ? "Akkaunt tasdiqlangan. Ariza yuborishga tayyor bo‘lishi mumkin."
          : "Avval email yoki telefon orqali akkauntingizni tasdiqlang.";
      }
      button.hidden = status === "pending" || status === "verified";
      button.disabled = accountResult.data !== "verified" || busy;
    } catch (error) {
      stateNode.textContent = "Holatni yuklab bo‘lmadi";
      description.textContent = "Server javobi olinmadi. Qayta urinib ko‘ring.";
      feedback.textContent = error && error.message ? error.message : "Tarmoq yoki server xatosi.";
      button.disabled = true;
    }
  }

  button.addEventListener("click", async () => {
    if (busy || !client) return;
    busy = true;
    button.disabled = true;
    feedback.textContent = "Ariza Super Admin navbatiga yuborilmoqda…";
    try {
      const result = await client.rpc("idea_lab_submit_my_education_teacher_identity_verification");
      if (result.error) throw result.error;
      feedback.textContent = "Ariza serverga yuborildi. Super Admin tekshiruv navbatida ko‘rinadi.";
      await load();
      const retry = byId("teacher-profile-overview-retry");
      if (retry) retry.click();
    } catch (error) {
      feedback.textContent = error && error.message ? error.message : "Ariza yuborilmadi. Profil va akkaunt holatini tekshiring.";
      button.disabled = false;
    } finally {
      busy = false;
    }
  });

  if (window.IDEALAB_TEACHER_AUTH_READY) load();
  else if (window.IDEALAB_TEACHER_AUTH_FAILED) {
    stateNode.textContent = "Kirish talab qilinadi";
    description.textContent = "Shaxsni tasdiqlash arizasi faqat akkaunt egasi tomonidan yuboriladi.";
    feedback.textContent = "IDEA LAB akkauntingizga kiring.";
  } else {
    window.addEventListener("idea:teacher-auth-ready", load, { once: true });
  }
})();
