"""Flask microservice for LearnHub resource search."""

from __future__ import annotations

import hmac
import logging
import os
import sqlite3
import threading
import time
from collections import Counter, defaultdict, deque
from contextlib import closing
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable
from uuid import UUID

from flask import Flask, jsonify, make_response, request
from flask_cors import CORS
from dotenv import load_dotenv
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from assistant import AssistantServiceError, answer_question
from search_algorithms import rank_resources, tokenize


MAX_ASSISTANT_QUESTION_LENGTH = 1000
MAX_HISTORY_TURNS = 6
MAX_HISTORY_TEXT_LENGTH = 1000
MAX_CONTEXT_FIELD_LENGTH = 200
PUBLIC_SEARCH_FIELDS = (
    "id",
    "title",
    "subject",
    "form",
    "topic",
    "resource_type",
    "examination_year",
    "author",
    "score",
    "match_count",
    "matched_pages",
)
SEARCH_CATEGORY_KEYWORDS = {
    "sciences": ("science", "stem", "biology", "chemistry", "physics", "computer studies", "computing", "agriculture", "environmental science"),
    "math": ("math", "algebra", "geometry", "arithmetic", "statistics", "calculus"),
    "languages": ("english", "chichewa", "language", "literature", "grammar", "writing", "reading"),
    "social": ("social studies", "geography", "history", "civics", "civic education", "government"),
    "business": ("business", "commerce", "economics", "accounting", "entrepreneurship", "bookkeeping"),
}

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIRECTORY / ".env")
MAX_PDF_TEXT_CHARACTERS = 250_000


@lru_cache(maxsize=64)
def _extract_pdf_page_texts(file_path: str, modified_ns: int, file_size: int) -> tuple[str, ...]:
    """Extract bounded text by page and cache it for search and assistant use."""
    del modified_ns, file_size
    reader = PdfReader(file_path, strict=False)
    text_parts: list[str] = []
    character_count = 0
    for page in reader.pages:
        remaining = MAX_PDF_TEXT_CHARACTERS - character_count
        if remaining <= 0:
            break
        page_text = page.extract_text() or ""
        if page_text:
            text = page_text[:remaining]
            text_parts.append(text)
            character_count += len(text)
        else:
            text_parts.append("")
    return tuple(text_parts)


@lru_cache(maxsize=64)
def _extract_pdf_text(file_path: str, modified_ns: int, file_size: int) -> str:
    """Extract and cache the bounded full text from an uploaded PDF."""
    return "\n\n".join(_extract_pdf_page_texts(file_path, modified_ns, file_size))


def _search_match_details(query: str, resource: dict[str, Any]) -> tuple[int, list[int]]:
    """Count exact query-word occurrences and return PDF pages containing them."""
    terms = set(tokenize(query))
    if not terms:
        return 0, []

    page_texts = resource.get("page_texts")
    has_page_text = isinstance(page_texts, (list, tuple)) and bool(page_texts)
    searchable_pages = page_texts if has_page_text else [
        resource.get("extracted_text") or resource.get("description") or ""
    ]
    counts_by_page = [Counter(tokenize(text)) for text in searchable_pages]
    match_count = sum(counts[term] for counts in counts_by_page for term in terms)
    matched_pages = [
        page_number
        for page_number, counts in enumerate(counts_by_page, start=1)
        if any(counts[term] for term in terms)
    ] if has_page_text else []
    return match_count, matched_pages


def _load_local_assistant_resources(_user_id: str) -> list[dict[str, Any]]:
    configured_path = Path(os.environ.get("DATABASE_PATH", "data/learnhub.sqlite"))
    database_path = configured_path if configured_path.is_absolute() else BACKEND_DIRECTORY / configured_path
    configured_upload_directory = Path(os.environ.get("UPLOAD_DIRECTORY", "uploads"))
    upload_directory = (
        configured_upload_directory
        if configured_upload_directory.is_absolute()
        else BACKEND_DIRECTORY / configured_upload_directory
    ).resolve()
    if not database_path.is_file():
        raise RuntimeError("Local LearnHub resources are unavailable")

    try:
        with closing(sqlite3.connect(database_path.as_uri() + "?mode=ro", uri=True)) as connection:
            connection.row_factory = sqlite3.Row
            rows = connection.execute(
                """
                SELECT id, title, description, subject, form, resource_type, author,
                    storage_name, mime_type
                FROM resources
                WHERE review_status = 'verified'
                ORDER BY created_at DESC
                LIMIT 500
                """
            ).fetchall()
    except sqlite3.Error as error:
        raise RuntimeError("Unable to load local LearnHub resources") from error

    resources = []
    for row in rows:
        description = row["description"] or ""
        extracted_text = ""
        page_texts: tuple[str, ...] = ()
        storage_name = row["storage_name"] or ""
        if storage_name and row["mime_type"] == "application/pdf":
            pdf_path = (upload_directory / storage_name).resolve()
            if pdf_path.parent != upload_directory:
                logging.getLogger(__name__).warning(
                    "Skipping PDF with an invalid storage path for resource %s", row["id"]
                )
            elif pdf_path.is_file():
                try:
                    page_texts = _extract_pdf_page_texts(
                        str(pdf_path),
                        pdf_path.stat().st_mtime_ns,
                        pdf_path.stat().st_size,
                    )
                    extracted_text = "\n\n".join(page_texts)
                except (OSError, ValueError, PdfReadError) as error:
                    logging.getLogger(__name__).warning(
                        "Could not extract PDF text for resource %s: %s", row["id"], error
                    )
                if not extracted_text:
                    logging.getLogger(__name__).warning(
                        "PDF has no extractable text for resource %s", row["id"]
                    )
            else:
                logging.getLogger(__name__).warning(
                    "Uploaded PDF is missing for resource %s", row["id"]
                )

        resources.append({
            "id": row["id"],
            "title": row["title"],
            "description": description,
            "extracted_text": extracted_text or description,
            "page_texts": page_texts,
            "subject": row["subject"],
            "form": row["form"],
            "resource_type": row["resource_type"],
            "author": row["author"],
            "verification_status": "verified",
        })
    return resources


def _load_local_search_resources() -> list[dict[str, Any]]:
    return _load_local_assistant_resources("")


class AssistantRateLimiter:
    def __init__(self, limit: int = 10, window_seconds: int = 60):
        self.limit = limit
        self.window_seconds = window_seconds
        self.requests: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, user_id: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self.lock:
            if user_id not in self.requests and len(self.requests) >= 5000:
                expired_users = [
                    user for user, timestamps in self.requests.items()
                    if not timestamps or timestamps[-1] <= cutoff
                ]
                for user in expired_users:
                    del self.requests[user]
                if len(self.requests) >= 5000:
                    return False
            user_requests = self.requests[user_id]
            while user_requests and user_requests[0] <= cutoff:
                user_requests.popleft()
            if len(user_requests) >= self.limit:
                return False
            user_requests.append(now)
            return True

    def __call__(self, user_id: str) -> bool:
        return self.allow(user_id)


def _pagination_args() -> tuple[int, int] | tuple[None, str]:
    try:
        page = int(request.args.get("page", 1))
        per_page = int(request.args.get("per_page", 20))
    except ValueError:
        return None, "page and per_page must be integers"
    if page < 1 or per_page < 1 or per_page > 100:
        return None, "page must be at least 1 and per_page must be between 1 and 100"
    return page, per_page


class AssistantRequestError(Exception):
    """Raised by assistant request helpers when a request must be rejected."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def validate_assistant_payload(payload: dict[str, Any]) -> tuple[str, dict[str, str] | None, list[dict[str, Any]], str | None]:
    """Validate an assistant chat payload and return its normalized fields."""
    if not isinstance(payload, dict):
        raise AssistantRequestError("Request body must be a JSON object")
    if set(payload) - {"question", "context", "history", "conversation_id", "user_id"}:
        raise AssistantRequestError("Request contains an unsupported field")

    question = payload.get("question")
    if not isinstance(question, str) or not question.strip():
        raise AssistantRequestError("question must be a non-empty string")
    if len(question) > MAX_ASSISTANT_QUESTION_LENGTH:
        raise AssistantRequestError("question must be 1000 characters or fewer")
    question = question.strip()

    context = payload.get("context")
    if context is not None and not isinstance(context, dict):
        raise AssistantRequestError("context must be an object")
    if context is not None and any(
        key not in ("resource_id", "title", "subject", "topic", "resource_type")
        or not isinstance(value, str)
        or len(value) > MAX_CONTEXT_FIELD_LENGTH
        for key, value in context.items()
    ):
        raise AssistantRequestError("context contains an invalid field")
    history = payload.get("history", [])
    if not isinstance(history, list) or len(history) > MAX_HISTORY_TURNS or not all(
        isinstance(turn, dict)
        and turn.get("role") in ("user", "model")
        and isinstance(turn.get("content"), str)
        and len(turn["content"]) <= MAX_HISTORY_TEXT_LENGTH
        for turn in history
    ):
        raise AssistantRequestError(
            "history must contain up to six user/model text turns of 1000 characters or fewer"
        )
    conversation_id = payload.get("conversation_id")
    if conversation_id is not None:
        if not isinstance(conversation_id, str):
            raise AssistantRequestError("conversation_id must be a UUID")
        try:
            UUID(conversation_id)
        except ValueError:
            raise AssistantRequestError("conversation_id must be a UUID") from None

    return question, context, history, conversation_id


def resolve_assistant_identity(
    request: Any,
    payload: dict[str, Any],
    proxy_key: str,
    verify_token: Callable[[str], dict[str, Any]] | None,
) -> tuple[str, str]:
    """Return (user_id, resource_loader_identity) for the chat request."""
    provided_proxy_key = request.headers.get("X-LearnHub-Assistant-Key", "")
    is_proxy_request = bool(proxy_key) and hmac.compare_digest(
        provided_proxy_key.encode("utf-8"),
        proxy_key.encode("utf-8"),
    )
    if is_proxy_request:
        user_id = payload.get("user_id")
        resource_loader_identity = user_id
        if not isinstance(user_id, str) or not user_id:
            raise AssistantRequestError("Your session could not be verified. Please sign in again.", 401)
        return user_id, resource_loader_identity

    if not verify_token:
        if not proxy_key:
            raise AssistantRequestError("The LearnHub Assistant is not configured yet.", 503)
        raise AssistantRequestError("Sign in to use the LearnHub Assistant.", 401)

    auth_header = request.headers.get("Authorization", "")
    scheme, separator, access_token = auth_header.partition(" ")
    if scheme.lower() != "bearer" or not separator or not access_token.strip():
        raise AssistantRequestError("Sign in to use the LearnHub Assistant.", 401)
    access_token = access_token.strip()
    try:
        user = verify_token(access_token)
    except PermissionError:
        raise AssistantRequestError("Your session has expired. Please sign in again.", 401) from None
    except RuntimeError:
        raise AssistantRequestError(
            "Sign-in verification is temporarily unavailable. Please try again.", 503
        ) from None
    if not isinstance(user, dict) or not isinstance(user.get("id"), str) or not user["id"]:
        raise AssistantRequestError("Your session could not be verified. Please sign in again.", 401)
    return user["id"], access_token


def create_app(
    resource_loader: Callable[[], list[dict[str, Any]]] | None = None,
    assistant_responder: Callable[..., dict[str, Any]] | None = None,
    assistant_user_loader: Callable[[str], list[dict[str, Any]]] | None = None,
    assistant_rate_limiter: Callable[[str], bool] | None = None,
    assistant_proxy_key: str | None = None,
    token_verifier: Callable[[str], dict[str, Any]] | None = None,
) -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 32 * 1024
    CORS(app, origins=[os.environ.get("CLIENT_ORIGIN", "http://localhost:3000")])
    load_resources = resource_loader or _load_local_search_resources
    load_user_resources = assistant_user_loader or _load_local_assistant_resources
    respond_to_question = assistant_responder or answer_question
    allow_assistant_request = assistant_rate_limiter or AssistantRateLimiter()
    proxy_key = assistant_proxy_key if assistant_proxy_key is not None else os.environ.get("ASSISTANT_PROXY_KEY", "")
    verify_token = token_verifier

    @app.errorhandler(413)
    def request_too_large(_error: Exception) -> tuple[Any, int]:
        return jsonify({"error": "Request is too large. Shorten the question and try again."}), 413

    @app.get("/health")
    def health() -> tuple[Any, int]:
        return jsonify({"status": "ok", "service": "learnhub-search"}), 200

    @app.route("/search", methods=["GET", "POST"])
    def search() -> tuple[Any, int]:
        payload = request.get_json(silent=True) if request.method == "POST" else {}
        if request.method == "POST" and not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object"}), 400

        query = request.args.get("q", payload.get("query", payload.get("q", "")))
        category = request.args.get("category", payload.get("category", "all"))
        if not isinstance(category, str) or category not in ("all", *SEARCH_CATEGORY_KEYWORDS):
            return jsonify({"error": "category must be a supported search category"}), 400
        resources = payload.get("resources")
        if not isinstance(query, str):
            return jsonify({"error": "query must be a string"}), 400
        page, per_page = _pagination_args()
        if page is None:
            return jsonify({"error": per_page}), 400

        if resources is None:
            try:
                resources = load_resources()
            except RuntimeError as error:
                return jsonify({"error": str(error)}), 503
        elif not isinstance(resources, list) or not all(isinstance(resource, dict) for resource in resources):
            return jsonify({"error": "resources must be an array of objects"}), 400

        if category != "all":
            keywords = SEARCH_CATEGORY_KEYWORDS[category]
            resources = [
                resource for resource in resources
                if any(
                    keyword in " ".join(
                        str(resource.get(field) or "")
                        for field in ("subject", "topic", "tags", "department", "meta", "title", "description")
                    ).lower()
                    for keyword in keywords
                )
            ]

        ranked_resources = rank_resources(resources, query)
        for resource in ranked_resources:
            match_count, matched_pages = _search_match_details(query, resource)
            resource["match_count"] = match_count
            resource["matched_pages"] = matched_pages
        ranked_resources.sort(key=lambda resource: (
            resource["match_count"],
            len(resource["matched_pages"]),
            resource.get("score", 0),
        ), reverse=True)
        total = len(ranked_resources)
        start = (page - 1) * per_page
        end = start + per_page
        results = [
            {field: resource[field] for field in PUBLIC_SEARCH_FIELDS if field in resource}
            for resource in ranked_resources[start:end]
        ]
        return jsonify({
            "query": query,
            "page": page,
            "per_page": per_page,
            "total": total,
            "results": results,
        }), 200

    @app.post("/assistant/chat")
    def assistant_chat() -> tuple[Any, int]:
        payload = request.get_json(silent=True)
        try:
            question, context, history, conversation_id = validate_assistant_payload(payload)
            user_id, resource_loader_identity = resolve_assistant_identity(
                request, payload, proxy_key, verify_token
            )
        except AssistantRequestError as error:
            return jsonify({"error": error.message}), error.status

        if not allow_assistant_request(user_id):
            response = make_response(jsonify({
                "error": "You’re sending questions too quickly. Please wait a moment and try again."
            }), 429)
            response.headers["Retry-After"] = "60"
            return response

        try:
            resources = load_user_resources(resource_loader_identity)
        except PermissionError:
            return jsonify({"error": "Your session has expired. Please sign in again."}), 401
        except RuntimeError as error:
            app.logger.warning("Assistant resource retrieval failed: %s", error)
            return jsonify({"error": "LearnHub resources are temporarily unavailable. Please try again."}), 503
        if not isinstance(resources, list) or not all(
            isinstance(resource, dict) for resource in resources
        ):
            return jsonify({"error": "Resource store returned an invalid response"}), 503

        eligible_resources = [
            resource for resource in resources
            if resource.get("verification_status") == "verified"
        ]
        try:
            result = respond_to_question(
                question,
                eligible_resources,
                context=context,
                history=history,
            )
        except AssistantServiceError as error:
            app.logger.warning("Assistant response generation failed: %s", error)
            status = 503 if "not configured" in str(error).lower() else 502
            return jsonify({
                "error": "The LearnHub Assistant is temporarily unavailable. Please try again."
            }), status

        if (
            not isinstance(result, dict)
            or not isinstance(result.get("answer"), str)
            or not isinstance(result.get("sources"), list)
        ):
            return jsonify({"error": "Assistant returned an invalid response"}), 502
        result.setdefault("needsTeacherHelp", not result["sources"])
        if not isinstance(result["needsTeacherHelp"], bool):
            return jsonify({"error": "Assistant returned an invalid response"}), 502
        return jsonify(result), 200

    return app


app = create_app()


if __name__ == "__main__":
    try:
        resources = _load_local_assistant_resources("")
        indexed_count = sum(bool(resource["extracted_text"]) for resource in resources)
        app.logger.info(
            "Prepared searchable text for %d of %d verified resources",
            indexed_count,
            len(resources),
        )
    except RuntimeError as error:
        app.logger.warning("Assistant resources could not be preloaded: %s", error)
    app.run(host="0.0.0.0", port=int(os.environ.get("SEARCH_PORT", "5001")))
