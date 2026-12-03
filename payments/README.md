# IDEA COIN payment integration — safe preparation

## Current state
- Wallet ledger is test-mode only.
- No payment provider credentials, merchant terminal, or live checkout are configured.
- The checkout preview at `wallet-checkout-demo.html` is UI-only: it does not collect card data, call a provider, create a payment order, or credit IC.
- Do not enable real-money collection until the merchant contract, eligible business status, settlement account, provider approval, and applicable legal requirements are confirmed.

## Provider research notes
ATMOS public documentation describes:
- UZCARD and HUMO card acquiring through its merchant gateway.
- Visa/Mastercard acquiring as a separate service for legal entities operating in Uzbekistan.
- Merchant onboarding, agreement, sandbox integration, production verification, and activation as separate steps.
- API credentials are issued by ATMOS after merchant registration.

References:
- https://docs.atmos.uz/uz/
- https://atmos.uz/api
- https://atmos.uz/en/solutions/online-stores

These public notes are not confirmation that IDEA LAB is eligible or approved. Obtain written confirmation from the provider about the merchant type, supported card schemes, fees, settlement account, refunds, fiscal receipts, and onboarding documents.

## Intended production architecture (not implemented)
1. Authenticated user creates a server-side payment order with a fixed UZS amount.
2. Server stores a pending order and unique idempotency key.
3. Server calls the provider using secrets stored only in Supabase Edge Function secrets.
4. Browser is redirected to the provider-hosted payment page/widget; IDEA LAB must not collect PAN, expiry, CVV, or OTP.
5. Provider callback/webhook is verified server-to-server using the provider's documented signature/authentication mechanism.
6. The backend independently checks provider transaction status and amount, merchant ID, currency, and order reference.
7. Only one confirmed transaction can credit the wallet ledger. The balance update and ledger insert must be atomic and idempotent.
8. Failed, expired, reversed, and refunded orders never credit IC; refund/reversal handling is separately reconciled.
9. Admin reporting is read-only for operators; no manual browser-side balance mutation.

## Business rule
Current project rate: 1 IC = 1,000 UZS. This is a project pricing rule, not a statement that IC is redeemable for cash. Transfers and cash-out remain disabled.

## Release gates
- Written provider approval and signed merchant agreement.
- Settlement account accepted by provider.
- Test credentials and official API/webhook specification received.
- Sandbox tests for success, failure, cancellation, duplicate callback, altered amount, wrong currency, replay, timeout, and refund.
- Provider production certification.
- Legal/accounting review for the stored-value / wallet model and receipts/tax treatment.
- Explicit production activation after all gates pass.
