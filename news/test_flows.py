import unittest
from flows import parse


class Flows(unittest.TestCase):
    def test_totals(self):
        for values, want in [('1 (2) 0 (1)',-1),('0 0 0 0',0),('1 - 0 1',None),('1 2 3 7',None)]:
            cells = ['24 Dec 2026'] + values.split()
            page = 'Bitcoin ETF Flow (US$m)<tr>' + ''.join('<td>'+v+'</td>' for v in cells) + '</tr>'
            self.assertEqual(parse(page,'BTC')['2026-12-24'], want)
