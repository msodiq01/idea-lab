# IDEA LAB GLOBAL — Education Foundation Architecture

Status: design baseline for the feature branch. This document is not a database migration and does not change staging or production data.

## Product decisions

- The platform is global-ready from its first architecture version.
- AI is scoped to Education and Science, not forced into every platform section.
- Teachers can publish both a free introductory video and bookable free live trial lessons.
- Teachers can create groups; learners can also create study groups and invite or request a teacher.
- Teachers earn IDEA COIN from completed paid lessons and can request withdrawal through an approved payout workflow.
- Existing IDEA LAB Education work is preserved and extended; no production deployment or database change is implied by this document.

## Product principles

1. Separate destinations: discovery, teacher profiles, schedules, live classroom, groups, tests, AI practice, wallet, progress and administration are distinct pages.
2. One identity, scoped roles: one account may hold more than one role; permissions are checked server-side.
3. Trust before ranking: only verified attendance and eligible post-session feedback contribute to public teacher ratings.
4. Money is ledger-driven: balances are derived from immutable journal entries; clients never write balances.
5. Schedule integrity: booking and capacity checks are atomic on the server; store timestamps in UTC and retain the session's IANA timezone for display.
6. Learning evidence: progress uses completed lessons, assessed work and test attempts; AI suggestions are advisory, not official grades.
7. Global-ready, local-operable: locale, timezone and currency are explicit data, not hard-coded assumptions.

## Experience map

### Public discovery
- Education landing page: curated pathways and clear entry points.
- Teacher directory: search by subject, language, level, delivery mode, availability, price and rating.
- Teacher profile: verified identity/qualifications, intro video, free trial availability, paid offerings, group classes, reviews and schedule.
- Free lesson library: teacher-published introductory videos.
- Public course/lesson catalogue: only moderated and published content.

### Learner workspace
- Overview: next booked session, current learning goals and recent progress.
- My teachers: followed/selected teachers and communication entry points.
- My lessons: upcoming, completed and cancelled sessions.
- My groups: teacher-led classes and learner-created study groups.
- Tests and assignments: placement, topic practice, post-lesson, progress checks and final assessments.
- AI practice: lesson-linked revision, guided explanations, adaptive exercises and reflection.
- Progress: topic mastery, attendance, completed work and learning history.
- Wallet: IDEA COIN balance, top-ups, holds, charges, refunds and transaction history.

### Teacher workspace
- Overview: next sessions, active learners, group capacity and earnings summary.
- Public profile: subjects, languages, qualifications, experience and intro video.
- Offerings: individual lessons, group lessons and free trial formats.
- Schedule: availability, blocked time, recurring slots and bookings.
- Groups: create/manage groups, approve members, capacity and attendance.
- Learners: roster, learning goals, attendance and progress summaries.
- Lesson materials: resources, assignments and tests.
- Earnings: pending, available, paid-out and disputed amounts; withdrawal requests.
- Teaching insights: attendance, learner feedback and outcome trends.

### Shared and governance workspaces
- Live classroom: video/audio, chat, screen sharing, shared materials and attendance events.
- Science: research projects, papers and AI-assisted source analysis.
- Moderation: teacher verification, content review, reports and appeals.
- Platform administration: roles, audit logs, financial reconciliation, support and analytics.

## Core domain model

Keep private tables in the non-exposed `idea_app` schema. Expose only narrow public projections and fixed RPCs through `public`.

### Identity and trust
- `education_profiles`: user-facing education identity, locale and profile metadata.
- `education_user_roles`: role assignments such as learner, teacher, moderator and administrator; role grants are never self-service.
- `education_teacher_profiles`: teacher biography, subjects, languages, experience and verification state.
- `education_teacher_verifications`: evidence metadata, reviewer, decision and audit timestamps. Private evidence files are never public.
- Public teacher directory projection: approved profile fields only; never expose private contact details, verification evidence or internal notes.

### Teaching catalogue and discovery
- `education_teacher_offerings`: individual/group offering, subject, level, format, duration, price in IDEA COIN, capacity and publication state.
- `education_teacher_intro_media`: teacher-owned introductory video metadata and moderation state.
- `education_free_trial_slots`: explicit free trial slots, eligibility and one-trial-per-learner/teacher enforcement.
- `education_lesson_catalogue`: moderated public lessons; keep draft and review workflow private.

### Scheduling and learning sessions
- `education_teacher_availability`: weekly recurring availability and timezone.
- `education_calendar_blocks`: unavailable time and exceptions.
- `education_sessions`: scheduled lesson instance, teacher, offering, start/end UTC, IANA timezone, capacity, status and LiveKit room reference.
- `education_session_bookings`: learner booking, booking status, price snapshot and payment hold reference.
- `education_session_attendance`: join/leave events and final attendance decision.
- Prevent overlapping confirmed teacher sessions and over-capacity bookings using database constraints/transactional RPCs, not browser checks alone.

### Groups
- `education_groups`: creator, subject, purpose, visibility, capacity and lifecycle.
- `education_group_memberships`: owner/teacher/learner membership, invitation and approval state.
- `education_group_sessions`: scheduled sessions associated with a group.
- A learner-created study group is not automatically a paid teacher service. If it becomes a paid teacher-led group, it must be linked to an approved teacher offering and session booking.

### Assessment and progress
- `education_assessments`: placement, practice, lesson follow-up, progress and final assessment.
- `education_assessment_items`: versioned questions and safe answer configuration.
- `education_assessment_attempts`: learner attempts, timing and status.
- `education_assessment_responses`: answers and grading metadata; protect answer keys.
- `education_learning_events`: auditable completion and progress events.
- `education_topic_mastery`: derived mastery snapshots with provenance and calculation version.
- Keep official teacher grades distinct from AI-generated formative feedback.

### AI learning support
- `education_ai_practice_sessions`: learner, linked lesson/session, selected objective, model/provider metadata and lifecycle.
- `education_ai_practice_messages`: access-controlled conversation history with retention policy.
- `education_ai_skill_observations`: structured, explainable observations tied to evidence; do not store unsupported diagnoses or permanent labels.
- AI server functions must verify identity, entitlement, rate limits and allowed lesson context. Provider secrets remain server-side.
- The AI tutor should teach through hints, explanation, practice and reflection; it should not simply reveal every answer.
- Teacher dashboards receive appropriate learning summaries, not unrestricted private AI conversations.

### Wallet, ledger and payouts
- `education_wallet_accounts`: account ownership and currency/asset type.
- `education_wallet_ledger_entries`: immutable double-entry journal with idempotency key, debit/credit account, amount, reference and audit metadata.
- `education_payment_holds`: reserve learner funds when booking a paid session.
- `education_settlements`: release teacher earnings and platform commission after verified completion.
- `education_refunds_disputes`: cancellation, no-show, refund and dispute lifecycle.
- `education_payout_requests`: teacher withdrawal request, review state, payout provider reference and completion metadata.
- Never accept a client-supplied balance, teacher payout amount or session completion flag as authoritative.
- Apply one consistent cancellation/no-show policy, publish it before booking, and keep an auditable dispute path.
- IDEA COIN conversion, payment rails, fees, identity checks and payout eligibility must be confirmed against applicable payment-provider and legal requirements before enabling real-money flows.

### Platform services
- `education_notifications`: in-app notices with read state.
- `education_conversations` and `education_messages`: scoped messaging with reporting and moderation.
- `education_reports`: user/content/session reports.
- `education_audit_events`: security-sensitive administrative and financial actions.

## Permission model

- Anonymous: read only approved public teacher profiles, public intro media and published catalogue entries.
- Learner: manage own learner profile, bookings, own groups and own assessment attempts; cannot alter attendance or ledger entries.
- Teacher: manage own teacher profile, offerings, availability, groups and teaching materials; cannot approve own verification, publish own moderated content, mark own session complete unilaterally or write wallet balances.
- Moderator: review assigned content and reports; cannot alter financial ledger.
- Finance operator: review payout/dispute workflow with narrowly scoped permissions; cannot change learning records.
- Administrator: manage platform configuration through audited server-side procedures; privileged actions require explicit audit metadata.
- Super Admin: break-glass access only, strongly protected and audited.

All private tables use RLS. Sensitive writes go through narrowly scoped SECURITY INVOKER RPCs where possible, or Edge Functions with server-side authorization. No service-role key is shipped to the browser.

## Booking and payment state machine

1. Learner selects an offering and an available slot.
2. Server validates teacher eligibility, slot availability, capacity, learner eligibility and price snapshot.
3. A single transaction creates the booking and places a coin hold using an idempotency key.
4. Session opens at the scheduled time; attendance is recorded from trusted server-side events plus dispute-aware confirmation.
5. On verified completion, the ledger settles the held amount into teacher payable earnings and platform commission.
6. On eligible cancellation/no-show, the published policy determines release, refund or dispute review.
7. Teacher requests withdrawal from available payable earnings; payout is reviewed and processed through a supported provider.
8. Every transition is auditable and retry-safe.

Suggested states:
- Booking: `pending_payment`, `confirmed`, `cancelled`, `completed`, `no_show`, `disputed`, `refunded`.
- Hold: `held`, `captured`, `released`, `partially_refunded`.
- Payout: `requested`, `under_review`, `approved`, `processing`, `paid`, `rejected`, `failed`.

## Internationalization and accessibility

- Store locale (BCP 47), IANA timezone and currency/asset code explicitly.
- Keep original lesson language and optionally provide translated metadata.
- Use UTC timestamps; render local time for each participant and clearly show the session timezone.
- Avoid assuming Uzbekistan-only phone formats, addresses or currencies in shared schemas.
- Meet keyboard navigation, visible focus, semantic labels, captions/transcripts where available, reduced-motion and responsive layout requirements.

## Delivery sequence and acceptance gates

### Foundation (current priority)
1. Preserve the existing auth, student/teacher profile, lesson draft, moderation and public catalogue contracts.
2. Document role/permission matrix and public/private data boundaries.
3. Define the new domain entities and state machines without applying migrations.
4. Add architecture contract tests and migration review checklist.
5. Confirm current CI and preview baseline before changing runtime code.

### Marketplace
- Public teacher projection, searchable directory, teacher profile and intro media.
- Acceptance: unverified/private fields never leak; filters are stable; mobile layouts pass.

### Trial lessons and scheduling
- Free intro videos and bookable live trial slots.
- Acceptance: one free live trial per learner/teacher pair; race-safe booking; timezone and cancellation tests.

### Live teaching and groups
- Individual sessions, teacher-created groups and learner-created study groups.
- Acceptance: capacity/overlap rules enforced server-side; membership permissions tested.

### Wallet and payouts
- Ledger, holds, settlement, refunds, disputes and payout requests.
- Acceptance: idempotency, double-entry reconciliation, no negative/duplicate settlement, auditable payout transitions. Real-money activation is a separate approval gate.

### Tests, AI and progress
- Assessment engine, lesson-linked AI practice and evidence-based learner/teacher insights.
- Acceptance: answer keys private; AI output labelled as formative; rate limits and privacy controls pass.

### Science and global expansion
- Research workspace, opportunities, universities, multilingual content and international provider integrations.

## Non-goals for this foundation change

- No production deployment or merge.
- No staging or production database migration.
- No role assignment to a real user.
- No real-money payment or payout activation.
- No claim that browser-level authenticated booking, attendance, wallet or payout flows are already tested.
