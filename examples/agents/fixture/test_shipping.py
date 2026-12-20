import unittest
from shipping import free_shipping


class Shipping(unittest.TestCase):
    def test_empty(self):
        self.assertIs(free_shipping(0), False)

    def test_below(self):
        self.assertIs(free_shipping(4999), False)

    def test_threshold(self):
        self.assertIs(free_shipping(5000), True)

    def test_above(self):
        self.assertIs(free_shipping(5001), True)

    def test_large(self):
        self.assertIs(free_shipping(100000), True)


if __name__ == "__main__":
    unittest.main()
