
import os
import json
import urllib.request

api_key = os.getenv("DEEPSEEK_API_KEY")

url = "https://api.deepseek.com/chat/completions"

news = "Bitcoin rises as investors await the Federal Reserve interest rate decision."

payload = {
    "model": "deepseek-chat",
    "messages": [
        {
            "role": "system",
            "content": "你是一名财经新闻助手。请用中文翻译新闻标题，判断新闻类别，并简要说明可能的市场影响，不要编造事实。"
        },
        {
            "role": "user",
            "content": news
        }
    ],
    "max_tokens": 500,
    "stream": False
}

try:
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": "Bearer " + api_key,
            "Content-Type": "application/json"
        },
        method="POST"
    )

    with urllib.request.urlopen(request, timeout=60) as response:
        result = json.loads(response.read())

    print("========== AI 新闻分析 ==========")
    print(result["choices"][0]["message"]["content"])

except Exception as e:
    print("AI 调用失败：", e)
