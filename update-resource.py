#!/usr/bin/env python3

import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit
from itertools import count
from websocket import create_connection

CONFIG = Path.home() / ".config/nspanel-monitor"

RESOURCE = (
    "/local/nspanel-performance/"
    "nspanel-performance-monitor.js"
)

endpoint = (CONFIG / "endpoint").read_text().strip()
token = (CONFIG / "token").read_text().strip()

if len(sys.argv) != 2:
    raise SystemExit("Usage: update-resource.py --check | SHA256")

argument = sys.argv[1]
check_only = argument == "--check"

if not check_only and not re.fullmatch(r"[a-f0-9]{64}", argument):
    raise SystemExit("Invalid SHA256")

ws = create_connection(endpoint, timeout=15)

try:
    greeting = json.loads(ws.recv())

    if greeting.get("type") != "auth_required":
        raise RuntimeError("Unexpected API response")

    ws.send(json.dumps({
        "type": "auth",
        "access_token": token
    }))

    auth = json.loads(ws.recv())

    if auth.get("type") != "auth_ok":
        raise RuntimeError("Authentication failed")

    ids = count(1)

    def request(command, **kwargs):
        request_id = next(ids)

        ws.send(json.dumps({
            "id": request_id,
            "type": command,
            **kwargs
        }))

        while True:
            result = json.loads(ws.recv())

            if result.get("id") != request_id:
                continue

            if not result.get("success"):
                raise RuntimeError(result.get("error"))

            return result.get("result")

    def get_resources():
        return request("lovelace/resources/list")

    resources = get_resources()

    matches = [
        r for r in resources
        if urlsplit(r["url"]).path == RESOURCE
    ]

    conflicts = [
        r["url"] for r in resources
        if re.search(
            r"(nspanel-performance|monitor-1\.7).*\.js",
            urlsplit(r["url"]).path
        )
        and urlsplit(r["url"]).path != RESOURCE
    ]

    if conflicts:
        raise RuntimeError(
            "Conflicting resources: " + str(conflicts)
        )

    if len(matches) != 1:
        raise RuntimeError(
            f"Expected one resource, found {len(matches)}"
        )

    resource = matches[0]
    resource_id = resource["id"]

    print("PASS: Home Assistant API")
    print("PASS: No conflicting resources")
    print("Current URL:", resource["url"])

    if not check_only:
        new_url = RESOURCE + "?v=" + argument[:12]

        if resource["url"] != new_url:
            request(
                "lovelace/resources/update",
                resource_id=resource_id,
                res_type="module",
                url=new_url
            )
            print("PASS: Resource updated")
        else:
            print("PASS: Resource already current")

        updated = get_resources()

        if not any(
            r["id"] == resource_id
            and r["url"] == new_url
            for r in updated
        ):
            raise RuntimeError("Resource verification failed")

        print("PASS: Resource verified")
        print("New URL:", new_url)

finally:
    ws.close()
