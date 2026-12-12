"""src/ 의 모듈들을 합쳐서 index.html 한 파일로 만든다.  사용법: python3 build.py"""
import re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent
rd = lambda p: (ROOT / p).read_text(encoding='utf-8')
t = rd('src/template.html')
# node 테스트용 module.exports 줄은 브라우저 빌드에서 뺀다
strip = lambda s: re.sub(r"\nif \(typeof module !== 'undefined'\).*\n?$", "\n", s.rstrip() + "\n")
rep = {'/*DATA*/': strip(rd('src/data.js')), '/*ENGINE*/': strip(rd('src/engine.js')),
       '/*PCART*/': rd('art/pc_sprites.json'), '/*PIXEL*/': rd('src/pixel.js'), '/*AUDIO*/': rd('src/audio.js'),
       '/*SPRITES*/': rd('src/sprites.js'), '/*SCENES*/': rd('src/scenes.js'), '/*UI*/': rd('src/ui.js'), '/*DICE*/': rd('src/dice.js')}
for k, v in rep.items():
    assert k in t, k
    t = t.replace(k, v)
(ROOT / 'index.html').write_text(t, encoding='utf-8')
print('index.html', len(t), 'chars')
