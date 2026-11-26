import unittest
from product_ocr import format_lines
class ProductOCRTests(unittest.TestCase):
    def test_filters_and_bounds_suggestions(self):
        result = format_lines([(None, ' noise ', .1), (None, ' Gạc y tế ', .9), (None, '10 hộp', .7)])
        self.assertEqual(result['suggestedName'], 'Gạc y tế')
        self.assertEqual(result['text'], 'Gạc y tế\n10 hộp')
        bounded = format_lines([(None, 'x'*600, .9)]*200)
        self.assertLessEqual(len(bounded['text']),10000)
        self.assertLessEqual(len(bounded['suggestedName']),200)
    def test_empty_or_untrusted_text_is_not_a_product(self):
        self.assertEqual(format_lines([(None, '', .9), (None, 'noise', .2)])['suggestedName'], '')
if __name__ == '__main__': unittest.main()
