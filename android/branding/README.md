# Final approved mobile logo assets

Use two separately approved original image files, without recoloring or redrawing:

- `launcher.png`: dark-purple rounded-square design, Android launcher/install icon, Android 12+ splash, iOS app icon. SHA-256: `90fdc82b9b13bddbff7715ec98c22de1cc3f269fded459808e6f92b47466fe69`.
- `badge.png`: original WebP bytes under a legacy PNG filename; round purple emblem, in-app header only. SHA-256: `db55ee98fe512d29298c1e3f8c682aa7350957283472bff1c5bcbde4a8c458d3`.

Upload both original files together to this folder. The CI script verifies their exact SHA-256 digests and copies the launcher verbatim and decodes the badge into PNG with identical decoded RGBA pixels and retained ICC profile. Neither asset is a substitute for the other. If neither has been uploaded, the previous launcher stays in use. A partial upload fails the branding preparation step rather than mixing designs. No website or database change is needed. iOS resizes the launcher to Apple's required 1024 × 1024 format; OS icon masks may affect visible corners.
