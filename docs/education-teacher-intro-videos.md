# IDEA LAB — Teacher introduction videos

## Purpose

Teacher introduction and sample videos are hosted by teachers on YouTube or Vimeo and displayed in the Education catalogue. This feature is separate from the LiveKit live-classroom system.

## Architecture

- Reuses the existing `idea_app.education_teacher_intro_media` table.
- Reuses the existing teacher submission, own-video, archive, moderator queue, and moderator review RPCs.
- Adds only a bounded public catalogue RPC: `public.idea_lab_list_public_education_intro_videos`.
- Does not create a second intro-video table or a parallel moderation state machine.

## Teacher submission

- Only signed-in users with an Education teacher profile can submit.
- Server-side RPC validates HTTPS YouTube/Vimeo links, title/description lengths, and explicit teacher consent.
- A new submission starts as `pending`.
- A teacher can see their own current video and archive it. A new video can be submitted after the active one is archived; rejected submissions can be corrected and resubmitted through the existing workflow.
- Teachers cannot approve or publish their own videos.

## Moderator review

- The existing `education-moderation.html` queue uses `idea_lab_list_pending_education_teacher_intro_videos`.
- Moderators approve or reject through `idea_lab_review_education_teacher_intro_video`.
- Rejections require a clear moderation note.
- The server verifies the moderator role; hiding controls in the browser is not the security boundary.

## Public visibility and privacy

The new public catalogue RPC returns only videos meeting all of these conditions:

1. Video status is `approved` and `published_at` is set.
2. Teacher's public profile is `published`.
3. Teacher identity is currently verified.
4. Moderator approval and teacher's public-profile consent are present.
5. Teacher has at least one published lesson.

The public projection returns the public teacher ID, display name, video title/description/provider, subjects and a server-generated embed URL. It does not return the teacher's account UUID, email, phone, private profile fields, or moderation notes.

## Embedding

- Only HTTPS `www.youtube-nocookie.com` and `player.vimeo.com` embed URLs are accepted by the browser.
- Iframe markup is created with DOM APIs; user-provided HTML is never inserted.
- Frames load lazily and use a strict referrer policy.
- If embedding is blocked by the video provider, the teacher can still share the original video through their provider.

## Migration and rollout

1. Apply the existing Education teacher intro-video and moderation migrations first.
2. Apply `20261228120000_idea_lab_education_public_intro_video_catalogue.sql` afterward.
3. Run the SQL integration and Node contract tests on staging.
4. Confirm anonymous visitors see only approved videos from verified, published, consented teacher profiles.
5. Confirm teacher submission creates a pending item in the existing moderator queue.
6. Confirm a moderator can approve/reject and that approved videos appear in the public catalogue only after the teacher profile is also published.

This PR does not apply migrations to Supabase, deploy production, or merge itself.
