#!/usr/bin/env python3
"""Upload an .aab to Google Play internal testing.

Called by deploy-mobile.sh. Needs a Play service-account key at
$PLAY_SERVICE_ACCOUNT_JSON (default ~/.secrets/play-service-account.json) —
see DEPLAY setup in DEPLOY.md; only the account owner can create it.

Deliberately targets the INTERNAL track and nothing else. Production is a
decision with a 12-tester/14-day gate behind it and real regulatory questions
about a public stock-signal app; it must never be something a deploy script can
do by accident.
"""
import os
import socket
import sys
from pathlib import Path

PACKAGE = "app.raanu.mobile"
TRACK = "internal"
KEY = Path(os.getenv("PLAY_SERVICE_ACCOUNT_JSON",
                     Path.home() / ".secrets" / "play-service-account.json"))

# ⚠️ THE UPLOAD IS CHUNKED, AND resumable=True ALONE DID NOT DO THAT.
#
# The first real release attempt (8 Dec 2026, versionCode 9) died with
# "timeout: The read operation timed out" AFTER a clean, correctly signed
# 55 MB build. The cause was not the network being slow in general:
# MediaFileUpload's default chunk size is 100 MB, which is larger than the
# bundle, so the "resumable" upload was a SINGLE 55 MB PUT. One request,
# nothing to resume, and one socket timeout throws the whole thing away.
#
# 4 MB chunks make each request small enough to finish, give next_chunk()
# something to retry, and let the upload survive a stall instead of
# restarting. The bundle only grows from here, so this is not a one-off fix.
CHUNK = 4 * 1024 * 1024
RETRIES = 5

# httplib2 takes no timeout of its own here, so it falls back to the socket
# default — which is None, i.e. the OS default, and that is what expired.
SOCKET_TIMEOUT = 300


def main(aab: str, version_code: str) -> int:
    if not KEY.exists():
        print(f"✗ no Play service-account key at {KEY}\n"
              f"  One-time setup — see DEPLOY.md. Until then the build is on "
              f"your Desktop and can be uploaded by hand.")
        return 2

    from google.oauth2 import service_account
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    socket.setdefaulttimeout(SOCKET_TIMEOUT)

    creds = service_account.Credentials.from_service_account_file(
        str(KEY), scopes=["https://www.googleapis.com/auth/androidpublisher"])
    api = build("androidpublisher", "v3", credentials=creds,
                cache_discovery=False)

    edits = api.edits()
    edit_id = edits.insert(body={}, packageName=PACKAGE).execute()["id"]

    media = MediaFileUpload(aab, mimetype="application/octet-stream",
                            resumable=True, chunksize=CHUNK)
    req = edits.bundles().upload(packageName=PACKAGE, editId=edit_id,
                                 media_body=media)
    size_mb = os.path.getsize(aab) / 1048576
    up = None
    while up is None:
        # num_retries covers the transient 5xx/timeout inside one chunk; the
        # chunking covers the rest. Progress is printed because a silent
        # multi-minute upload is indistinguishable from a hung one, which is
        # exactly how the first failure looked.
        status, up = req.next_chunk(num_retries=RETRIES)
        if status:
            print(f"    {status.progress() * 100:5.1f}%  of {size_mb:.0f} MB",
                  flush=True)
    uploaded_vc = up["versionCode"]
    print(f"  uploaded versionCode {uploaded_vc}")

    # ONE version code in the release. Uploading a bundle adds to the release
    # rather than replacing it, so a release can end up holding several — Play
    # then serves only the highest and errors on the rest as "completely
    # shadowed". Setting the list explicitly makes that impossible.
    edits.tracks().update(
        packageName=PACKAGE, editId=edit_id, track=TRACK,
        body={"track": TRACK,
              "releases": [{"versionCodes": [str(uploaded_vc)],
                            "status": "completed"}]}).execute()

    edits.commit(packageName=PACKAGE, editId=edit_id).execute()
    print(f"  ✓ live on the {TRACK} track — testers get it in a few minutes")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("usage: play_upload.py <path-to-aab> <version-code>")
        sys.exit(1)
    try:
        sys.exit(main(sys.argv[1], sys.argv[2]))
    except Exception as e:
        # Never fail silently: the build succeeded and is on the Desktop, so
        # say so rather than leaving it looking like nothing happened.
        print(f"✗ upload failed: {type(e).__name__}: {e}")
        # The build is the expensive half and it already succeeded. Say how to
        # retry WITHOUT rebuilding, because deploy-mobile.sh bumps the version
        # code on every run — re-running it would discard a perfectly good
        # bundle and burn a version code for nothing.
        print("  The bundle is still on your Desktop, and the build was fine.")
        print(f"  Retry the upload alone:\n"
              f"    python3 tools/play_upload.py {sys.argv[1]} {sys.argv[2]}")
        sys.exit(1)
