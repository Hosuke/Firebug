#!/usr/bin/env python3
import html
import json
import re
import sys
from pathlib import Path

CHARACTER_IDS = {
    '火虫': 'firebug', '水虫': 'waterbug', '迟难佑': 'chinanyou', '落落': 'luoluo', '魁梧': 'kuiwu',
    '楠楠': 'nannan', '白月': 'baiyue', '拗音': 'aoyin', '诗礼': 'shili', '书墨': 'shumo'
}


def clean(fragment):
    fragment = re.sub(r'<br\s*/?>', '\n', fragment)
    fragment = re.sub(r'<[^>]+>', '', fragment)
    return html.unescape(fragment).strip()


def matches(pattern, section):
    return [tuple(clean(value) for value in match) for match in re.findall(pattern, section, re.S)]


def main():
    if len(sys.argv) != 3:
        raise SystemExit('Usage: import_archive.py <source.html> <output.js>')
    source = Path(sys.argv[1]).read_text(encoding='utf-8')
    output = {}
    for section in source.split('<div class="ch">')[1:]:
        name_match = re.search(r'<div class="nm">(.*?)</div>', section, re.S)
        if not name_match:
            continue
        name = clean(name_match.group(1))
        character_id = CHARACTER_IDS[name]
        details = matches(r'<div class="card"><div class="t">(.*?)</div><div class="n">(.*?)</div><div class="x">(.*?)</div></div>', section)
        profile = matches(r'<div class="prow"><div class="k">(.*?)</div><div class="v">(.*?)</div></div>', section)
        achievements = matches(r'<div class="row"><div class="ic">(.*?)</div><div><div class="nm2">(.*?)</div><div class="d">(.*?)</div></div><div class="req">(.*?)</div></div>', section)
        egg_match = re.search(r'<div class="egg"><div class="n">(.*?)</div><div class="x">(.*?)</div><div class="c">(.*?)</div></div>', section, re.S)
        death = matches(r'<div class="dl"><div class="tg">(.*?)</div><div class="tx">(.*?)</div></div>', section)
        revive_match = re.search(r'<div class="dr"><b>[^<]+</b>：(.*?)<br><b>[^<]+</b>：(.*?)</div>', section, re.S)
        if len(details) != 3 or len(profile) != 28 or len(achievements) != 2 or not egg_match or not revive_match:
            raise ValueError(f'{name}: invalid archive counts details={len(details)} profile={len(profile)} achievements={len(achievements)}')
        output[character_id] = {
            'name': name,
            'realName': clean(re.search(r'<div class="re">本名 (.*?)</div>', section, re.S).group(1)),
            'details': [{'type': kind, 'title': title, 'text': text} for kind, title, text in details],
            'profile': [{'label': label, 'value': value} for label, value in profile],
            'achievements': [{'icon': icon, 'name': title, 'description': description, 'requirement': requirement}
                             for icon, title, description, requirement in achievements],
            'easterEgg': {'name': clean(egg_match.group(1)), 'text': clean(egg_match.group(2)), 'condition': clean(egg_match.group(3))},
            'death': [{'tag': tag, 'text': text} for tag, text in death],
            'revive': {'enough': clean(revive_match.group(1)), 'insufficient': clean(revive_match.group(2))}
        }
    if len(output) != 10:
        raise ValueError(f'Expected 10 characters, got {len(output)}')
    total = sum(len(character['details']) + len(character['profile']) + len(character['achievements']) + 1 for character in output.values())
    if total != 340:
        raise ValueError(f'Expected 340 entries, got {total}')
    payload = json.dumps(output, ensure_ascii=False, indent=2)
    Path(sys.argv[2]).write_text(f'window.FIREBUG_ARCHIVE = {payload};\n', encoding='utf-8')
    print(f'Imported {len(output)} characters and {total} archive entries')


if __name__ == '__main__':
    main()
