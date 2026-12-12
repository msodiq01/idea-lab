/* IDEA LAB Education — moderator queue for teacher public profiles. */
(() => {
  "use strict";
  const panel = document.getElementById("teacher-moderation-panel");
  const status = document.getElementById("teacher-profile-moderation-status");
  const list = document.getElementById("teacher-profile-moderation-list");
  if (!panel || !status || !list) return;

  const node = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };
  let client = null;
  let busy = false;

  function showRetry(message, action) {
    const retry = node("button", "profile-secondary", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", async () => {
      retry.disabled = true;
      await action();
      if (retry.isConnected) retry.disabled = false;
    });
    const box = node("div", "empty", message);
    box.append(document.createElement("br"), retry);
    list.replaceChildren(box);
  }

  function addField(card, label, value) {
    card.append(node("p", "subject-hint", label + ": " + (value || "Ko‘rsatilmagan")));
  }

  async function loadQueue() {
    if (!client) return;
    status.textContent = "O‘qituvchi profillari tekshiruv navbati yuklanmoqda…";
    let result;
    try {
      result = await client.rpc("idea_lab_list_pending_education_teacher_profiles");
    } catch (_) {
      status.textContent = "Serverga ulanib bo‘lmadi. Navbatni qayta yuklash mumkin.";
      showRetry("Profil navbati tarmoq xatosi sabab yuklanmadi.", loadQueue);
      return;
    }
    if (result.error) {
      status.textContent = "Profil navbati serverdan yuklanmadi. Ulanishni tekshirib, qayta urinib ko‘ring.";
      showRetry("Navbatni yuklab bo‘lmadi. Agar xato takrorlansa, server ruxsatlarini tekshirish kerak.", loadQueue);
      return;
    }
    const profiles = Array.isArray(result.data) ? result.data : [];
    list.replaceChildren();
    if (!profiles.length) {
      status.textContent = "Hozircha tekshiruvdagi yoki nashrga tayyor profil yo‘q.";
      list.append(node("div", "empty", "Yangi profillar yuborilganda shu yerda ko‘rinadi."));
      return;
    }

    profiles.forEach(profile => {
      const card = node("article", "intro-moderation-card");
      card.append(node("h3", "", profile.display_name || "O‘qituvchi profili"));
      const stateLabel = profile.publication_state === "approved"
        ? "Tasdiqlangan — yakuniy nashr tekshiruvi"
        : "Moderator ko‘rib chiqishi kutilmoqda";
      card.append(node("span", "tag", stateLabel));
      addField(card, "Tajriba", Number(profile.experience_years || 0) + " yil");
      addField(card, "Dars formati", profile.lesson_format);
      addField(card, "Tillar", Array.isArray(profile.teaching_languages) ? profile.teaching_languages.join(", ") : "");
      addField(card, "Fanlar", Array.isArray(profile.subjects) ? profile.subjects.join(", ") : "");
      if (profile.biography) addField(card, "Ommaviy tanishtiruv", profile.biography);

      if (profile.publication_state === "approved") {
        const publish = node("button", "profile-primary", "Nashrga chiqarish");
        publish.type = "button";
        publish.addEventListener("click", async () => {
          busy = true;
          publish.disabled = true;
          status.textContent = "Shaxs tasdig‘i, rozilik va nashr qilingan dars tekshirilmoqda…";
          try {
            const response = await client.rpc("idea_lab_publish_approved_education_teacher_profile", {
              p_public_id: profile.public_id
            });
            if (response.error) {
              status.textContent = "Profilni nashrga chiqarib bo‘lmadi. Shaxs tasdig‘i, kamida bitta nashr qilingan dars va server javobini tekshiring.";
              publish.disabled = false;
              return;
            }
            status.textContent = "O‘qituvchi profili ommaviy katalogga chiqarildi.";
            await loadQueue();
          } catch (_) {
            status.textContent = "Nashr jarayonida tarmoq xatosi yuz berdi. Qayta urinib ko‘ring.";
            publish.disabled = false;
          } finally {
            busy = false;
          }
        });
        card.append(publish);
      } else {
        const noteWrap = node("div", "profile-field");
        const label = node("label", "", "Tuzatish izohi (rad etishda 5–1000 belgi)");
        const note = document.createElement("textarea");
        note.rows = 3;
        note.minLength = 5;
        note.maxLength = 1000;
        note.placeholder = "O‘qituvchiga aniq va xolis tavsiya yozing…";
        noteWrap.append(label, note);
        card.append(noteWrap);
        const actions = node("div", "profile-actions");
        const approve = node("button", "profile-primary", "Profilni tasdiqlash");
        approve.type = "button";
        const reject = node("button", "profile-secondary", "Tuzatishga qaytarish");
        reject.type = "button";
        reject.style.cursor = "pointer";
        reject.addEventListener("click", async () => {
          if (note.value.trim().length < 5) {
            status.textContent = "Tuzatishga qaytarish uchun kamida 5 belgili izoh yozing.";
            note.focus();
            return;
          }
          await review(profile.public_id, false, note.value.trim(), reject);
        });
        approve.addEventListener("click", () => review(profile.public_id, true, "", approve));
        actions.append(approve, reject);
        card.append(actions);
      }
      list.append(card);
    });
    status.textContent = profiles.length + " ta o‘qituvchi profili moderator navbatida.";
  }

  async function review(publicId, approve, note, button) {
    if (busy) return;
    busy = true;
    button.disabled = true;
    status.textContent = approve ? "Profil tasdiqlanmoqda…" : "Profil tuzatishga qaytarilmoqda…";
    try {
      const result = await client.rpc("idea_lab_review_education_teacher_profile", {
        p_public_id: publicId,
        p_approve: approve,
        p_note: note
      });
      if (result.error) {
        status.textContent = "Qaror serverda saqlanmadi. Ulanish, moderator ruxsati va profil holatini tekshiring.";
        button.disabled = false;
        return;
      }
      status.textContent = approve
        ? "Profil tasdiqlandi. Nashr uchun alohida yakuniy tekshiruv talab qilinadi."
        : "Profil tuzatish uchun o‘qituvchiga qaytarildi.";
      await loadQueue();
    } catch (_) {
      status.textContent = "Server bilan aloqa uzildi. Qayta urinib ko‘ring.";
      button.disabled = false;
    } finally {
      busy = false;
    }
  }

  async function init() {
    if (!window.IDEALAB_TEACHER_AUTH_READY && !window.IDEALAB_TEACHER_AUTH_FAILED) {
      await new Promise(resolve => window.addEventListener("idea:teacher-auth-ready", resolve, { once: true }));
    }
    if (window.IDEALAB_TEACHER_AUTH_FAILED) {
      status.textContent = "Moderator markazidan foydalanish uchun akkauntga kiring.";
      return;
    }
    const access = window.IDEALAB_DATA &&
      typeof window.IDEALAB_DATA.isEducationModerator === "function"
      ? await window.IDEALAB_DATA.isEducationModerator() : null;
    if (!access || !access.ok) {
      status.textContent = "Moderator ruxsatini serverdan tekshirib bo‘lmadi. Ulanishni tekshirib, qayta urinib ko‘ring.";
      showRetry("Ruxsat tekshiruvi bajarilmadi. Qayta urinib ko‘ring.", init);
      return;
    }
    if (access.data !== true) {
      status.textContent = "Bu sahifa faqat vakolatli ta’lim moderatorlari uchun. Moderator ruxsati bo‘lmasa, tekshiruv navbati ochilmaydi.";
      list.replaceChildren(node("div", "empty", "Sizga moderator vakolati berilmagan."));
      return;
    }
    const auth = window.IDEALAB_AUTH;
    client = auth && typeof auth.getClient === "function" ? auth.getClient() : null;
    if (!client) {
      status.textContent = "Moderator xizmati ulanmagan. Sahifani yangilang.";
      return;
    }
    panel.hidden = false;
    await loadQueue();
  }

  init().catch(() => {
    status.textContent = "Moderator markazini yuklashda xatolik yuz berdi. Qayta urinib ko‘ring.";
    showRetry("Sahifa ma’lumotlarini yuklab bo‘lmadi.", init);
  });
})();
