import json, urllib.request
def fetch(url, payload=None, key=None):
    headers={"User-Agent":"Mozilla/5.0"}
    if payload is not None:
        headers.update({"Content-Type":"application/json","Authorization":"Bearer "+key})
    req=urllib.request.Request(url, data=None if payload is None else json.dumps(payload).encode(), headers=headers)
    with urllib.request.urlopen(req,timeout=45) as r:
        return r.read()
def price():
    try:
        return json.loads(fetch("https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT"))["data"][0]["last"]
    except Exception:
        return "暂不可用"
