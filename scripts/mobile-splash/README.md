# Approved KSOL startup animation V2

This directory stages the approved splash for the existing Android/iOS **debug** build workflow. No website deployment, signing, live services or public release are enabled by this change.

Upload the exact generated file `KSOL_Splash_Integration_v2.zip` to this directory on the `feature/ksol-mobile-auth` branch. The existing workflow will prepare the same local resources for both platforms, using a pinned SHA-256 and refusing changed source anchors. Without the archive, the build is unchanged. Do not rename the file or extract it into this folder.

Expected SHA-256: `de3b8966ca16614d3766a1539ba8bde4e297b3f163fc9221105bdc655d17fb70`.

The package uses seven locally bundled artwork frames and shared Compose crossfades, with a separate progress line that finishes only on real readiness. The unconfigured debug shell does not deliberately wait for the entire 6.5-second preview; its first real layout signals readiness. The configured runtime uses its existing student-session initialization gate. The MP4 is a reference preview and is not played by the native implementation. OS-level launch screens remain platform-controlled.

Build and device verification are required after the archive is added; this is not evidence that the currently installed app has been updated. Keep public release on hold.
