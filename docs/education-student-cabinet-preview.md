# IDEA LAB Education — Student Cabinet Preview

Status: preview-only UI implementation on the student profile contract branch.

## Included
- Dedicated responsive student cabinet page with overview, profile form, subject picker, and local profile preview.
- Student-only fields: `display_name`, `subjects`, `learning_level`, `learning_goal`, `bio`, `languages`, and free-text `availability`.
- Subject catalogue is read through the existing public `IDEALAB_DATA.listEducationSubjectCatalog()` gateway. The form itself does not call Auth, query private profile rows, or write data.
- Subject selection is unique and limited to 1–20 catalogue entries.
- Preview output is rendered with DOM text nodes, not HTML string insertion.
- Mobile layout, visible keyboard focus, labels, and live status regions are included.

## Explicit limitations
- The profile form is not persisted. Refreshing the page clears entered values.
- This page does not authenticate the visitor or read/write `education_profiles`.
- No avatar upload, student-teacher matching, lessons, enrollment, messages, notifications, tests, or live sessions are enabled here.
- The catalogue read is public metadata only; if the public catalogue gateway is unavailable, the page displays an error state and does not invent subjects.

## Verification still required
- Run the repository Node test suite and browser/mobile checks in CI or a local checkout.
- Review the page in desktop and mobile browsers, including keyboard-only use.
- Implement Auth/session handling and profile persistence only in a separate reviewed stage after staging RLS/API tests.

## Authenticated cabinet entry
- The Education landing page sends personal cabinet access to `auth.html?next=education-role.html`.
- `education-role.html` checks the current Supabase Auth session before showing the student/teacher choices. A signed-out visitor is sent through the existing safe same-origin Auth return path.
- Both student and teacher cabinets independently check for an active Auth session before loading the public subject catalogue. A failed session lookup shows an error state rather than assuming the visitor is signed out.
- Role selection is navigation only. It does not create a profile row or persist a role; direct profile persistence remains a separate reviewed stage.
