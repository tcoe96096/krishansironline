# Approved mobile logo assets

Upload the exact two approved PNGs here, in a single commit:

- `launcher.png`: square blue launcher design.
- `badge.png`: circular transparent in-app emblem.

The CI script copies these assets without redrawing. Android uses the existing launcher and Android 12+ splash resource name; iOS generates the required opaque 1024 × 1024 app icon from the approved square artwork. Shared Compose reads the badge from its bundled resource and displays it in the top bar. If neither new asset is supplied, the existing launcher is retained and the new header image is omitted. Both must be present together. Run `python3 scripts/prepare_mobile_branding.py` before local builds.

The operating system may mask launcher icon corners. No website or database changes are needed.
