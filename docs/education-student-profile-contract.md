# IDEA LAB Education — Student Profile Contract

Status: design contract for the student cabinet; not a persistence implementation.

## 1. Entry and access

- Keep the Education landing/discovery page public. A visitor can browse public learning directions without selecting a role.
- Require authentication only when the visitor chooses a personal action such as opening the student cabinet or enrolling in a lesson.
- After authentication, offer the role choice when no student profile exists. Do not silently create a student profile for a guest.
- A signed-in user may have separate `student` and `teacher` profile rows; the profile primary key is `(user_id, role)`.
- The cabinet must derive the current user from the verified Supabase Auth session. Never accept a client-supplied user ID as authority.

## 2. Student profile fields

The first student profile form maps only to the existing `idea_app.education_profiles` student contract:

| UI field | Database field | Rule |
| --- | --- | --- |
| Ism va familiya | `display_name` | Required; 2–120 characters |
| Fanlar | `subjects` | Required; 1–20 distinct entries; each entry within schema limits |
| Ta’lim darajasi | `learning_level` | Required; `beginner`, `intermediate`, or `advanced` |
| O‘qish maqsadi | `learning_goal` | Required; 2–500 characters |
| O‘zim haqimda | `bio` | Optional; maximum 1,200 characters |
| Biladigan tillar | `languages` | Optional text field |
| Dars vaqti haqida | `availability` | Optional text field only; do not represent this as a booked calendar |

The form must not expose teacher-only fields such as `experience_years`, `teaching_method`, `qualifications`, or `resume_storage_path`.

## 3. Protected fields and storage

- Set `role = 'student'` only when creating the student row. Do not offer role editing in the profile form.
- Do not send or update `teacher_verification_status`; it is server-controlled and irrelevant to the student form.
- Do not allow the browser to choose `user_id`; derive it from the authenticated identity.
- Do not claim avatar upload is available until a private Storage bucket, path rules, and upload/read policies are reviewed and tested.
- Student rows must not include teacher resume paths, teacher qualifications, or teacher verification controls.
- Never store structured weekly availability in the legacy free-text `availability` field.

## 4. Validation and save behavior

Before enabling a real save operation, verify all of the following against the staging project:

1. Auth session is present and server-verified.
2. The authenticated user can select only their own student profile.
3. A user can insert only a row whose `user_id` matches their Auth identity and whose role is `student`.
4. A user cannot change `user_id`, `role`, or protected verification fields after creation.
5. A user cannot read or modify another user's private profile.
6. Invalid levels, empty subjects, duplicate subjects, more than 20 subjects, overlong fields, and teacher-only fields are rejected.
7. Reloading the page restores the saved profile from the database; a failed save never displays a success state.

Until these checks pass, any form must be explicitly labelled as a preview and must not imply that data was saved.

## 5. Required UI states

- Loading: profile lookup is in progress.
- Signed out: explain that sign-in is required; do not show a private profile.
- No profile: offer student profile completion.
- Editing: show the current user's saved values.
- Saving: disable duplicate submission and announce progress.
- Saved: show a timestamp or clear confirmation based on the server response.
- Validation error: identify the field and preserve entered values.
- Permission/network error: explain that nothing was saved and provide a retry path.
- Empty catalog: allow a clear unavailable state; never invent teachers, courses, or lessons.

## 6. Acceptance checklist

- [ ] Public Education discovery remains accessible without registration.
- [ ] Student cabinet requires authentication.
- [ ] Student and teacher profiles remain separate rows.
- [ ] Required student fields match the database constraints exactly.
- [ ] Teacher-only fields and verification controls are absent.
- [ ] Subject selection supports 1–20 unique subjects.
- [ ] Keyboard navigation, visible focus, labels, and mobile layout are verified.
- [ ] No private data is rendered through unsafe HTML insertion.
- [ ] Save/reload and cross-user access tests pass before enabling persistence.
- [ ] Avatar upload remains unavailable until Storage security is reviewed.

## 7. Explicit non-goals for this stage

This contract does not implement profile persistence, Storage uploads, teacher discovery, course enrollment, messaging, tests, notifications, or live classes. Those are separate stages and must not be represented as working features until implemented and tested.
