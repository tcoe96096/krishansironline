# Digital Smart Classroom (approved design 3)

Replaces the previous V2 ZIP integration. Native Android MediaPlayer and iOS AVPlayer play a local clip without network or audio. The separate readiness indicator remains indeterminate until the first shared home layout/frame, then completes and fades. The clip holds its last frame if loading takes longer. Missing/invalid playback falls back to the repository-approved logo. Existing configured authentication entry is not enabled by this change.

Upload the exact `ksol_classroom_intro.mp4` to this directory on the `feature/ksol-mobile-auth` branch. This is the chosen Classroom video with only its baked-in fake loading footer removed. The existing debug workflow copies it to both resource folders after verifying SHA-256 `476da12d0bab2fa6ee4d167df59e1ed532a9961aec288df6eb9c59eec48fbb02`. For a local build run `python3 scripts/mobile-splash/prepare.py` first. No V2 ZIP is needed.

Video is aspect-fit on a full-screen matching dark background, so the logo is not cropped. OS-controlled launch screen remains separate. Very fast startup may show only a brief intro rather than the full six seconds; no artificial six-second delay. No production release, signing or website changes. Verify on actual devices after both debug builds pass.
