# Teacher profile review — implementation contract

## Purpose
Provide a private, client-side review of teacher profile information before a future trusted verification workflow is available.

## Fields and schema limits
- Display name: required, trimmed length 2–120.
- Bio: optional, maximum 1,200 characters.
- Experience: required integer 0–60.
- Teaching method: required, trimmed length 2–300.
- Qualifications: required, trimmed length 2–1,500; private.
- At least one subject must be selected in the current subject selector before a review preview can be produced.
- Languages and lesson formats are displayed when selected; they remain page-memory previews and are not treated as persisted profile data.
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
1. All form fields follow the current draft schema constraints.
2. Invalid values are rejected before preview.
3. At least one selected subject is required for review.
4. Preview separates public-candidate and private information.
5. Preview is created using safe text nodes.
6. Verification and publication are not simulated.
7. No data is saved or sent to any server.
8. All teacher-cabinet inline scripts parse and regression tests pass.
