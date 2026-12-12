# 작업 규칙 (사람·AI 공동작업자 공통)

작업 전에 이 파일과 [WORKBOARD.md](WORKBOARD.md)를 먼저 읽어 주세요.

## 꼭 지킬 것

1. **고치는 곳은 `src/`와 `art/`** 예요. `index.html`은 `build.py`가 만든 결과물이에요.
   고친 뒤에는 `python3 build.py`를 돌리고 `index.html`도 같이 커밋해요.
2. **캐릭터 그림과 캐릭터 애니메이션은 건드리지 않아요.** 기획자가 직접 교체할 예정이에요. 새 그림은 `art/characters/`에 96×96 PNG로 넣고 README의 "새 캐릭터 그림 넣는 법"대로 연결해요.
3. **`src/engine.js`에는 화면 코드를 넣지 않아요.** DOM 없이 node에서 돌아가야 해요.
4. **숫자는 한곳에서 관리해요.**
   - 난이도·경험치·돈: `src/engine.js`의 `BAL`
   - 보상 등급 확률: `src/data.js`의 `TIER_ODDS`, 뽑기 확률: `GACHA_ODDS`
5. **게임 안 글자는 한국어**, 화면은 **폰 세로(390px 폭)** 기준으로 확인해요.
6. **파일 하나로 돌아가게 유지해요.** 외부 라이브러리는 넣지 않아요(글꼴 Galmuri만 CDN, 못 불러와도 기본 글꼴로 동작).
7. **포켓몬·포케로그의 이름, 그림, 문구는 가져오지 않아요.**

## 커밋 전 확인

```bash
python3 build.py
node tools/sim.js            # 에러 없이 끝나야 함
python3 tests/autoplay.py    # "no errors"
```

아이템이나 보상을 건드렸다면 `tests/items.py`, 뽑기를 건드렸다면 `tests/gacha.py`도 돌려요.

## 충돌 방지

- 시작할 때 WORKBOARD.md의 **진행 중**에 이름과 작업을 적고, 끝나면 **완료**로 옮겨요.
- 다른 사람이 진행 중인 파일은 먼저 물어보고 고쳐요.
