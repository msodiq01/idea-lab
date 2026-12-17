# IDEA LAB — Yagona loyiha nazorat markazi

Oxirgi inventarizatsiya: 2026-12-17

Bu hujjat IDEA LAB bo‘yicha qaysi versiya asosiy, qaysi branch faol va nimalar hali chiqarilmaganini bitta joyda qayd etadi. Har bir yangi ish boshlanishidan oldin shu hujjat yangilanadi.

## 1. Versiyalar

| Maqsad | Manba | Holat |
|---|---|---|
| Ishlab turgan asosiy kod | `main` — `e0303aad355007b29738bce40f0d18ec55185909` | Production manbasi; GitHub Pages workflow muvaffaqiyatli. 2026-12-08 holati |
| Faol integratsiya nomzodi | `feat/idea-lab-global-foundation` — `32a667af046141a4b6fc299aa7e21369b23812e6` | Education bo‘yicha yagona faol ish yo‘nalishi |
| Faol integratsiya PR | [#272](https://github.com/msodiq01/idea-lab/pull/272) | Draft; hali main’ga qo‘shilmagan |
| Alohida teacher profile preview | [#273](https://github.com/msodiq01/idea-lab/pull/273) | Park qilingan; yangi parallel ish boshlash uchun ishlatilmaydi |

## 2. Faol integratsiya nomzodi tekshiruvi

- CI run: [50025398187](https://github.com/msodiq01/idea-lab/actions/runs/50025398187)
- Node regression tests: PASS
- Disposable PostgreSQL integration: PASS
- Edge Function type-check: PASS
- Vercel Preview: [ochish](https://idea-lab-preview-cg3wbbcmq-msodiq01.vercel.app)
- Preview commit: `32a667af046141a4b6fc299aa7e21369b23812e6`

CI natijalari branch commitiga tegishli. Bu production yoki staging migratsiyalari bajarilganini, login bilan browser QA o‘tkazilganini yoki foydalanuvchi profili ommaga chiqarilganini anglatmaydi.

## 3. Ochiq ishlar inventari

GitHub inventarizatsiyasida 68 ta ochiq PR aniqlandi.

- Education asosiy zanjiri: #254–#272. Bular bir-biriga bog‘langan; mustaqil tartibda merge qilinmaydi.
- Teacher profile preview: #273. #272 bilan bir xil integratsiya zanjirida emas; hozircha alohida saqlanadi.
- LiveKit: #247–#253. Alohida ketma-ketlik; Education asosiy oqimi barqarorlashmaguncha qo‘shilmaydi.
- Career: #154–#168, #193, #205–#206, #240–#241 va boshqa tegishli PRlar. Hozirgi Education ishiga aralashtirilmaydi.
- Dizayn, hujjatlar va eski tajriba branchlari: inventarizatsiya qilinadi; kerakli o‘zgarishlar tanlab olinadi, eskilari avtomatik qo‘shilmaydi.

## 4. Ishlashning yagona qoidasi

1. Yangi Education o‘zgarishlari faqat `feat/idea-lab-global-foundation` branchida qilinadi.
2. Shu ish uchun yangi parallel branch yoki yangi preview ochilmaydi.
3. Har bir o‘zgarish shu branchning bitta Vercel preview’ida tekshiriladi.
4. Har bir yakunlangan funksiya uchun test natijasi va holati shu hujjatda yangilanadi.
5. Boshqa eski branchlardan kod faqat farqi, bog‘liqligi va testlari tekshirilgandan keyin olinadi.
6. `main` — production manbasi bo‘lib qoladi; faol integratsiya branchi production deb ko‘rsatilmaydi.

## 5. Chiqarishdan oldingi to‘siqlar

- Staging Supabase’da bir nechta kerakli Education migratsiyalari hali qo‘llanmagan. Ular avtomatik qo‘llanmaydi.
- Login bilan haqiqiy browser QA to‘liq bajarilmagan.
- Teacher public profile va intro video ommaga e’lon qilingan deb hisoblanmaydi.
- LiveKit alohida integratsiya sifatida turadi.
- Production deploy yoki DB o‘zgarishi alohida aniq ruxsat va yakuniy tekshiruvsiz bajarilmaydi.

## 6. Keyingi ketma-ketlik

1. #272 faol integratsiya branchining ichki funksiyalarini yakunlash va testlash.
2. #273 dagi kerakli farqlarni #272 bilan solishtirish; takroriy yoki eskirgan kodni ko‘chirmaslik.
3. Education PR zanjirini bitta release nomzodiga tartiblash.
4. Staging migratsiya holatini alohida tekshirish va ruxsatli jarayon bilan yuritish.
5. Authenticated browser QA va mobil tekshiruv.
6. Faqat barcha release gate’lar bajarilgach main’ga birlashtirish va production chiqarish.

---
**Asosiy qoida:** yangi ishlar bitta faol integratsiya branchida, bitta preview’da va shu nazorat hujjati orqali yuritiladi.
