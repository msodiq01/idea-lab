# IDEA LAB Education — live classroom rollout checklist

## Current production readiness snapshot

The production Supabase project was inspected read-only on 2026-12-08.

- Project status: `ACTIVE_HEALTHY`.
- The production Edge Function list does not yet contain `education-livekit-token`.
- The production migration history currently contains the Education profile foundation, but not the pending live-session/enrollment migrations from the review branches.
- Therefore, the classroom UI must remain unavailable for real lessons until the dependent changes are reviewed, merged in order, and deployed deliberately.

No production settings, secrets, functions, or database objects were changed during this inspection.

## Required review and rollout order

These changes are stacked and depend on the preceding work:

1. PR #247 — teacher YouTube intro videos.
2. PR #248 — Education navigation and role-specific workspaces.
3. PR #249 — live session scheduling and enrollment schema/UI.
4. PR #250 — authenticated LiveKit token gateway.
5. PR #251 — browser classroom UI.

Review the migrations and RLS policies as a single feature before production rollout. Do not merge the later PRs ahead of their dependencies.

## LiveKit server configuration

Create a LiveKit project in the service account managed by the project owner. Keep the API secret private.

In Supabase Dashboard, open the project's Edge Functions Secrets page and add these server-only values:

| Secret name | Expected value |
| --- | --- |
| `LIVEKIT_URL` | LiveKit WebSocket endpoint, normally `wss://...` |
| `LIVEKIT_API_KEY` | API key paired with the project |
| `LIVEKIT_API_SECRET` | Matching API secret |

Never put these values in the browser, `education.html`, GitHub, issue comments, or chat. Do not commit a `.env` file. Supabase supplies the `SUPABASE_URL` and legacy `SUPABASE_ANON_KEY` variables used by the current gateway implementation.

The gateway deliberately returns a configuration error until all three LiveKit values are present. It must not fall back to a client-side secret or an unauthenticated token issuer.

## Deployment sequence after approval

1. Merge PRs #247–#251 in dependency order after review.
2. Apply the reviewed Education migrations in order, starting with the existing Education profile foundation and then the intro-video and live-session/enrollment migrations.
3. Configure the three LiveKit secrets in Supabase Dashboard.
4. Deploy only the `education-livekit-token` Edge Function with JWT verification enabled.
5. Confirm the deployed function appears in the Edge Functions list.
6. Test with separate teacher and learner accounts:
   - unverified teacher cannot obtain a teacher token;
   - verified teacher can enter their own published session;
   - teacher cannot enter another teacher's session;
   - learner cannot enter without confirmed enrollment;
   - learner token cannot publish microphone, camera, screen, or room data;
   - sessions outside the permitted time window are rejected;
   - expired or invalid Supabase sessions are rejected.
7. Only after those checks pass, enable real classroom entry for users.

## Browser test checklist

Use HTTPS and current desktop/mobile browsers. Camera and microphone access are browser permissions and must be granted by the participant.

- [ ] Teacher joins and sees the classroom.
- [ ] Teacher can enable/disable microphone and camera.
- [ ] Teacher can start/stop screen sharing.
- [ ] Learner receives teacher audio/video but has no publishing controls.
- [ ] Remote participant departure removes all their video tiles.
- [ ] Closing the dialog during a pending connection cancels the join.
- [ ] Network interruption displays a useful status and allows a clean rejoin.
- [ ] Mobile layout remains usable in portrait orientation.

## Current limitations

- Learners are subscribe-only in this first release; no student microphone/camera publishing or unmoderated student chat.
- No recording, egress, room-admin grant, or client-side token minting.
- Attendance tracking, hand-raise moderation, teacher announcements, and class chat are separate future work.
- Browser camera/microphone tests cannot pass until a LiveKit project is configured and the function is deployed.
