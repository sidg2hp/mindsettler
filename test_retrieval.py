import unittest
from retrieval import retrieve


class Routing(unittest.TestCase):
    def test_missing_or_ambiguous(self):
        for question in ("hello", "talk?", "bus route"):
            self.assertEqual(retrieve(question, []), {"route": "abstain"})

    def test_show_human_support(self):
        for question in ("unsafe", "खतरा", "khatra"):
            self.assertEqual(retrieve(question, []), {"route": "support"})
