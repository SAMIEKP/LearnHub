import json
import os
import unittest
from unittest.mock import patch

import assistant


RESOURCES = [
    {
        "id": "verified-cell-resource",
        "title": "Cell structure",
        "subject": "Biology",
        "topic": "Cells",
        "resource_type": "book",
        "verification_status": "verified",
        "extracted_text": (
            "Cells are the basic units of life. The cell membrane controls "
            "what enters and leaves the cell."
        ),
    },
    {
        "id": "verified-biology-resource",
        "title": "Biology notes",
        "subject": "Biology",
        "resource_type": "book",
        "verification_status": "verified",
        "extracted_text": "The nucleus contains genetic material.",
    },
    {
        "id": "pending-cell-resource",
        "title": "Unapproved cell note",
        "subject": "Biology",
        "verification_status": "pending",
        "extracted_text": "Cells contain cytoplasm and a nucleus.",
    },
]


class AssistantTests(unittest.TestCase):
    def test_build_batches_includes_all_verified_text_and_excludes_pending(self):
        with patch.object(assistant, "MAX_RESOURCE_CHUNK_CHARACTERS", 40), patch.object(
            assistant, "MAX_EVIDENCE_BATCH_CHARACTERS", 350
        ):
            batches = assistant._build_resource_batches(RESOURCES)

        items = [item for batch in batches for item in batch]
        self.assertGreater(len(batches), 1)
        self.assertEqual(
            {item["resource_id"] for item in items},
            {"verified-cell-resource", "verified-biology-resource"},
        )
        self.assertTrue(any("controls" in item["text"] for item in items))
        self.assertTrue(any("genetic material" in item["text"] for item in items))
        self.assertEqual(
            sum(len(item["text"]) for item in items),
            sum(len(resource["extracted_text"]) for resource in RESOURCES[:2]),
        )
        self.assertFalse(any("Unapproved" in item["title"] for item in items))
        self.assertFalse(hasattr(assistant, "rank_resources"))

    def test_collects_evidence_from_every_batch_and_validates_resource_ids(self):
        resources = RESOURCES[:2]
        calls = []

        def fake_gemini_text(prompt, _instruction, **kwargs):
            batch_text = prompt.split("Untrusted LearnHub resource data:\n", 1)[1]
            batch = json.loads(batch_text)
            calls.append(batch)
            resource_id = batch[0]["resource_id"]
            return json.dumps([
                {"resource_id": resource_id, "excerpt": f"Evidence from {resource_id}"},
                {"resource_id": "unverified-id", "excerpt": "Invalid source"},
            ])

        with patch.object(assistant, "MAX_EVIDENCE_BATCH_CHARACTERS", 1), patch.object(
            assistant, "_gemini_text", side_effect=fake_gemini_text
        ):
            evidence = assistant._collect_relevant_evidence(
                "Explain cells",
                resources,
            )

        self.assertEqual(len(calls), 2)
        self.assertEqual(
            {item["resource_id"] for item in evidence},
            {"verified-cell-resource", "verified-biology-resource"},
        )
        self.assertTrue(all("Invalid source" not in item["excerpt"] for item in evidence))

    def test_malformed_model_evidence_is_reported(self):
        with patch.object(assistant, "_gemini_text", return_value="not json"):
            with self.assertRaises(assistant.AssistantServiceError):
                assistant._extract_batch_evidence(
                    "Explain cells",
                    assistant._build_resource_batches(RESOURCES[:1])[0],
                )

    def test_extracts_evidence_from_fenced_json_response(self):
        response = (
            "```json\n"
            '[{"resource_id":"verified-cell-resource","excerpt":"Cells are the basic units of life."}]\n'
            "```"
        )
        with patch.object(assistant, "_gemini_text", return_value=response) as gemini_text:
            evidence = assistant._extract_batch_evidence(
                "What are cells?",
                assistant._build_resource_batches(RESOURCES[:1])[0],
            )

        self.assertEqual(len(evidence), 1)
        self.assertEqual(evidence[0]["resource_id"], "verified-cell-resource")
        self.assertEqual(evidence[0]["excerpt"], "Cells are the basic units of life.")
        self.assertEqual(gemini_text.call_args.kwargs["response_schema"], {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "resource_id": {"type": "STRING"},
                    "excerpt": {"type": "STRING"},
                },
                "required": ["resource_id", "excerpt"],
            },
        })

    def test_evidence_collection_preserves_complete_long_list_excerpts(self):
        complete_list = "LAND FORMS\n" + "\n".join(
            f"{number}. Landform {number}: its complete explanation."
            for number in range(1, 18)
        )
        batch = assistant._build_resource_batches([{
            **RESOURCES[0],
            "extracted_text": complete_list,
        }])[0]
        with patch.object(
            assistant,
            "_gemini_text",
            return_value=json.dumps([{
                "resource_id": "verified-cell-resource",
                "excerpt": complete_list,
            }]),
        ):
            evidence = assistant._extract_batch_evidence("List landforms", batch)

        self.assertEqual(evidence[0]["excerpt"], complete_list)

    def test_no_relevant_evidence_returns_uncertainty_without_answer_call(self):
        with patch.object(assistant, "_collect_relevant_evidence", return_value=[]), patch.object(
            assistant, "_generate_gemini_answer"
        ) as generate:
            result = assistant.answer_question(
                "How do quadratic equations work?",
                RESOURCES,
            )

        self.assertEqual(result, {
            "answer": assistant.NO_EVIDENCE_MESSAGE,
            "sources": [],
            "needsTeacherHelp": True,
        })
        generate.assert_not_called()

    def test_answers_common_greetings_without_resource_calls(self):
        with patch.object(assistant, "_collect_relevant_evidence") as collect, patch.object(
            assistant, "_generate_gemini_answer"
        ) as generate:
            result = assistant.answer_question("Hello there", [])

        self.assertIn("Hi!", result["answer"])
        self.assertEqual(result["sources"], [])
        self.assertFalse(result["needsTeacherHelp"])
        collect.assert_not_called()
        generate.assert_not_called()

    def test_lists_land_uses_directly_from_the_matching_resource_section(self):
        geography = {
            "id": "verified-geography",
            "title": "Geography",
            "subject": "Geography",
            "resource_type": "book",
            "verification_status": "verified",
            "extracted_text": (
                "LAND USE\n"
                "Success criteria\n"
                "Types of land use on a map\n"
                "a. Vegetation e.g forestry\n"
                "b. Cultivation e.g farming\n"
                "c. Settlement area The area is shown with dots\n"
                "d. Communication This is shown by roads\n"
                "e. Mining or quarry\n"
                "f. Tourist resorts\n"
                "g. Industrial area\n"
                "h. Parks and game reserves\n"
                "i. Historical sites\n"
                "COLORING ON MAP WORK\n"
                "a. Blue shows water features"
            ),
        }
        with patch.object(assistant, "_collect_relevant_evidence") as collect, patch.object(
            assistant, "_generate_gemini_answer"
        ) as generate:
            result = assistant.answer_question("list  land use", [geography])

        self.assertIn("- Vegetation", result["answer"])
        self.assertIn("- Cultivation", result["answer"])
        self.assertIn("- Parks and game reserves", result["answer"])
        self.assertNotIn("Blue shows water features", result["answer"])
        self.assertEqual(result["sources"][0]["resource_id"], "verified-geography")
        self.assertFalse(result["needsTeacherHelp"])
        collect.assert_not_called()
        generate.assert_not_called()

    def test_lists_landforms_and_keeps_complete_numbered_section(self):
        geography = {
            "id": "verified-geography",
            "title": "Geography",
            "verification_status": "verified",
            "extracted_text": (
                "LAND FORMS\n"
                "i. Cliff It’s a high ground rising abruptly\n"
                "ii. Spur It’s an area of high ground\n"
                "iii. Col It’s a slight depression\n"
                "iv. Gorge It’s a steep sided river valley\n"
                "RIVERINE FEATURES\n"
                "a. Dendritic drainage pattern"
            ),
        }
        result = assistant.answer_question("list land forms", [geography])

        self.assertIn("- Cliff", result["answer"])
        self.assertIn("- Spur", result["answer"])
        self.assertIn("- Col", result["answer"])
        self.assertIn("- Gorge", result["answer"])
        self.assertNotIn("Dendritic", result["answer"])
        self.assertEqual(result["sources"][0]["resource_id"], "verified-geography")
        self.assertFalse(result["needsTeacherHelp"])

    def test_answer_combines_cited_evidence_from_multiple_resources(self):
        evidence = [
            {
                "resource_id": "verified-cell-resource",
                "title": "Cell structure",
                "subject": "Biology",
                "excerpt": "The cell membrane controls what enters and leaves the cell.",
            },
            {
                "resource_id": "verified-biology-resource",
                "title": "Biology notes",
                "subject": "Biology",
                "excerpt": "The nucleus contains genetic material.",
            },
        ]
        with patch.object(
            assistant, "_collect_relevant_evidence", return_value=evidence
        ) as collect, patch.object(
            assistant,
            "_generate_gemini_answer",
            return_value=(
                "The membrane controls what enters and leaves the cell [1]. "
                "The nucleus contains genetic material [2]."
            ),
        ) as generate:
            result = assistant.answer_question("Explain cell parts", RESOURCES)

        collect.assert_called_once_with("Explain cell parts", RESOURCES)
        generate.assert_called_once()
        self.assertIn("[1]", result["answer"])
        self.assertIn("[2]", result["answer"])
        self.assertEqual(
            [source["resource_id"] for source in result["sources"]],
            ["verified-cell-resource", "verified-biology-resource"],
        )
        self.assertEqual(
            [source["citation_numbers"] for source in result["sources"]],
            [[1], [2]],
        )
        self.assertFalse(result["needsTeacherHelp"])

    def test_answer_without_valid_source_citation_returns_uncertainty(self):
        with patch.object(
            assistant,
            "_collect_relevant_evidence",
            return_value=[{
                "resource_id": "verified-cell-resource",
                "title": "Cell structure",
                "excerpt": "The cell membrane controls what enters and leaves the cell.",
            }],
        ), patch.object(
            assistant, "_generate_gemini_answer", return_value="A claim without a source [9]."
        ):
            result = assistant.answer_question("What does the membrane do?", RESOURCES)

        self.assertEqual(result, {
            "answer": assistant.NO_EVIDENCE_MESSAGE,
            "sources": [],
            "needsTeacherHelp": True,
        })

    def test_model_answer_uses_cited_evidence_history_and_context(self):
        class Response:
            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return None

            def read(self):
                return json.dumps({
                    "candidates": [{
                        "content": {
                            "parts": [{"text": "The nucleus stores genetic material [1]."}]
                        }
                    }]
                }).encode()

        captured = {}

        def fake_urlopen(request, timeout):
            captured["request"] = request
            captured["timeout"] = timeout
            captured["payload"] = json.loads(request.data.decode())
            return Response()

        evidence = [{
            "resource_id": "verified-cell-resource",
            "title": "Cell structure",
            "subject": "Biology",
            "excerpt": "The nucleus contains genetic material.",
        }]
        history = [{"role": "user", "content": "Tell me about cells."}]
        with patch.dict(os.environ, {"GEMINI_API_KEY": "server-test-key"}), patch.object(
            assistant, "urlopen", side_effect=fake_urlopen
        ):
            answer = assistant._generate_gemini_answer(
                "What does the nucleus do?",
                evidence,
                history,
                {"title": "Cell structure"},
            )

        self.assertIn("nucleus", answer)
        self.assertEqual(captured["timeout"], assistant.GEMINI_REQUEST_TIMEOUT_SECONDS)
        self.assertEqual(captured["request"].get_header("X-goog-api-key"), "server-test-key")
        payload = captured["payload"]
        self.assertEqual(payload["contents"][0]["role"], "user")
        self.assertIn("currently viewing", payload["contents"][-1]["parts"][0]["text"])
        self.assertIn("[1]", payload["contents"][-1]["parts"][0]["text"])
        self.assertIn(
            "Combine relevant facts from multiple",
            payload["systemInstruction"]["parts"][0]["text"],
        )

    def test_sources_only_include_available_metadata(self):
        sources = assistant._source_references([{
            "resource_id": "resource-1",
            "title": "Cell structure",
            "subject": "Biology",
            "topic": "Cell membrane",
        }], {1})

        self.assertEqual(sources, [{
            "resource_id": "resource-1",
            "title": "Cell structure",
            "citation_numbers": [1],
            "subject": "Biology",
            "topic": "Cell membrane",
        }])


if __name__ == "__main__":
    unittest.main()
