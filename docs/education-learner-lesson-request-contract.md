# IDEA LAB Education — Learner Lesson Request Contract

Status: feature-branch design contract only. This document does not create a database migration or change staging/production.

## Why this stage exists

The learner cabinet currently supports public lesson discovery, search, subject matching, teacher-profile navigation, and free-trial booking. It does not yet support regular lesson applications or enrollment. The public lesson catalogue is a moderated offering description, not a scheduled session or an enrollment record.

## Scope of the first request workflow

Add a learner-to-teacher request for a published lesson offering. This is an expression of interest and a request for the teacher to respond; it is not a paid booking, confirmed seat, course enrollment, or live-class invitation.

### Learner actions
- Submit one active request per learner and published lesson.
- Include an optional short message with learning goal/context; enforce a bounded length and render it as plain text.
- View own requests and their current status.
- Withdraw a request while it is pending.
- Do not submit or choose a price, wallet amount, teacher user ID, or status.

### Teacher actions
- View requests only for lessons they own.
- Accept or decline a pending request, optionally providing a short response.
- Cannot review requests for another teacher's lesson.
- Cannot accept their own request.
- Acceptance does not itself reserve a schedule slot, create a LiveKit room, debit IDEA COIN, or release teacher earnings.

### Proposed lifecycle
- `pending`: learner submitted; teacher has not decided.
- `accepted`: teacher agreed to continue discussion/scheduling.
- `declined`: teacher declined; terminal for this request.
- `withdrawn`: learner withdrew while pending; terminal for this request.

A later, separately reviewed booking workflow must create a scheduled session, validate capacity/time, and apply the published payment/cancellation policy. Do not overload this request table with booking/payment states.

## Authorization and privacy requirements

- Keep request rows in the private `idea_app` schema with RLS enabled and forced.
- Derive learner/teacher ownership from `auth.uid()`; never trust browser-supplied owner IDs or roles.
- Require an active student profile to submit.
- Require the lesson to be currently published and its teacher's public profile to remain published, verified, moderator-approved, consented, and published.
- Teacher access is limited to requests for their own lesson records.
- Learner access is limited to their own request records.
- Do not expose private teacher or learner UUIDs in public catalogue responses.
- No anonymous read access.
- All state changes go through narrow authenticated RPCs with server-side transition checks.
- Add audit timestamps and actor identity for teacher decisions; do not allow clients to write them directly.
- Enforce uniqueness for one active request per learner/lesson with a partial unique index. After a request is declined or withdrawn, the learner may submit a new request for the same lesson; the historical request remains available for audit.
- Use idempotent submission semantics or a unique constraint to prevent duplicate requests from retries.

## UI requirements

- Public lesson card: clearly label the action as “Ustozga so‘rov yuborish”, not “Darsga yozilish” or “Sotib olish”.
- Confirm before submission and explain that the request does not reserve a place or charge IDEA COIN.
- Learner cabinet: “Mening so‘rovlarim” with lesson title, teacher display name, created date, status, and teacher response.
- Teacher cabinet: “O‘quvchi so‘rovlari” with lesson, learner display name, optional message, received date, and accept/decline actions.
- Show explicit loading, empty, success, permission, and retry states.
- Use DOM text nodes/textContent for user-controlled content; never interpolate messages into HTML.
- Accessible labels, keyboard focus, responsive layout, and live status announcements are required.

## Required tests before any staging application

1. Anonymous caller cannot submit, read, or decide requests.
2. Learner without a student profile cannot submit.
3. Learner can submit a request only for an eligible published lesson and public teacher.
4. Duplicate active requests are rejected safely, including concurrent submissions.
5. Learner can read only their own requests and can withdraw only pending requests.
6. Learner cannot accept/decline, change teacher response, or forge timestamps/actor IDs.
7. Teacher can read and decide only requests for their own lessons.
8. Teacher cannot decide another teacher's requests or a request to their own lesson.
9. Teacher can transition only pending to accepted/declined; repeated or conflicting decisions fail safely.
10. Unpublishing/revoking teacher eligibility blocks new requests.
11. Request acceptance creates no booking, payment hold, wallet debit, payout, or live room.
12. UI tests cover safe rendering, duplicate-click protection, errors/retry, empty states, and both desktop/mobile layouts.

## Explicit non-goals

- No payment, IDEA COIN charge, fee, commission, wallet movement, or payout.
- No confirmed enrollment, seat reservation, scheduled session, or attendance.
- No messaging/conversation system or external contact disclosure.
- No automatic teacher approval or moderation bypass.
- No staging migration or production change in this design stage.

## Confirmed product policy

The learner may submit a new request for the same lesson after the previous request is declined or withdrawn. Keep prior requests as immutable history; enforce at most one pending request per learner/lesson with a partial unique index. Accepted requests are not resubmittable until a separate cancellation/closure policy is defined.
