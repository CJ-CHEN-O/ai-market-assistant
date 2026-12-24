
import os
import sys
import re
import html
import json
import subprocess
import urllib.request
import webbrowser
from pathlib import Path
from datetime import datetime
from urllib.parse import urlparse

folder = Path(__file__).resolve().parent

print("正在获取比特币价格...")

try:
    url = "https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT"
    request = urllib.request.Request(
        url, headers={"User-Agent": "Mozilla/5.0"}
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        data = json.loads(response.read())
    price = f'{float(data["data"][0]["last"]):,.2f} USDT'
except Exception:
    price = "暂时无法获取"

print("正在获取和分析财经新闻...")

result = subprocess.run(
    [sys.executable, str(folder / "main.py")],
    capture_output=True,
    text=True,
    encoding="utf-8",
    errors="replace",
    env={**os.environ, "PYTHONIOENCODING": "utf-8"}
)

news = result.stdout

sources = {
    "BBC 全球财经": "bbc",
    "Cointelegraph 加密货币": "crypto",
    "CNBC 市场资讯": "cnbc"
}

cards = []

for source, category in sources.items():
    pattern = (
        r"=+\s*" + re.escape(source) +
        r"\s*=+\s*(.*?)(?=\n=+|\Z)"
    )

    match = re.search(pattern, news, re.S)

    if not match:
        continue

    content = match.group(1).strip()

    articles = re.split(
        r"\n-{10,}\s*", content
    )

    for article in articles:
        link_match = re.search(
            r"原文链接：\s*(https?://\S+)",
            article
        )

        if not link_match:
            continue

        link = link_match.group(1)

        article = re.sub(
            r"原文链接：.*", "", article
        )

        article = article.replace(
            "已读取历史分析，无需重复调用 AI。", ""
        )

        article = article.replace(
            "发现新新闻，正在调用 AI...", ""
        )

        article = article.replace("**", "").strip()

        if urlparse(link).scheme not in ("http", "https"):
            continue

        cards.append(f"""
        <article class="card news" data-category="{category}">
            <div class="source">{html.escape(source)}</div>
            <pre>{html.escape(article)}</pre>
            <a class="link"
               href="{html.escape(link, quote=True)}"
               target="_blank"
               rel="noopener noreferrer">
               阅读原文 →
            </a>
        </article>
        """)

news_html = "\n".join(cards)

if not cards:
    news_html = "<p>暂时没有获取到新闻，请检查主程序。</p>"

if result.returncode != 0 or "处理失败：" in news:
    news_html += "<p>部分新闻处理失败，请检查主程序运行情况。</p>"

update_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

page = f"""
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI Market Assistant</title>

<style>
* {{
    box-sizing: border-box;
}}

body {{
    background: #0f172a;
    color: #e2e8f0;
    font-family: Arial, sans-serif;
    max-width: 1100px;
    margin: auto;
    padding: 24px;
}}

h1 {{
    color: #38bdf8;
}}

.card {{
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 16px;
    padding: 24px;
    margin-bottom: 20px;
}}

.price {{
    color: #34d399;
    font-size: 38px;
    font-weight: bold;
}}

.source {{
    color: #38bdf8;
    font-size: 20px;
    font-weight: bold;
    margin-bottom: 16px;
}}

.filters {{
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 20px 0;
}}

button, .link {{
    display: inline-block;
    background: #0369a1;
    color: white;
    border: none;
    padding: 12px 18px;
    border-radius: 8px;
    cursor: pointer;
    text-decoration: none;
    font-size: 15px;
}}

button:hover, .link:hover {{
    background: #0284c7;
}}

button.active {{
    background: #0f766e;
}}

pre {{
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: inherit;
    font-size: 16px;
    line-height: 1.9;
}}

small {{
    color: #94a3b8;
}}
</style>
</head>

<body>

<h1>AI Market Assistant</h1>
<p>AI 全球金融资讯助手 · V1.3</p>

<div class="card">
    <h2>比特币 BTC / USDT</h2>
    <div class="price">{html.escape(price)}</div>
    <p>更新时间：{update_time}</p>
</div>

<h2>全球财经资讯</h2>

<p id="count">共 {len(cards)} 条新闻</p>

<div class="filters">
    <button class="active" onclick="filterNews('all', this)">
        全部新闻
    </button>

    <button onclick="filterNews('bbc', this)">
        BBC 全球财经
    </button>

    <button onclick="filterNews('crypto', this)">
        加密货币
    </button>

    <button onclick="filterNews('cnbc', this)">
        CNBC 市场资讯
    </button>
</div>

{news_html}

<small>
    数据来源：OKX、BBC、Cointelegraph、CNBC
    <br>
    AI 分析由 DeepSeek 提供，仅供信息参考。
</small>

<script>
function filterNews(category, button) {{
    let count = 0;

    document.querySelectorAll('.news').forEach(card => {{
        let visible =
            category === 'all' ||
            card.dataset.category === category;

        card.style.display = visible ? 'block' : 'none';

        if (visible) {{
            count++;
        }}
    }});

    document.querySelectorAll('.filters button').forEach(item => {{
        item.classList.remove('active');
    }});

    button.classList.add('active');

    document.getElementById('count').textContent =
        '共 ' + count + ' 条新闻';
}}
</script>

</body>
</html>
"""

file = folder / "dashboard.html"
file.write_text(page, encoding="utf-8")

webbrowser.open(file.as_uri())

print("V1.3 网页生成完成！")
print("成功展示新闻：", len(cards), "条")
