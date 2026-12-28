"""Checks the four secrets of the app-store environment, before a Mac spends half an hour on a build.

    KEY=... KEY_ID=... ISSUER_ID=... TEAM_ID=... python3 scripts/check-store-key.py

It asks App Store Connect who the key belongs to and whether the app is set up there. The logs of
this repository are public, so it says what is wrong and never prints a value.
"""

import base64
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

app = "com.toxictoucan.gamejournal"
ids = [app, f"{app}.widgets", f"{app}.share"]


def stop(*problems):
    for problem in problems:
        print(f"::error title=App Store key::{problem}")
    sys.exit(1)


def look(key, key_id, issuer, team):
    """What can be seen to be wrong without asking Apple."""
    found = []
    if not re.fullmatch(r"[A-Z0-9]{10}", key_id):
        found.append("APP_STORE_KEY_ID doesn't look like a Key ID, which is 10 capital letters and digits.")
    if not re.fullmatch(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", issuer.lower()):
        found.append("APP_STORE_ISSUER_ID doesn't look like an Issuer ID, which is long and has four dashes.")
    if not re.fullmatch(r"[A-Z0-9]{10}", team):
        found.append("APPLE_TEAM_ID doesn't look like a Team ID, which is 10 capital letters and digits.")
    elif team == key_id:
        found.append("APPLE_TEAM_ID and APP_STORE_KEY_ID are the same, so one of them is in the wrong place.")
    lines = key.split("\n")
    if lines[0] != "-----BEGIN PRIVATE KEY-----" or lines[-1] != "-----END PRIVATE KEY-----":
        found.append("APP_STORE_KEY isn't the whole text of the .p8 file, from the BEGIN line to the END line.")
    return found


def encode(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def raw(signature):
    """The two numbers of a signature, 32 bytes each. OpenSSL wraps them in lengths."""
    first = signature[3]
    one, rest = signature[4 : 4 + first], signature[4 + first :]
    two = rest[2 : 2 + rest[1]]
    return b"".join(part.lstrip(b"\0").rjust(32, b"\0") for part in (one, two))


def token(key, key_id, issuer):
    now = int(time.time())
    head = {"alg": "ES256", "kid": key_id, "typ": "JWT"}
    body = {"iss": issuer, "iat": now - 30, "exp": now + 600, "aud": "appstoreconnect-v1"}
    text = ".".join(encode(json.dumps(part).encode()) for part in (head, body))
    with tempfile.NamedTemporaryFile("w") as file:
        file.write(key + "\n")
        file.flush()
        done = subprocess.run(
            ["openssl", "dgst", "-sha256", "-sign", file.name], input=text.encode(), capture_output=True
        )
    if done.returncode:
        stop("APP_STORE_KEY can't be read as a key. Paste the whole text of the .p8 file again.")
    return f"{text}.{encode(raw(done.stdout))}"


def ask(path, bearer, refused="Apple knows the key but refuses this. It needs Admin access, or an agreement is waiting."):
    request = urllib.request.Request(
        f"https://api.appstoreconnect.apple.com/v1/{path}", headers={"Authorization": f"Bearer {bearer}"}
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as answer:
            return json.load(answer)
    except urllib.error.HTTPError as error:
        if error.code == 401:
            stop(
                "Apple doesn't know this key. APP_STORE_KEY, APP_STORE_KEY_ID and APP_STORE_ISSUER_ID have to be "
                "from the same Team Key, and the key must not be revoked."
            )
        if error.code == 403:
            stop(refused)
        stop(f"App Store Connect answered {error.code}.")


def main():
    # A space or a line at the end is easy to paste along, and the workflow leaves it out too.
    key = "\n".join(line.strip() for line in os.environ["KEY"].strip().splitlines())
    key_id, issuer, team = (os.environ[name].strip() for name in ("KEY_ID", "ISSUER_ID", "TEAM_ID"))
    if problems := look(key, key_id, issuer, team):
        stop(*problems)
    bearer = token(key, key_id, issuer)

    # Keys with less access can read apps and App IDs too. Only an Admin key can read the people
    # in the account, and Apple signs in the cloud only for one of those.
    ask(
        "users?limit=1&fields[users]=roles",
        bearer,
        "The key works, but it doesn't have Admin access. Make a new Team Key with the role Admin.",
    )

    problems = []
    if not ask(f"apps?filter[bundleId]={app}&limit=1", bearer)["data"]:
        problems.append("App Store Connect has no app with our bundle ID yet.")
    found = ask(f"bundleIds?filter[identifier]={app}&include=bundleIdCapabilities&limit=50", bearer)
    known = {row["attributes"]["identifier"]: row for row in found["data"]}
    kinds = {row["id"]: row["attributes"]["capabilityType"] for row in found.get("included", [])}
    for identifier in ids:
        if identifier not in known:
            problems.append(f"The App ID {identifier} is missing.")
            continue
        # The team an App ID belongs to is the start of its full name.
        if known[identifier]["attributes"].get("seedId") not in (None, team):
            problems.append(f"APPLE_TEAM_ID isn't the team that {identifier} belongs to.")
        has = known[identifier]["relationships"]["bundleIdCapabilities"].get("data") or []
        if "APP_GROUPS" not in [kinds.get(row["id"]) for row in has]:
            problems.append(f"App Groups isn't turned on for {identifier}.")
    if problems:
        stop(*problems)
    print("::notice title=App Store key::The key works, and the app and its three App IDs are there.")


if __name__ == "__main__":
    main()
