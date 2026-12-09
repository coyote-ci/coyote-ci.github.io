import gzip
import hashlib
import importlib.util
import io
import json
import os
import tarfile
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from email.message import Message
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPSHandler, build_opener
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("prepare_coyote_pages", Path(__file__).with_name("prepare-coyote-pages.py"))
adapter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)

ORIGIN = "https://coyote.example.test"
PROJECT = "00000000-0000-0000-0000-000000000001"
JOB = "00000000-0000-0000-0000-000000000002"
ARTIFACT = "00000000-0000-0000-0000-000000000003"
BUILD = "00000000-0000-0000-0000-000000000004"
SOURCE_SHA = "a" * 40
VERSION = "git-7caadd1"
INDEX = b"<!doctype html><title>Coyote CI</title>"
INDEX_ENTRY = ("./index.html", tarfile.REGTYPE, INDEX)


def website_archive(*entries):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz") as archive:
        for name, kind, content, *pax in entries:
            entry = tarfile.TarInfo(name)
            entry.type = kind
            entry.size = len(content)
            if pax:
                entry.pax_headers = pax[0]
            if entry.islnk() or entry.issym():
                entry.linkname = "index.html"
            archive.addfile(entry, io.BytesIO(content))
    return buffer.getvalue()


class Response(io.BytesIO):
    def __init__(self, url, body, content_type):
        super().__init__(body)
        self.url = url
        self.status = 200
        self.headers = Message()
        self.headers["Content-Type"] = content_type

    def geturl(self):
        return self.url

    def info(self):
        return self.headers


class AdapterTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.scratch = Path(scratch.name)
        self.archive = website_archive(("./", tarfile.DIRTYPE, b""), INDEX_ENTRY,
                           ("./docs/index.html", tarfile.REGTYPE, b"Docs"),
                           ("./.well-known/proof", tarfile.REGTYPE, b"hidden public file"))
        binding = {"kind": "version", "target_type": "artifact", "version": VERSION, "job_id": JOB,
                   "artifact_id": ARTIFACT}
        self.version = {"job_id": JOB, "version": VERSION, "tags": [binding.copy()]}
        self.artifact = {"id": ARTIFACT, "project_id": PROJECT, "job_id": JOB, "build_id": BUILD,
                         "path": adapter.ARTIFACT, "build_status": "success", "size_bytes": len(self.archive),
                         "checksum_sha256": hashlib.sha256(self.archive).hexdigest(), "version_tags": [binding.copy()]}
        self.build = {"id": BUILD, "project_id": PROJECT, "job_id": JOB, "status": "success",
                      "finished_at": "2026-12-09T12:34:56Z", "pipeline_path": adapter.PIPELINE,
                      "source_commit_sha": SOURCE_SHA,
                      "source": {"repository_url": adapter.REPOSITORY, "source_commit_sha": SOURCE_SHA}}
        self.project = {"id": PROJECT}
        self.job = {"id": JOB, "project_id": PROJECT, "repository_url": adapter.REPOSITORY + ".git",
                    "pipeline_path": adapter.PIPELINE}
        self.routes = {f"/api/projects/{PROJECT}": self.project, f"/api/jobs/{JOB}": self.job,
                       f"/api/jobs/{JOB}/version-tags?version={VERSION}": self.version,
                       f"/api/artifacts/{ARTIFACT}": self.artifact, f"/api/builds/{BUILD}": self.build}
        self.download_route = f"/api/builds/{BUILD}/artifacts/{ARTIFACT}/download"
        self.coyote = adapter.Coyote(ORIGIN, "offline-token")

    def respond(self, request, timeout):
        self.assertEqual(request.get_method(), "GET")
        self.assertEqual(request.get_header("Authorization"), "Bearer offline-token")
        self.assertEqual(request.host, "coyote.example.test")
        self.assertEqual(timeout, 10)
        route = request.selector
        if route == self.download_route:
            return Response(request.full_url, self.archive, "application/gzip")
        return Response(request.full_url, json.dumps({"data": self.routes[route]}).encode(), "application/json")

    def prepare(self, sha=None, output=None):
        with patch.object(self.coyote.opener, "open", side_effect=self.respond):
            return adapter.prepare(self.coyote, PROJECT, JOB, VERSION, self.scratch, sha, output)

    def test_exact_version_download_and_extraction(self):
        output = self.scratch / "outputs"
        artifact = self.prepare(SOURCE_SHA, output)
        values = dict(line.split("=", 1) for line in output.read_text().splitlines())
        site = Path(values["site_path"])
        self.assertEqual(values["source_sha"], SOURCE_SHA)
        self.assertEqual(artifact.artifact_id, ARTIFACT)
        self.assertEqual(artifact.build_id, BUILD)
        self.assertEqual((site / "index.html").read_bytes(), INDEX)
        self.assertEqual((site / "docs/index.html").read_bytes(), b"Docs")
        self.assertEqual((site / ".well-known/proof").read_bytes(), b"hidden public file")
        self.assertEqual(list(site.parent.iterdir()), [site])

    def assert_rejected(self, reason, sha=None):
        with self.assertRaisesRegex(adapter.VerificationError, reason):
            self.prepare(sha, self.scratch / "outputs")
        self.assertEqual(list(self.scratch.iterdir()), [])

    def test_verification_only_accepts_historical_source_and_cleans_up(self):
        self.assertEqual(self.prepare().source_sha, SOURCE_SHA)
        self.assertEqual(list(self.scratch.iterdir()), [])

    def test_version_binding_selection(self):
        tag = self.version["tags"][0]
        other_id = "00000000-0000-0000-0000-000000000005"
        self.version["tags"].extend([dict(tag, kind="channel"), dict(tag, artifact_id=other_id)])
        self.routes[f"/api/artifacts/{other_id}"] = dict(self.artifact, id=other_id, path="other.tar.gz")
        self.assertEqual(self.prepare().artifact_id, ARTIFACT)
        for tags in ([], [dict(tag, kind="channel")], [tag, tag], [dict(tag, job_id=PROJECT)]):
            with self.subTest(tags=tags), patch.dict(self.version, tags=tags):
                self.assert_rejected("exactly one immutable version binding")
        with patch.dict(self.version, tags=[dict(tag, artifact_id="../somewhere")]):
            self.assert_rejected("invalid artifact ID")

    def test_rejects_malformed_or_wrong_identity_metadata(self):
        cases = (
            (self.project, "id", JOB, "project identity"),
            (self.job, "id", PROJECT, "saved job identity"),
            (self.job, "repository_url", "https://example.test/another", "saved job repository"),
            (self.job, "pipeline_path", None, "saved job repository"),
            (self.version, "job_id", PROJECT, "unexpected job or label"),
            (self.version, "tags", {}, "invalid artifact version metadata"),
            (self.artifact, "id", JOB, "inconsistent artifact identity"),
            (self.artifact, "project_id", JOB, "inconsistent artifact identity"),
            (self.artifact, "job_id", PROJECT, "inconsistent artifact identity"),
            (self.artifact, "path", None, "missing logical artifact path"),
            (self.artifact, "path", "build/website.tar.gz", "exactly one immutable version binding"),
            (self.artifact, "version_tags", [], "does not confirm"),
            (self.artifact, "build_id", None, "invalid producer build ID"),
            (self.build, "id", ARTIFACT, "inconsistent producer build identity"),
            (self.build, "job_id", PROJECT, "inconsistent producer build identity"),
            (self.build, "project_id", JOB, "inconsistent producer build identity"),
            (self.build, "source", {"repository_url": "https://example.test/other"}, "producer repository"),
            (self.build, "pipeline_path", ".coyote/other.yml", "producer repository"),
            (self.artifact, "checksum_sha256", None, "invalid stored SHA-256"),
            (self.artifact, "checksum_sha256", "z" * 64, "invalid stored SHA-256"),
            (self.artifact, "size_bytes", True, "invalid stored artifact size"),
            (self.artifact, "size_bytes", 0, "invalid stored artifact size"),
            (self.artifact, "size_bytes", adapter.MAX_DOWNLOAD + 1, "invalid stored artifact size"),
        )
        for payload, key, value, reason in cases:
            with self.subTest(key=key, reason=reason), patch.dict(payload, {key: value}):
                self.assert_rejected(reason)

    def test_rejects_ineligible_producer(self):
        for status in ("failed", "canceled", "running", None):
            with self.subTest(status=status), patch.dict(self.build, status=status):
                self.assert_rejected("terminal success")
        for completed in (None, "2026-12-09", "2026-02-31T12:34:56Z"):
            with self.subTest(completed=completed), patch.dict(self.build, finished_at=completed):
                self.assert_rejected("invalid producer completion time")
        for source_sha in (None, SOURCE_SHA[:7], "z" * 40, "b" * 40):
            with self.subTest(source_sha=source_sha), patch.dict(self.build, source_commit_sha=source_sha,
                                                                trigger_commit_sha=SOURCE_SHA):
                self.assert_rejected("inconsistent full producer source SHA")
        self.assert_rejected("does not match the dispatch revision", "b" * 40)

    def test_rejects_bad_configuration_before_network_access(self):
        for origin in (None, "http://coyote.example.test", ORIGIN + "/api", ORIGIN + ":443",
                       "https://coyote.example.test@other.test", ORIGIN + "\n"):
            with self.subTest(origin=origin), self.assertRaisesRegex(adapter.VerificationError, "COYOTE_ORIGIN"):
                adapter.Coyote(origin, "offline-token")
        with self.assertRaisesRegex(adapter.VerificationError, "COYOTE_READ_TOKEN"):
            adapter.Coyote(ORIGIN, "")
        for overrides, reason in (({"project_id": ""}, "COYOTE_PROJECT_ID"), ({"job_id": ""}, "COYOTE_JOB_ID"),
                                  ({"version": "git-good&job=other"}, "version input"),
                                  ({"publish_sha": "aaaaaaa"}, "dispatch source SHA")):
            args = dict(project_id=PROJECT, job_id=JOB, version=VERSION, publish_sha=None) | overrides
            with patch.object(self.coyote.opener, "open") as opener, self.assertRaisesRegex(adapter.VerificationError, reason):
                adapter.resolve_artifact(self.coyote, **args)
            opener.assert_not_called()

    def test_rejects_http_errors_without_exposing_response_content(self):
        for code, reason in ((401, "authentication failed"), (403, "access denied"), (404, "not found"),
                             (429, "unexpected HTTP status"), (503, "unexpected HTTP status")):
            error = HTTPError(ORIGIN, code, "sensitive error", None, io.BytesIO(b"sensitive body"))
            with self.subTest(code=code), patch.object(self.coyote.opener, "open", side_effect=error):
                with self.assertRaisesRegex(adapter.VerificationError, rf"^project lookup: {reason} \(HTTP {code}\)$"):
                    adapter.prepare(self.coyote, PROJECT, JOB, VERSION, self.scratch)
        for error, reason in ((URLError("sensitive host"), "transfer failed"), (TimeoutError(), "timed out")):
            with patch.object(self.coyote.opener, "open", side_effect=error):
                with self.assertRaisesRegex(adapter.VerificationError, reason):
                    adapter.prepare(self.coyote, PROJECT, JOB, VERSION, self.scratch)

    def test_redirect_handler_does_not_send_token_to_redirect_target(self):
        for target in (ORIGIN + "/elsewhere", "https://another.example.test/"):
            with self.subTest(target=target):
                response = Response(ORIGIN + "/api/test", b"", "text/html")
                response.code = response.status = 302
                response.msg = "Found"
                response.headers["Location"] = target
                handler = HTTPSHandler()
                with patch.object(handler, "https_open", return_value=response) as opener:
                    self.coyote.opener = build_opener(handler, adapter.NoRedirect())
                    with self.assertRaisesRegex(adapter.VerificationError, "redirect refused"):
                        self.coyote.metadata("/api/test", "project lookup")
                opener.assert_called_once()

    def test_rejects_unexpected_or_unusable_metadata_responses(self):
        route = f"/api/projects/{PROJECT}"
        cases = ((200, ORIGIN + route, "text/html", b"{}", "expected JSON"),
                 (200, ORIGIN + route, "application/json", b"{", "invalid JSON"),
                 (200, ORIGIN + route, "application/json", b"{}", "missing metadata"),
                 (200, ORIGIN + route, "application/json", b" " * (adapter.MAX_JSON + 1), "exceeds size limit"),
                 (206, ORIGIN + route, "application/json", b"{}", "unexpected HTTP response"),
                 (200, "https://elsewhere.test/", "application/json", b"{}", "unexpected HTTP response"))
        for status, url, content_type, body, reason in cases:
            response = Response(url, body, content_type)
            response.status = status
            with self.subTest(reason=reason), patch.object(self.coyote.opener, "open", return_value=response):
                with self.assertRaisesRegex(adapter.VerificationError, reason):
                    self.coyote.metadata(route, "project lookup")

    def test_download_size_and_checksum_failures_clean_up(self):
        for size, checksum, reason in ((len(self.archive) + 1, self.artifact["checksum_sha256"], "truncated"),
                                       (len(self.archive) - 1, self.artifact["checksum_sha256"], "exceeds stored size"),
                                       (len(self.archive), "0" * 64, "SHA-256 mismatch")):
            with self.subTest(reason=reason), patch.dict(self.artifact, size_bytes=size, checksum_sha256=checksum):
                self.assert_rejected(reason)

    def reject_archive(self, archive, reason):
        self.archive = archive
        self.artifact.update(size_bytes=len(archive), checksum_sha256=hashlib.sha256(archive).hexdigest())
        self.assert_rejected(reason)

    def test_unsafe_archive_paths_and_entries_are_rejected(self):
        for name in ("/root", "../outside", "dir/../escape", "C:/outside", "dir//file", "./.git/config",
                     "assets/.github/workflows/test.yml", "name\nwith-control", "dir\\child"):
            with self.subTest(name=name):
                self.reject_archive(website_archive(INDEX_ENTRY, (name, tarfile.REGTYPE, b"x")), "unsafe.*path")
        for kind in (tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.FIFOTYPE, tarfile.CHRTYPE, tarfile.GNUTYPE_SPARSE):
            with self.subTest(kind=kind):
                self.reject_archive(website_archive(INDEX_ENTRY, ("bad", kind, b"")), "link, special, or sparse")
        self.reject_archive(website_archive(INDEX_ENTRY, ("bad", tarfile.REGTYPE, b"", {"SCHILY.filetype": "sparse"})),
                            "link, special, or sparse")

    def test_archive_conflicts_and_missing_index_are_rejected(self):
        self.reject_archive(website_archive(INDEX_ENTRY, ("index.html", tarfile.REGTYPE, b"duplicate")), "duplicate")
        child = ("docs/index.html", tarfile.REGTYPE, b"child")
        parent = ("docs", tarfile.REGTYPE, b"parent")
        for first, second in ((child, parent), (parent, child)):
            self.reject_archive(website_archive(INDEX_ENTRY, first, second), "conflicting")
        self.reject_archive(website_archive(child), "regular root index.html")
        self.reject_archive(website_archive(("index.html", tarfile.DIRTYPE, b"")), "regular root index.html")

    def test_archive_limits_and_terminator(self):
        for limit, value, reason in (("MAX_MEMBERS", 1, "member count"), ("MAX_FILE", 1, "file path or size"),
                                     ("MAX_EXPANDED", 1, "expanded size"), ("MAX_TAR", 1024, "decompressed tar")):
            with self.subTest(limit=limit), patch.object(adapter, limit, value):
                self.assert_rejected(reason)
        data = gzip.decompress(website_archive(INDEX_ENTRY))
        self.reject_archive(gzip.compress(data[:1024] + b"!" * 512 + data[1536:]), "invalid tar terminator")
        self.reject_archive(gzip.compress(data + b"extra"), "data after the tar terminator")
        self.reject_archive(b"not a gzip archive", "invalid or unreadable website archive")

    def test_output_failure_removes_extracted_files(self):
        with self.assertRaises(OSError):
            self.prepare(SOURCE_SHA, self.scratch / "missing" / "outputs")
        self.assertEqual(list(self.scratch.iterdir()), [])

    def test_main_logs_only_verified_values_and_rejects_other_refs(self):
        env = {"GITHUB_REF": "refs/heads/main", "PUBLISH": "false", "COYOTE_ORIGIN": ORIGIN,
               "COYOTE_READ_TOKEN": "offline-token", "COYOTE_PROJECT_ID": PROJECT, "COYOTE_JOB_ID": JOB,
               "ARTIFACT_VERSION": VERSION, "RUNNER_TEMP": str(self.scratch)}
        with patch.dict(os.environ, env, clear=True), patch.object(adapter, "Coyote", return_value=self.coyote), \
                patch.object(self.coyote.opener, "open", side_effect=self.respond), redirect_stdout(io.StringIO()) as log:
            self.assertEqual(adapter.main(), 0)
        self.assertIn(self.artifact["checksum_sha256"], log.getvalue())
        self.assertNotIn("offline-token", log.getvalue())
        with patch.dict(os.environ, env | {"GITHUB_REF": "refs/heads/feature"}, clear=True), \
                redirect_stderr(io.StringIO()) as log:
            self.assertEqual(adapter.main(), 1)
        self.assertIn("must run from main", log.getvalue())