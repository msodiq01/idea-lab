# IDEA LAB — Jonli darsxona arxitekturasi

## Maqsad

IDEA LAB Ta’lim va ilm-fan bo‘limida foydalanuvchi boshqa videokonferensiya saytiga yuborilmasdan, IDEA LAB ichida jonli darsga qatnasha olishi kerak. Individual dars, guruh darsi va ochiq ma’ruza bir xil darsxona interfeysidan foydalanadi.

## Hozirgi holat

- `education.html` mavjud; profil kirish darvozasi Supabase Auth va `idea_app.education_profiles` bilan ishlaydi.
- Dars yaratish oynasi hozircha demo; u dars yozuvini saqlamaydi.
- YouTube embed, dars jadvali, qatnashuv yozuvlari va real-time video xonasi hali yo‘q.
- Ushbu hujjat arxitektura bosqichidir; production sxemasi yoki maxfiy kalitlar o‘zgartirilmaydi.

## Tavsiya etilayotgan texnik tuzilma

### 1. Video va audio

LiveKit — dastlabki texnik nomzod. Uning brauzer JavaScript SDK-si video/audio/data oqimlarini mavjud web sahifaga qo‘shishga, LiveKit server esa cloud yoki self-hosted ko‘rinishda ishlashga mo‘ljallangan.

- Frontend: LiveKit browser SDK, IDEA LAB dizaynidagi o‘zimizning darsxona UI.
- Media server: LiveKit Cloud yoki keyinroq o‘zimiz boshqaradigan LiveKit server.
- Kirish tokeni: faqat server tomonda yaratiladi; API secret hech qachon brauzerga yuborilmaydi.
- Supabase Edge Function: foydalanuvchi sessiyasini, darsga yozilganini, dars rolini va ruxsatlarini tekshiradi; so‘ng qisqa muddatli, faqat kerakli xonaga tegishli token beradi.
- Development token server faqat sinov uchun; production uchun ishlatilmaydi.

LiveKit tanlovi yakuniy emas: narx, trafik, server joylashuvi, mobil brauzer sifati va xarajatlar alohida baholanib, egasi tasdiqlaganidan keyin ulanish qilinadi.

### 2. Uchta dars formati

| Format | Ishtirokchilar | Dars qoidasi |
|---|---|---|
| Individual | 1 o‘qituvchi + 1 o‘quvchi | Faqat ro‘yxatdagi ikki ishtirokchi |
| Guruh | 1 o‘qituvchi + belgilangan guruh | O‘qituvchi guruh hajmini belgilaydi |
| Ochiq ma’ruza | 1 yoki bir nechta tasdiqlangan ma’ruzachi + tinglovchilar | Tinglovchilar odatda mikrofon/kamerani o‘qituvchi ruxsati bilan yoqadi |

Barcha formatlar bitta darsxona komponentidan foydalanadi; xona ruxsatlari dars turiga qarab server tomonidan belgilanadi.

### 3. Darsxona interfeysi

- Kamera va mikrofonni yoqish/o‘chirish.
- Kamera/mikrofon qurilmasini tanlash va ulanishdan oldin tekshirish.
- Ekran yoki taqdimotni ulashish.
- Ishtirokchilar ro‘yxati va kim gapirayotganini ko‘rsatish.
- Dars chati va savol-javob.
- O‘qituvchi uchun qatnashuvchilarni boshqarish, mikrofonni cheklash va darsni tugatish.
- Ulanish sifati, qayta ulanish va xatolik holatlari.
- Telefon ekraniga mos, klaviatura bilan boshqariladigan interfeys.

### 4. YouTube namunaviy darslari

- O‘qituvchi YouTube video havolasini profilidan qo‘shadi.
- IDEA LAB faqat tan olingan YouTube video havolalarini qabul qiladi.
- Video IDEA LAB sahifasida maxfiylikka mos embed orqali ko‘rsatiladi.
- Video fayl IDEA LAB serveriga ko‘chirib olinmaydi.
- Video muallifligi va YouTube ko‘rish cheklovlari saqlanadi.
- YouTube namunaviy/tanishtiruv darslari uchun; asosiy darslar IDEA LAB jonli xonasida o‘tadi.

### 5. Ma’lumotlar va ruxsatlar

Keyingi backend bosqichida quyidagi obyektlar kerak bo‘ladi:

- `education_classes`: dars nomi, fan, format, o‘qituvchi, boshlanish/tugash vaqti, holat, maksimal qatnashuvchi.
- `education_class_enrollments`: darsga yozilgan foydalanuvchilar va ularning roli/holati.
- `education_class_sessions`: har bir jonli uchrashuvning xona identifikatori, boshlanish/tugash vaqti va holati.
- `education_class_attendance`: kirish/chiqish va davomat davomiyligi.
- `education_lesson_videos`: YouTube video identifikatori, sarlavha, fan va egasi.

Xavfsizlik:
- Barcha shaxsiy yozuvlarda RLS.
- Faqat tasdiqlangan o‘qituvchi dars tashkil qila oladi.
- Faqat darsga yozilgan yoki ochiq ma’ruzaga ruxsatli foydalanuvchi xonaga kira oladi.
- O‘qituvchi va moderator boshqaruv huquqlariga ega; oddiy tinglovchi boshqalarning mikrofonini boshqara olmaydi.
- Video/ovoz yozib olish sukut bo‘yicha o‘chiq; alohida aniq rozilik va siyosatsiz yozuv yoqilmaydi.
- Shaxsiy telefon, email yoki boshqa ortiqcha ma’lumotlar LiveKit xona nomi/ishtirokchi identifikatoriga qo‘yilmaydi.

## Ish bosqichlari

1. **Arxitektura va texnologiya tanlovi** — ushbu hujjat.
2. Dars yaratish formasi: individual/guruh/ochiq ma’ruza, jadval va sig‘im.
3. YouTube namunaviy video qo‘shish va IDEA LAB ichida ko‘rsatish.
4. Darslar uchun Supabase jadvallari, RLS va tekshiruvlar.
5. Jonli dars tokeni uchun Edge Function; sirlar faqat server secrets ichida.
6. IDEA LAB ichidagi virtual darsxona UI va LiveKit ulanishi.
7. Ikki akkaunt bilan individual sinov, guruh sinovi, ochiq ma’ruza sinovi, mobil/desktop tekshiruvi.
8. Davomat, darsdan keyingi material/topshiriq va boshqaruv.

## Hozir bajarilmaydigan ishlar

- Production Supabase migration qo‘llash.
- LiveKit akkaunt ochish yoki billing/plan tanlash.
- API key/secret yaratish yoki saqlash.
- Dars yozuvlarini haqiqiy foydalanuvchilar uchun ochish.
- Ishlayotgan video xonasi bor deb ko‘rsatish.

Bular texnik tanlov va xarajatlar tasdiqlangandan keyingi alohida bosqichlardir.
