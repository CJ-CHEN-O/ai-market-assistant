
import os
import sys
import html
import subprocess
import urllib.request
import json
import webbrowser
from pathlib import Path
from datetime import datetime

folder = Path(__file__).resolve().parent

print("正在获取比特币价格...")

try:
    url = "https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT"

    request = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0"}
    )

    with urllib.request.urlopen(request, timeout=15) as response:
        data = json.loads(response.read())

    price = f'{float(data["data"][0]["last"]):,.2f} USDT'

except Exception:
    price = "暂时无法获取"

print("正在生成 AI 财经资讯，请耐心等待...")

result = subprocess.run(
    [sys.executable, str(folder / "main.py")],
    capture_output=True,
    text=True,
    encoding="utf-8",
    errors="replace",
    env={**os.environ, "PYTHONIOENCODING": "utf-8"}
)

news = result.stdout

if result.returncode != 0:
    news += "\n程序运行失败：\n" + result.stderr

update_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

page = f"""
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI Market Assistant</title>

<style>
body {{
    background: #0f172a;
    color: #e2e8f0;
    font-family: Arial, sans-serif;
    max-width: 1000px;
    margin: auto;
    padding: 24px;
}}

h1 {{
    color: #38bdf8;
}}

.card {{
    background: #1e293b;
    border-radius: 16px;
    padding: 24px;
    margin-bottom: 20px;
}}

.price {{
    color: #34d399;
    font-size: 36px;
    font-weight: bold;
}}

pre {{
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: inherit;
    line-height: 1.9;
}}

small {{
    color: #94a3b8;
}}
</style>
</head>

<body>

<h1>AI Market Assistant</h1>
<p>AI 全球金融资讯助手</p>

<div class="card">
    <h2>比特币 BTC / USDT</h2>
    <div class="price">{html.escape(price)}</div>
    <p>更新时间：{update_time}</p>
</div>

<div class="card">
    <h2>全球财经资讯简报</h2>
    <pre>{html.escape(news)}</pre>
</div>

<small>
    数据来源：OKX、BBC、Cointelegraph、CNBC
    <br>
    AI 分析由 DeepSeek 提供，仅供信息参考。
</small>

</body>
</html>
"""

file = folder / "dashboard.html"
file.write_text(page, encoding="utf-8")

webbrowser.open(file.as_uri())

print("网页生成完成！")
