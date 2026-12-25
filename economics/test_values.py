import unittest
from values import numbers, pair, bea, bls, ET, datetime


class ReleaseTest(unittest.TestCase):
    def test_payroll_columns(self):
        self.assertEqual(pair(['Total nonfarm 41 3 144 -6'],'Total nonfarm',4,2),['144','-6'])
        with self.assertRaises(ValueError):
            numbers('0.1 --',2)

    def test_wrong_date(self):
        with self.assertRaises(ValueError):
            bls('cpi',datetime(2026,12,10),lambda url:'<pre>December 11, 2026</pre>')

    def test_gdp(self):
        xml='<item><link>https://www.bea.gov/news/example</link><title>GDP, (Third Estimate)</title><data><main><current><infoDate>Q1 2026</infoDate><percentChange>+1</percentChange></current><previous><infoDate>Q4 2025</infoDate><percentChange>-1</percentChange></previous></main></data></item>'
        self.assertEqual(bea(ET.fromstring(xml))['metrics']['gdp'],['-1','+1'])
        with self.assertRaises(ValueError):
            bea(ET.fromstring(xml.replace('Q4 2025','Q1 2026')))
