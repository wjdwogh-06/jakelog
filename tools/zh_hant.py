# 간체 번역 → 번체(대만) 번역: python3 tools/zh_hant.py   (pip install opencc-python-reimplemented)
# i18n/zh-Hans.json 을 OpenCC s2twp 로 바꾸고, 게임 말투에 안 맞는 대만 IT 용어 등을 고쳐 i18n/zh-Hant.json 에 써요.
# 값 자리({0}·{0:a|b})·태그 자리(⟨0⟩)·HTML 태그·주소는 그대로 둬요.
import json, re, pathlib, opencc
ROOT = pathlib.Path(__file__).resolve().parent.parent / 'i18n'
cc = opencc.OpenCC('s2twp')
FIX = [('重新整理', '刷新'), ('程式碼', '代碼'), ('迴圈', '循環'), ('溢位', '溢出'), ('回覆', '回復'), ('物件', '對象'),
       ('藍色畫面', '藍屏'), ('畫素', '像素'), ('最多隻', '最多只'), ('賬', '帳'), ('擷取', '截取'), ('高階', '高級'),
       ('這臺', '這台'), ('鍾', '鐘'), ('穫得', '獲得'), ('揹包', '背包'), ('“', '「'), ('”', '」'), ('‘', '『'), ('’', '』')]
KEEP = re.compile(r'(\{\d+(?::[^}]*)?\}|⟨\d+⟩|<[^>]*>|https?://\S+)')
def conv(v):
    s = ''.join(p if KEEP.fullmatch(p) else cc.convert(p) for p in KEEP.split(v))
    for a, b in FIX: s = s.replace(a, b)
    return re.sub(r'透過(?=\d)', '通過', s)   # '通过50层' 은 '지나다' 뜻
hans = json.loads((ROOT / 'zh-Hans.json').read_text(encoding='utf-8'))
hant = {k: conv(v) for k, v in hans.items()}
(ROOT / 'zh-Hant.json').write_text(json.dumps(hant, ensure_ascii=False, indent=1), encoding='utf-8')
print('zh-Hant', len(hant))
