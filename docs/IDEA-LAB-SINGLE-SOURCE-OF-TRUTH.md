# IDEA LAB — Yagona loyiha nazorat markazi

Oxirgi tekshiruv: 2026-12-17

Bu hujjat asosiy sayt, faol integratsiya branchi, preview, CI va chiqarish to‘siqlarining yagona qaydidir.

## 1. Versiyalar

| Maqsad | Manba | Holat |
|---|---|---|
| Production manbasi | `main` — `e0303aad355007b29738bce40f0d18ec55185909` | Asosiy saytning hozirgi kod manbasi; Education integratsiyasi hali qo‘shilmagan |
| Faol Education integratsiyasi | `feat/idea-lab-global-foundation` | Yagona faol Education branchi |
| Faol integratsiya PR | [#272](https://github.com/msodiq01/idea-lab/pull/272) | Draft, ochiq; stacked dependency zanjiri sabab hozircha merge qilinmaydi |
| Alohida teacher-profile taqqoslash | [#273](https://github.com/msodiq01/idea-lab/pull/273) | Park qilingan; parallel implementatsiya sifatida ishlatilmaydi |

## 2. Oxirgi tekshirilgan integratsiya snapshoti

- Kod snapshoti: `f97832c8de24df651328bd0fc3025a0215a2eb61`.
- GitHub taqqoslash: `main`dan 691 commit oldinda, 0 commit ortda; umumiy diff 82 fayl. Merge-base — hozirgi `main` SHA.
- Exact-head CI run [#50027942062](https://github.com/msodiq01/idea-lab/actions/runs/50027942062): uchala job PASS.
  - Node regression tests: PASS.
  - Edge Function type-check: PASS.
  - Disposable PostgreSQL Education catalogue/RLS/grants integration: PASS.
- Exact-head Vercel Preview: [ochish](https://idea-lab-preview-erw3ulmt2-msodiq01.vercel.app) — READY.
- Preview aynan yuqoridagi SHA uchun yaratilgan.

CI va preview branchdagi kodni tekshiradi. Ular production deploy, staging migratsiyasi, login bilan browser QA yoki ommaviy profil/video e’lon qilinganini anglatmaydi.

## 3. Education qamrovi

Faol branchda quyidagi asosiy qismlar mavjud:
- Ommaviy Education kirish sahifasi va fan katalogi.
- O‘qituvchi kabineti, profil sozlamalari va moderator ko‘rib chiqish oqimi.
- O‘quvchi kabineti, darslar va arizalar.
- Tasdiqlangan o‘qituvchilar katalogi va ommaviy profil proyeksiyasi.
- Bepul sinov darsini bron qilish va dars vaqtini kelishish.
- O‘qituvchi–o‘quvchi shaxsiy xabarlari va o‘qilmagan xabarlar soni.
- Kirish videosi uchun rozilik, provider allowlist va avtomatik tasdiqlash oqimi.
- Global vaqt zonalari va server tomonidagi jadval tekshiruvlari.

Bu funksiyalarning production’da ishlashi hali tasdiqlanmagan. Ommaviy katalog faqat moderator tasdig‘i, o‘qituvchi roziligi va publish shartlari bajarilganda ma’lumot ko‘rsatishi kerak.

## 4. Ochiq PR va yo‘nalishlar

- Education asosiy zanjiri: #254–#272. Zanjir bog‘langan; alohida PR’larni tartibsiz merge qilish mumkin emas.
- #273: #272 bilan qiyoslangan, alohida teacher-profile sahifasi takroriy manba bo‘lishi mumkin; hozircha port qilinmaydi.
- LiveKit: #247–#253. Education kabinetlari va marketplace barqarorlashgandan keyin alohida bosqich.
- Career PR’lari Education ishiga aralashtirilmaydi.
- To‘liq PR inventari: [IDEA-LAB-OPEN-PR-INVENTORY.md](IDEA-LAB-OPEN-PR-INVENTORY.md).

## 5. Chiqarishdan oldingi to‘siqlar

1. Staging Supabase’da quyidagi migratsiyalar hali qo‘llanmagan:
   - `20261213100000_idea_lab_education_request_teacher_name_snapshot.sql`
   - `20261214130000_idea_lab_education_expire_stale_time_proposals.sql`
   - `20261217100000_idea_lab_education_private_messaging.sql`
   - `20261217110000_idea_lab_education_unread_message_count.sql`
   - `20261217120000_idea_lab_education_teacher_intro_auto_approval.sql`
2. Authenticated browser QA — o‘qituvchi va o‘quvchi alohida test akkauntlari bilan — hali to‘liq bajarilmagan.
3. Mobil ekranlar bo‘yicha yakuniy qo‘lda tekshiruv qaydi yo‘q.
4. Teacher public profile va foydalanuvchi yuborgan YouTube videosi ommaga chiqqani tasdiqlanmagan.
5. Moderator vakolati va real to‘lov/pul yechish oqimi faollashtirilmagan.
6. Production `main`ga birlashtirish va deploy bajarilmagan.

## 6. Yagona ish tartibi

1. Education bo‘yicha yangi kod faqat `feat/idea-lab-global-foundation` branchida.
2. Yangi parallel feature branch yoki preview ochilmaydi.
3. Har bir kod o‘zgarishi uchun CI va bitta Vercel preview tekshiriladi.
4. Hujjat-only yangilanishlar ham shu nazorat markazida qayd etiladi.
5. Eski branchlardan faqat aniq farq va bog‘liqlik tekshirilgandan keyin kod olinadi.
6. Production va staging ma’lumotlariga ta’sir qiladigan ishlar alohida ruxsatsiz bajarilmaydi.
7. Release gate’lar yopilmaguncha PR Draft holatida qoladi.

## 7. Keyingi amaliy ketma-ketlik

1. Education PR zanjirini bitta release nomzodiga aylantirish strategiyasini yakunlash.
2. Staging migratsiyalarining tartibi va old shartlarini faqat read-only tekshirish.
3. Alohida o‘qituvchi va o‘quvchi test akkauntlari bilan browser QA.
4. Mobil va desktop oqimlarini tekshirish, xatolarni tuzatish.
5. Barcha gate’lar bajarilgach, yagona release PR’ni main’ga chiqarish rejasini tasdiqlash.
6. Faqat yakuniy tasdiqdan keyin production release.

---

**Asosiy qoida:** IDEA LAB Education — bitta faol branch, bitta preview, bitta nazorat hujjati.