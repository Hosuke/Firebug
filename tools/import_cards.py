#!/usr/bin/env python3
import html
import json
import re
import sys
from pathlib import Path

CATEGORIES = {'gray': 'normal', 'blue': 'premium', 'arch': 'ability'}
EXPECTED = {'normal': 168, 'premium': 95, 'active': 125, 'passive': 114}


def clean(fragment):
    fragment = re.sub(r'<br\s*/?>', '\n', fragment)
    fragment = re.sub(r'<[^>]+>', '', fragment)
    return html.unescape(fragment).strip()


def main():
    if len(sys.argv) != 3:
        raise SystemExit('Usage: import_cards.py <source.html> <output.js>')
    source = Path(sys.argv[1]).read_text(encoding='utf-8')
    cards = []
    pattern = re.compile(r'<div class="card (gray|blue|arch)"[^>]*><div class="nm">(.*?)</div><div class="ds">(.*?)</div><div class="id">(.*?)</div></div>', re.S)
    for match in pattern.finditer(source):
        style, name_fragment, description, card_id = match.groups()
        cooldown_match = re.search(r'<span class="cd">CD\s+([\d.]+)\s+s</span>', name_fragment)
        cooldown = float(cooldown_match.group(1)) if cooldown_match else None
        name_fragment = re.sub(r'<span class="cd">.*?</span>', '', name_fragment, flags=re.S)
        name = clean(name_fragment)
        icon = name.split(' ', 1)[0] if ' ' in name else ''
        if icon:
            name = name[len(icon):].strip()
        category = 'active' if style == 'arch' and cooldown is not None else 'passive' if style == 'arch' else CATEGORIES[style]
        cards.append({
            'id': clean(card_id), 'name': name, 'icon': icon, 'category': category,
            'description': clean(description), **({'cooldown': cooldown} if cooldown is not None else {})
        })
    counts = {category: sum(card['category'] == category for card in cards) for category in EXPECTED}
    if counts != EXPECTED:
        raise ValueError(f'Invalid card counts: {counts}')
    ids = [card['id'] for card in cards]
    if len(set(ids)) != len(ids):
        duplicates = sorted({card_id for card_id in ids if ids.count(card_id) > 1})
        raise ValueError(f'Duplicate card ids: {duplicates}')
    payload = json.dumps(cards, ensure_ascii=False, indent=2)
    Path(sys.argv[2]).write_text(f'window.FIREBUG_CARDS = {payload};\n', encoding='utf-8')
    print(f'Imported {len(cards)} cards: {counts}')


if __name__ == '__main__':
    main()
