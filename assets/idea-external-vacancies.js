/* IDEA LAB — 10 externally sourced vacancies across Uzbekistan.
 * Source pages checked on 03 Dec 2026; salary and experience are shown only where listed.
 * External listings are not employer-verified by IDEA LAB; candidates must confirm terms at source.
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
      },
      {
          "title": "Sotuv operatori",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri · Chilonzor",
          "pay": "3 000 000–5 000 000 so‘m + KPI / oy",
          "schedule": "09:00–18:00 yoki 10:00–19:00 · 6/1",
          "experience": "Kamida 6 oy",
          "company": "Najot ta’lim o‘quv markazi",
          "date": "03.12.2026",
          "details": "Mijozlar bilan ishlash, sotuv texnikalari va CRM. O‘zbek tilida erkin muloqot, ingliz yoki rus tilidan biri, Bitrix24 yoki AmoCRM ko‘nikmalari afzal.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14628-sotuv-operatori"
      },
      {
          "title": "Yetkazib beruvchilar bilan ishlash menejeri",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Tajriba talab qilinmaydi",
          "company": "THE ONE (Terra Pro)",
          "date": "03.12.2026",
          "details": "Xitoy tilini biladigan nomzodlar uchun. Yetkazib beruvchilar bilan muzokara, namunalar, muddatlar va yetkazib berish jarayonlarini muvofiqlashtirish.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14640-menedjer-po-rabote-s-postavshikami"
      },
      {
          "title": "Tibbiy vakil",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Manbada ko‘rsatilmagan",
          "company": "SETONDA",
          "date": "03.12.2026",
          "details": "Tibbiy yoki farmatsevtik oliy ma’lumot talab qilinadi. Kompaniya preparatlarini tibbiyot muassasalari va dorixonalarda tanishtirish; o‘zbek va rus tillarini bilish.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14641-meditsinskiy-predstavitel"
      },
      {
          "title": "Marketing bo‘limi yordamchisi",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Manbada ko‘rsatilmagan",
          "company": "ZEROMAX PLAST",
          "date": "03.12.2026",
          "details": "Mahsulotlar haqida mijozlarga ma’lumot berish, savollarga javob qaytarish, ijtimoiy tarmoqlar uchun kontent tayyorlash va video suratga olish jarayonida yordam berish.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14651-marketing-bolimi-yordamchisi"
      },
      {
          "title": "Ombor mudiri",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Manbada ko‘rsatilmagan",
          "company": "IFOR TOYS",
          "date": "03.12.2026",
          "details": "Ombor va ta’minot faoliyatini boshqarish. Batafsil vazifalar va malaka talablari asl e’londa ko‘rsatilgan.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14654-ombor-mudiri"
      },
      {
          "title": "Sotuv menejeri",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Manbada ko‘rsatilmagan",
          "company": "Текстиль Style",
          "date": "03.12.2026",
          "details": "Mijozlar bilan savdo jarayonida ishlash. Microsoft Excel, Word, bulutli servislar va 1C bo‘yicha ko‘nikmalar e’londa qayd etilgan.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14657-menedjer-po-prodajam"
      },
      {
          "title": "Qurilish muhandisi / prorab",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Kamida 5 yil",
          "company": "PD ESTATES",
          "date": "03.12.2026",
          "details": "Sanoat va fuqarolik qurilishida kamida 5 yillik tajriba hamda qurilish muhandisligi bo‘yicha bakalavr yoki magistr darajasi talab qilinadi.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14659-injener-stroitel-prorab"
      },
      {
          "title": "Sotuvchi-maslahatchi",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Manbada ko‘rsatilmagan",
          "company": "Miko retail",
          "date": "03.12.2026",
          "details": "Xaridorlarga mahsulot tanlashda maslahat berish va savdo zalidagi tartibni saqlash. O‘zbek va rus tillarida muloqot qila olish talab etiladi.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14661-prodavets-konsultant"
      },
      {
          "title": "Ombor mudiri",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Kamida 3 yil",
          "company": "NRG-BI",
          "date": "03.12.2026",
          "details": "Qurilish sohasidagi ombor faoliyatini boshqarish. O‘rta maxsus yoki oliy ma’lumot va ombor mudiri sifatida kamida 3 yillik tajriba talab qilinadi.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14662-zaveduyushiy-skladom"
      },
      {
          "title": "Kompyuter operatori",
          "region": "Toshkent shahri",
          "place": "Toshkent shahri",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Manbada ko‘rsatilmagan",
          "experience": "Manbada ko‘rsatilmagan",
          "company": "AZIMUTH (TECHNOLOGIES OF REAL TIME)",
          "date": "03.12.2026",
          "details": "Kompyuterdan ishonchli foydalanish, Excel va Word dasturlarini bilish talab qilinadi.",
          "contacts": [],
          "source": "https://ish-market.uz/vakansiya/14610-operator-pk"
      },
      {
          "title": "Shifokor transfuziolog",
          "region": "Toshkent viloyati",
          "place": "Nurafshon shahri",
          "pay": "4 300 000 so‘m / oy",
          "schedule": "Dushanba–juma",
          "experience": "Tajriba talab qilinmaydi",
          "company": "Nurafshon shahar tibbiyot birlashmasi · Qon banki",
          "date": "Arizalar: 29.11.2026–08.12.2026",
          "details": "Transfuziologiya yoki davolash ishi bo‘yicha oliy ma’lumot talab qilinadi. Sog‘liqni saqlash qonunchiligi va vazirlik buyruqlarini bilish zarur.",
          "contacts": [],
          "source": "https://uzbekai.com/ish/159140.html?l=en"
      },
      {
          "title": "Patronaj doya",
          "region": "Toshkent viloyati",
          "place": "Bo‘stonliq tumani",
          "pay": "1 900 000 so‘m / oy",
          "schedule": "Dushanba–juma · 08:00–16:12",
          "experience": "Tajriba talab qilinmaydi",
          "company": "Bo‘stonliq tuman tibbiyot birlashmasi · 12-son qishloq oilaviy poliklinikasi",
          "date": "Arizalar: 29.11.2026–08.12.2026",
          "details": "Akusherlik ishi bo‘yicha o‘rta maxsus ma’lumot talab qilinadi. Tibbiy diagnostika uskunalari va sog‘liqni saqlash me’yorlarini bilish zarur.",
          "contacts": [],
          "source": "https://uzbekai.com/ish/158054.html?l=en"
      },
      {
          "title": "Boshliqning hududlarni kompleks iqtisodiy rivojlantirish bo‘yicha birinchi o‘rinbosari",
          "region": "Andijon viloyati",
          "place": "Shahrixon tumani",
          "pay": "4 300 000 so‘m / oy",
          "schedule": "Manbada batafsil ko‘rsatilmagan",
          "experience": "Kamida 4 yil, shundan 1 yil rahbarlik",
          "company": "Shahrixon tuman Iqtisodiyot va moliya bo‘limi",
          "date": "Arizalar: 29.11.2026–08.12.2026",
          "details": "Iqtisod yo‘nalishida oliy ma’lumot, moliya/iqtisod/soliq/bank sohasida tajriba, Word, Excel, PowerPoint hamda DMBAT va UzASBO dasturlarini bilish talab etiladi.",
          "contacts": [],
          "source": "https://uzbekai.com/ish/159137.html?l=en"
      },
      {
          "title": "Tibbiy statist",
          "region": "Toshkent shahri",
          "place": "Mirzo Ulug‘bek tumani",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Har kunlik",
          "experience": "1 yil",
          "company": "Toshkent shahar 7-son klinik shifoxonasi · Yordamchi bo‘lim",
          "date": "Arizalar: 29.11.2026–08.12.2026",
          "details": "Kompyuter savodxonligi va rus tilini bilish talab qilinadi. Shifoxona ichki tartib-qoidalariga rioya qilish va mutaxassislik bilimlariga ega bo‘lish zarur.",
          "contacts": [],
          "source": "https://uzbekai.com/ish/159139.html?l=en"
      },
      {
          "title": "Tibbiy brigada doyasi",
          "region": "Toshkent shahri",
          "place": "Chilonzor tumani",
          "pay": "2 500 000 so‘m / oy",
          "schedule": "Manbada batafsil ko‘rsatilmagan",
          "experience": "Tajriba talab qilinmaydi",
          "company": "Chilonzor tumani 37-son oilaviy poliklinikasi",
          "date": "Arizalar: 29.11.2026–08.12.2026",
          "details": "Akusherlik ishi bo‘yicha o‘rta maxsus tibbiy ma’lumot talab qilinadi. Birlamchi tibbiy yordam va patronaj vazifalari mavjud.",
          "contacts": [],
          "source": "https://uzbekai.com/ish/158083.html?l=en"
      },
      {
          "title": "Oilaviy shifokor",
          "region": "Qoraqalpog‘iston Respublikasi",
          "place": "To‘rtko‘l tumani",
          "pay": "Manbada ko‘rsatilmagan",
          "schedule": "Dushanba–juma · 09:00–17:12",
          "experience": "Tajriba talab qilinmaydi",
          "company": "To‘rtko‘l tumani tibbiyot birlashmasi · 2-ko‘p tarmoqli poliklinika",
          "date": "Arizalar: 29.11.2026–08.12.2026",
          "details": "Davolash ishi, pediatriya yoki umumiy amaliyot shifokorligi bo‘yicha oliy tibbiy ma’lumot talab qilinadi.",
          "contacts": [],
          "source": "https://uzbekai.com/ish/159136.html?l=en"
      },
      {
          "title": "Oilaviy shifokor",
          "region": "Surxondaryo viloyati",
          "place": "Sho‘rchi tumani",
          "pay": "4 600 000 so‘m / oy",
          "schedule": "Normal ish vaqti",
          "experience": "Tajriba talab qilinmaydi",
          "company": "Sho‘rchi tuman tibbiyot birlashmasi · 91-son qishloq oilaviy poliklinikasi",
          "date": "Arizalar: 29.11.2026–08.12.2026",
          "details": "Oilaviy shifokor yoki umumiy amaliyot shifokori mutaxassisligi talab qilinadi.",
          "contacts": [],
          "source": "https://uzbekai.com/ish/158033.html?l=en"
      },
      {
        "title": "Bo‘lim mudiri",
        "region": "Buxoro viloyati",
        "place": "Buxoro shahri",
        "pay": "4 100 000 so‘m / oy",
        "schedule": "08:00–17:12",
        "experience": "1 yil",
        "company": "Buxoro shahar sanitariya-epidemiologik osoyishtalik va jamoat salomatligi bo‘limi",
        "date": "Arizalar: 01.12.2026–10.12.2026",
        "details": "Dezinfeksiya tadbirlari bo‘limi. Tibbiy profilaktika yo‘nalishida diplom talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159482.html"
      },
      {
        "title": "Oilaviy shifokor",
        "region": "Buxoro viloyati",
        "place": "Romitan tumani · Gazli shahri",
        "pay": "4 000 000 so‘m / oy",
        "schedule": "Dushanba–shanba · 08:00–15:00",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Gazli shahar kasalxonasi · Poliklinika",
        "date": "Arizalar: 01.12.2026–10.12.2026",
        "details": "Oliy ma’lumot va oilaviy shifokor mutaxassisligi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159446.html"
      },
      {
        "title": "Sanitariya yoki epidemiolog vrachi",
        "region": "Buxoro viloyati",
        "place": "Buxoro tumani",
        "pay": "3 300 000 so‘m / oy · 0,5 stavka",
        "schedule": "Dushanba–juma · 08:00–16:00",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Buxoro tumani sanitariya-epidemiologik osoyishtalik va jamoat salomatligi bo‘limi",
        "date": "Arizalar: 01.12.2026–10.12.2026",
        "details": "Oliy ma’lumot talab qilinadi. Vazifa: ichki mehnat tartib-qoidalariga rioya qilish.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159364.html"
      },
      {
        "title": "Qorovul MFY hokim yordamchisi vazifasini bajaruvchi",
        "region": "Buxoro viloyati",
        "place": "Jondor tumani · Qorovul MFY",
        "pay": "6 000 000 so‘m / oy",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "Kamida 5 yil",
        "company": "Jondor tuman hokimligi",
        "date": "Arizalar: 01.12.2026–05.12.2026",
        "details": "Iqtisodiyot, moliya, soliq, bank, buxgalteriya yoki biznes boshqaruvi bo‘yicha oliy ma’lumot va tegishli boshqaruv/tadbirkorlik tajribasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159436.html"
      },
      {
        "title": "Xumdonak MFY hokim yordamchisi vazifasini bajaruvchi",
        "region": "Buxoro viloyati",
        "place": "Jondor tumani · Xumdonak MFY",
        "pay": "6 000 000 so‘m / oy",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "Kamida 5 yil",
        "company": "Jondor tuman hokimligi",
        "date": "Arizalar: 01.12.2026–05.12.2026",
        "details": "Iqtisodiyot, moliya, soliq, bank, buxgalteriya yoki biznes boshqaruvi bo‘yicha oliy ma’lumot va tegishli boshqaruv/tadbirkorlik tajribasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159435.html"
      },
      {
        "title": "Zarafshon MFY hokim yordamchisi vazifasini bajaruvchi",
        "region": "Buxoro viloyati",
        "place": "Jondor tumani · Zarafshon MFY",
        "pay": "6 000 000 so‘m / oy",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "Kamida 5 yil",
        "company": "Jondor tuman hokimligi",
        "date": "Arizalar: 01.12.2026–05.12.2026",
        "details": "Iqtisodiyot, moliya, soliq, bank, buxgalteriya yoki biznes boshqaruvi bo‘yicha oliy ma’lumot va tegishli boshqaruv/tadbirkorlik tajribasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159432.html"
      },
      {
        "title": "Darveshi MFY hokim yordamchisi vazifasini bajaruvchi",
        "region": "Buxoro viloyati",
        "place": "Jondor tumani · Darveshi MFY",
        "pay": "6 000 000 so‘m / oy",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "Kamida 5 yil",
        "company": "Jondor tuman hokimligi",
        "date": "Arizalar: 01.12.2026–05.12.2026",
        "details": "Iqtisodiyot, moliya, soliq, bank, buxgalteriya yoki biznes boshqaruvi bo‘yicha oliy ma’lumot va tegishli boshqaruv/tadbirkorlik tajribasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159431.html"
      },
      {
        "title": "Qozikenti MFY hokim yordamchisi vazifasini bajaruvchi",
        "region": "Buxoro viloyati",
        "place": "Jondor tumani · Qozikenti MFY",
        "pay": "6 000 000 so‘m / oy",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "Kamida 5 yil",
        "company": "Jondor tuman hokimligi",
        "date": "Arizalar: 01.12.2026–05.12.2026",
        "details": "Iqtisodiyot, moliya, soliq, bank, buxgalteriya yoki biznes boshqaruvi bo‘yicha oliy ma’lumot va tegishli boshqaruv/tadbirkorlik tajribasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159424.html"
      },
      {
        "title": "Rentgenolog vrachi",
        "region": "Buxoro viloyati",
        "place": "Buxoro shahri",
        "pay": "3 300 000 so‘m / oy",
        "schedule": "08:00–14:00",
        "experience": "Kamida 1 yil",
        "company": "Buxoro shahar tibbiyot birlashmasi · 11-son oilaviy poliklinika",
        "date": "Arizalar: 01.12.2026–05.12.2026",
        "details": "Oliy ma’lumot, rentgenologiya bo‘yicha ixtisoslashtirish sertifikati va davolash-profilaktika muassasasida kamida 1 yillik tajriba talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159508.html"
      },
      {
        "title": "Sanitariya vrachi yordamchisi",
        "region": "Namangan viloyati",
        "place": "Davlatobod tumani",
        "pay": "2 800 000 so‘m / oy",
        "schedule": "Manbada ko‘rsatilmagan",
        "experience": "1 yil",
        "company": "Davlatobod tumani sanitariya-epidemiologik osoyishtalik va jamoat salomatligi bo‘limi",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Oliy ma’lumot, tibbiy profilaktika yo‘nalishi bo‘yicha mutaxassislik, Word, Excel, PowerPoint va elektron tizimlarda ishlash ko‘nikmasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159198.html"
      },
      {
        "title": "Akusher-ginekolog shifokori",
        "region": "Namangan viloyati",
        "place": "Namangan shahri",
        "pay": "2 500 000 so‘m / oy",
        "schedule": "Manbada ko‘rsatilmagan",
        "experience": "2 yil",
        "company": "Namangan shahar 4-oila poliklinikasi",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Akusher-ginekologiya bo‘yicha oliy tibbiy ma’lumot va tajriba talab qilinadi. Lavozim vazifalari va bo‘lim ishini tashkil etish majburiyatlari manbada berilgan.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/154162.html"
      },
      {
        "title": "Tibbiy psixolog",
        "region": "Namangan viloyati",
        "place": "Yangiqo‘rg‘on tumani",
        "pay": "3 300 000 so‘m / oy",
        "schedule": "Har kuni",
        "experience": "Tajriba talab etilmaydi",
        "company": "Yangiqo‘rg‘on tuman tibbiyot birlashmasi · Ko‘p tarmoqli markaziy poliklinika",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Oliy ma’lumot, davlat tilini mukammal bilish va kompyuterdan foydalanish ko‘nikmasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/153993.html"
      },
      {
        "title": "Bosh vrach",
        "region": "Namangan viloyati",
        "place": "Norin tumani",
        "pay": "3 600 000 so‘m / oy",
        "schedule": "Haftasiga 6 ish kuni",
        "experience": "5 yil",
        "company": "Norin tumani sanitariya-epidemiologik osoyishtalik va jamoat salomatligi bo‘limi",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Oliy ma’lumot va 5 yillik ish tajribasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/153992.html"
      },
      {
        "title": "KTMP kunduzgi statsionar vrach",
        "region": "Namangan viloyati",
        "place": "Pop tumani",
        "pay": "3 600 000 so‘m / oy",
        "schedule": "5 kunlik ish rejimi",
        "experience": "Tajriba talab etilmaydi",
        "company": "Pop tumani tibbiyot birlashmasi · Ko‘p tarmoqli markaziy poliklinika",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Oliy tibbiy ma’lumot, davlat tilini bilish va kompyuter savodxonligi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/151975.html"
      },
      {
        "title": "Navbatchi vrach-neonatolog",
        "region": "Namangan viloyati",
        "place": "Namangan shahri",
        "pay": "3 500 000 so‘m / oy · 0,5 stavka",
        "schedule": "Dushanba–juma",
        "experience": "Tajriba talab etilmaydi",
        "company": "Respublika ixtisoslashtirilgan Ona va bola salomatligi ilmiy-amaliy tibbiyot markazi Namangan viloyat filiali",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Neonatologiya bo‘yicha birlamchi ixtisoslashtirish guvohnomasi yoki klinik ordinatura talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/151888.html"
      },
      {
        "title": "Immunolog",
        "region": "Namangan viloyati",
        "place": "Namangan shahri",
        "pay": "3 300 000 so‘m / oy",
        "schedule": "08:00–14:00 · Yakshanba dam olish",
        "experience": "2 yil",
        "company": "Namangan shahar 14-oila poliklinikasi",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Oliy tibbiy ma’lumot, davolash-profilaktika muassasasida tajriba, davlat tili va kompyuter savodxonligi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/146492.html"
      },
      {
        "title": "Reanimatsiya shifokori",
        "region": "Namangan viloyati",
        "place": "Chortoq tumani",
        "pay": "4 500 000 so‘m / oy",
        "schedule": "5 kunlik ish kuni",
        "experience": "3 yil",
        "company": "Chortoq tuman tibbiyot birlashmasi",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Oliy ma’lumot, reanimatsion shifokor mutaxassisligi, so‘nggi 3 yil ichida malaka oshirish va davlat tilini bilish talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/138150.html"
      },
      {
        "title": "Ftiziatr vrach",
        "region": "Namangan viloyati",
        "place": "Yangiqo‘rg‘on tumani",
        "pay": "5 400 000 so‘m / oy",
        "schedule": "Har kuni",
        "experience": "Tajriba talab etilmaydi",
        "company": "Yangiqo‘rg‘on tuman tibbiyot birlashmasi · Silga qarshi kurash dispanseri",
        "date": "Arizalar: 30.11.2026–09.12.2026",
        "details": "Oliy ma’lumotli ftiziatr mutaxassisligi, davlat tilini bilish va kompyuter savodxonligi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/138147.html"
      },
      {
        "title": "Sanitariya vrachi",
        "region": "Farg‘ona viloyati",
        "place": "Farg‘ona shahri",
        "pay": "3 800 000 so‘m / oy",
        "schedule": "Dushanba–juma · 08:00–16:12",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Farg‘ona viloyat sanitariya-epidemiologik osoyishtalik va jamoat salomatligi boshqarmasi · Kommunal gigiyena bo‘limi",
        "date": "Arizalar: 03.12.2026–07.12.2026",
        "details": "Oliy bakalavr ma’lumoti va Word, Excel, PowerPoint kabi dasturlarda ishlash ko‘nikmasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/160157.html?l=ru"
      },
      {
        "title": "Fuqarolar murojaatlari bilan ishlash bo‘limi bosh mutaxassisi",
        "region": "Navoiy viloyati",
        "place": "Navoiy shahri",
        "pay": "2 600 000 so‘m / oy",
        "schedule": "Dushanba–juma",
        "experience": "1 yil",
        "company": "Respublika tez tibbiy yordam markazi Navoiy viloyat filiali",
        "date": "Arizalar: 02.12.2026–06.12.2026",
        "details": "Fuqarolar murojaatlarini qabul qilish, ro‘yxatga olish, tahlil va hisobotlarni tayyorlash. Oliy ma’lumot, tibbiyot yoki ijtimoiy sohada tajriba, AKT va o‘zbek tilini mukammal bilish talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159797.html"
      },
      {
        "title": "Xotin-qizlar faoli — Chuya MFY",
        "region": "Navoiy viloyati",
        "place": "Nurota tumani · Chuya MFY",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "1 yil",
        "company": "Nurota tumani hokimligi · Oila va xotin-qizlar kompleksi",
        "date": "Arizalar: 02.12.2026–06.12.2026",
        "details": "Oliy ma’lumot afzal. Mahalladagi xotin-qizlar muammolarini o‘rganish, takliflar tayyorlash, Word, Excel va PowerPoint bilan ishlash ko‘nikmalari talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159786.html"
      },
      {
        "title": "Xotin-qizlar faoli — Yangiobod MFY",
        "region": "Navoiy viloyati",
        "place": "Karmana tumani · Yangiobod MFY",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "1 yil",
        "company": "Karmana tumani hokimligi · Oila va xotin-qizlar kompleksi",
        "date": "Arizalar: 02.12.2026–06.12.2026",
        "details": "Oliy ma’lumot, soha bo‘yicha xabardorlik, huquqiy hujjatlarni bilish va zamonaviy axborot texnologiyalaridan foydalanish ko‘nikmalari talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159705.html"
      },
      {
        "title": "Funksional diagnostika vrachi",
        "region": "Navoiy viloyati",
        "place": "Navoiy shahri",
        "pay": "3 800 000 so‘m / oy",
        "schedule": "5 kunlik ish rejimi",
        "experience": "2 yil",
        "company": "Respublika ixtisoslashtirilgan onkologiya va radiologiya ilmiy-amaliy tibbiyot markazi · Navoiy filiali",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Oliy ma’lumot va diagnostika vrachi mutaxassisligi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159686.html"
      },
      {
        "title": "Ma’naviy-ma’rifiy ishlar bo‘yicha maslahatchi",
        "region": "Navoiy viloyati",
        "place": "Qiziltepa tumani",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "3 yil",
        "company": "Qiziltepa tumani hokimligi",
        "date": "Arizalar: 02.12.2026–06.12.2026",
        "details": "Filologiya (o‘zbek tili) yoki jurnalistika bo‘yicha oliy ma’lumot ustuvor. Davlat tili, huquqiy hujjatlar va Microsoft Office dasturlarini bilish talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159676.html"
      },
      {
        "title": "Oilaviy shifokor",
        "region": "Navoiy viloyati",
        "place": "Navbahor tumani",
        "pay": "4 800 000 so‘m / oy",
        "schedule": "Dushanba–juma · 08:00–16:00",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Navbahor tuman tibbiyot birlashmasi · Ko‘p tarmoqli markaziy poliklinika",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Oliy tibbiy ta’lim muassasasini tugatganlik diplomi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/156136.html"
      },
      {
        "title": "39-son oilaviy poliklinika mudiri",
        "region": "Navoiy viloyati",
        "place": "Qiziltepa tumani · Xomrabot OSHP",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "08:00–16:00",
        "experience": "3 yil",
        "company": "Qiziltepa tuman tibbiyot birlashmasi",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Oliy tibbiy ma’lumot, Sog‘liqni saqlash vazirligi qonun va qarorlarini bilish hamda tibbiy hujjatlarni yuritish ko‘nikmasi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/131180.html"
      },
      {
        "title": "Yetakchi mutaxassis",
        "region": "Navoiy viloyati",
        "place": "Navoiy shahri",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "09:00–18:00",
        "experience": "1 yil",
        "company": "Navoiy viloyati Iqtisodiyot va moliya bosh boshqarmasi · Sanoatni rivojlantirish yig‘ma bo‘limi",
        "date": "Arizalar: 01.12.2026–05.12.2026",
        "details": "Iqtisodiyot va moliya yo‘nalishida oliy ma’lumot, hududning iqtisodiy-moliyaviy holati va tegishli me’yoriy hujjatlarni bilish talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159600.html"
      },
      {
        "title": "Bosh mutaxassis — axborot texnologiyalari",
        "region": "Navoiy viloyati",
        "place": "Navoiy shahri",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "Dushanba–juma · 08:00–17:00",
        "experience": "4 yil",
        "company": "Quyi Zarafshon irrigatsiya tizimlari havza boshqarmasi · IT va raqamli texnologiyalar bo‘limi",
        "date": "Arizalar: 01.12.2026–05.12.2026",
        "details": "Oliy ma’lumot, axborot tizimlari, axborot xavfsizligi, kompyuter injiniringi, dasturiy injiniring yoki tegishli IT yo‘nalishi va davlat tashkilotida kamida 4 yillik tajriba talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159629.html"
      },
      {
        "title": "TTYo chaqiruv brigadasi navbatchi feldsheri (hamshirasi)",
        "region": "Jizzax viloyati",
        "place": "Zomin tumani",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "Smenali",
        "experience": "Kamida 1 yil",
        "company": "Respublika tez tibbiy yordam markazi Jizzax viloyati filiali · Zomin tuman tez tibbiy yordam bo‘limi",
        "date": "Arizalar: 02.12.2026–06.12.2026",
        "details": "Lavozim yo‘riqnomasi bo‘yicha feldsherlik yoki hamshiralik vazifalari.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159673.html"
      },
      {
        "title": "TTYo shifokor",
        "region": "Andijon viloyati",
        "place": "Andijon shahri",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "Ish grafigi asosida",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Respublika tez tibbiy yordam markazi Andijon viloyati filiali",
        "date": "Arizalar: 02.12.2026–06.12.2026",
        "details": "Davolash ishi yo‘nalishida oliy tibbiy ma’lumot talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159692.html?l=en"
      },
      {
        "title": "Oilaviy shifokor — Ittifoq OSHP",
        "region": "Andijon viloyati",
        "place": "Xo‘jaobod tumani",
        "pay": "Manbada ko‘rsatilmagan · 0,5 stavka",
        "schedule": "Normal ish vaqti",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Xo‘jaobod tuman tibbiyot birlashmasi",
        "date": "Arizalar: 03.12.2026–07.12.2026",
        "details": "Davolash ishi yoki pediatriya yo‘nalishida bakalavr diplomi, EKG tahlili va birlamchi skrining ko‘nikmalari talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/160171.html"
      },
      {
        "title": "Oilaviy shifokor — 8-oilaviy poliklinika",
        "region": "Andijon viloyati",
        "place": "Andijon shahri",
        "pay": "Manbada ko‘rsatilmagan · 0,5 stavka",
        "schedule": "Dushanba–juma · 08:00–12:00",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Andijon shahar 8-oilaviy poliklinikasi",
        "date": "Arizalar: 03.12.2026–07.12.2026",
        "details": "Davolash ishi yoki pediatriya yo‘nalishida oliy tibbiy ma’lumot talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/160053.html"
      },
      {
        "title": "Kompleks ijtimoiy xizmat xodimi — 8-hudud Galabaqqollik MFY",
        "region": "Farg‘ona viloyati",
        "place": "Qo‘qon shahri · Galabaqqollik MFY",
        "pay": "5 400 000 so‘m / oy",
        "schedule": "Manbada ko‘rsatilmagan",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Ijtimoiy himoya milliy agentligi Farg‘ona viloyati boshqarmasi · Qo‘qon shahar Inson markazi",
        "date": "Arizalar: 03.12.2026–07.12.2026",
        "details": "Ijtimoiy ish va xizmat ko‘rsatish bo‘yicha bilim, muloqot, jamoada ishlash va Microsoft Office ko‘nikmalari talab qilinadi. Davlat fuqarolik xizmati uchun 18 yoshdan kichiklar qabul qilinmaydi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/160168.html"
      },
      {
        "title": "Kompleks ijtimoiy xizmat xodimi — 22-hudud Do‘stlik MFY",
        "region": "Farg‘ona viloyati",
        "place": "Farg‘ona tumani · Do‘stlik MFY",
        "pay": "5 400 000 so‘m / oy",
        "schedule": "Manbada ko‘rsatilmagan",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Ijtimoiy himoya milliy agentligi Farg‘ona viloyati boshqarmasi · Farg‘ona tumani Inson markazi",
        "date": "Arizalar: 03.12.2026–07.12.2026",
        "details": "Ijtimoiy ish, muloqot, jamoada ishlash va Microsoft Office ko‘nikmalari talab qilinadi. Davlat fuqarolik xizmati uchun 18 yoshdan kichiklar qabul qilinmaydi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/160170.html?l=ru"
      },
      {
        "title": "Kompleks ijtimoiy xizmat xodimi — 23-hudud Yuqori Archa MFY",
        "region": "Farg‘ona viloyati",
        "place": "Farg‘ona tumani · Yuqori Archa MFY",
        "pay": "5 400 000 so‘m / oy",
        "schedule": "Manbada ko‘rsatilmagan",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Ijtimoiy himoya milliy agentligi Farg‘ona viloyati boshqarmasi · Farg‘ona tumani Inson markazi",
        "date": "Arizalar: 03.12.2026–07.12.2026",
        "details": "Ijtimoiy ish, muloqot, jamoada ishlash va Microsoft Office ko‘nikmalari talab qilinadi. Davlat fuqarolik xizmati uchun 18 yoshdan kichiklar qabul qilinmaydi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/160169.html"
      },
      {
        "title": "Xona hamshirasi",
        "region": "Toshkent viloyati",
        "place": "Toshkent tumani",
        "pay": "2 800 000 so‘m / oy",
        "schedule": "Dushanba–shanba · 08:00–14:00",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Respublika ixtisoslashtirilgan onkologiya va radiologiya ilmiy-amaliy tibbiyot markazi · Toshkent viloyati filiali",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Hamshiralik ishi, davolash ishi yoki akusherlik ishi bo‘yicha o‘rta maxsus ma’lumot talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159706.html"
      },
      {
        "title": "Injener gamma-apparat",
        "region": "Toshkent viloyati",
        "place": "Toshkent tumani",
        "pay": "4 300 000 so‘m / oy",
        "schedule": "Dushanba–shanba · 08:00–15:00",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Respublika ixtisoslashtirilgan onkologiya va radiologiya ilmiy-amaliy tibbiyot markazi · Toshkent viloyati filiali",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Davolash ishi yoki pediatriya bo‘yicha oliy ma’lumot hamda onkologiya bo‘yicha internatura yoki ordinatura talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159660.html"
      },
      {
        "title": "Patomorfologiya bo‘limi patagistologi",
        "region": "Toshkent viloyati",
        "place": "Toshkent tumani",
        "pay": "3 800 000 so‘m / oy",
        "schedule": "Dushanba–shanba · 08:00–14:00",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Respublika ixtisoslashtirilgan onkologiya va radiologiya ilmiy-amaliy tibbiyot markazi · Toshkent viloyati filiali",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Klinik laboratoriya diagnostikasi bo‘yicha qayta tayyorlovdan o‘tgan bo‘lishi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159659.html"
      },
      {
        "title": "Yer tuzish va monitoring sho‘basi bosh mutaxassisi",
        "region": "Xorazm viloyati",
        "place": "Urganch shahri",
        "pay": "3 900 000 so‘m / oy",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "1 yil",
        "company": "Xorazm viloyati qishloq xo‘jaligi boshqarmasi · Urganch tuman qishloq xo‘jaligi bo‘limi",
        "date": "Arizalar: 02.12.2026–06.12.2026",
        "details": "Yer tuzish, qishloq xo‘jaligi, geodeziya, kartografiya yoki kadastr yo‘nalishida oliy ma’lumot va AKT ko‘nikmalari talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159767.html?l=ru"
      },
      {
        "title": "Xotin-qizlar faoli — Qos-kol va Jan'a zaman MFY",
        "region": "Qoraqalpog‘iston Respublikasi",
        "place": "Nukus shahri",
        "pay": "Manbada ko‘rsatilmagan",
        "schedule": "Dushanba–juma · 09:00–18:00",
        "experience": "1 yil",
        "company": "Nukus shahar hokimligi · Mahallalardagi xotin-qizlar faollari",
        "date": "Arizalar: 03.12.2026–07.12.2026",
        "details": "Tashkilotchilik, kompyuter va internetdan foydalanish, huquqiy hujjatlarni bilish hamda aholi bilan muloqot ko‘nikmalari talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/160172.html"
      },
      {
        "title": "Tibbiy psixolog",
        "region": "Qashqadaryo viloyati",
        "place": "Qarshi shahri",
        "pay": "3 800 000 so‘m / oy",
        "schedule": "Dushanba–juma · 08:00–15:12",
        "experience": "3 yil",
        "company": "Respublika ixtisoslashtirilgan ruhiy salomatlik ilmiy-amaliy tibbiyot markazi · Qashqadaryo viloyati filiali",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Oliy ma’lumotli va kamida 3 yillik ish tajribasiga ega mutaxassis talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159709.html?l=ru"
      },
      {
        "title": "Davolash ishlari bo‘yicha boshliq o‘rinbosari",
        "region": "Qashqadaryo viloyati",
        "place": "Dehqonobod tumani",
        "pay": "3 700 000 so‘m / oy",
        "schedule": "Tasdiqlangan ish jadvali asosida",
        "experience": "5 yil",
        "company": "Dehqonobod tuman tibbiyot birlashmasi",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Oliy tibbiy ma’lumot, internatura, magistratura yoki klinik ordinatura hamda davolash-profilaktika muassasasida 5 yillik tajriba talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159751.html?l=en"
      },
      {
        "title": "Tez tibbiy yordam chaqiruv brigadasi shifokori — Kitob",
        "region": "Qashqadaryo viloyati",
        "place": "Kitob tumani",
        "pay": "3 800 000 so‘m / oy",
        "schedule": "Grafik asosida",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Respublika tez tibbiy yordam markazi Qashqadaryo viloyati filiali · Kitob tuman stansiyasi",
        "date": "Arizalar: 27.11.2026–06.12.2026",
        "details": "Davolash ishi yoki pediatriya bo‘yicha oliy tibbiy ma’lumot talab qilinadi; tez tibbiy yordam sertifikati ustunlik beradi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/158691.html"
      },
      {
        "title": "Tez tibbiy yordam chaqiruv brigadasi shifokori — Muborak",
        "region": "Qashqadaryo viloyati",
        "place": "Muborak tumani",
        "pay": "4 500 000 so‘m / oy",
        "schedule": "Grafik asosida",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Respublika tez tibbiy yordam markazi Qashqadaryo viloyati filiali · Muborak tuman stansiyasi",
        "date": "Arizalar: 27.11.2026–06.12.2026",
        "details": "Davolash ishi yoki pediatriya bo‘yicha oliy tibbiy ma’lumot talab qilinadi; tez tibbiy yordam sertifikati ustunlik beradi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/158702.html"
      },
      {
        "title": "Ijtimoiy to‘lovlar sho‘basi mudiri",
        "region": "Surxondaryo viloyati",
        "place": "Termiz shahri",
        "pay": "4 700 000 so‘m / oy",
        "schedule": "08:00–17:00",
        "experience": "Kamida 2 yil, shundan agentlik tizimida 1 yil",
        "company": "Ijtimoiy himoya milliy agentligi Surxondaryo viloyati boshqarmasi · Jarqo‘rg‘on tumani Inson markazi",
        "date": "Arizalar: 02.12.2026–06.12.2026",
        "details": "Ijtimoiy ish, iqtisodiyot, moliya, yuridik yoki IT yo‘nalishida mutaxassislik talab qilinadi. Davlat fuqarolik xizmati uchun 18 yoshdan kichiklar qabul qilinmaydi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159757.html?l=cyr"
      },
      {
        "title": "Shoshilinch qabul bo‘limi navbatchi xirurg shifokori",
        "region": "Surxondaryo viloyati",
        "place": "Termiz tumani",
        "pay": "4 000 000 so‘m / oy",
        "schedule": "Navbatchilik grafigi",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Termiz tuman tibbiyot birlashmasi · Shoshilinch tibbiy yordam bo‘limi",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Tibbiyot oliygohini tamomlagan xirurg mutaxassisi talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159743.html"
      },
      {
        "title": "Navbatchi anestiziolog-reanimatolog",
        "region": "Surxondaryo viloyati",
        "place": "Sho‘rchi tumani",
        "pay": "4 600 000 so‘m / oy",
        "schedule": "Tasdiqlangan navbatchilik grafigi",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Sho‘rchi tuman tibbiyot birlashmasi · Tug‘ruqxona bo‘limi",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Oliy ma’lumot va anesteziologiya-reanimatsiya bo‘yicha ixtisoslik talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/158864.html?l=en"
      },
      {
        "title": "Transfuziolog shifokor",
        "region": "Surxondaryo viloyati",
        "place": "Muzrabot tumani",
        "pay": "3 400 000 so‘m / oy",
        "schedule": "Dushanba–shanba · 08:00–15:00",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Muzrabod tuman tibbiyot birlashmasi · Qon quyish bo‘limi",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Transfuziologiya bo‘yicha mutaxassislik, ordinatura, magistratura diplomi yoki internatura sertifikati talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/159710.html?l=en"
      },
      {
        "title": "Oila shifokori",
        "region": "Surxondaryo viloyati",
        "place": "Sherobod tumani · 87-sonli qishloq oilaviy poliklinikasi",
        "pay": "4 000 000 so‘m / oy",
        "schedule": "Manbada ko‘rsatilmagan",
        "experience": "Tajriba talab qilinmaydi",
        "company": "Sherobod tuman tibbiyot birlashmasi",
        "date": "Arizalar: 02.12.2026–11.12.2026",
        "details": "Tibbiyot sohasini tamomlagan shifokor talab qilinadi.",
        "contacts": [],
        "source": "https://uzbekai.com/ish/157377.html"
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
    card.dataset.ilExternalSource = "job-board";
    card.dataset.ilTitle = job.title;
    card.dataset.ilRegion = job.region || "Hudud ko‘rsatilmagan";
    card.dataset.ilDistrict = (job.place.split("·")[1] || "").trim();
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
    sourceLink.textContent = "Vakansiyani manba sahifasida ko‘rish";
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
