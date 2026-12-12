# IDEA LAB Education — Lesson Scheduling Contract

Status: feature-branch product and engineering contract. This document does not create a database migration or change staging/production.

## Purpose

Define the step after a teacher accepts a learner's lesson request. The learner and teacher must agree on a concrete time before a scheduled lesson is created. A lesson request is not a booking, and accepting it is not a confirmed session.

## Recommended first-version flow

1. Learner submits a request for a published lesson.
2. Teacher accepts the request. The request status becomes accepted; no calendar event or session is created yet.
3. Teacher proposes up to three alternative start times for that learner and lesson. Each proposal includes a start time, the lesson duration inherited from the published lesson, and the teacher's IANA timezone for display.
4. Learner selects one still-open proposal before its expiry.
5. The server revalidates the teacher, lesson, request, proposal expiry, and calendar conflict in one transaction.
6. The teacher and learner see the agreed schedule. The system creates a scheduled session only after the server confirms that the selected time is still available.
7. Both users receive an in-platform notification. No external contact details are exposed.

A proposal is an invitation, not a held slot. Until the learner selects it and the server successfully commits the schedule, it does not block the teacher's calendar. The UI must say this clearly.

## Time and locale rules

- Store all instants as UTC timestamptz.
- Store the teacher's IANA timezone identifier (for example, Asia/Tashkent) with each proposal for clear historical display.
- Render dates in the viewer's local timezone and identify the timezone in the UI when it could be ambiguous.
- Reject invalid timezone identifiers and nonexistent local times during daylight-saving transitions.
- Use a single authoritative server clock for expiry and conflict checks.
- The published lesson duration and format/capacity are authoritative; learners cannot alter them while choosing a proposal.
- Proposals must be in the future and within a bounded planning window. The initial recommended window is 30 minutes to 90 days ahead.

## Proposed state model

### Request
- pending: awaiting teacher decision.
- accepted: teacher agreed to proceed to scheduling.
- declined: teacher declined; terminal.
- withdrawn: learner withdrew while pending; terminal.
- An accepted request remains accepted while proposals are being exchanged. Scheduling is represented by a separate session record, not by overloading request status.

### Proposal
- open: offered by the teacher and available for learner selection.
- selected: selected and atomically committed as the agreed schedule.
- expired: selection deadline passed.
- withdrawn: teacher withdrew the option before selection.
- unavailable: server found a calendar conflict before selection could commit.
- Only one proposal can be selected for a request. A learner cannot select a proposal belonging to another learner or another request.

### Scheduled session
- scheduled: time agreed by both parties and persisted by the server.
- Later cancellation, rescheduling, attendance, completion, dispute, and payment states must be defined as separate workflows. They are not part of this phase.

## Calendar conflict and concurrency rules

- The server must serialize schedule creation and group-capacity increments for the same teacher using a consistent lock order.
- Existing booked free-trial sessions must also be checked for overlap. Open, unbooked free-trial availability is not a booking and does not itself block the calendar.
- Overlapping sessions for the same teacher are rejected unless the lesson is explicitly configured as a group session and capacity rules are implemented.
- The first version should treat lessons as individual sessions unless a separate group-capacity contract is approved.
- Selecting an option must recheck availability inside the same database transaction that creates the session.
- Two learners selecting overlapping proposals cannot both obtain the same teacher time.
- A failed selection must leave no partial session and must return a safe, understandable conflict result.
- Duplicate clicks and network retries must be idempotent; a request cannot create two sessions.
- If one proposal is selected, all other open proposals for that request become unavailable or withdrawn.

## Authorization and privacy

- Keep proposals and sessions in private idea_app tables with RLS enabled and forced.
- Derive learner and teacher identity from auth.uid(); never accept caller-supplied owner IDs or roles.
- Only the owner of the lesson may create or withdraw proposals.
- Only the learner who owns the accepted request may select one of its open proposals.
- Only the relevant teacher and learner may read the scheduling details.
- Public lesson catalogue and public teacher directory must not expose proposal times, learner identities, or private session records.
- State transitions and timestamps are server-controlled through narrow authenticated RPCs.
- No direct client writes to proposal/session status, owner IDs, confirmation actor, or timestamps.

## Payment and LiveKit boundaries

- Do not charge IDEA COIN, create a payment hold, transfer funds, calculate commissions, or create a payout in this phase.
- Do not create a LiveKit room or disclose a meeting URL in this phase.
- Do not represent a scheduled session as paid or financially settled.
- Payment and payout policy must be separately approved before connecting wallet operations.
- LiveKit room creation must be a separate later step with server-side authorization and time-bound access.

## User interface requirements

### Teacher cabinet
- Accepted requests show a scheduling action.
- Teacher can offer up to three alternatives.
- Each option clearly displays date, start time, duration, and timezone.
- Teacher can withdraw an unselected option.
- Show conflict and retry messages without losing the other valid options.

### Learner cabinet
- Accepted requests show offered times.
- Learner can select one open option.
- Show proposal expiry and timezone.
- If all options expire or are withdrawn, the teacher can propose new times.
- After a successful selection, both sides see the agreed date and time.
- Never label an open proposal as a booked lesson.

### Accessibility and safe rendering
- Use semantic buttons and labels, keyboard navigation, visible focus, and live status announcements.
- Render user-authored text as text, not HTML.
- Provide loading, empty, success, expired, conflict, permission, and retry states.
- Mobile layout must remain usable without horizontal scrolling.

## Required tests before staging

1. Anonymous users cannot list, create, withdraw, or select proposals.
2. A learner cannot schedule from a pending, declined, or withdrawn request.
3. A teacher can propose times only for their own accepted requests.
4. A learner can view and select only proposals for their own accepted request.
5. Invalid timezone, past time, and out-of-window proposals are rejected.
6. Proposal expiry is checked against server time.
7. A proposal cannot be selected twice.
8. Concurrent overlapping selections for one teacher cannot both succeed.
9. A selected proposal creates exactly one session and closes other proposals for that request.
10. Teacher and learner can read the resulting session; unrelated users cannot.
11. Retry after network interruption is idempotent.
12. No wallet, payment, payout, external contact, or LiveKit side effect occurs.
13. Unpublishing the lesson or revoking public teacher eligibility prevents new proposals and selection.
14. Static and UI tests cover mobile layout, timezone labels, accessible status messages, and safe text rendering.

## Explicit non-goals

- No payment, IDEA COIN, commission, payout, refund, or escrow.
- No LiveKit room or meeting link.
- No group capacity in the first version.
- No attendance, completion, rating, or dispute workflow.
- No staging migration or production deployment in this design stage.

## Recommended defaults for implementation

- Teacher offers up to three options.
- Options expire 48 hours after the last option is created.
- Planning window: 30 minutes to 90 days ahead.
- Duration comes from the published lesson.
- Individual, group, and open lesson formats are supported using the capacity rules above. Learner-created and teacher-created social/study groups remain a separate feature and are not implicitly created by a lesson session.
- Learner selection is the final time agreement; the database atomically revalidates availability and creates the scheduled session.