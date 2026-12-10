"""Upload an Android App Bundle (and store graphics) to Google Play.

Used by .github/workflows/mobile-android.yml. Needs the service-account JSON key in
the PLAY_SERVICE_ACCOUNT_JSON env var; that account must be invited in Play Console
(Users and permissions) with release access to the app.

usage: python scripts/play_upload.py <aab> --track internal --status draft [--images store/android]
"""
import argparse
import json
import os
import pathlib

from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

PACKAGE = "com.gobnb.app"
IMAGE_TYPES = {"icon": "icon.png", "featureGraphic": "featureGraphic.png"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("aab")
    ap.add_argument("--track", default="internal")
    # A brand-new app that has never been published only accepts "draft" releases.
    ap.add_argument("--status", default="draft", choices=["draft", "completed"])
    ap.add_argument("--images", help="folder with icon.png / featureGraphic.png")
    ap.add_argument("--language", default="en-US")
    ap.add_argument("--notes", default="Bug fixes and improvements.")
    args = ap.parse_args()

    info = json.loads(os.environ["PLAY_SERVICE_ACCOUNT_JSON"])
    creds = service_account.Credentials.from_service_account_info(
        info, scopes=["https://www.googleapis.com/auth/androidpublisher"]
    )
    api = build("androidpublisher", "v3", credentials=creds, cache_discovery=False)
    edits = api.edits()
    edit_id = edits.insert(packageName=PACKAGE, body={}).execute()["id"]

    bundle = edits.bundles().upload(
        packageName=PACKAGE,
        editId=edit_id,
        media_body=MediaFileUpload(args.aab, mimetype="application/octet-stream", resumable=True),
    ).execute()
    code = bundle["versionCode"]
    print(f"Uploaded bundle versionCode={code}")

    edits.tracks().update(
        packageName=PACKAGE,
        editId=edit_id,
        track=args.track,
        body={
            "track": args.track,
            "releases": [{
                "versionCodes": [str(code)],
                "status": args.status,
                "releaseNotes": [{"language": args.language, "text": args.notes}],
            }],
        },
    ).execute()
    print(f"Release on track '{args.track}' with status '{args.status}'")

    if args.images:
        folder = pathlib.Path(args.images)
        for image_type, name in IMAGE_TYPES.items():
            path = folder / name
            if not path.exists():
                continue
            edits.images().deleteall(
                packageName=PACKAGE, editId=edit_id, language=args.language, imageType=image_type
            ).execute()
            edits.images().upload(
                packageName=PACKAGE, editId=edit_id, language=args.language, imageType=image_type,
                media_body=MediaFileUpload(str(path), mimetype="image/png"),
            ).execute()
            print(f"Uploaded {image_type}")

    # changesNotSentForReview is required while the app is still a draft / has pending declarations.
    try:
        edits.commit(packageName=PACKAGE, editId=edit_id).execute()
    except Exception as exc:  # noqa: BLE001
        if "changesNotSentForReview" not in str(exc):
            raise
        edits.commit(packageName=PACKAGE, editId=edit_id, changesNotSentForReview=True).execute()
    print("Committed edit", edit_id)


if __name__ == "__main__":
    main()
