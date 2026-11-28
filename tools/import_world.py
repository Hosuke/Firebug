#!/usr/bin/env python3
import html
import json
import re
import sys
from pathlib import Path


def clean(fragment):
    fragment = re.sub(r'<br\s*/?>', '\n', fragment)
    fragment = re.sub(r'<[^>]+>', '', fragment)
    return html.unescape(fragment).strip()


def main():
    if len(sys.argv) != 3:
        raise SystemExit('Usage: import_world.py <source.html> <output.js>')
    source = Path(sys.argv[1]).read_text(encoding='utf-8')
    entries = []
    for index, match in enumerate(re.finditer(r'<div class="wcard"><h3>(.*?)</h3>(.*?)</div>(?=\s*<div class="wcard"|\s*<div class="ch")', source, re.S), 1):
        title, body = match.groups()
        paragraphs = [clean(value) for value in re.findall(r'<p>(.*?)</p>|<div class="q">(.*?)</div>', body, re.S) for value in value if clean(value)]
        ratings = re.search(r'<div style="display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 8px;">(.*?)</div>', body, re.S)
        if ratings:
            levels = [clean(value) for value in re.findall(r'<span[^>]*>(.*?)</span>', ratings.group(1), re.S)]
            paragraphs.insert(1, '武器危险等级：' + ' → '.join(levels))
        entries.append({'id': f'world-{index}', 'title': clean(title).replace(' ', ''), 'paragraphs': paragraphs})
    if len(entries) != 8 or any(not entry['paragraphs'] for entry in entries):
        raise ValueError(f'Expected 8 populated world entries, got {len(entries)}')
    payload = json.dumps(entries, ensure_ascii=False, indent=2)
    Path(sys.argv[2]).write_text(f'window.FIREBUG_WORLD = {payload};\n', encoding='utf-8')
    print(f'Imported {len(entries)} world entries and {sum(len(entry["paragraphs"]) for entry in entries)} paragraphs')


if __name__ == '__main__':
    main()
