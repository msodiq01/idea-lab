/* IDEA LAB Education — live server-backed teacher profile overview. */
(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const title = byId("teacher-profile-overview-title");
  const description = byId("teacher-profile-overview-description");
  const pill = byId("teacher-profile-overview-pill");
  const checks = byId("teacher-profile-overview-checks");
  const retry = byId("teacher-profile-overview-retry");
  if (!title || !description || !pill || !checks || !retry) return;

  const labels = {
    private: "Ommaviy profil yuborilmagan",
    submitted: "Moderator ko‘rib chiqishi kutilmoqda",
    needs_changes: "Profilga tuzatish kiritish kerak",
    approved: "Profil moderator tomonidan tasdiqlangan",
    published: "Ommaviy profil e’lon qilingan",
    suspended: "Ommaviy profil vaqtincha yashirilgan",
    withdrawn: "Ommaviy profil qaytarib olingan"
  };
  const add = (label, value) => {
    const li = document.createElement("li");
    li.textContent = label + ": " + value;
    checks.append(li);
  };
  const setBusy = () => {
    title.textContent = "Profil ma’lumotlari serverdan tekshirilmoqda";
    description.textContent = "Asosiy profil, dars sozlamalari, shaxsni tasdiqlash va ommaviy profil holati autentifikatsiyalangan server so‘rovlari orqali alohida tekshirilmoqda.";
    pill.textContent = "Tekshiruv davom etmoqda";
    checks.replaceChildren();
    retry.disabled = true;
  };
  async function load() {
    setBusy();
    try {
      const data = window.IDEALAB_DATA;
      const auth = window.IDEALAB_AUTH;
      const client = auth && typeof auth.getClient === "function" ? auth.getClient() : null;
      if (!data || !client || typeof data.getEducationTeacherProfile !== "function" ||
          typeof data.getEducationTeacherSettings !== "function" ||
          typeof data.getEducationTeacherVerificationStatus !== "function") {
        throw new Error("SERVER_NOT_READY");
      }
      const results = await Promise.all([
        data.getEducationTeacherProfile(),
        data.getEducationTeacherSettings(),
        data.getEducationTeacherVerificationStatus(),
        client.rpc("idea_lab_get_my_education_teacher_account_verification_status"),
        client.rpc("idea_lab_get_my_education_teacher_public_profile")
      ]);
      const [profileResult, settingsResult, verificationResult, accountVerificationResult, publicResult] = results;
      if (!profileResult || !profileResult.ok) throw new Error("PROFILE_LOAD_FAILED");
      if (!settingsResult || !settingsResult.ok) throw new Error("SETTINGS_LOAD_FAILED");
      if (!verificationResult || !verificationResult.ok) throw new Error("VERIFICATION_LOAD_FAILED");
      if (accountVerificationResult.error || !["pending", "verified"].includes(accountVerificationResult.data)) throw new Error("ACCOUNT_VERIFICATION_LOAD_FAILED");
      if (publicResult.error) throw new Error("PUBLIC_PROFILE_LOAD_FAILED");

      const profile = profileResult.data;
      const settings = settingsResult.data;
      const verification = verificationResult.data;
      const accountVerification = accountVerificationResult.data;
      const publicProfile = publicResult.data;
      const profileOk = Boolean(profile && profile.display_name && Array.isArray(profile.subjects) && profile.subjects.length);
      const settingsOk = Boolean(settings && settings.formats && Object.keys(settings.formats).length);
      const state = publicProfile && publicProfile.publication_state || "private";
      const verificationLabels = {
        unverified: "Hali tasdiqlanmagan",
        pending: "Tasdiqlash kutilmoqda",
        verified: "Tasdiqlangan",
        rejected: "Tasdiqlash rad etilgan"
      };
      add("Asosiy profil", profileOk ? "Serverda saqlangan" : "To‘liq emas yoki saqlanmagan");
      add("Fanlar", profileOk ? profile.subjects.length + " ta fan saqlangan" : "Kamida bitta fan tanlang");
      add("Dars formatlari", settingsOk ? "Serverda saqlangan" : "Kamida bitta formatni saqlang");
      add("Akkaunt tasdig‘i", accountVerification === "verified" ? "Email yoki telefon server tomonidan tasdiqlangan" : "Email yoki telefon tasdig‘i kutilmoqda");
      add("Haqiqiy shaxs tasdig‘i", verificationLabels[verification] || "Holat aniqlanmadi");
      add("Ommaviy profil", labels[state] || "Holat aniqlanmadi");
      if (publicProfile && publicProfile.moderation_note) add("Moderator izohi", publicProfile.moderation_note);

      const ready = profileOk && settingsOk;
      if (!ready) {
        title.textContent = "Profil ma’lumotlari to‘liq emas";
        description.textContent = "Server profilni o‘qidi, lekin ommaviy profilga yuborishdan oldin yetishmayotgan ma’lumotlarni to‘ldirish kerak.";
        pill.textContent = "Ma’lumotlarni to‘ldirish kerak";
      } else if (verification !== "verified") {
        title.textContent = accountVerification === "verified" ? "Akkaunt tasdiqlandi — shaxs tasdig‘i alohida" : "Akkaunt tasdig‘i kutilmoqda";
        description.textContent = accountVerification === "verified"
          ? "Email yoki telefon tasdig‘i serverdan tasdiqlandi. Bu haqiqiy shaxsni hujjat orqali tasdiqlash o‘rnini bosmaydi; MyID ulanmaguncha ommaviy profil va jonli sinov darslari uchun alohida shaxs tasdig‘i talab qilinadi."
          : "Akkaunt email yoki telefon tasdig‘ini kutmoqda. Tasdiqlangach akkaunt avtomatik yangilanadi; haqiqiy shaxs tasdig‘i esa alohida bosqich bo‘lib qoladi.";
        pill.textContent = accountVerification === "verified" ? "Akkaunt tasdiqlandi" : "Akkaunt tasdig‘i kutilmoqda";
      } else if (state === "published") {
        title.textContent = "Profil tekshirildi va ommaga e’lon qilingan";
        description.textContent = "Asosiy profil va ommaviy nashr holati serverdan tasdiqlandi.";
        pill.textContent = "Ommaviy profil faol";
      } else {
        title.textContent = "Profil ma’lumotlari saqlangan";
        description.textContent = "Ma’lumotlar avtomatik tekshirildi. Ommaviy profilning alohida moderatsiya holati: " + (labels[state] || state) + ".";
        pill.textContent = labels[state] || "Nashr holati alohida";
      }
    } catch (error) {
      title.textContent = "Profil holatini serverdan tekshirib bo‘lmadi";
      description.textContent = "Bu tasdiqlanmagan degani emas. Server javobi olinmadi; qayta urinib ko‘ring.";
      pill.textContent = "Tekshiruv bajarilmadi";
      checks.replaceChildren();
    } finally {
      retry.disabled = false;
    }
  }
  retry.addEventListener("click", load);
  if (window.IDEALAB_TEACHER_AUTH_READY) load();
  else if (window.IDEALAB_TEACHER_AUTH_FAILED) {
    title.textContent = "Profil holatini ko‘rish uchun tizimga kiring";
    description.textContent = "Server tekshiruvi faqat autentifikatsiyalangan akkaunt orqali ishlaydi.";
    pill.textContent = "Kirish talab qilinadi";
    retry.hidden = true;
  } else {
    window.addEventListener("idea:teacher-auth-ready", load, { once: true });
  }
})();
