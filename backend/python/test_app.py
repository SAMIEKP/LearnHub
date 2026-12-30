import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from app import (
    AssistantRateLimiter,
    _extract_pdf_page_texts,
    _extract_pdf_text,
    _load_local_assistant_resources,
    create_app,
)


class SearchApiTests(unittest.TestCase):
    def setUp(self):
        self.resources = [
            {"title": "Mathematics", "subject": "algebra"},
            {"title": "Biology", "subject": "science"},
            {"title": "Biology revision", "subject": "science"},
        ]
        self.client = create_app(lambda: self.resources).test_client()

    def test_health(self):
        response = self.client.get("/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["status"], "ok")

    def test_search_returns_ranked_results_from_loader(self):
        response = self.client.get("/search?q=biology")

        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["total"], 2)
        self.assertEqual(body["results"][0]["title"], "Biology")
        self.assertEqual(response.headers["Access-Control-Allow-Origin"], "http://localhost:3000")

    def test_search_applies_category_before_ranking_and_pagination(self):
        self.resources = [
            {"id": "biology", "title": "Biology notes", "subject": "Biology"},
            {"id": "math", "title": "Mathematics notes", "subject": "Mathematics"},
        ]

        response = self.client.get("/search", query_string={
            "q": "notes",
            "category": "math",
            "per_page": 1,
        })

        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["total"], 1)
        self.assertEqual([item["id"] for item in body["results"]], ["math"])

    def test_search_rejects_unknown_category(self):
        response = self.client.get("/search?q=biology&category=unknown")

        self.assertEqual(response.status_code, 400)

    def test_search_returns_matches_from_extracted_document_text(self):
        self.resources = [{
            "id": "geography-document",
            "title": "Geography document",
            "extracted_text": (
                "A cell is the basic unit of life. Land forms change over time. "
                "Land Use affects the environment."
            ),
        }]

        for query in ("cell", "Land", "land forms", "Land Use"):
            with self.subTest(query=query):
                response = self.client.get("/search", query_string={"q": query})
                body = response.get_json()
                self.assertEqual(response.status_code, 200)
                self.assertEqual(body["total"], 1)
                self.assertEqual(body["results"][0]["id"], "geography-document")

    def test_search_returns_word_counts_and_pdf_pages_and_sorts_by_matches(self):
        self.resources = [
            {
                "id": "fewer-matches",
                "title": "Cell division notes",
                "extracted_text": "Cell division",
                "page_texts": ("Cell division",),
            },
            {
                "id": "more-matches",
                "title": "Cell division guide",
                "extracted_text": "Cell division cell division cell",
                "page_texts": ("Cell division cell", "Cell division"),
            },
        ]

        response = self.client.get("/search?q=cell%20division")

        results = response.get_json()["results"]
        self.assertEqual(response.status_code, 200)
        self.assertEqual(results[0]["id"], "more-matches")
        self.assertEqual(results[0]["match_count"], 5)
        self.assertEqual(results[0]["matched_pages"], [1, 2])
        self.assertEqual(results[1]["match_count"], 2)
        self.assertEqual(results[1]["matched_pages"], [1])

    def test_search_uses_verified_resources_from_local_sqlite(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "learnhub.sqlite"
            with closing(sqlite3.connect(database_path)) as connection:
                connection.execute("""
                    CREATE TABLE resources (
                        id TEXT,
                        title TEXT,
                        description TEXT,
                        subject TEXT,
                        form TEXT,
                        resource_type TEXT,
                        author TEXT,
                        created_at TEXT,
                        review_status TEXT,
                        storage_name TEXT,
                        mime_type TEXT
                    )
                """)
                connection.executemany(
                    "INSERT INTO resources VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    [
                        (
                            "land-forms", "Land Forms", "Physical geography",
                            "Geography", "Form 2", "notes", "Teacher",
                            "2026-01-02", "verified", "", "",
                        ),
                        (
                            "pending-land-forms", "Land Forms Draft", "Geography",
                            "Geography", "Form 2", "notes", "Teacher",
                            "2026-01-01", "pending", "", "",
                        ),
                    ],
                )
                connection.commit()

            with patch.dict(os.environ, {"DATABASE_PATH": str(database_path)}):
                client = create_app().test_client()
                response = client.get("/search?q=Land%20forms")

        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["total"], 1)
        self.assertEqual(body["results"][0]["id"], "land-forms")
        self.assertEqual(body["results"][0]["form"], "Form 2")

    def test_search_paginates_results(self):
        response = self.client.get("/search?q=biology&page=2&per_page=1")

        body = response.get_json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["page"], 2)
        self.assertEqual(body["per_page"], 1)
        self.assertEqual(len(body["results"]), 1)

    def test_search_does_not_return_private_resource_content_or_storage_paths(self):
        self.resources = [{
            "id": "approved-resource",
            "title": "Biology",
            "subject": "science",
            "extracted_text": "Private indexed resource text",
            "file_path": "private/bucket/resource.pdf",
        }]
        self.client = create_app(lambda: self.resources).test_client()

        response = self.client.get("/search?q=biology")

        result = response.get_json()["results"][0]
        self.assertEqual(result["id"], "approved-resource")
        self.assertNotIn("extracted_text", result)
        self.assertNotIn("page_texts", result)
        self.assertNotIn("file_path", result)

    def test_search_validates_pagination(self):
        response = self.client.get("/search?q=biology&per_page=101")

        self.assertEqual(response.status_code, 400)
        self.assertIn("per_page", response.get_json()["error"])

    def test_post_payload_remains_supported(self):
        response = self.client.post(
            "/search",
            json={"query": "biology", "resources": self.resources},
        )

        self.assertEqual(response.status_code, 200)

    def test_assistant_only_receives_verified_resources(self):
        resources = [
            {"id": "approved", "verification_status": "verified"},
            {"id": "pending", "verification_status": "pending"},
            {"id": "rejected", "verification_status": "rejected"},
        ]
        received = {}

        def respond(question, approved_resources, context=None, history=None):
            received["question"] = question
            received["resources"] = approved_resources
            received["context"] = context
            received["history"] = history
            return {
                "answer": "Cells are the basic units of life. [1]",
                "sources": [{"resource_id": "approved", "title": "Cell Biology"}],
            }

        client = create_app(
            assistant_responder=respond,
            assistant_user_loader=lambda _token: resources,
            token_verifier=lambda token: {"id": "student-1"} if token == "valid-token" else {},
        ).test_client()
        response = client.post("/assistant/chat", json={
            "question": "What is a cell?",
            "context": {"resource_id": "approved", "title": "Cell Biology"},
            "history": [{"role": "user", "content": "Tell me about cells"}],
        }, headers={"Authorization": "Bearer valid-token"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(received["question"], "What is a cell?")
        self.assertEqual([resource["id"] for resource in received["resources"]], ["approved"])
        self.assertEqual(received["context"]["resource_id"], "approved")
        self.assertEqual(response.get_json()["sources"][0]["title"], "Cell Biology")
        self.assertFalse(response.get_json()["needsTeacherHelp"])

    def test_local_assistant_resource_loader_includes_resources_without_descriptions(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "learnhub.sqlite"
            with closing(sqlite3.connect(database_path)) as connection:
                connection.execute("""
                    CREATE TABLE resources (
                        id TEXT,
                        title TEXT,
                        description TEXT,
                        subject TEXT,
                        form TEXT,
                        resource_type TEXT,
                        author TEXT,
                        created_at TEXT,
                        review_status TEXT,
                        storage_name TEXT,
                        mime_type TEXT
                    )
                """)
                connection.execute(
                    "INSERT INTO resources VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        "resource-1", "Algebra Practice", "", "Mathematics", "Form 1",
                        "book", "Teacher", "2026-01-01", "verified", "", "",
                    ),
                )
                connection.commit()

            with patch.dict(os.environ, {"DATABASE_PATH": str(database_path)}):
                resources = _load_local_assistant_resources("student-1")

        self.assertEqual(len(resources), 1)
        self.assertEqual(resources[0]["id"], "resource-1")
        self.assertEqual(resources[0]["extracted_text"], "")
        self.assertEqual(resources[0]["verification_status"], "verified")

    def test_local_assistant_resource_loader_extracts_uploaded_pdf_text(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            database_path = root / "learnhub.sqlite"
            upload_directory = root / "uploads"
            upload_directory.mkdir()
            pdf_path = upload_directory / "resource.pdf"
            pdf_path.write_bytes(b"test PDF")
            with closing(sqlite3.connect(database_path)) as connection:
                connection.execute("""
                    CREATE TABLE resources (
                        id TEXT,
                        title TEXT,
                        description TEXT,
                        subject TEXT,
                        form TEXT,
                        resource_type TEXT,
                        author TEXT,
                        created_at TEXT,
                        review_status TEXT,
                        storage_name TEXT,
                        mime_type TEXT
                    )
                """)
                connection.execute(
                    "INSERT INTO resources VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        "resource-1", "Physics", "Short catalog description", "Science",
                        "Form 3", "book", "Teacher", "2026-01-01", "verified", "resource.pdf",
                        "application/pdf",
                    ),
                )
                connection.commit()

            with patch.dict(os.environ, {
                    "DATABASE_PATH": str(database_path),
                    "UPLOAD_DIRECTORY": str(upload_directory),
                }):
                with patch(
                    "app._extract_pdf_page_texts",
                    return_value=("Newton's laws of motion",),
                ) as extract_pdf_page_texts:
                    resources = _load_local_assistant_resources("student-1")

        self.assertEqual(resources[0]["extracted_text"], "Newton's laws of motion")
        self.assertEqual(resources[0]["page_texts"], ("Newton's laws of motion",))
        self.assertEqual(resources[0]["description"], "Short catalog description")
        extract_pdf_page_texts.assert_called_once()

    def test_pdf_extraction_combines_text_from_pages(self):
        reader = unittest.mock.Mock()
        reader.pages = [
            unittest.mock.Mock(extract_text=unittest.mock.Mock(return_value="Page one.")),
            unittest.mock.Mock(extract_text=unittest.mock.Mock(return_value="Page two.")),
        ]
        with patch("app.PdfReader", return_value=reader):
            _extract_pdf_text.cache_clear()
            _extract_pdf_page_texts.cache_clear()
            extracted_text = _extract_pdf_text("sample.pdf", 1, 100)

        self.assertEqual(extracted_text, "Page one.\n\nPage two.")
        self.assertEqual(_extract_pdf_page_texts("sample.pdf", 1, 100), ("Page one.", "Page two."))

    def test_assistant_validates_question(self):
        response = self.client.post("/assistant/chat", json={"question": " "})

        self.assertEqual(response.status_code, 400)
        self.assertIn("non-empty", response.get_json()["error"])

    def test_assistant_rejects_missing_or_invalid_authentication(self):
        verification_calls = []
        client = create_app(token_verifier=lambda token: (
            verification_calls.append(token) or {}
        )).test_client()

        missing = client.post("/assistant/chat", json={"question": "Explain cells"})
        invalid = client.post(
            "/assistant/chat",
            json={"question": "Explain cells"},
            headers={"Authorization": "Bearer invalid-token"},
        )

        self.assertEqual(missing.status_code, 401)
        self.assertEqual(invalid.status_code, 401)
        self.assertEqual(verification_calls, ["invalid-token"])

    def test_assistant_rate_limits_by_verified_user(self):
        calls = []

        def allow_first_request(user_id):
            calls.append(user_id)
            return len(calls) == 1

        client = create_app(
            assistant_user_loader=lambda _token: [],
            token_verifier=lambda _token: {"id": "student-1"},
            assistant_rate_limiter=allow_first_request,
        ).test_client()
        headers = {"Authorization": "Bearer valid-token"}

        allowed = client.post("/assistant/chat", json={"question": "Explain cells"}, headers=headers)
        limited = client.post("/assistant/chat", json={"question": "Explain cells"}, headers=headers)

        self.assertEqual(allowed.status_code, 200)
        self.assertTrue(allowed.get_json()["needsTeacherHelp"])
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited.headers["Retry-After"], "60")
        self.assertEqual(calls, ["student-1", "student-1"])

    def test_rate_limiter_applies_sliding_window_per_user(self):
        limiter = AssistantRateLimiter(limit=2, window_seconds=60)

        with patch("app.time.monotonic", side_effect=[100, 100, 100, 161]):
            self.assertTrue(limiter.allow("student-1"))
            self.assertTrue(limiter.allow("student-1"))
            self.assertFalse(limiter.allow("student-1"))
            self.assertTrue(limiter.allow("student-1"))

    def test_assistant_rejects_questions_over_the_length_limit(self):
        verification_calls = []
        client = create_app(
            token_verifier=lambda token: (
                verification_calls.append(token) or {"id": "student-1"}
            ),
        ).test_client()

        response = client.post(
            "/assistant/chat",
            json={"question": "x" * 1001},
            headers={"Authorization": "Bearer valid-token"},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(verification_calls, [])

    def test_assistant_validates_history_size_and_conversation_identifier(self):
        client = create_app(
            token_verifier=lambda _token: {"id": "student-1"},
        ).test_client()
        headers = {"Authorization": "Bearer valid-token"}

        excessive_history = client.post("/assistant/chat", json={
            "question": "Explain cells",
            "history": [{"role": "user", "content": "Question"}] * 7,
        }, headers=headers)
        invalid_id = client.post("/assistant/chat", json={
            "question": "Explain cells",
            "conversation_id": "not-a-uuid",
        }, headers=headers)

        self.assertEqual(excessive_history.status_code, 400)
        self.assertEqual(invalid_id.status_code, 400)

    def test_assistant_reports_resource_store_configuration_error(self):
        client = create_app(
            assistant_user_loader=lambda _token: (_ for _ in ()).throw(
                RuntimeError("Local resources are unavailable")
            ),
            token_verifier=lambda _token: {"id": "student-1"},
        ).test_client()

        response = client.post(
            "/assistant/chat",
            json={"question": "Explain cells"},
            headers={"Authorization": "Bearer valid-token"},
        )

        self.assertEqual(response.status_code, 503)
        self.assertNotIn("Local resources", response.get_json()["error"])

    def test_assistant_accepts_authenticated_local_backend_proxy(self):
        resources = [{
            "id": "resource-1",
            "title": "Cell Biology",
            "verification_status": "verified",
        }]
        received = {}

        def respond(question, approved_resources, context=None, history=None):
            received["question"] = question
            received["resources"] = approved_resources
            return {"answer": "Cells are life's basic units. [1]", "sources": []}

        def load_resources(user_id):
            received["user_id"] = user_id
            return resources

        client = create_app(
            assistant_responder=respond,
            assistant_user_loader=load_resources,
            assistant_proxy_key="test-key",
        ).test_client()

        response = client.post(
            "/assistant/chat",
            json={"question": "What is a cell?", "user_id": "student-1"},
            headers={"X-LearnHub-Assistant-Key": "test-key"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(received["user_id"], "student-1")
        self.assertEqual(received["question"], "What is a cell?")

    def test_assistant_lists_land_use_and_landforms_from_verified_pdf_text(self):
        resources = [{
            "id": "verified-geography",
            "title": "Geography",
            "subject": "Geography",
            "resource_type": "book",
            "verification_status": "verified",
            "extracted_text": (
                "LAND USE\n"
                "Types of land use on a map\n"
                "a. Vegetation e.g forestry\n"
                "b. Cultivation e.g farming\n"
                "c. Settlement area The area is represented by black dots\n"
                "d. Communication This is shown by roads\n"
                "e. Mining or quarry\n"
                "f. Tourist resorts\n"
                "g. Industrial area\n"
                "h. Parks and game reserves\n"
                "i. Historical sites\n"
                "LAND FORMS\n"
                "i. Cliff It’s a high ground rising abruptly\n"
                "ii. Spur It’s an area of high ground\n"
                "iii. Col It’s a slight depression\n"
                "iv. Gorge It’s a steep sided river valley\n"
                "Downloaded for FREE from the source\n"
                "Document header Page 4\n"
                "v. Saddle It’s a depression in a range of hills\n"
                "vi. Dissected plateau Its surface has been cut by streams\n"
                "vii. Ridge It is a long upland area\n"
                "viii. Escarpment It’s a ridge with unequal slopes\n"
                "ix. Convex slope Contours are closer at the bottom\n"
                "x. Concave slope Contours are closer at the top\n"
                "xi. Plains Its an area of generally level land\n"
                "xii. Conical hill Its shown by concentric rings\n"
                "xiii. Knoll It’s a low isolated hill\n"
                "xiv. Island It’s land surrounded by water\n"
                "xv. Plateau It’s a widely elevated flat area\n"
                "xvi. Pass It’s a narrow space between mountains\n"
                "xvii. Watershed It divides streams of rivers\n"
                "RIVERINE FEATURES\n"
                "a. Dendritic drainage pattern"
            ),
        }]
        client = create_app(
            assistant_user_loader=lambda _identity: resources,
            assistant_proxy_key="test-key",
        ).test_client()
        headers = {"X-LearnHub-Assistant-Key": "test-key"}

        for question, expected_items in [
            ("list land use", ["Vegetation", "Parks and game reserves", "Historical sites"]),
            ("list land forms", ["Cliff", "Spur", "Col", "Gorge", "Watershed"]),
        ]:
            with self.subTest(question=question):
                response = client.post(
                    "/assistant/chat",
                    json={"question": question, "user_id": "student-1"},
                    headers=headers,
                )

                body = response.get_json()
                self.assertEqual(response.status_code, 200)
                self.assertTrue(all(item in body["answer"] for item in expected_items))
                if question == "list land forms":
                    self.assertEqual(body["answer"].count("\n- "), 17)
                self.assertNotIn("Dendritic", body["answer"])
                self.assertEqual(body["sources"][0]["resource_id"], "verified-geography")
                self.assertFalse(body["needsTeacherHelp"])

    def test_assistant_rejects_invalid_local_backend_proxy_key(self):
        client = create_app(assistant_proxy_key="test-key").test_client()

        response = client.post(
            "/assistant/chat",
            json={"question": "Explain cells", "user_id": "student-1"},
            headers={"X-LearnHub-Assistant-Key": "wrong-key"},
        )

        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()
