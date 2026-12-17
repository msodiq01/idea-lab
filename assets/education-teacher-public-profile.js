/* IDEA LAB Education — teacher public-profile consent and status controls. */
(() => {
  "use strict";
  const status = document.getElementById("teacher-public-status");
  const consent = document.getElementById("teacher-public-consent");
  const submit = document.getElementById("teacher-public-submit");
  const withdraw = document.getElementById("teacher-public-withdraw");
  const section = document.getElementById("teacher-publication-controls");
  if (!status || !consent || !submit || !withdraw || !section) return;

  const labels = {
    private: "Ommaviy profil hali yuborilmagan.",
    submitted: "Profil moderator tekshiruvida. Natija chiqquncha kuting.",
    needs_changes: "Moderator tuzatish so‘radi. Izohni ko‘rib, ma’lumotlarni yangilang va qayta yuboring.",
    approved: "Profil moderator tomonidan tasdiqlangan. Nashrga chiqarishdan oldin qo‘shimcha tekshiruv mavjud.",
    published: "Ommaviy profilingiz e’lon qilingan.",
    suspended: "Ommaviy profil vaqtincha yashirilgan. Moderator bilan bog‘laning.",
    withdrawn: "Ommaviy profil siz tomondan qaytarib olingan."
  };
  let client = null;
  let currentState = "private";
  let currentProfile = null;
  let busy = false;

  function render(profile) {
    currentProfile = profile || null;
    currentState = currentProfile && currentProfile.publication_state || "private";
    const note = currentProfile && currentProfile.moderation_note ? " Moderator izohi: " + currentProfile.moderation_note : "";
    status.textContent = (labels[currentState] || "Profil holati aniqlanmadi.") + note;
    withdraw.hidden = !["submitted", "needs_changes", "approved", "published"].includes(currentState);
    submit.textContent = currentState === "needs_changes" ? "Tuzatib, qayta yuborish" : "Tekshiruvga yuborish";
    submit.disabled = busy || !consent.checked ||
      !["private", "needs_changes", "withdrawn"].includes(currentState);
  }

  async function load() {
    const result = await client.rpc("idea_lab_get_my_education_teacher_public_profile");
    if (result.error) throw result.error;
    render(result.data || null);
  }

  consent.addEventListener("change", () => render(currentProfile));
  submit.addEventListener("click", async () => {
    if (!consent.checked || busy) return;
    busy = true;
    submit.disabled = true;
    status.textContent = "Rozilik va profil ma’lumotlari serverga yuborilmoqda…";
    try {
      const result = await client.rpc("idea_lab_submit_my_education_teacher_public_profile", {
        p_public_consent: true
      });
      if (result.error) {
        const message = String(result.error.message || "");
        if (message.includes("Teacher lesson format settings are required") ||
            message.includes("At least one lesson format is required")) {
          throw new Error("SETTINGS_REQUIRED");
        }
        if (message.includes("Teacher subjects must all be active catalogue entries")) {
          throw new Error("SUBJECTS_INVALID");
        }
        if (message.includes("Teacher languages must be valid")) {
          throw new Error("LANGUAGES_INVALID");
        }
        if (message.includes("already under review or published")) {
          throw new Error("ALREADY_SUBMITTED");
        }
        if (message.includes("Teacher profile required")) {
          throw new Error("PROFILE_REQUIRED");
        }
        throw new Error("SUBMIT_FAILED");
      }
      consent.checked = false;
      currentState = result.data && result.data.publication_state || "submitted";
      render({ ...(currentProfile || {}), publication_state: currentState, moderation_note: "" });
      status.textContent = "Profil moderator tekshiruviga yuborildi. Ommaviy ko‘rinish hali yoqilmadi.";
      try {
        await load();
      } catch (_) {
        status.textContent = "Profil yuborildi, ammo joriy holatni qayta yuklab bo‘lmadi. Sahifani yangilab tekshiring.";
      }
    } catch (error) {
      const messages = {
        SETTINGS_REQUIRED: "Avval Dars sozlamalari bo‘limida dars formati va haftalik jadvalni saqlang, so‘ng qayta yuboring.",
        SUBJECTS_INVALID: "Tanlangan fanlar katalogda faol emas. Fanlarni qayta tanlab, profilingizni saqlang.",
        LANGUAGES_INVALID: "Muloqot tillarini tekshiring. Faqat qo‘llab-quvvatlanadigan tillarni tanlang.",
        ALREADY_SUBMITTED: "Profil allaqachon tekshiruvda yoki e’lon qilingan. Joriy holatni yangilang.",
        PROFILE_REQUIRED: "O‘qituvchi profilingiz serverda topilmadi. Avval shaxsiy profilingizni saqlang.",
        SUBMIT_FAILED: "Server profilni qabul qilmadi. Ruxsatlar va backend migratsiyalarini tekshirish kerak."
      };
      status.textContent = messages[error && error.message] ||
        "Profilni yuborib bo‘lmadi. Internet aloqasini tekshirib, qayta urinib ko‘ring.";
    } finally {
      busy = false;
      renderStateAfterAction();
    }
  });

  function renderStateAfterAction() {
    submit.disabled = busy || !consent.checked ||
      !["private", "needs_changes", "withdrawn"].includes(currentState);
  }

  withdraw.addEventListener("click", async () => {
    if (busy || !window.confirm("Ommaviy profilingizni qaytarib olmoqchimisiz? Profil darhol katalogdan yashiriladi.")) return;
    busy = true;
    withdraw.disabled = true;
    status.textContent = "Ommaviy profil qaytarib olinmoqda…";
    try {
      const result = await client.rpc("idea_lab_withdraw_my_education_teacher_public_profile");
      if (result.error) throw result.error;
      if (result.data !== true) {
        await load();
        status.textContent = "Ommaviy profil holati o‘zgarmadi. Joriy holat qayta yuklandi.";
        return;
      }
      await load();
      status.textContent = "Rozilik bekor qilindi. Ommaviy profil yashirildi.";
    } catch (_) {
      status.textContent = "Profilni qaytarib olib bo‘lmadi. Internet aloqasini tekshirib, qayta urinib ko‘ring.";
    } finally {
      busy = false;
      withdraw.disabled = false;
      renderStateAfterAction();
    }
  });

  function showRetry(message) {
    status.replaceChildren(document.createTextNode(message + " "));
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "profile-secondary";
    retry.textContent = "Qayta yuklash";
    retry.addEventListener("click", async () => {
      retry.disabled = true;
      status.textContent = "Ommaviy profil holati qayta yuklanmoqda…";
      try {
        await load();
      } catch (_) {
        showRetry("Ommaviy profil holatini yuklab bo‘lmadi.");
      }
    });
    status.append(retry);
  }

  async function init() {
    const auth = window.IDEALAB_AUTH;
    client = auth && typeof auth.getClient === "function" ? auth.getClient() : null;
    if (!client) {
      status.textContent = "Ommaviy profil xizmati ulanmagan. Sahifani yangilang.";
      submit.disabled = true;
      return;
    }
    try {
      await load();
    } catch (_) {
      submit.disabled = true;
      showRetry("Ommaviy profil holatini yuklab bo‘lmadi.");
    }
  }

  if (window.IDEALAB_TEACHER_AUTH_READY) init();
  else if (window.IDEALAB_TEACHER_AUTH_FAILED) {
    status.textContent = "Ommaviy profil uchun akkauntga kirish talab qilinadi.";
    submit.disabled = true;
  } else {
    window.addEventListener("idea:teacher-auth-ready", init, { once: true });
  }
})();
