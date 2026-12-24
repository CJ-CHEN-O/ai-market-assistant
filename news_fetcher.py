
import urllib.request
import xml.etree.ElementTree as ET

url = "https://feeds.bbci.co.uk/news/business/rss.xml"

try:
    request = urllib.request.Request(
        url, headers={"User-Agent": "Mozilla/5.0"}
    )

    with urllib.request.urlopen(request, timeout=20) as response:
        data = response.read()

    root = ET.fromstring(data)
    news = root.findall("./channel/item")

    print("========== 最新财经新闻 ==========")

    for index, item in enumerate(news[:5], 1):
        print("新闻编号：", index)
        print("标题：", item.findtext("title"))
        print("发布时间：", item.findtext("pubDate"))
        print("原文链接：", item.findtext("link"))
        print("--------------------------------")

except Exception as e:
    print("新闻获取失败：", e)
