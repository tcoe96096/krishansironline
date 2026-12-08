# Approved mobile logo

The latest approved design is the dark-purple rounded-square KSOL artwork.
Upload the original PNG as `launcher.png`. The same artwork is automatically used for the Android installation/launcher icon, Android 12+ splash screen, iOS icon, and shared in-app header. No redraw, recoloring or crop is performed by the preparation script. The optional `badge.png` is only for a separately approved alternate header image; do not add one for the current design.

Current approved source: 1254 × 1254 RGB PNG.
SHA-256: `90fdc82b9b13bddbff7715ec98c22de1cc3f269fded459808e6f92b47466fe69`.

Run `python3 scripts/prepare_mobile_branding.py` before a local build. CI runs the same script automatically when the artwork is committed. The iOS icon is resized to Apple's 1024 × 1024 format. Device OS launcher masks may change the visible outer corners. If no artwork has been uploaded, the previous icon remains in use.
