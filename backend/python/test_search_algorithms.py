import unittest

from search_algorithms import (
    build_tfidf_index,
    cosine_similarity,
    extract_terms,
    rank_resources,
)


RESOURCES = [
    {
        "title": "Mitosis and meiosis",
        "description": "Cell division and chromosomes",
        "subject": "Biology",
        "tags": "cell division chromosomes",
    },
    {
        "title": "Quadratic equations",
        "description": "Algebra practice",
        "subject": "Mathematics",
        "tags": "algebra equations",
    },
]


class SearchAlgorithmTests(unittest.TestCase):
    def test_extracts_words_and_two_word_phrases(self):
        terms = extract_terms(RESOURCES[0])
        self.assertIn("mitosis", terms)
        self.assertIn("cell division", terms)
        self.assertNotIn("and", terms)

    def test_builds_tfidf_and_cosine_vectors(self):
        _idf, vectors = build_tfidf_index(RESOURCES)
        self.assertGreater(vectors[0]["mitosis"], 0)
        self.assertEqual(cosine_similarity(vectors[0], vectors[1]), 0)
        self.assertAlmostEqual(cosine_similarity(vectors[0], vectors[0]), 1)
        self.assertAlmostEqual(
            cosine_similarity({"a": 1.0, "b": 1.0}, {"a": 1.0, "c": 1.0}),
            0.5,
        )
        self.assertEqual(cosine_similarity({}, {"a": 1.0}), 0)

    def test_returned_tfidf_index_cannot_mutate_cached_vectors(self):
        resources = [
            {"title": "Cache isolation biology", "description": "cell division mitosis"},
            {"title": "Cache isolation algebra", "description": "quadratic equations"},
        ]
        expected = rank_resources(resources, "cell division")

        idf, vectors = build_tfidf_index(resources)
        idf.clear()
        vectors[0].clear()
        vectors.clear()

        rebuilt_idf, rebuilt_vectors = build_tfidf_index(resources)
        actual = rank_resources(resources, "cell division")

        self.assertTrue(rebuilt_idf)
        self.assertTrue(rebuilt_vectors[0])
        self.assertEqual(
            [item["cosine_similarity"] for item in actual],
            [item["cosine_similarity"] for item in expected],
        )

    def test_ranks_related_resource_first(self):
        results = rank_resources(RESOURCES, "mitosis chromosomes")
        self.assertEqual(results[0]["title"], "Mitosis and meiosis")

    def test_searches_extracted_pdf_text(self):
        results = rank_resources(
            [{"title": "Geography Notes", "extracted_text": "Land forms and erosion"}],
            "land forms",
        )

        self.assertGreater(results[0]["score"], 0)

    def test_searches_document_words_and_phrases_case_insensitively(self):
        resources = [{
            "title": "Geography document",
            "extracted_text": (
                "A cell is the basic unit of life. Land forms change over time. "
                "Land Use affects the environment."
            ),
        }]

        for query in ("cell", "Land", "land forms", "Land Use"):
            with self.subTest(query=query):
                results = rank_resources(resources, query)
                self.assertEqual(len(results), 1)
                self.assertEqual(results[0]["title"], "Geography document")

    def test_excludes_resources_without_query_matches(self):
        results = rank_resources(
            [{"title": "Physics", "subject": "Science", "verification_status": "verified"}],
            "biology",
        )

        self.assertEqual(results, [])

    def test_tolerates_common_misspellings(self):
        results = rank_resources(RESOURCES, "mitoss chromosoms")
        self.assertEqual(results[0]["title"], "Mitosis and meiosis")

    def test_uses_standard_tfidf_weights_and_bigrams(self):
        _idf, vectors = build_tfidf_index(RESOURCES)
        self.assertIn("mitosis meiosis", vectors[0])
        self.assertAlmostEqual(cosine_similarity(vectors[0], vectors[0]), 1)

    def test_handles_list_tags_and_invalid_rating(self):
        results = rank_resources(
            [{"title": "Cell biology", "tags": ["cells", "life"], "rating": "unknown"}],
            "cells",
        )
        self.assertEqual(results[0]["title"], "Cell biology")
        self.assertGreater(results[0]["score"], 0)

    def test_handles_empty_resources(self):
        self.assertEqual(build_tfidf_index([]), ({}, []))
        self.assertEqual(rank_resources([], "biology"), [])


if __name__ == "__main__":
    unittest.main()
