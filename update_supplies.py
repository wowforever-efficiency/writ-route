import json, re, sys, time, urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

ROOT = Path(__file__).parent
DATA = ROOT / 'dist' / 'supplies.json'
URL = 'https://wow.kraplo.com/item?item_id={}'
COIN = {'gold': 10000, 'silver': 100, 'copper': 1}


def fetch(url):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            return urllib.request.urlopen(req, timeout=25).read().decode('utf-8')
        except Exception:
            if attempt == 2:
                raise
            time.sleep(1.5)


def coins(fragment):
    found = re.findall(r'coin--(gold|silver|copper)">(\d+)', fragment)
    return sum(COIN[k] * int(v) for k, v in found) if found else None


def pvp_alliance(html):
    for m in re.finditer(r'PvP\s*<span class="faction faction--alliance">얼라이언스</span>\s*</th>', html):
        row = html[m.end():html.find('</tr>', m.end())]
        if 'data-label="최저가"' not in row:
            continue
        cell = lambda label: (re.search(r'data-label="' + label + r'">(.*?)</td>', row, re.S) or [None, ''])[1]
        qty = re.sub(r'\D', '', cell('수량'))
        return coins(cell('최저가')), coins(cell('시세')), int(qty) if qty else 0
    return None, None, 0


def update(item_id):
    try:
        return item_id, pvp_alliance(fetch(URL.format(item_id))), None
    except Exception as e:
        return item_id, None, str(e)


def main():
    data = json.loads(DATA.read_text(encoding='utf-8'))
    ids = [int(i) for i in data['items']] + [c['id'] for c in data['crates']]
    failed = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        for n, (item_id, result, error) in enumerate(pool.map(update, ids), 1):
            if error or result is None:
                failed.append(item_id)
                continue
            low, market, stock = result
            if str(item_id) in data['items']:
                item = data['items'][str(item_id)]
                item.update(min=low, market=market, stock=stock)
            for crate in data['crates']:
                if crate['id'] == item_id:
                    crate.update(cratePrice=low, crateStock=stock)
            if n % 20 == 0:
                print(f'{n}/{len(ids)}', flush=True)
    data['collectedAt'] = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    DATA.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'완료: {len(ids) - len(failed)}개 갱신, 실패 {len(failed)}개', *(failed and [failed] or []))
    return 1 if len(failed) > len(ids) // 2 else 0


if __name__ == '__main__':
    sys.exit(main())
