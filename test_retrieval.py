import unittest
from retrieval import retrieve


class Routing(unittest.TestCase):
    def test_missing_or_ambiguous(self):
        for question in ("hello", "talk?", "bus route"):
            self.assertEqual(retrieve(question, []), {"route": "abstain"})

    def test_show_human_support(self):
        for question in ("unsafe", "खतरा", "khatra"):
            self.assertEqual(retrieve(question, []), {"route": "support"})


class QuantizedModel(unittest.TestCase):
    def test_masked_mean_excludes_padding(self):
        import importlib.util

        if not importlib.util.find_spec("numpy"):
            self.skipTest("Optional embedding runtime")
        import numpy as np
        from retrieval import pool_embeddings

        values = np.array([[[1.0, 0.0], [0.0, 1.0], [0.0, 17.0]]])
        result = pool_embeddings(values, np.array([[1, 1, 0]]))
        np.testing.assert_allclose(result, [[2**-0.5, 2**-0.5]])
