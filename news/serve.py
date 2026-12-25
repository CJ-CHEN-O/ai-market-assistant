"""Serve the local reader and its metadata only, on loopback."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent


class Reader(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ('/', '/news.html'):
            content = (ROOT/'news.html').read_bytes().replace(
                b'href="./"', b'href="https://cj-chen-o.github.io/ai-market-assistant/preview/"')
            mime = 'text/html'
        elif path == '/data/news.json' and (ROOT/'data/news.json').is_file():
            content = (ROOT/'data/news.json').read_bytes()
            mime = 'application/json'
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        self.wfile.write(content)


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8765), Reader).serve_forever()
