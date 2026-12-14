#!/usr/bin/env python3
"""Synthetic package contract tests, no network or production data."""
import base64
import json
import tempfile
import unittest
from pathlib import Path
from prepare_public_brand import prepare, APPROVAL
from validate_public_study import validate_brand

def fixture():
    # Synthetic marker bytes for signature/hash contract; not a photo decoder test.
    blob=b"\xff\xd8\xffsynthetic-brand\xff\xd9"
    image="data:image/jpeg;base64,"+base64.b64encode(blob).decode()
    return {"id":"12345678-1234-1234-1234-123456789abc","version_number":1,
            "status":"published","published_at":"2026-12-14T10:00:00+00:00",
            "config":{"hero":{"htetMissionPoster":image,"sliderConfig":json.dumps({"slides":[{"id":"a","image":image,"enabled":True},{"id":"b","image":image,"enabled":False}]})},
                      "header":{"logoImage":image},"sections":{},"palette":"navy"}}

class BrandTests(unittest.TestCase):
    def stage(self, root, row=None):
        manifest, files = prepare(row or fixture())
        manifest["releaseApproval"]=APPROVAL
        root.mkdir()
        (root/"index.json").write_text(json.dumps(manifest),encoding="utf-8")
        for name, blob in files.items():
            (root/name).write_bytes(blob)
        return manifest, files

    def test_roundtrip_and_dedup(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/"brand"
            manifest, files=self.stage(root)
            self.assertEqual(manifest["schemaVersion"],2)
            self.assertEqual(len(manifest["items"]),3)
            self.assertEqual(len(files),1)
            self.assertEqual(validate_brand(root),(3,sum(map(len,files.values()))))
            self.assertEqual(json.loads(manifest["config"]["hero"]["sliderConfig"])["slides"][1]["image"],"")

    def test_corruption_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/"brand"
            _,files=self.stage(root)
            name,blob=next(iter(files.items()))
            (root/name).write_bytes(blob[:-3]+b"x"+blob[-2:])
            with self.assertRaises(ValueError): validate_brand(root)

    def test_approval_and_extra_files_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/"brand"
            manifest,_=self.stage(root)
            (root/"unapproved.jpg").write_bytes(b"x")
            with self.assertRaises(ValueError): validate_brand(root)
            (root/"unapproved.jpg").unlink()
            manifest["releaseApproval"]="NOT_APPROVED"
            (root/"index.json").write_text(json.dumps(manifest))
            with self.assertRaises(ValueError): validate_brand(root)

    def test_draft_and_inline_data_rejected(self):
        row=fixture()
        row["status"]="draft"
        with self.assertRaises(ValueError): prepare(row)
        row=fixture()
        row["config"]["header"]["other"]="data:image/jpeg;base64,AAAA"
        with self.assertRaises(ValueError): prepare(row)

    def test_missing_package_disabled(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(validate_brand(Path(tmp)/"absent"),(0,0))

if __name__=="__main__":
    unittest.main()
