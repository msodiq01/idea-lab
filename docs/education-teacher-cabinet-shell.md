# IDEA LAB Education: teacher cabinet shell and navigation contract

Status: implementation contract only. This document does not add a page, UI, profile query/write, migration, upload, verification endpoint, or production change.

## Purpose

Define the first authenticated teacher-cabinet experience before implementing profile editing or classroom operations. The cabinet must feel like one coherent workspace, not a collection of disconnected pages. It must not fabricate teachers, lessons, students, earnings, ratings, or activity.

## Entry and access rules

- The public `education.html` discovery page remains open to visitors; it must not force sign-in.
- The teacher workspace is a separate authenticated destination reached only after the user deliberately chooses the teacher path.
- Authentication proves account identity, not teacher eligibility, verification, or publication approval.
- A user may have both student and teacher roles. Selecting the teacher workspace must not erase or replace the student profile.
- If the user is signed out, send them to the existing sign-in page with a safe return destination. Do not create a second authentication mechanism.
- If the authenticated user has no teacher profile, show a clear profile-start state. Do not create a profile silently.
- Never infer a teacher role from a self-declared global persona or localStorage value.

## First screen: teacher workspace overview

The initial screen is a calm, task-oriented overview with these areas in order:

1. **Header** — “O‘qituvchi kabineti”, account identity from the authenticated session, and a clear route back to public Education & Science.
2. **Profile readiness** — one truthful state derived from the private teacher profile and trusted verification field: profile not started, draft/incomplete, submitted/pending, verified, or rejected. Do not display “verified” based on browser state.
3. **Next recommended action** — exactly one primary action based on the real state:
   - no profile: “Profilni yaratish”;
   - incomplete profile: “Profilni davom ettirish”;
   - unverified draft: “Tekshiruvga yuborish” only when a trusted submission endpoint exists;
   - pending: no resubmission CTA; explain that review is pending;
   - rejected: “Tuzatishlarni ko‘rish” only when a trusted moderator reason is available;
   - verified: “Kabinetni boshqarish”, but do not imply public listing until separately approved and consented.
4. **Workspace navigation** — Profile, Subjects, Schedule, Lessons, Messages, Notifications, and Public profile. Items without implemented backing workflows must be visibly marked “Keyingi bosqichda” or omitted; never route to empty or fake pages.
5. **Recent activity** — render only actual server records. If there are none or the data source is not ready, show an honest empty state rather than sample rows or zero-valued counters.
6. **Help and safety** — explain that qualification documents and contact details are private; public listing is separate and optional.

## Navigation contract

| Section | Purpose | Enablement condition |
|---|---|---|
| Overview | Profile status and next action | Authenticated teacher workspace |
| My profile | Edit the owner's private teacher profile | Profile migration verified in staging and owner-scoped CRUD tests pass |
| Subjects | Maintain teaching subjects | Taxonomy relation or explicitly documented compatibility mapping exists |
| Schedule | Set availability and lesson formats | Structured persistence and validation exist |
| Lessons | Manage individual/group/live lessons | Lesson/session backend and access rules pass tests |
| Messages | Teacher/student communication | Conversation membership and message RLS are verified |
| Notifications | Relevant account events | Server-backed notification source exists |
| Public profile | Preview, consent, publish/withdraw | Verification, moderator approval, and explicit consent gates all exist |

Navigation must preserve the current section, support browser back/forward, expose the active item accessibly, and remain usable on narrow screens. On mobile, use a compact collapsible navigation or horizontal scroll with visible focus; do not squeeze seven tiny links into one row.

## Profile readiness state model

The UI must distinguish profile completion, teacher verification, and public publication as three separate concepts.

- **Profile completion** is computed from required profile fields and must not be called verification.
- **Verification** is read from the server-controlled `teacher_verification_status`; the browser cannot set it.
- **Publication** is a separate public projection requiring teacher consent, verification, moderator approval, and published state.
- With missing/unavailable backend data, show “Holatni aniqlab bo‘lmadi” and a retry path. Do not silently fall back to localStorage or sample data.
- A verified teacher is not automatically public.
- Withdrawing publication hides the public projection; it does not delete the private teacher profile.

## Privacy and data boundaries

- The teacher cabinet may read only the signed-in user's row from `idea_app.education_profiles`.
- Never query that private table using the anonymous key or from the public education landing page.
- Do not expose `qualifications`, `resume_storage_path`, `avatar_storage_path`, verification notes, email, phone, or Auth user UUID in public teacher responses.
- Public profile preview must use the explicit public projection allowlist, not the private profile row.
- Files remain disabled until the intended private bucket, owner-scoped storage policies, content type/size checks, and delete/replace behavior are verified.
- Never trust a role name in localStorage, query parameters, hidden form fields, or client-side state for authorization.

## Loading, error, and empty states

Every data-backed panel needs four explicit states: loading, populated, empty, and error. A failed request must not be rendered as an empty list. Retry actions must be available for recoverable reads. Do not show fake counts, demo messages, invented students, sample lessons, or fake review estimates.

## Accessibility and responsive acceptance

- Semantic page title, landmarks, one H1, visible focus, keyboard-operable navigation, and accessible labels.
- Status text is announced without repeatedly interrupting screen readers.
- Status meaning is conveyed by text and icon, not color alone.
- Form errors are attached to fields and summarized at the top.
- At 320px viewport width there is no horizontal page overflow.
- Touch targets are comfortably sized; no hover-only actions.
- Respect `prefers-reduced-motion`.

## Implementation sequence

1. Resolve the staging preflight in PR #258 and confirm the intended profile migration is applied in staging.
2. Implement the authenticated cabinet shell and honest no-profile/error states.
3. Implement private profile draft read/save with owner-isolation tests.
4. Add trusted submission and moderator review only after the existing moderator authority and trusted server path are confirmed.
5. Add structured subject and schedule persistence after schema review.
6. Implement lessons, messages, and notifications as separate tested workflows.
7. Add public preview, explicit consent, publish, and withdrawal last.
8. Request separate approval before production migrations or deployment.

This contract is not a claim that any of these screens or workflows are already live.
