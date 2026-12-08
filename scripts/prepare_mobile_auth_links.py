#!/usr/bin/env python3
"""Prepare review-only KSOL verified-link association files, never deploy them."""
import argparse
import json
import re
from pathlib import Path

PACKAGE = "online.krishansir.app"
CALLBACK_PATH = "/mobile-auth/callback"
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "android" / "build" / "mobile-auth-link-review"

def association_files(fingerprint: str, team_id: str) -> dict:
    # One exact permanent Android signer; never authorize a debug key.
    # Apple Team ID is the real identifier from the signed app provisioning.
    raw = fingerprint.strip()
    if not (re.fullmatch(r"[0-9a-fA-F]{64}", raw) or
            re.fullmatch(r"(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}", raw)):
        raise ValueError("Use the SHA-256 fingerprint of the permanent Android release certificate.")
    raw = raw.replace(":", "").upper()
    if len(set(raw)) == 1:
        raise ValueError("Placeholder fingerprint is not allowed.")
    if not re.fullmatch(r"[A-Z0-9]{10}", team_id) or len(set(team_id)) == 1:
        raise ValueError("Use the actual ten-character Apple Team ID.")
    cert = ":".join(raw[i:i+2] for i in range(0, 64, 2))
    return {
        "assetlinks.json": [{
            "relation": ["delegate_permission/common.handle_all_urls"],
            "target": {
                "namespace": "android_app",
                "package_name": PACKAGE,
                "sha256_cert_fingerprints": [cert],
            },
        }],
        "apple-app-site-association": {
            "applinks": {
                "apps": [],
                "details": [{"appID": team_id + "." + PACKAGE, "paths": [CALLBACK_PATH]}],
            },
        },
    }

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--android-sha256", required=True)
    parser.add_argument("--apple-team-id", required=True)
    parser.add_argument("--confirm-release-identity", required=True,
                        choices=["REVIEW VERIFIED IDENTITIES"])
    args = parser.parse_args()
    try:
        files = association_files(args.android_sha256, args.apple_team_id)
    except ValueError as exc:
        parser.error(str(exc))
    # Fixed review directory: no public/, deployment, credentials, or API changes.
    if OUTPUT.resolve() != OUTPUT or not OUTPUT.is_relative_to(ROOT):
        parser.error("Unsafe review output path.")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        target = OUTPUT / name
        if target.is_symlink():
            parser.error("Refusing a symbolic-link output.")
        target.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print("Review-only files created in android/build/mobile-auth-link-review.")
    print("Do not publish until signed device identity and callback behavior are verified.")
    print("Android manifest path restriction, iOS entitlement and exact Supabase redirect remain separate gates.")

if __name__ == "__main__":
    main()
