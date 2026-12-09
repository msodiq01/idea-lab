# IDEA LAB Education: profile field mapping and persistence gates

Status: read-only implementation audit recorded as documentation. This file does not add a migration, enable uploads, write profile data, change verification, or deploy.

## Sources inspected

- `supabase/migrations/20261208120000_idea_app_education_profiles.sql`
- `teacher-cabinet.html` on `feat/education-teacher-profile-review` (the draft UI chain represented by PR #269)
- `education.html` on the repository default branch
- Existing draft PRs #259 and #263–#268

The teacher-cabinet preview branch and the default branch are different snapshots. Do not assume the preview branch is already deployed.

## Existing database contract

The private `idea_app.education_profiles` table has one row per `(user_id, role)`. A user may have one student row and one teacher row.

| Column | Current contract | Notes |
|---|---|---|
| `user_id` | Auth user UUID | Owner-scoped RLS; insert must use the signed-in user's ID. |
| `role` | `student` or `teacher` | Required; client cannot change the identity of an existing row. |
| `display_name` | Required, 2–120 characters | UI must not set a narrower limit without a deliberate product decision. |
| `subjects` | Required text array, 1–20 values, combined text up to 1,600 chars | Not a foreign-key relation to the subject catalogue. Store canonical labels only as a temporary compatibility measure; this does not provide reliable taxonomy joins or slug-based filtering. |
| `bio` | Text, max 1,200 chars | Teacher preview currently limits it to 600; that is a UI limit, not the DB limit. |
| `languages` | Text | No structured language code, proficiency, or certificate model. |
| `availability` | Text | No structured weekday/time-slot model. |
| `learning_level` | Student-only enum-like text: beginner/intermediate/advanced | Required for student rows. |
| `learning_goal` | Student-only text, trimmed length 2–500 | Required for student rows. |
| `experience_years` | Teacher-only integer 0–60 | Required for teacher rows. |
| `teaching_method` | Teacher-only text, trimmed length 2–300 | Required; this is not the structured lesson-format selector. |
| `qualifications` | Teacher-only private text, trimmed length 2–1,500 | Never copy to public teacher catalogue. |
| `avatar_storage_path` | Optional owner-scoped path | Path shape is constrained; storage bucket/policies must be verified separately before uploads are enabled. |
| `resume_storage_path` | Optional teacher-only PDF path | Private owner path; no raw path or document should be exposed publicly. |
| `teacher_verification_status` | Server-controlled: unverified/pending/verified/rejected | Browser role cannot insert/update this field. A profile save must not submit for verification. |
| `created_at`, `updated_at` | Timestamps | Update timestamp should be set consistently by the trusted write path. |

The table is private. Anonymous users must not query it. The public teacher catalogue uses a separate projection and must never expose private qualifications, resume paths, or private profile data.

## UI-to-database mapping

### Teacher preview branch

| UI control | Current UI behavior | Existing destination | Decision before persistence |
|---|---|---|---|
| Name and surname | Required, currently max 100 | `display_name` | Align validation with DB maximum 120, or explicitly document the stricter UI rule. |
| Short introduction | Optional, currently max 600 | `bio` | 600 is valid but narrower than DB max 1,200; decide one shared limit. |
| Subjects | Selects active catalogue subjects; preview extracts visible labels | `subjects text[]` | Persist canonical labels only for now; do not claim relational catalogue filtering. A future normalized relation needs its own reviewed migration. |
| Languages | Selectable list, up to 10 | `languages text` | Serialization format is not defined. Also the final preview currently rejects more than 8 although the selector allows 10; resolve this mismatch before saving. |
| Experience | Integer 0–60 | `experience_years` | Direct mapping after integer validation. |
| Teaching method | Required free text 2–300 | `teaching_method` | Direct mapping; do not overload it with lesson-format JSON. |
| Qualifications | Required private text 2–1,500 | `qualifications` | Private only; exclude from public projection. |
| Individual/group/open formats | In-memory selection; per-format duration, delivery mode, and capacity | No dedicated columns | Not persistable as structured data under the current schema. Do not pack into `teaching_method` or imply saved settings. |
| Weekly availability | In-memory seven-day schedule with up to six intervals/day | `availability text` only | No agreed serialization/versioning contract. Do not save arbitrary JSON into this text field without a separate reviewed contract. |
| Avatar and resume | No upload controls in this preview | Optional storage-path columns | Upload flow remains disabled until bucket, owner-only policies, size/type checks, cleanup, and authenticated API tests pass. |

### Default-branch role onboarding

The default-branch `education.html` includes student and teacher role selection and a shared profile form.

- Student fields map to `display_name`, `subjects`, `bio`, `languages`, `availability`, `avatar_storage_path`, `learning_level`, and `learning_goal`.
- Teacher fields map to `display_name`, `subjects`, `bio`, `languages`, `availability`, `avatar_storage_path`, `experience_years`, `teaching_method`, `qualifications`, and optional `resume_storage_path`.
- The current student subject input is comma-separated text; enforce the database's 1–20 subject count and canonical subject selection before persistence.
- The form uploads files before writing the profile row. If the row write fails, the current catch path does not automatically remove already-uploaded objects. Add safe cleanup/compensation before enabling uploads.
- The code targets the `idea-user-assets` Storage bucket. Staging audit found Storage uploads/policies are not configured; do not enable this path until separately verified.
- The role onboarding reveals the general Education workspace after role selection; it does not establish a complete student cabinet with real learning, course, test, application, or schedule data.

## Existing draft PR coverage

- PR #267 adds in-memory lesson-format selection: individual/group/open, duration, delivery mode, and capacity. It does not persist these values.
- PR #268 adds in-memory weekly availability: seven weekdays, up to six intervals/day, validation, and Asia/Tashkent timezone labeling. It does not persist these values.
- PR #266 adds in-memory language selection. It does not persist language codes or proficiency.
- PR #265/#263 connect subject selection to the public subject catalogue but retain the current text-array compatibility boundary.
- PR #269 adds a local teacher-profile review preview only; it does not authenticate, read/write the private profile, upload files, or submit for verification.
- No dedicated student-cabinet page was found in the inspected PR #269 branch. A separate student workspace must be implemented and tested rather than treating the role gate as a cabinet.

## Required gates before implementation

1. Define a versioned, validated data contract for language selection, lesson formats, and weekly availability. Decide whether these become normalized tables or dedicated structured columns; do not silently reinterpret existing text fields.
2. Decide whether subject IDs/slugs need a normalized teacher-subject relation. Until then, keep canonical labels and clearly limit filtering claims.
3. Align UI limits with database constraints, including the teacher language selector/review mismatch and student subject count.
4. Keep private profile CRUD authenticated and owner-scoped. Never let browser code set teacher verification or public publication state.
5. Keep file uploads disabled until the private bucket and owner-only policies, upload validation, cleanup on failed profile writes, and two-user isolation tests are verified.
6. Build the student cabinet as its own completed workspace with real data contracts; do not present the generic Education landing/workspace as a finished cabinet.
7. Run automated and authenticated API tests, then desktop/mobile UI checks. Production migration, deployment, and PR merge require separate approval.

## Current conclusion

The schema can support the basic student and teacher profile fields, but it cannot faithfully persist the current structured teacher language, lesson-format, or weekly-availability UI. The student role onboarding exists in the default-branch page, but a complete student cabinet was not found in the inspected teacher-cabinet draft branch. No implementation or rollout is authorized by this audit.
