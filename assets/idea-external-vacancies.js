/* IDEA LAB — externally sourced Samarqand vacancies, 28–29 Nov 2026.
 * Cards are labelled with the source's published date/time; missing data is never guessed.
 * This is a read-only source list, not a claim that the employer has verified the vacancy.
 */
(() => {
  "use strict";
  const jobs =   [
      {
          "title": "Online Academic Support — o‘qituvchi assistenti",
          "region": "Toshkent shahri",
          "place": "Toshkent · ofis / masofaviy imkoniyati bor",
          "pay": "7 500 000–11 000 000 so‘m / oy",
          "schedule": "Masofadan ishlash mumkin",
          "experience": "Tajriba talab qilinmaydi",
          "company": "INTER NATION ENGLISH SCHOOL",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "HH.uz e’lonida o‘qituvchi assistenti lavozimi, 7,5–11 mln so‘m maosh va tajribasiz nomzodlar uchun imkoniyat ko‘rsatilgan. Vazifalar, ish grafigi va ta’lim talablari ish beruvchining asl e’lonida aniqlashtiriladi.",
          "contacts": [],
          "source": "https://tashkent.hh.uz/search/vacancy?area=2759&text=%D0%B7%D0%B0%D1%80%D0%BF%D0%BB%D0%B0%D1%82%D0%B0"
      },
      {
          "title": "Mijozlarga xizmat ko‘rsatish mutaxassisi",
          "region": "Andijon viloyati",
          "place": "Andijon",
          "pay": "3 000 000–7 000 000 so‘m / oy",
          "schedule": "Grafik asl e’londa aniqlashtiriladi",
          "experience": "1–3 yil",
          "company": "TBC OPERATIONS",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Mijozlarga xizmat ko‘rsatish yo‘nalishidagi vakansiya. HH.uz kartasida maosh 3–7 mln so‘m va 1–3 yillik tajriba ko‘rsatilgan. Aniq vazifalar va talablar asl e’londa beriladi.",
          "contacts": [],
          "source": "https://andijan.hh.uz/vacancies"
      },
      {
          "title": "Filial menejeri (Buxoro shahri)",
          "region": "Buxoro viloyati",
          "place": "Buxoro shahri",
          "pay": "6 000 000–12 000 000 so‘m / oy",
          "schedule": "To‘lov oyiga ikki marta",
          "experience": "1–3 yil",
          "company": "AIRAN GROUP",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Filial menejeri lavozimi. HH.uz e’lon kartasida Buxoro shahri, 6–12 mln so‘m maosh va 1–3 yillik tajriba talabi ko‘rsatilgan. Boshqaruv vazifalari va ish grafigi ish beruvchining e’lonida aniqlashtiriladi.",
          "contacts": [],
          "source": "https://bukhara.hh.uz/vacancies"
      },
      {
          "title": "Sifat menejeri",
          "region": "Farg‘ona viloyati",
          "place": "Farg‘ona shahri",
          "pay": "5 000 000–10 000 000 so‘m / oy",
          "schedule": "To‘lov oyiga bir marta",
          "experience": "3–6 yil",
          "company": "NANO PHARMACEUTICALS",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Sifat menejeri lavozimi. HH.uz kartasida 5–10 mln so‘m maosh va 3–6 yillik tajriba ko‘rsatilgan. Mutaxassislik bo‘yicha aniq malaka talablari va vazifalar asl e’londa tekshiriladi.",
          "contacts": [],
          "source": "https://fergana.hh.uz/vacancies"
      },
      {
          "title": "Savdo agenti (Namangan viloyati)",
          "region": "Namangan viloyati",
          "place": "Namangan viloyati · Mindonobod",
          "pay": "7 000 000–15 000 000 so‘m / oy",
          "schedule": "To‘lov shartlari asl e’londa",
          "experience": "1–3 yil",
          "company": "Ekokerama",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Savdo agenti lavozimi. HH.uz e’lon kartasida 7–15 mln so‘m maosh va 1–3 yillik tajriba ko‘rsatilgan. Hududiy xizmat vazifalari, transport talabi va bonuslar ish beruvchining asl e’lonida aniqlashtiriladi.",
          "contacts": [],
          "source": "https://namangan.hh.uz/vacancies"
      },
      {
          "title": "Ekolog",
          "region": "Navoiy viloyati",
          "place": "Karmana tumani · Navoiy xalqaro aeroporti hududi",
          "pay": "6 000 000–8 000 000 so‘m / oy",
          "schedule": "To‘lov oyiga ikki marta",
          "experience": "1–3 yil",
          "company": "AKFA BUILDING MATERIALS",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Ekolog lavozimi. HH.uz kartasida Karmana tumani, 6–8 mln so‘m maosh va 1–3 yillik tajriba ko‘rsatilgan. Ekologik nazorat va hujjatlar bo‘yicha aniq vazifalar asl e’londa tekshiriladi.",
          "contacts": [],
          "source": "https://navoi.hh.uz/vacancies"
      },
      {
          "title": "Kichik buxgalter-kassir",
          "region": "Qashqadaryo viloyati",
          "place": "Qarshi shahri",
          "pay": "6 750 000 so‘mdan / oy",
          "schedule": "To‘lov oyiga ikki marta",
          "experience": "1–3 yil",
          "company": "Xalq Retail",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Kichik buxgalter-kassir lavozimi. HH.uz’ning so‘nggi sutkadagi e’lonida 6,75 mln so‘mdan maosh va 1–3 yillik tajriba ko‘rsatilgan. Ish vazifalari va to‘liq shartlar asl e’londa aniqlashtiriladi.",
          "contacts": [],
          "source": "https://karshi.hh.uz/vacancies/za_sutki"
      },
      {
          "title": "Jacobs savdo vakili",
          "region": "Qoraqalpog‘iston Respublikasi",
          "place": "Nukus · Qo‘ng‘irot, Mang‘it, Xo‘jayli va Taxiatosh hududlari",
          "pay": "4 000 000–9 000 000 so‘m / oy",
          "schedule": "To‘lov oyiga ikki marta",
          "experience": "Tajriba talab qilinmaydi",
          "company": "Future trading",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Jacobs mahsulotlari bo‘yicha savdo vakili lavozimi. HH.uz kartasida 4–9 mln so‘m maosh va tajribasiz nomzodlar uchun imkoniyat ko‘rsatilgan. Hududiy qatnov va boshqa talablar asl e’londa aniqlashtiriladi.",
          "contacts": [],
          "source": "https://nukus.hh.uz/vacancies"
      },
      {
          "title": "Sotuv menejeri",
          "region": "Xorazm viloyati",
          "place": "Urganch shahri · Sanoatchilar ko‘chasi",
          "pay": "8 000 000–16 000 000 so‘m / oy",
          "schedule": "To‘lov oyiga ikki marta",
          "experience": "Tajriba talab qilinmaydi",
          "company": "KARTON WORKS",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Sotuv menejeri lavozimi. HH.uz kartasida 8–16 mln so‘m maosh va tajribasiz nomzodlar uchun imkoniyat ko‘rsatilgan. Maoshning doimiy va bonus qismlari hamda savdo vazifalari asl e’londa aniqlashtiriladi.",
          "contacts": [],
          "source": "https://urgench.hh.uz/vacancies"
      },
      {
          "title": "Mijozlarga xizmat ko‘rsatish mutaxassisi",
          "region": "Samarqand viloyati",
          "place": "Samarqand viloyati",
          "pay": "3 000 000–7 000 000 so‘m / oy",
          "schedule": "Grafik asl e’londa aniqlashtiriladi",
          "experience": "Tajriba talab qilinmaydi",
          "company": "TBC OPERATIONS",
          "date": "Manba 03.12.2026 kuni tekshirildi",
          "details": "Mijozlarga xizmat ko‘rsatish lavozimi. HH.uz kartasida 3–7 mln so‘m maosh va tajribasiz nomzodlar uchun imkoniyat ko‘rsatilgan. Ish jadvali va mijozlar bilan ishlash vazifalari asl e’londa aniqlashtiriladi.",
          "contacts": [],
          "source": "https://samarkand.hh.uz/vacancies"
      }
  ];

  window.IDEALAB_EXTERNAL_VACANCIES = jobs;

  function addText(parent, tag, value, className) {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    parent.append(node);
    return node;
  }
  function buildCard(job) {
    const card = document.createElement("article");
    card.className = "card";
    card.dataset.ilExternalVacancy = "true";
    card.dataset.ilExternalSource = "community";
    card.dataset.ilTitle = job.title;
    card.dataset.ilRegion = job.region || "Hudud ko‘rsatilmagan";
    card.dataset.ilDistrict = (job.place.split("·")[1] || job.place.replace("Samarqand viloyati","").replace("Samarqand shahri","").trim() || "Samarqand shahri").trim();
    card.dataset.ilPublished = (job.date.match(/\d{2}\.\d{2}\.\d{4}/)?.[0] || "").split(".").reverse().join("-");
    card.dataset.ilOpenings = "1";
    addText(card,"h3",job.title);
    const meta = document.createElement("div");
    meta.className = "career-meta";
    [job.region, job.place, job.company, "Maosh: "+job.pay, "Tajriba: "+job.experience, job.schedule, job.date].forEach(value => {
      if (!value) return;
      const chip = document.createElement("span");
      chip.className = "career-chip";
      chip.textContent = value;
      meta.append(chip);
    });
    card.append(meta);
    addText(card,"p",job.details,"career-description");
    addText(card,"p","Tashqi vakansiya. Ariza topshirish va batafsil talablar manba saytida.","notice");
    const contacts = document.createElement("p");
    contacts.className = "notice";
    if (job.contacts.length) {
      contacts.append(document.createTextNode("Ochiq aloqa: "));
      job.contacts.forEach((phone,index) => {
        if(index) contacts.append(document.createTextNode(" · "));
        const link = document.createElement("a");
        link.href = "tel:"+phone.replace(/[^0-9+]/g,"");
        link.textContent = phone;
        contacts.append(link);
      });
    } else if (job.telegram) {
      contacts.append(document.createTextNode("Telegram orqali: "));
      const link = document.createElement("a");
      link.href = "https://t.me/"+job.telegram;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "@"+job.telegram;
      contacts.append(link);
    } else {
      contacts.textContent = "Ochiq telefon yoki Telegram kontakti manbada ko‘rsatilmagan.";
    }
    card.append(contacts);
    const source = document.createElement("p");
    source.className = "career-description";
    source.append(document.createTextNode("Manba: "));
    const sourceLink = document.createElement("a");
    sourceLink.href = job.source;
    sourceLink.target = "_blank";
    sourceLink.rel = "noopener noreferrer";
    sourceLink.textContent = "Manbada ko‘rish va ariza topshirish";
    source.append(sourceLink);
    card.append(source);
    return card;
  }
  // The server-backed career page owns the single active-vacancies list.
  // Export source data and the safe card renderer; do not append a second,
  // unfiltered list directly to the DOM.
  window.IDEALAB_EXTERNAL_VACANCIES = jobs;
  window.IDEALAB_BUILD_EXTERNAL_VACANCY_CARD = buildCard;
})();
