# IDEA COIN — payment gateway integration plan

Status: sandbox/planning only. No live payment processing is enabled.

## Current wallet rules
- Exchange ratio: 1 IC = 1,000 UZS.
- Vacancy publication: 10 IC.
- Rejected vacancy: refund 10 IC.
- User-to-user transfers: disabled.
- Cash-out: disabled.
- Browser code must never credit wallet balances.
- Only a verified server-to-server provider confirmation may trigger a ledger credit.
- Every provider transaction must be idempotent and tied to one internal top-up order.

## Provider research (official sources checked 2026-12-03)

### Candidate A: Uzum Bank Partners
Official merchant page says its online API can accept Uzum Bank cards and cards from other payment systems: HUMO, Uzcard, Visa, and Mastercard.
- Merchant onboarding: https://merchants.uzumbank.uz/en/
- API documentation: https://developer.uzumbank.uz/en/merchant/

This is currently the strongest candidate for the requested four card networks. Card acceptance, fees, merchant eligibility, settlement account, refund rules, and sandbox access must be confirmed directly in the provider contract/onboarding.

### Candidate B: ATMOS
Official API documentation currently describes Uzcard and HUMO card acceptance, and provides hosted payment-page / invoice flows and callback integration.
- Developer documentation: https://docs.atmos.uz/en/
- Developer page: https://atmos.uz/en/for-developers

Do not assume Visa or Mastercard support from the public ATMOS documentation reviewed.

### Candidate C: Payme Business
Official developer documentation describes online acceptance from Uzcard and HUMO. It states settlement goes to the business settlement account and that its cash registers are available only to registered business forms listed in its documentation.
- Documentation: https://developer.help.paycom.uz/ru/metody-subscribe-api/

### Candidate D: CLICK Business
Official merchant page describes UZCARD/HUMO and separately lists Visa domestic/international online integration fees. Exact availability and terms must be confirmed with CLICK for the IDEA LAB merchant category.
- Merchant page: https://business.click.uz/uz

## Required production architecture

1. Authenticated user creates a top-up order through a Supabase Edge Function.
2. Server validates amount and creates a pending order with a unique internal UUID.
3. Server creates the provider checkout/invoice using credentials stored only in Supabase Edge Function secrets.
4. Browser receives only a hosted checkout URL and redirects the user to the provider.
5. Provider sends a server-to-server callback/webhook.
6. Server validates provider authentication/signature, merchant ID, internal order reference, amount, currency, final paid state, and transaction uniqueness.
7. Server credits the user's IC ledger exactly once in a database transaction.
8. Browser return URL is informational only; it must never be treated as proof of payment.
9. Failed, expired, cancelled, duplicate, or amount-mismatched events do not credit IC.
10. Refunds/reversals are recorded as separate ledger entries and must be reconciled with provider status.

## Security requirements
- Never collect or store PAN, expiry, CVV/CVC, or OTP in IDEA LAB.
- Never place merchant secrets or service-role keys in browser JavaScript, HTML, or GitHub.
- Restrict callback endpoint to provider verification requirements; do not rely on IP allowlisting alone.
- Keep immutable ledger entries and use database-enforced idempotency.
- Add monitoring and reconciliation for provider transactions and wallet ledger entries.

## Current implementation status
- Existing `idea-coin-topup-intent` creates a test-only top-up order.
- Database constraint currently restricts top-ups to `environment = 'test'`.
- Test order creation does not charge a card and does not increase IC balance.
- Do not remove the test-only database constraint or enable live payment until merchant onboarding, settlement terms, provider credentials, callback verification, refund handling, and legal review are complete.

## Next sandbox development steps
1. Choose one provider after reviewing its contract and supported cards.
2. Obtain sandbox credentials through the provider's official merchant onboarding.
3. Implement provider-specific checkout creation as a separate server-side Edge Function.
4. Implement provider callback verification and a database RPC that atomically marks one top-up paid and credits IC once.
5. Test success, failure, timeout, duplicate callback, wrong amount, wrong merchant, and replay scenarios.
6. Keep the production environment disabled until all checks pass.


## Integration choice for IDEA LAB website (verified 2026-12-03)

**Use Uzum Checkout API as the candidate for website card top-ups — not Uzum Merchant API.**

The official Uzum documentation landing page distinguishes the two:
- Checkout API: payment form for a website, app, or bot; supports card payments, card binding, refunds, statuses, and fiscalization.
- Merchant API: accepts payments from inside the Uzum Bank mobile app and delivers `/check`, `/create`, `/confirm`, and `/status` webhooks to the partner.

Official references:
- API overview: https://developer.uzumbank.uz/en/
- Checkout documentation: https://developer.uzumbank.uz/en/checkout/
- Merchant API (different flow): https://developer.uzumbank.uz/en/merchant/

Therefore, do not implement the Merchant API `/check`/`/create`/`/confirm` protocol for IDEA LAB's website card form. The website flow should be designed around Checkout's server-side payment registration, hosted `paymentRedirectUrl`, callback, and server-side order-status verification. Confirm exact request/response fields and callback authentication against the provider's current Checkout OpenAPI specification before writing the provider adapter.

## Sandbox test plan — no live money

Until official sandbox credentials and the full Checkout specification are supplied by the provider, only implement a local/test-mode simulator. It must:
- require an authenticated IDEA LAB test account;
- accept only an existing top-up order with `environment = 'test'`;
- never accept or store card data;
- never call a production provider endpoint;
- never mark a top-up as paid or credit IC;
- record simulated outcomes separately from the wallet ledger;
- support success-shaped, failure, timeout, duplicate-event, wrong-amount, and replay test cases;
- clearly label every result as simulated and non-monetary.

A separate production callback and ledger-credit procedure must not be deployed until provider verification, legal/business onboarding, settlement details, refund/reversal handling, and independent security review are complete. The top-ups database constraint requiring `environment = 'test'` remains in place.


## Super Admin markaziy test zaxirasi — 2026-12-31

- Har bir foydalanuvchi hamyonida takrorlanmaydigan `ICW-########` Wallet ID mavjud.
- `ICW-RESERVE-0001` — faqat test rejimidagi markaziy zaxira; ruxsat etilgan jami emissiya 1 000 000 IC.
- Super Admin tarqatishi faqat `super_admin_access` sessiyasi va MFA tasdig‘i bilan bajariladi.
- Bonus, mukofot, promo, ta’lim mukofoti va support tuzatishlari alohida `source_type` bilan ledger'da qayd etiladi.
- Zaxira taqsimoti, foydalanuvchi balansi va audit yozuvi bitta DB tranzaksiyasida yangilanadi; idempotency kaliti takroriy kreditni bloklaydi.
- Reserve ledger append-only; brauzer rollari zaxirani o‘qiy olmaydi yoki unga yozolmaydi.
- Eski `idea_coin_grant_test_credit` yo‘li zaxirani chetlab o‘tmasligi uchun o‘chirildi.
- Bu tizim hozircha faqat test IC. Karta to‘lovi, real pul, naqdlashtirish va teacher payout yoqilmagan.
