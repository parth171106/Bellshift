"""AWS Lambda function URL entry point. Never issue a local editor token here."""
import base64
import os
from functools import lru_cache

from .http_api import dispatch
from .service import Service
from .store import DynamoStore


@lru_cache(maxsize=1)
def application():
    import boto3
    table = boto3.resource("dynamodb").Table(os.environ["DAYS_TABLE"])
    return Service(DynamoStore(table), os.environ["EDITOR_SHA256"])


def handler(event, context):
    method = event["requestContext"]["http"]["method"]
    path = event["rawPath"]
    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    body = event.get("body") or ""
    raw = base64.b64decode(body) if event.get("isBase64Encoded") else body.encode()
    status, out, data = dispatch(application(), method, path, headers, raw)
    return dict(statusCode=status, headers=out, isBase64Encoded=True,
                body=base64.b64encode(data).decode("ascii"))
