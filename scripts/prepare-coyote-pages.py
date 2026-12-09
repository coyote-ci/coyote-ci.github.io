"""Verify one Coyote website artifact for the GitHub Pages workflow."""

import gzip
import hashlib
import http.client
import json
import os
import re
import shutil
import signal
import sys
import tarfile
import tempfile
import zlib
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import NamedTuple
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

REPOSITORY = "https://github.com/coyote-ci/coyote-ci.github.io"
PIPELINE = ".coyote/pipeline.yml"
ARTIFACT = "website.tar.gz"
UUID = r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"
SOURCE_SHA = r"[0-9a-f]{40}"
CHUNK_SIZE = 64 * 1024
MAX_JSON = 1024 * 1024
MAX_DOWNLOAD = 16 * 1024 * 1024
MAX_FILE = 16 * 1024 * 1024
MAX_EXPANDED = 64 * 1024 * 1024
MAX_TAR = 72 * 1024 * 1024
MAX_MEMBERS = 4096
MAX_TAG_TARGETS = 16


class VerificationError(Exception):
    pass


class WebsiteArtifact(NamedTuple):
    artifact_id: str
    build_id: str
    source_sha: str
    checksum: str
    size: int


def require(condition, message):
    if not condition:
        raise VerificationError(message)


def matches(pattern, value):
    return isinstance(value, str) and re.fullmatch(pattern, value) is not None


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request_timeout(_signum, _frame):
    raise TimeoutError


class Coyote:
    def __init__(self, origin, token):
        require(matches(r"https://(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*", origin),
                "COYOTE_ORIGIN must be the approved HTTPS origin without a port, path, or trailing slash")
        require(matches(r"[!-~]+", token), "COYOTE_READ_TOKEN is missing or invalid")
        self.origin = origin
        self.token = token
        self.opener = build_opener(ProxyHandler({}), NoRedirect())

    @contextmanager
    def get(self, route, operation, accept, deadline):
        request = Request(self.origin + route, headers={
            "Authorization": f"Bearer {self.token}", "Accept": accept, "Accept-Encoding": "identity",
        })
        previous_handler = signal.signal(signal.SIGALRM, request_timeout)
        try:
            signal.setitimer(signal.ITIMER_REAL, deadline)
            with self.opener.open(request, timeout=10) as response:
                require(response.status == 200 and response.geturl() == request.full_url
                        and response.headers.get("Content-Encoding", "identity") == "identity"
                        and response.headers.get("Content-Range") is None,
                        f"{operation}: unexpected HTTP response")
                yield response
        except HTTPError as error:
            error.close()
            if 300 <= error.code < 400:
                reason = "redirect refused"
            else:
                reason = {401: "authentication failed", 403: "access denied", 404: "not found"}.get(
                    error.code, "unexpected HTTP status")
            raise VerificationError(f"{operation}: {reason} (HTTP {error.code})") from None
        except (URLError, OSError, http.client.HTTPException) as error:
            reason = "request timed out" if isinstance(error, TimeoutError) else "transfer failed"
            raise VerificationError(f"{operation}: {reason}") from None
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)
            signal.signal(signal.SIGALRM, previous_handler)

    def metadata(self, route, operation):
        with self.get(route, operation, "application/json", 20) as response:
            require(response.headers.get_content_type() == "application/json",
                    f"{operation}: expected JSON")
            body = response.read(MAX_JSON + 1)
        require(len(body) <= MAX_JSON, f"{operation}: metadata exceeds size limit")
        try:
            envelope = json.loads(body)
        except (ValueError, RecursionError):
            raise VerificationError(f"{operation}: invalid JSON") from None
        require(isinstance(envelope, dict) and isinstance(envelope.get("data"), dict),
                f"{operation}: missing metadata")
        return envelope["data"]

    def download(self, artifact, destination):
        route = f"/api/builds/{artifact.build_id}/artifacts/{artifact.artifact_id}/download"
        digest = hashlib.sha256()
        remaining = artifact.size
        with self.get(route, "artifact download", "application/octet-stream", 60) as response:
            content_length = response.headers.get("Content-Length")
            require(content_length is None or content_length == str(artifact.size),
                    "artifact download: Content-Length does not match stored size")
            with destination.open("xb") as output:
                while chunk := response.read(min(CHUNK_SIZE, remaining + 1)):
                    remaining -= len(chunk)
                    require(remaining >= 0, "artifact download: exceeds stored size")
                    digest.update(chunk)
                    output.write(chunk)
        require(remaining == 0, "artifact download: truncated before stored size")
        require(digest.hexdigest() == artifact.checksum, "artifact download: SHA-256 mismatch")


def artifact_bindings(payload, key, job_id, version):
    tags = payload.get(key)
    require(isinstance(tags, list) and all(isinstance(tag, dict) for tag in tags),
            "invalid artifact version metadata")
    return [tag for tag in tags if tag.get("kind") == "version" and tag.get("target_type") == "artifact"
            and tag.get("version") == version and tag.get("job_id") == job_id]


def resolve_artifact(coyote, project_id, job_id, version, publish_sha):
    require(matches(UUID, project_id), "COYOTE_PROJECT_ID must be the verified project UUID")
    require(matches(UUID, job_id), "COYOTE_JOB_ID must be the verified saved job UUID")
    require(matches(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", version), "invalid artifact version input")
    require(publish_sha is None or matches(SOURCE_SHA, publish_sha), "invalid dispatch source SHA")

    project = coyote.metadata(f"/api/projects/{project_id}", "project lookup")
    require(project.get("id") == project_id, "unexpected project identity")
    job = coyote.metadata(f"/api/jobs/{job_id}", "saved job lookup")
    require(job.get("id") == job_id and job.get("project_id") == project_id, "unexpected saved job identity")
    require(job.get("repository_url") in (REPOSITORY, REPOSITORY + ".git")
            and job.get("pipeline_path") == PIPELINE, "unexpected saved job repository or pipeline")

    query = urlencode({"version": version})
    labels = coyote.metadata(f"/api/jobs/{job_id}/version-tags?{query}", "version lookup")
    require(labels.get("job_id") == job_id and labels.get("version") == version,
            "version response has unexpected job or label")
    bindings = artifact_bindings(labels, "tags", job_id, version)
    require(len(bindings) <= MAX_TAG_TARGETS, "too many immutable artifact targets for this version")
    candidates = []
    for binding in bindings:
        artifact_id = binding.get("artifact_id")
        require(matches(UUID, artifact_id), "invalid artifact ID in immutable version binding")
        detail = coyote.metadata(f"/api/artifacts/{artifact_id}", "artifact detail")
        require(detail.get("id") == artifact_id and detail.get("job_id") == job_id
                and detail.get("project_id") == project_id, "inconsistent artifact identity")
        path = detail.get("path")
        require(isinstance(path, str) and path, "missing logical artifact path")
        if path == ARTIFACT:
            candidates.append(detail)
    require(len(candidates) == 1, "expected exactly one immutable version binding for website.tar.gz")

    detail = candidates[0]
    artifact_id, build_id = detail["id"], detail.get("build_id")
    bound = artifact_bindings(detail, "version_tags", job_id, version)
    require(len(bound) == 1 and bound[0].get("artifact_id") == artifact_id,
            "artifact detail does not confirm the immutable version binding")
    require(matches(UUID, build_id), "missing or invalid producer build ID")
    checksum, size = detail.get("checksum_sha256"), detail.get("size_bytes")
    require(matches(r"[0-9a-f]{64}", checksum), "missing or invalid stored SHA-256")
    require(type(size) is int and 0 < size <= MAX_DOWNLOAD, "invalid stored artifact size")

    build = coyote.metadata(f"/api/builds/{build_id}", "producer build lookup")
    require(build.get("id") == build_id and build.get("job_id") == job_id
            and build.get("project_id") == project_id, "inconsistent producer build identity")
    require(build.get("status") == "success" and detail.get("build_status") == "success",
            "producer did not reach terminal success")
    finished_at = build.get("finished_at")
    require(matches(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})", finished_at),
            "missing or invalid producer completion time")
    try:
        datetime.fromisoformat(finished_at.replace("Z", "+00:00"))
    except ValueError:
        raise VerificationError("invalid producer completion time") from None
    source = build.get("source")
    require(isinstance(source, dict) and source.get("repository_url") in (REPOSITORY, REPOSITORY + ".git")
            and build.get("pipeline_path") == PIPELINE, "unexpected producer repository or pipeline")
    source_sha = build.get("source_commit_sha")
    require(matches(SOURCE_SHA, source_sha) and source.get("source_commit_sha") == source_sha,
            "missing or inconsistent full producer source SHA")
    require(publish_sha is None or source_sha == publish_sha, "producer source SHA does not match the dispatch revision")
    return WebsiteArtifact(artifact_id, build_id, source_sha, checksum, size)


class BoundedTarStream:
    def __init__(self, stream):
        self.stream = stream
        self.remaining = MAX_TAR
        self.last_chunk = b""

    def read(self, size):
        chunk = self.stream.read(min(size, self.remaining + 1))
        self.remaining -= len(chunk)
        require(self.remaining >= 0, "decompressed tar exceeds size limit")
        self.last_chunk = chunk
        return chunk


def archive_path(name):
    if name in (".", "./"):
        return ()
    parts = tuple(name.removeprefix("./").split("/"))
    require(len(parts) <= 32 and len(name) <= 1024
            and not re.match(r"[A-Za-z]:", parts[0])
            and not re.search(r"[\\\x00-\x1f\x7f]", name)
            and not any(part.lower() in ("", ".", "..", ".git", ".github") for part in parts),
            "archive contains an unsafe or Pages-excluded path")
    return parts


def extract_website(archive, destination):
    destination.mkdir()
    seen = set()
    expanded = 0
    try:
        with gzip.open(archive, "rb") as compressed:
            stream = BoundedTarStream(compressed)
            zero_block = bytes(tarfile.BLOCKSIZE)
            with tarfile.open(fileobj=stream, mode="r|", bufsize=tarfile.BLOCKSIZE) as bundle:
                for member in bundle:
                    require(len(seen) < MAX_MEMBERS, "archive exceeds member count limit")
                    directory = member.type == tarfile.DIRTYPE
                    sparse = (member.issparse() or member.pax_headers.get("SCHILY.filetype") == "sparse"
                              or any(key.startswith("GNU.sparse.") for key in member.pax_headers))
                    require((directory or member.type in (tarfile.REGTYPE, tarfile.AREGTYPE))
                            and not sparse, "archive contains a link, special, or sparse entry")
                    parts = archive_path(member.name)
                    require(parts not in seen, "archive contains duplicate paths")
                    seen.add(parts)
                    target = destination.joinpath(*parts)
                    if directory:
                        require(member.size == 0, "archive directory has file data")
                        target.mkdir(parents=True, exist_ok=True)
                        continue
                    require(parts and 0 <= member.size <= MAX_FILE, "invalid archive file path or size")
                    expanded += member.size
                    require(expanded <= MAX_EXPANDED, "archive exceeds expanded size limit")
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with bundle.extractfile(member) as content, target.open("xb") as output:
                        shutil.copyfileobj(content, output, CHUNK_SIZE)
                require(stream.last_chunk == zero_block and stream.read(tarfile.BLOCKSIZE) == zero_block,
                        "archive has an invalid tar terminator")
                while padding := stream.read(CHUNK_SIZE):
                    require(not any(padding), "archive has data after the tar terminator")
    except (FileExistsError, NotADirectoryError, IsADirectoryError):
        raise VerificationError("archive contains conflicting file and directory paths") from None
    except (tarfile.TarError, EOFError, OSError, ValueError, RecursionError, zlib.error):
        raise VerificationError("invalid or unreadable website archive") from None
    require((destination / "index.html").is_file(), "archive must contain a regular root index.html")


def prepare(coyote, project_id, job_id, version, runner_temp, publish_sha=None, output_file=None):
    artifact = resolve_artifact(coyote, project_id, job_id, version, publish_sha)
    staging = Path(tempfile.mkdtemp(prefix="coyote-pages-", dir=runner_temp))
    keep_site = False
    try:
        archive, site = staging / ARTIFACT, staging / "site"
        coyote.download(artifact, archive)
        extract_website(archive, site)
        if publish_sha is not None:
            archive.unlink()
            with output_file.open("a", encoding="utf-8") as output:
                output.write(f"source_sha={artifact.source_sha}\nsite_path={site}\n")
            keep_site = True
        return artifact
    finally:
        if not keep_site:
            shutil.rmtree(staging)


def main():
    try:
        require(os.environ.get("GITHUB_REF") == "refs/heads/main", "the adapter must run from main")
        publish = os.environ.get("PUBLISH")
        require(publish in ("false", "true"), "PUBLISH must be true or false")
        version = os.environ.get("ARTIFACT_VERSION")
        artifact = prepare(
            Coyote(os.environ.get("COYOTE_ORIGIN"), os.environ.get("COYOTE_READ_TOKEN")),
            os.environ.get("COYOTE_PROJECT_ID"), os.environ.get("COYOTE_JOB_ID"),
            version, Path(os.environ["RUNNER_TEMP"]),
            publish_sha=os.environ["GITHUB_SHA"] if publish == "true" else None,
            output_file=Path(os.environ["GITHUB_OUTPUT"]) if publish == "true" else None,
        )
        print(f"Verified version {version}, artifact {artifact.artifact_id}, build {artifact.build_id}")
        print(f"Producer {artifact.source_sha}: {artifact.size} bytes, SHA-256 {artifact.checksum}")
    except VerificationError as error:
        print(f"Coyote Pages verification failed: {error}", file=sys.stderr)
        return 1
    except (KeyError, OSError, ValueError):
        print("Coyote Pages verification failed: runner configuration or filesystem error", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())