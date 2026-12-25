"""Short plain-text previews from RSS descriptions only."""
import re
from html.parser import HTMLParser


class Preview(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = False
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in ('style', 'script', 'iframe'):
            self.skip = True
        if tag in ('p', 'br', 'div', 'li'):
            self.parts.append(' ')

    def handle_endtag(self, tag):
        if tag in ('style', 'script', 'iframe'):
            self.skip = False

    def handle_data(self, text):
        if not self.skip:
            self.parts.append(text)


def excerpt(item, title):
    parser = Preview()
    try:
        parser.feed((item.findtext('{*}description') or '')[:10000])
        parser.close()
    except ValueError:
        return ''
    text = ' '.join(''.join(parser.parts).split())
    if text.startswith(title):
        text = text[len(title):].lstrip(' ·-—:：')
    if len(text) < 12 or text in title or re.search(r'https?://|<[^>]+>', text):
        return ''
    limit = 88 if re.search('[一-鿿]', text) else 165
    if len(text) <= limit:
        return text
    prefix = text[:limit]
    ends = list(re.finditer(r'[。！？]|[.!?](?=\s)', prefix))
    if ends and ends[-1].end() >= limit//2:
        return prefix[:ends[-1].end()]+'…'
    if limit == 165:
        prefix = prefix.rsplit(' ', 1)[0]
    return prefix.rstrip('，, ')+'…'
