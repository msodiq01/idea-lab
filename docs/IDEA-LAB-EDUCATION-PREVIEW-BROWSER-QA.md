# IDEA LAB Education — Preview Browser QA Runbook

Use this checklist only against a Vercel Preview built from the exact feature-branch commit and the staging Supabase project. Do not use the production domain or production database for these checks.

## Before testing

- [ ] Confirm the Preview deployment commit SHA matches the branch head.
- [ ] Confirm the Preview environment points only to the staging Supabase project.
- [ ] Use two separate test accounts: one teacher and one learner.
- [ ] Confirm a moderator account has been explicitly assigned and has the intended moderator role before testing moderation. If no moderator is assigned, skip moderation actions and record that dependency.
- [ ] Do not enter real payment details, request real withdrawals, or create real-money transactions.

## Teacher profile and lesson prerequisites

- [ ] Sign in as the teacher and open the Education teacher cabinet.
- [ ] Complete the required profile fields and submit the profile for review.
- [ ] Confirm the teacher cannot self-approve or self-publish the profile.
- [ ] After an authorized moderator approves the profile, publish at least one lesson.
- [ ] Confirm the public directory shows only profiles meeting verification, approval, consent, and publication requirements.
- [ ] Open the teacher public profile and confirm private account identifiers and contact details are not exposed.

## Introductory video

- [ ] Submit a valid HTTPS YouTube or Vimeo link and confirm the permission/ownership acknowledgement.
- [ ] Confirm the submission is pending and is not visible on the public profile.
- [ ] Confirm invalid hosts and malformed video links are rejected.
- [ ] As the teacher, confirm there is no action that approves the teacher's own video.
- [ ] As an authorized moderator, approve the pending video.
- [ ] Confirm only the approved video appears on the public teacher profile.
- [ ] Test rejection and resubmission; confirm rejected media stays private.
- [ ] Simulate a network failure during load/archive/review; confirm a useful error is shown and controls can be retried.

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
