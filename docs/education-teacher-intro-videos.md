# IDEA LAB — Teacher introduction videos

## Purpose

Teacher sample/introduction videos are hosted by the teacher on YouTube and embedded inside IDEA LAB. This is a preview/intro feature; it is not the live lesson classroom.

## Data and privacy

- Store only the YouTube video ID, not an arbitrary iframe or HTML snippet.
- The table is separate from `education_profiles`; no resume, avatar path, learning goals, or other private profile fields are exposed.
- A teacher can submit a video only after creating an IDEA LAB teacher profile.
- Every new submission starts as `pending`. A teacher cannot set or change publication status through the client API.
- Public visitors can read only `published` rows whose owner currently has a `verified` teacher profile.
- The public row contains a display-name snapshot and the video metadata only.
- A teacher can edit their own video metadata or delete their own submission. Publication/rejection/archive transitions are an admin operation and must be performed through a trusted server-side process.

## YouTube handling

Accept a YouTube watch URL, youtu.be URL, or supported YouTube Shorts URL in the UI, then parse and store only the 11-character video ID. Reject non-YouTube hosts and malformed IDs. Render with the YouTube privacy-enhanced embed host:

`https://www.youtube-nocookie.com/embed/VIDEO_ID`

Use a responsive iframe with a descriptive title, `loading="lazy"`, and `referrerpolicy="strict-origin-when-cross-origin"`. Do not accept user-supplied iframe markup. Some videos may disallow embedding; show a clear fallback instead of a broken player. The video owner remains responsible for rights and YouTube's rules.

## Moderation and safety

Before publishing, a moderator should check that the video is relevant to the stated subject, that the teacher identity/profile is verified, and that the video does not contain unsafe, misleading, or inappropriate material. Do not expose private contact details on the video card. Provide a report pathway before opening public submissions at scale.

## Migration and rollout

1. Review the migration `20261208160000_idea_app_education_intro_videos.sql`.
2. Test it on a non-production database or a disposable Supabase branch.
3. Verify anon cannot read pending/rejected/archived rows and cannot read any private education profile fields.
4. Verify authenticated teachers can submit only pending rows and cannot update `status` or `teacher_display_name`.
5. Verify an unverified teacher's published row is still hidden from public reads.
6. Apply to production only after the checks pass.
7. Build the teacher dashboard form and public video feed as a separate application change.

## Not included

This migration does not implement the UI, YouTube URL parser, moderation dashboard, live video classes, or any YouTube API integration. It does not change existing education profiles.
