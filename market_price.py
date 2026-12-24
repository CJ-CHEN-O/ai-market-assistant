import urllib.request
import json
import time

url = "https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT"

while True:
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        response = urllib.request.urlopen(request, timeout=15)
        data = json.loads(response.read())

        price = float(data["data"][0]["last"])
        print("比特币当前价格：", price, "USDT")

        if price < 80000:
            print("价格预警")
        else:
            print("价格正常")

    except Exception as e:
        print("获取行情失败：", e)

    time.sleep(60)
