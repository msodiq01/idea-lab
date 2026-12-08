# Teacher profile review — implementation contract

## Purpose
Provide a private, client-side review of teacher profile information before a future trusted verification workflow is available.

## Fields and schema limits
- Display name: required, trimmed length 2–100 for the public projection preview (the private draft schema allows up to 120).
- Bio: optional, maximum 600 characters for the public projection preview (the private draft schema allows up to 1,200).
- Experience: required integer 0–60.
- Teaching method: required, trimmed length 2–300.
- Qualifications: required, trimmed length 2–1,500; private.
- At least one subject must be selected in the current subject selector before a review preview can be produced.
- Languages are limited to 8 in the public preview, matching the public projection schema (the language selector itself can hold up to 10 page-memory choices).
- Public lesson format maps individual/group choices to individual, group, or both. The open-lesson option is not part of the current public projection and is called out separately.
- Teaching method is kept in the private review because it is not part of the current public projection allowlist.
- Subjects are shown as a local preview only; the normalized public subject relation is not yet connected.
- Optional avatar/resume uploads are not part of this step.

## Review and privacy
- A dedicated navigation item opens the profile editor.
- The review separates public-profile candidate fields from private qualifications and documents.
- All user-provided content is inserted as text, never interpreted as HTML.
- The preview is local-only and must not imply verification, publication, or a successful server save.
- Public publication requires separate explicit consent, teacher verification, and moderator approval.
- Verification status is unknown until retrieved from a trusted server source.

## Persistence and trust boundaries
- No Supabase client call, profile read/write, HTTP request, or storage upload is added.
- The browser cannot set or change teacher_verification_status.
- The verification-submit action remains visibly disabled until a trusted server endpoint, moderator role preflight, and staging tests exist.
- No private qualification text or file path is exposed to a public API.

## Acceptance criteria
1. All form fields follow the current draft schema constraints and tighter public projection preview limits.
2. Invalid values are rejected before preview.
3. At least one selected subject is required for review.
4. Preview mirrors the current public projection allowlist and separates private teaching-method/qualification information.
5. Public preview enforces the tighter name, biography, language-count, and lesson-format limits.
6. Preview is created using safe text nodes.
7. Verification and publication are not simulated.
8. No data is saved or sent to any server.
9. All teacher-cabinet inline scripts parse and regression tests pass.
