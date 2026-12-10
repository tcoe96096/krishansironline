# iOS launch verification and updated branding

The iOS build now includes a launch smoke check that extracts the exact simulator ZIP, verifies ARM64, installs it on an available iPhone simulator, launches it, checks that the process remains alive, and saves screenshot/log diagnostics. This is not an Appetize test. Public release is unchanged.

The original user-approved artwork is expected at scripts/mobile-splash/KSOL_Original_Logo.webp (SHA-256 f3efeb9a95e669cb2dd4bfc69e7df520badbc49423f780965ab6745d8fcb8f9e). Upload that exact file without renaming. Until it is supplied, the generator explicitly warns that the legacy source remains in use. The iOS icon now fills the canvas without the previous extra white margin. No Android source changes.

Use the inner KSOL-simulator.zip from a successful workflow run for a new Appetize upload. If Appetize still fails, collect the Appetize debug logs rather than assuming an icon-cache or splash bug.
