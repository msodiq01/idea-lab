# IDEA COIN — xavfsiz to‘lov simulyatori spetsifikatsiyasi

Holat: loyiha hujjati. Bu hujjatning o‘zi hech qanday to‘lovni bajarmaydi.

## Maqsad

IDEA LAB saytida to‘lov provayderiga ulanmasdan, test buyurtmasi uchun turli javoblarni sinash. Simulyator haqiqiy provayder callback’i emas va to‘lov muvaffaqiyatli bo‘lganini tasdiqlamaydi.

## Mavjud oqim

1. Foydalanuvchi tizimga kiradi.
2. `idea-coin-topup-intent` test buyurtmasini yaratadi.
3. Buyurtma `wallet_private.topups` jadvalida `environment='test'` va `status='created'` bilan saqlanadi.
4. Simulyator faqat shu buyurtmani o‘qib tekshiradi va tanlangan test natijasini qaytaradi.
5. Hamyon balansi, tranzaksiyalar, refundlar va buyurtma statusi o‘zgarmaydi.

## Taklif qilinayotgan alohida Edge Function

Nomi: `idea-coin-payment-simulator`

- JWT tekshiruvi yoqilgan bo‘lishi shart.
- Foydalanuvchi tokeni serverda `auth.getUser` orqali tekshiriladi.
- Buyurtma ID bo‘yicha topiladi va aynan joriy foydalanuvchiga tegishli ekanligi tekshiriladi.
- Faqat `environment='test'` va `status='created'` buyurtmalar qabul qilinadi.
- Faqat o‘qish amallari bajariladi; jadvalga INSERT, UPDATE yoki DELETE yo‘q.
- Service role kaliti hech qachon brauzerga berilmaydi.
- Karta raqami, amal qilish muddati, CVV/CVC, OTP yoki bank paroli so‘ralmaydi va qabul qilinmaydi.

## So‘rov shakli

```json
{
  "topupId": "UUID",
  "scenario": "success",
  "reportedAmountUzs": 10000
}
```

Ruxsat etilgan `scenario` qiymatlari:

- `success` — faqat “simulyatsiya bo‘yicha muvaffaqiyat” javobi.
- `failed` — simulyatsiya qilingan rad etish.
- `timeout` — simulyatsiya qilingan vaqt tugashi.
- `duplicate` — takroriy xabar holatini ko‘rsatish.
- `wrong_amount` — yuborilgan summa buyurtma summasiga mos emasligini ko‘rsatish.

## Javob talablari

Har bir javobda `simulated: true` va `realMoney: false` bo‘lishi shart. Muvaffaqiyatli ssenariyda ham javob matni “TEST SIMULYATSIYASI — haqiqiy to‘lov emas; balansga IC qo‘shilmadi” deb aniq ko‘rsatadi.

`wrong_amount` ssenariysida `reportedAmountUzs` buyurtmadagi `amount_uzs` bilan solishtiriladi. Farq aniqlansa, natija `amount_mismatch` bo‘ladi. Hech qanday holatda buyurtma “paid” qilinmaydi.

## Sinovlar

1. To‘g‘ri foydalanuvchi + test buyurtma + success → simulyatsiya javobi, balans o‘zgarmaydi.
2. failed → rad etish javobi, balans o‘zgarmaydi.
3. timeout → vaqt tugashi javobi, balans o‘zgarmaydi.
4. duplicate → takroriy xabar haqida javob, balans o‘zgarmaydi.
5. wrong_amount → summa mos emas, balans o‘zgarmaydi.
6. Boshqa foydalanuvchining buyurtmasi → 404/403, ma’lumot oshkor qilinmaydi.
7. `environment='test'` bo‘lmagan buyurtma → rad etiladi.
8. `status!='created'` bo‘lgan buyurtma → rad etiladi.
9. JWT yo‘q yoki noto‘g‘ri → 401.
10. Noto‘g‘ri UUID yoki noma’lum ssenariy → 400.

## Qat’iy taqiqlar

- `wallet_private.accounts` balansini o‘zgartirish.
- `wallet_private.transactions` ga yozish.
- `wallet_private.topups` statusini `paid` yoki boshqa qiymatga o‘zgartirish.
- Refund yaratish yoki test kredit funksiyasini chaqirish.
- Haqiqiy provider API’iga so‘rov yuborish.
- Haqiqiy pul to‘langan degan taassurot uyg‘otish.

## Keyingi bosqich uchun xavfsizlik darvozasi

Ushbu simulyator alohida kod ko‘rib chiqishidan o‘tmaguncha deploy qilinmaydi. Haqiqiy to‘lov integratsiyasi esa provayderning amaldagi rasmiy Checkout spetsifikatsiyasi, merchant onboarding, hisob-kitob shartlari, callback imzosi/verifikatsiyasi, qaytarish va nizolar jarayoni tasdiqlanmaguncha boshlanmaydi. Rasmiy shartnoma va moliyaviy hisob-kitoblarni vakolatli katta yoshli biznes vakili yuritishi kerak.
