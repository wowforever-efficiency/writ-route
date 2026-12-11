import json, sys, time, urllib.request, urllib.error
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

ROOT = Path(__file__).parent
DATA = ROOT / 'dist' / 'supplies.json'
URL = 'https://wow.kraplo.com/item/history?item_id={}&house=110&days=1'


def fetch(url):
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            return urllib.request.urlopen(req, timeout=25).read().decode('utf-8')
        except Exception:
            if attempt == 4:
                raise
            time.sleep(2 * (attempt + 1))


def latest(text):
    points = json.loads(text).get('points') or []
    if not points:
        return None, None, 0, 0
    p = points[-1]
    return p.get('min'), p.get('market'), p.get('quantity') or 0, p.get('t') or 0


def update(item_id):
    time.sleep(0.25)
    try:
        return item_id, latest(fetch(URL.format(item_id))), None
    except Exception as e:
        return item_id, None, str(e)


def probe(item_id):
    try:
        req = urllib.request.Request(URL.format(item_id), headers={'User-Agent': 'Mozilla/5.0'})
        res = urllib.request.urlopen(req, timeout=20)
        return res.status, ''
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:200].decode('utf-8', 'replace')
    except Exception as e:
        return None, str(e)


def main():
    data = json.loads(DATA.read_text(encoding='utf-8'))
    ids = [int(i) for i in data['items']] + [c['id'] for c in data['crates']]
    status, detail = probe(ids[0])
    print('kraplo 응답:', status, detail[:120], flush=True)
    if status != 200:
        print('Kraplo에 접속할 수 없어 갱신을 건너뜁니다.')
        return 1
    failed = []
    newest = 0
    with ThreadPoolExecutor(max_workers=1) as pool:
        for n, (item_id, result, error) in enumerate(pool.map(update, ids), 1):
            if error or result is None:
                failed.append(item_id)
                continue
            low, market, stock, stamp = result
            newest = max(newest, stamp)
            if str(item_id) in data['items']:
                item = data['items'][str(item_id)]
                item.update(min=low, market=market, stock=stock)
            for crate in data['crates']:
                if crate['id'] == item_id:
                    crate.update(cratePrice=low, crateStock=stock)
            if n % 20 == 0:
                print(f'{n}/{len(ids)}', flush=True)
    stamp = datetime.fromtimestamp(newest, timezone.utc) if newest else datetime.now(timezone.utc)
    data['collectedAt'] = stamp.strftime('%Y-%m-%dT%H:%M:%SZ')
    DATA.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'완료: {len(ids) - len(failed)}개 갱신, 실패 {len(failed)}개', *(failed and [failed] or []))
    return 1 if len(failed) > len(ids) // 2 else 0


if __name__ == '__main__':
    sys.exit(main())
