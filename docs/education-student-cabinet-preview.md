# IDEA LAB Education — Student Cabinet Preview

Status: authenticated student-profile implementation on the student profile contract branch.

## Included
- Dedicated responsive student cabinet page with overview, authenticated profile form, subject picker, and saved-profile summary.
- Student-only fields: `display_name`, `subjects`, `learning_level`, `learning_goal`, `bio`, `languages`, and free-text `availability`.
- The page checks the Supabase Auth session before loading the public subject catalogue or private profile RPC. Signed-out users are redirected through the existing Auth return path.
- Subject selection is unique and limited to 1–20 catalogue entries.
- Saved profile output is rendered with DOM text nodes, not HTML string insertion.
- Profile reads and writes use the fixed `IDEALAB_DATA` RPC adapter; failed reads disable saving, and failed writes never show a success state.
- Mobile layout, visible keyboard focus, labels, and live status regions are included.

## Explicit limitations
- The profile form loads and saves only the authenticated caller's student row through fixed public RPCs. The page does not accept or send a user ID or role.
- The browser never accesses `idea_app.education_profiles` directly. RPCs use SECURITY INVOKER and the existing RLS/column grants.
- No avatar upload, student-teacher matching, lessons, enrollment, messages, notifications, tests, or live sessions are enabled here.
- The catalogue read is public metadata only; if the public catalogue gateway is unavailable, the page displays an error state and does not invent subjects.

## Profile RPC contract
- `idea_lab_get_my_education_student_profile()` returns only an allowlisted JSON object for `auth.uid()` and the fixed `student` role.
- `idea_lab_save_my_education_student_profile(...)` derives both owner and role server-side; the browser cannot submit either value.
- Both RPCs are SECURITY INVOKER. Anonymous execution is revoked; authenticated execution is granted.
- Save validates 1–20 unique active catalogue subjects, student level, required text lengths, and optional text limits. Teacher-only and verification fields are never accepted or returned.
- Integration tests cover first save, update, reload/read, another-user isolation, invalid/inactive/duplicate subjects, and RPC grants.

## Verification still required
- The additive RPC migration is now applied to the dedicated staging project. Read-only checks confirm the expected function grants and RLS; no profile rows were created.
- Still required: test with two real Auth test users to prove create, reload, update, and cross-user isolation through the actual Auth/Data API path. Production remains untouched.
- CI now runs Auth-order and save-failure regression checks. The latest CI run passed all Node tests, Edge Function checks, and PostgreSQL integration tests.
- Real Auth-user API testing and desktop/mobile browser review are still required.
- Review the page in desktop and mobile browsers, including keyboard-only use.
- Do not proceed to teacher profile persistence until the student profile is verified with two real staging Auth users.

## Authenticated cabinet entry
- The Education landing page sends personal cabinet access to `auth.html?next=education-role.html`.
- `education-role.html` checks the current Supabase Auth session before showing the student/teacher choices. A signed-out visitor is sent through the existing safe same-origin Auth return path.
- Both student and teacher cabinets independently check for an active Auth session before loading the public subject catalogue. A failed session lookup shows an error state rather than assuming the visitor is signed out.
- Role selection is navigation only. It does not create a profile row or persist a role; direct profile persistence remains a separate reviewed stage.
