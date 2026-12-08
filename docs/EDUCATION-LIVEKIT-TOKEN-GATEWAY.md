# IDEA LAB Education — LiveKit token gateway

## Purpose

This Edge Function is the server-side authorization boundary for future IDEA LAB live classrooms. The browser never receives the LiveKit API secret and cannot mint its own room token.

## Required server secrets

Configure these only in the Supabase Edge Functions secret manager for the intended project:

- `LIVEKIT_URL` — secure LiveKit WebSocket URL beginning with `wss://` (required by the gateway in every environment).
- `LIVEKIT_API_KEY` — project API key.
- `LIVEKIT_API_SECRET` — matching project API secret.

Supabase supplies `SUPABASE_URL` and `SUPABASE_ANON_KEY` to Edge Functions. Do not put any of these values in `education.html`, browser JavaScript, GitHub source, or public issue comments. Never paste secrets into ChatGPT or commit them.

No LiveKit credentials are configured by this code change. The function returns HTTP 503 until the server-side values are configured.

## Request

Authenticated Supabase user:

```http
POST /functions/v1/education-livekit-token
Authorization: Bearer <Supabase access token>
Content-Type: application/json

{ "sessionId": "<education_sessions UUID>" }
```

The Supabase gateway also has `verify_jwt = true`; the function independently resolves the user with Supabase Auth and uses that user's JWT for all database reads, so the existing RLS policies remain in force.

## Authorization rules

- The session must exist and have `published` status.
- The teacher must own the session and still have `teacher_verification_status = verified`.
- A learner must have a `confirmed` enrollment for that exact session.
- The room opens 15 minutes before the scheduled start and closes 15 minutes after the scheduled end.
- The room identifier is derived from the opaque session UUID. Participant identity is a stable, session-scoped HMAC pseudonym derived from the session ID and authenticated user ID using the server-side LiveKit API secret. Repeated token requests for one user therefore reuse one identity in that room; LiveKit's duplicate-identity behavior prevents parallel duplicate participant entries. Names are generic role labels, not profile names or contact details.
- Tokens are valid for 10 minutes for the initial connection.
- The gateway does not yet provide distributed rate limiting. Keep the endpoint behind Supabase JWT verification, monitor usage, and add a shared rate-limit store before broad public rollout.

## Initial permissions

- Teacher: subscribe, publish camera/microphone/screen share, and publish room data.
- Learner: subscribe only. Camera, microphone, and room-data publishing are denied by explicit token grants until a separately reviewed teacher-controlled permission workflow is implemented.
- No room-admin, room-create, recording, or egress grants are issued.

This is a conservative first-stage permission model. It does not yet implement the browser classroom, teacher mute/unmute controls, attendance, chat, or moderation console.

## Rollout status

- Source and automated contract tests only.
- No production secrets configured.
- No Edge Function deployed.
- No live room can be joined through the production site yet.
- Deploy only after the dependent education migrations and UI changes have been reviewed and approved.
