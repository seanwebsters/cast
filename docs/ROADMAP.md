# CAST roadmap

What exists today is in the README. This page lists what's next, in priority order. Each item names the extension point it builds on.

## Phase 2: complete the production loop (next)

1. **Video generation adapters** (Runway, Kling, Seedance, Google Veo) as `ProviderAdapter`s for `video`, so the workflow's image-to-video stage runs instead of being skipped. Includes async polling jobs for long renders and storage of video assets.
2. **Sound, music and premium voice** (ElevenLabs adapter): `audio.sfx`, `audio.music`, and multilingual `audio.tts` with voice-consent records on each character's voice profile.
3. **Move all generations to jobs.** Character Studio and Production Studio calls become background jobs with live progress (today they are synchronous server actions), which removes serverless duration limits.
4. **Document text extraction** for PDF, DOCX and PPTX uploads so they are indexed into knowledge (today they are stored but not indexed).
5. **Email delivery** for invitations, approval requests and decisions.
6. **Consistency review v2:** palette metrics computed from pixels, silhouette comparison, and automatic review of every workflow image before it reaches an approval gate.

## Phase 3: depth per module

- **Film & Animation:** editing timeline (shots, voice, music), animatics, review annotations on frames and video timecodes.
- **Game Studio:** sandboxed interactive web-game prototypes generated from the game design document, a playtest SDK with session capture, and engine-ready asset exports (GLB/FBX, sprite sheets).
- **Social Studio:** platform connectors (Meta, TikTok, YouTube) for scheduling and performance tracking; publishing goes through the existing *publish* approval.
- **Audio & Story:** long-form Sleep Story assembly (narration + soundscape + pacing analysis).
- **Consumer Products:** 3D product visualisation (3D provider adapters), tech-pack export, factory sample review against turnarounds.
- **Character Studio:** 3D model viewer (GLB), rig metadata, pose library from approved poses.

## Phase 4: enterprise

- **SSO:** SAML and OIDC (Okta, Entra ID, Google), SCIM provisioning, enforced-SSO setting (currently shown as "Not yet available").
- **Private deployments:** single-tenant installs, customer-managed encryption keys, data residency per organisation, a private model endpoint adapter (`custom`).
- **Compliance programme:** controls are designed for it (audit log, RLS, retention, access control), but CAST holds no certifications today and claims none.
- **Billing:** Stripe-backed annual licences plus usage-based AI pass-through from the `generations` ledger, invoice reconciliation against provider billing, cost allocation exports.
- **White label:** custom domain, logo upload, product name, sub-tenant workspaces under a partner organisation.
- **Global rate limiting and quotas** in Postgres or Redis (today the limiter is per instance).
- **Public API and webhooks** for DAM, PLM and production-tracking integrations (ShotGrid, ftrack).
- **Per-organisation calibration** of time and cost savings estimates (today these are fixed assumptions in `src/lib/metrics.ts`, shown next to each estimate).

## Known limitations of this build

- Ordering, retries and rate limits are tuned for a pilot, not for large-scale batch generation.
- No virus or malware scanning of uploads.
- Asset retention deletion isn't automated (prompt redaction is).
- The UI is desktop-first; complex editors (the workflow canvas) are usable but not optimised on phones.
