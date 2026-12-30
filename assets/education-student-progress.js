/* IDEA LAB Education — learner's saved lesson attendance and assessment history. */
(() => {
  "use strict";
  const status = document.getElementById("student-progress-status");
  const list = document.getElementById("student-progress-list");
  if (!status || !list) return;

  const make = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined && value !== null) node.textContent = String(value);
    return node;
  };
  const labels = {
    attendance: { pending:"Hali qayd etilmagan", present:"Qatnashdi", absent:"Qatnashmadi", excused:"Sababli" },
    reinforcement: { pending:"Kutilmoqda", completed:"Bajarildi" },
    exam: { pending:"Imtihon kutilmoqda", in_progress:"Imtihon jarayonida", completed:"To‘liq yakunlandi", needs_revision:"Qayta mustahkamlash kerak", needs_review:"Ustoz ko‘rigi kutilmoqda" },
  };
  const formatTime = (value, timezone) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Sana-vaqt ko‘rsatilmagan";
    try {
      return new Intl.DateTimeFormat("uz-UZ", { dateStyle:"medium", timeStyle:"short", timeZone:timezone || "Asia/Tashkent" }).format(date);
    } catch (_) { return date.toLocaleString("uz-UZ"); }
  };

  async function load() {
    status.textContent = "Dars natijalari serverdan yuklanmoqda…";
    try {
      const auth = window.IDEALAB_AUTH;
      if (!auth || typeof auth.getClient !== "function") throw new Error("Akkaunt xizmati yuklanmadi.");
      const client = auth.getClient();
      if (!client) throw new Error("Ta’lim serveri ulanmagan.");
      const result = await client.rpc("idea_lab_list_my_education_learning_progress");
      if (result?.error || !Array.isArray(result?.data)) throw new Error("Dars natijalarini yuklab bo‘lmadi.");
      list.replaceChildren();
      if (!result.data.length) {
        list.append(make("div","empty","Hozircha yakunlangan yoki qatnashuv qayd etilgan dars yo‘q. Darsga kirganingizdan keyin natijalar shu yerda ko‘rinadi."));
        status.textContent = "Hozircha natijalar yo‘q.";
        return;
      }
      result.data.forEach((row) => {
        const card = make("article","intro-moderation-card");
        card.style.cssText = "padding:14px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.025);margin:0 0 10px";
        const heading = make("div","");
        heading.style.cssText = "display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap";
        const title = make("b","",row.topic || row.lesson_title || "Dars");
        title.style.cssText = "font-size:13px";
        const badge = make("span","tag",labels.exam[row.exam_status] || "Holat noma’lum");
        heading.append(title,badge);
        const meta = make("p","subject-hint","Ustoz: " + (row.teacher_display_name || "Ustoz") + " · " + formatTime(row.starts_at,row.timezone));
        const details = make("div","");
        details.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-top:10px";
        [
          ["Davomat",labels.attendance[row.attendance_status] || row.attendance_status],
          ["AI mustahkamlash",labels.reinforcement[row.reinforcement_status] || row.reinforcement_status],
          ["Imtihon",labels.exam[row.exam_status] || row.exam_status],
          ["Eng yaxshi natija",row.best_score === null || row.best_score === undefined ? "Hali yo‘q" : Number(row.best_score).toFixed(0) + "/100"],
        ].forEach(([label,value]) => {
          const tile=make("div","");
          tile.style.cssText="padding:9px;border:1px solid var(--line);border-radius:9px;background:rgba(255,255,255,.02)";
          tile.append(make("small","",label),make("b","",value));
          tile.querySelector("small").style.cssText="display:block;color:var(--muted);font-size:9px";
          tile.querySelector("b").style.cssText="display:block;font-size:11px;margin-top:3px";
          details.append(tile);
        });
        card.append(heading,meta,details);
        if(row.exam_status==="needs_revision") card.append(make("p","subject-hint","Natija qayta tayyorlanish kerakligini ko‘rsatmoqda. Jonli dars xonasiga qaytib, AI bilan mavzuni yana mustahkamlashingiz mumkin."));
        if(row.exam_status==="needs_review") card.append(make("p","subject-hint","Javoblar avtomatik baholash uchun yetarli aniqlik bermadi. Ustoz tekshiruvi kutilmoqda."));
        list.append(card);
      });
      status.textContent = result.data.length + " ta dars natijasi ko‘rsatildi.";
    } catch (error) {
      status.textContent = error?.message || "Natijalarni yuklashda xatolik yuz berdi.";
      list.replaceChildren(make("div","empty",status.textContent));
    }
  }

  const auth=window.IDEALAB_AUTH;
  if (auth?.getClient?.()) void load();
  else {
    window.addEventListener("idea:student-auth-ready", () => void load(), { once:true });
    window.addEventListener("idea:teacher-auth-ready", () => void load(), { once:true });
    window.addEventListener("focus", () => { if(auth?.getClient?.()) void load(); }, { once:true });
  }
})();
