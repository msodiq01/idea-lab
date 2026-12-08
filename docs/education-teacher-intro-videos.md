# IDEA LAB — Teacher introduction videos

## Purpose

Teacher sample/introduction videos are hosted by the teacher on YouTube and embedded inside IDEA LAB. This is a preview/intro feature; it is not the live lesson classroom.

## Implemented in this branch

- Teacher-only submission panel appears when the signed-in user has an IDEA LAB teacher profile.
- The form accepts YouTube watch, youtu.be, and Shorts links; the browser validates the host and extracts only the 11-character video ID.
- The public feed reads only rows marked `published`; database RLS additionally requires the teacher profile to be currently `verified`.
- Videos are embedded using YouTube's privacy-enhanced `youtube-nocookie.com` host, with lazy loading and a YouTube fallback link.
- Teachers can see their own submissions and remove pending submissions. The database delete policy also limits deletion to pending rows.
- If the database migration is not yet installed, the page shows a helpful unavailable message instead of breaking the Education page.

## Data and privacy

- Store only the YouTube video ID, not arbitrary iframe or HTML snippets.
- The table is separate from `education_profiles`; no resume, avatar path, learning goals, or other private profile fields are exposed in the public video feed.
- Every new submission starts as `pending`. Client users cannot set or change publication status or teacher display-name snapshot.
- Public reads require both `published` status and a currently `verified` teacher profile.
- The verification helper lives in the internal `idea_private` schema, not the exposed `idea_app` PostgREST schema. Keep `idea_private` out of Supabase API "Exposed schemas"; RLS can still invoke the helper without exposing it as a public RPC.
- Teachers may delete only their own `pending` submissions; published/rejected/archived records are retained for moderation history.
- The public row contains a display-name snapshot and video metadata only.
- Moderation state changes must be performed through a trusted server-side/admin process.

## YouTube handling

Supported URL forms include `youtube.com/watch?v=...`, `youtu.be/...`, and `youtube.com/shorts/...`. Non-YouTube hosts and malformed IDs are rejected. The stored video ID is rendered as:

`https://www.youtube-nocookie.com/embed/VIDEO_ID`

The iframe uses a descriptive title, `loading="lazy"`, and `referrerpolicy="strict-origin-when-cross-origin"`. Some videos may disallow embedding; a fallback link opens the same video on YouTube. Do not accept user-supplied iframe markup. The video owner remains responsible for having rights to share the content and following YouTube's rules.

## Moderation and safety

Before publishing, a moderator should check that the video is relevant to the stated subject, that the teacher identity/profile is verified, and that the video is suitable for the learning audience. Do not expose private contact details on the video card. Add a report pathway before opening public submissions at scale.

## Migration and rollout

1. Review `20261208160000_idea_app_education_intro_videos.sql`.
2. Test it on a non-production database or disposable Supabase branch.
3. Verify anon cannot read pending/rejected/archived rows or private education profile fields.
4. Verify teachers can submit only pending rows and cannot update `status` or `teacher_display_name`.
5. Verify an unverified teacher's published row remains hidden from public reads.
6. Apply to production only after the checks pass.
7. Merge and deploy the UI only after migration readiness is confirmed.

## Not included

This work does not implement moderator controls, a report pathway, YouTube API integration, course playlists, or live video classes. It does not modify existing education profiles.
