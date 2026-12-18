# IDEA LAB Education — Preview Browser QA Runbook

Use this checklist only against a Vercel Preview built from the exact feature-branch commit and the staging Supabase project. Do not use the production domain or production database for these checks.

## Staging schema preflight — applied

The five previously missing Education migrations were applied successfully to the staging project `idea-lab-staging` (`qyvoukgucxazdqxndptg`) on 2026-12-17, in dependency order:

- [x] `20261213100000_idea_lab_education_request_teacher_name_snapshot.sql` — teacher display-name snapshot column and request-history projection.
- [x] `20261214130000_idea_lab_education_expire_stale_time_proposals.sql` — retire fully expired time proposals while preserving history.
- [x] `20261217100000_idea_lab_education_private_messaging.sql` — private teacher/learner messaging, participant checks, rate limit, and RLS.
- [x] `20261217110000_idea_lab_education_unread_message_count.sql` — authenticated unread-message count RPC.
- [x] `20261217120000_idea_lab_education_teacher_intro_auto_approval.sql` — historical migration, subsequently reversed by the corrective moderation migration below.
- [x] `20261218100000_idea_lab_education_restore_teacher_intro_moderation.sql` — removes auto-approval, restores moderator review states, and resets any `auto_approved` records to `pending`.

Read-only verification confirmed the new column, message table, RPCs, RLS/FORCE RLS, and expected grants. The temporary auto-approval trigger is absent; `auto_approved` rows = 0; pending videos remain private and only moderator-approved videos are returned by the public projection. Anonymous execution of messaging send and unread-count RPCs is denied; authenticated execution is granted.

This preflight applies to staging only. Do not apply these migrations to production until the release checks below are complete and the production release is explicitly authorized.

## Before testing

- [ ] Confirm the Preview deployment commit SHA matches the branch head. Latest verified Preview at this runbook revision: `4382568c066565105ea07a7af5d35169a8caf79a` at `https://idea-lab-preview-qco4he6kj-msodiq01.vercel.app` (recheck SHA after any later commit).
- [ ] Confirm the Preview host matches the staging-only selector in `assets/idea-config.js`. The static frontend selects the staging Supabase URL and publishable key when the hostname matches `idea-lab-preview-*.vercel.app`; it does not read `.env.example` or Vercel project environment variables. Confirm the project ID is `qyvoukgucxazdqxndptg` without exposing or copying any secret key. Do not use a generic Vercel domain or production host for staging QA.
- [ ] Confirm the deployment's SSO access is available to the authorized QA testers before starting browser checks.
- [ ] Use two separate test accounts: one teacher and one learner.
- [ ] Confirm a moderator account has been explicitly assigned and has the intended moderator role before testing moderation. Staging currently has no moderator assignment; do not grant roles as part of QA without separate authorization. If no moderator is assigned, test the pending/private behavior and mark approval/rejection steps Blocked.
- [ ] Do not enter real payment details, request real withdrawals, or create real-money transactions.

## Teacher profile and lesson prerequisites

- [ ] Sign in as the teacher and open the Education teacher cabinet.
- [ ] Complete the required profile fields and submit the profile for review.
- [ ] Confirm the teacher cannot self-approve or self-publish the profile.
- [ ] After an authorized moderator approves the profile, publish at least one lesson.
- [ ] Confirm the public directory shows only profiles meeting verification, approval, consent, and publication requirements.
- [ ] Open the teacher public profile and confirm private account identifiers and contact details are not exposed.

## Introductory video — moderator approval required

- [ ] Submit a valid HTTPS YouTube or Vimeo link and confirm the permission/ownership acknowledgement.
- [ ] Confirm the saved status is `pending` and the interface says the video is awaiting moderator review.
- [ ] Confirm the pending video is present in the moderator queue and is not returned by the public video projection.
- [ ] With an explicitly authorized moderator account, approve the pending video and confirm it becomes publicly visible only when the teacher profile is also verified, consented, moderator-approved, and published.
- [ ] Reject a separate pending video with a 5–1000 character reason; confirm the teacher sees the rejection status and note, and that the rejected video is not public.
- [ ] Confirm invalid hosts, malformed video links, and missing teacher consent are rejected.
- [ ] Confirm a teacher cannot replace an active pending or approved video until archiving it; after archive, a replacement is submitted as `pending` again.
- [ ] Confirm the video uses the privacy-enhanced YouTube embed or Vimeo Do Not Track embed.
- [ ] Confirm pending videos appear in the manual moderator queue and are never auto-approved.
- [ ] Simulate a network failure during submit/load/archive; confirm useful error feedback and retryable controls.
- [ ] Treat the user's own video as unverified until the signed-in teacher account confirms its pending status and the public profile is checked in a separate signed-out browser session.

## Free trial scheduling and booking

- [ ] As the teacher, create 15-, 20-, and 30-minute trial slots in the browser's local timezone.
- [ ] Confirm slots less than 30 minutes in the future and slots beyond 90 days are rejected.
- [ ] Attempt overlapping slots and confirm the server rejects the conflict.
- [ ] As the learner, find the teacher and confirm only future open slots are shown.
- [ ] Book one slot and confirm the learner cabinet shows the booking.
- [ ] Confirm the teacher cabinet shows the same booking state.
- [ ] Attempt a second active booking with the same teacher and confirm it is rejected.
- [ ] Cancel the booking as the learner; confirm both cabinets update consistently.
- [ ] Verify the slot reopens only when the cancellation policy permits it; near-start cancellations must not reopen the slot.
- [ ] Cancel an open slot as the teacher and confirm it is no longer bookable.
- [ ] Confirm one learner cannot view or cancel another learner's booking and one teacher cannot alter another teacher's slots.
- [ ] Simulate network failure during slot load, booking load, and cancellation; confirm retryable feedback and enabled controls.

## Network recovery controls

- [ ] In the teacher cabinet, simulate an unavailable network while loading the trial schedule; confirm a visible "Qayta yuklash" control appears.
- [ ] Restore connectivity and use that control; confirm the schedule loads and the control is replaced by the real schedule.
- [ ] Repeat the same check in the learner cabinet for trial booking history.
- [ ] Confirm retry controls cannot be mistaken for a successful save or booking; verify the server-backed result after retry.

## Lesson requests and learner-confirmed scheduling

- [ ] As a learner, open a published teacher lesson and submit a request with an optional message.
- [ ] Confirm the interface explains that the request does not reserve a place or charge money.
- [ ] Confirm the learner sees the pending request and cannot submit a duplicate active request for the same lesson.
- [ ] As the teacher, confirm only requests for the teacher's own lessons appear in the private inbox.
- [ ] Accept one request and decline another; verify each action asks for an optional response and prevents double submission while saving.
- [ ] As the learner, verify the teacher's decision and response appear in request history.
- [ ] Withdraw a pending request; confirm the learner must confirm the action, sees a saving state, and can submit a new request afterwards.
- [ ] Confirm withdrawn and declined history remains visible and another learner cannot read it.
- [ ] As the teacher, propose 2–5 distinct future time options; verify the displayed timezone matches the browser's local timezone.
- [ ] Test local-time conversion in a standard timezone and a DST-observing timezone: nonexistent spring-forward times must be rejected, and repeated fall-back times must be rejected with the ambiguity message.
- [ ] Include a 30-minute DST transition timezone (for example, Australia/Lord_Howe) in automated coverage; do not assume all DST changes are exactly one hour.
- [ ] Confirm valid local times are converted to UTC instants and displayed back in the intended browser timezone.
- [ ] Confirm invalid, duplicate, overlapping, too-soon, and too-far-future options are rejected with retryable feedback.
- [ ] As the learner, select one offered time and confirm all choice buttons become unavailable while the schedule is being created.
- [ ] Confirm exactly one scheduled session is created only after learner selection; the other offered times become unavailable.
- [ ] Attempt to select another learner's option and confirm it is rejected.
- [ ] Test two learners attempting overlapping times with the same teacher; confirm the first valid selection blocks the conflicting option while a non-conflicting alternative remains selectable.
- [ ] Reload both cabinets and confirm the selected schedule and timezone are shown consistently.
- [ ] Confirm this workflow does not create a payment, wallet movement, free-trial booking, or LiveKit room.

## Responsive and persistence checks

- [ ] Repeat the core teacher and learner flows at desktop width and mobile width.
- [ ] Reload each cabinet and confirm saved records and statuses persist.
- [ ] Sign out and back in; confirm the correct account's data is displayed.
- [ ] Confirm no blank dark panels, invisible text, clipped controls, or unexpected navigation loops.

## Evidence and sign-off

Record the Preview URL, exact commit SHA, browser/device, account role (never passwords), each failed step, and a screenshot where useful. Mark each check as Pass, Fail, or Blocked. Do not mark a flow as passed based only on CI; authenticated browser execution is required.

## Exit criteria

The teacher directory, public profile, free trial booking/cancellation, intro-video moderation, cross-account isolation, and responsive persistence checks must pass before starting Live Classroom integration. LiveKit connection tests are a separate later test phase.
