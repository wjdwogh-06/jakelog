// ===== 로비 상점 (현금 결제) =====
// 상품표는 src/data.js 의 SHOP. 여기는 화면과 결제 흐름만.
// 결제 흐름: 상품 고르기 → (강화석이면 캐릭터 고르기) → 결제 확인 → PAY.pay → 받을 것(grant) → applyGrant 로 기록에 넣기
//   SHOP.mode 'test'   : 테스트 결제. 실제 돈은 안 나가고 바로 받아요 (개발·확인용, 화면에 '테스트 결제'라고 보여요)
//   SHOP.mode 'server' : PAY.provider(결제사: 구글 플레이 결제·토스페이먼츠 등)가 영수증을 주면 서버(server/index.js 'buy')가 확인하고 받을 것을 돌려줘요
// 받은 것은 주문 번호(oid)로 한 번만 넣어요 (meta.buys). 강화석·뽑기권은 장부(ledgerOk)로 지켜요.
const PAY = {
  // 결제사 연결 자리: 실제 결제를 붙일 때 여기서 결제 창을 띄우고 영수증(문자열)을 돌려주면 돼요. 없으면 server 모드에서 결제가 막혀요
  provider: null,
  busy: false,
  async pay(it, line) {
    if (SHOP.mode === 'test') {
      // 테스트 결제: 기기 안에서 바로 받을 것을 만들어요 (서버 확인 없음)
      const oid = 'test-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
      return { oid, id: it.id, give: it.give, line: line == null ? null : line, test: true };
    }
    if (!this.provider) throw new Error('결제 준비 중이에요');
    const receipt = await this.provider(it, line);                      // 결제사 결제 → 영수증
    await NET.ready(8000);
    return NET.ask({ t: 'buy', id: it.id, line: line == null ? null : line, receipt }, 'grant', 15000);
  },
};

// 받을 것 넣기: 같은 주문은 두 번 안 넣어요
function applyGrant(g) {
  const it = shopItem(g && g.id);
  if (!it || typeof g.oid !== 'string' || !g.oid) return false;
  if (!Array.isArray(meta.buys)) meta.buys = [];
  if (meta.buys.some(b => b.oid === g.oid)) return false;
  const give = it.give;                                                  // 구성은 상품표 기준 (서버가 보낸 값을 그대로 믿지 않아요)
  for (const k of ['t1', 't5', 't10']) if (give[k]) meta.tickets[k] = (meta.tickets[k] | 0) + give[k];
  if (give.shards) meta.shards = (meta.shards | 0) + give.shards;
  if (give.stones) { if (!LINES[g.line]) return false; meta.stones[g.line] = (meta.stones[g.line] | 0) + give.stones; }
  meta.buys.push({ oid: g.oid, id: it.id, at: Date.now(), line: give.stones ? g.line : undefined, test: g.test ? 1 : undefined });
  if (meta.buys.length > 500) meta.buys.splice(0, meta.buys.length - 500);
  ledgerOk(); saveMeta();
  return true;
}
const shopBought = id => (meta.buys || []).some(b => b.id === id);
const shopWon = n => '₩' + n.toLocaleString('ko-KR');
const shopGiveText = (it, line) => {
  const g = it.give, o = [];
  if (g.t10) o.push(`10회 뽑기권 ${g.t10}장`);
  if (g.t5) o.push(`5회 뽑기권 ${g.t5}장`);
  if (g.t1) o.push(`1회 뽑기권 ${g.t1}장`);
  if (g.shards) o.push(`조각 ${g.shards}개`);
  if (g.stones) o.push(`${line != null && LINES[line] ? esc(LINES[line].forms[0].name) + ' ' : '고른 캐릭터 '}강화석 ${g.stones}개`);
  return o.join(' + ');
};

function openShop() {
  SFX.play('select');
  const test = SHOP.mode === 'test';
  openSheet(`<h3 class="shH">상점</h3>
    ${test ? '<p class="shTest">테스트 결제 중이에요 · 실제 돈은 나가지 않아요</p>' : ''}
    <div class="shGrid">${SHOP.items.map(it => {
      const done = it.once && shopBought(it.id);
      return `<button class="shCard nt${done ? ' done' : ''}" data-buy="${it.id}" ${done ? 'disabled' : ''}>
        ${it.tag ? `<span class="shTag">${esc(it.tag)}</span>` : ''}
        <img class="pix shIc" alt="" src="${iconURL(it.icon)}">
        <b>${esc(it.name)}</b><small>${shopGiveText(it)}</small>
        <span class="shPrice">${done ? '구매함' : shopWon(it.price)}</span></button>`;
    }).join('')}</div>
    <p class="dim shNote">${test ? '실제 결제를 붙이면 결제사 확인 → 서버 확인을 거쳐 받아요.' : '결제가 끝나면 서버가 확인한 뒤 바로 들어와요.'} 받은 뽑기권은 뽑기에서, 강화석은 도감에서 써요.</p>
    <button class="pb dk nt" id="shClose" style="width:100%">닫기</button>`);
  $('shClose').onclick = () => { closeSheet(); renderTitle(); };
  $('sheet').querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
    const it = shopItem(b.dataset.buy); if (!it || (it.once && shopBought(it.id))) return;
    if (it.pick === 'line') return shopPickLine(it);
    shopConfirm(it, null);
  });
}
// 강화석 상품: 받을 캐릭터 고르기 (해금한 캐릭터만)
function shopPickLine(it) {
  const list = LINE_LIST.filter(L => meta.unlocked.includes(L.id));
  openSheet(`<h3 class="shH">${esc(it.name)} · 누구에게?</h3>
    <div class="shPick">${list.map(L => `<button class="shL nt" data-line="${L.id}"><img class="pix" alt="" src="${spriteURL(L.forms[0].id, false)}"><small>${esc(L.forms[0].name)}</small><i>${meta.stones[L.id] || 0}</i></button>`).join('')}</div>
    <button class="pb dk nt" id="shBack" style="width:100%">돌아가기</button>`);
  $('shBack').onclick = openShop;
  $('sheet').querySelectorAll('[data-line]').forEach(b => b.onclick = () => shopConfirm(it, +b.dataset.line));
}
function shopConfirm(it, line) {
  SFX.play('select');
  const test = SHOP.mode === 'test';
  openSheet(`<div class="shConf"><img class="pix shIc big" alt="" src="${iconURL(it.icon)}"><h3>${esc(it.name)}</h3>
    <p>${shopGiveText(it, line)}</p><p class="shPrice big">${shopWon(it.price)}</p>
    ${test ? '<p class="shTest">테스트 결제 · 실제 돈은 나가지 않아요</p>' : ''}
    <div class="row2"><button class="pb dk nt" id="shNo">취소</button><button class="pb gold nt" id="shYes">${test ? '테스트 결제' : '결제하기'}</button></div></div>`);
  $('shNo').onclick = openShop;
  $('shYes').onclick = async () => {
    if (PAY.busy) return; PAY.busy = true; $('shYes').disabled = true; $('shYes').textContent = '결제 중…';
    try {
      const g = await PAY.pay(it, line);
      if (!applyGrant(g)) throw new Error('이미 받은 주문이에요');
      SFX.play('coin'); SFX.play('sparkle'); buzz(60);
      openSheet(`<div class="shConf"><img class="pix shIc big" alt="" src="${iconURL(it.icon)}"><h3>받았어요!</h3><p>${shopGiveText(it, line)}</p>
        <button class="pb go nt" id="shOk" style="width:100%">확인</button></div>`);
      $('shOk').onclick = openShop;
    } catch (e) { toast(e.message || '결제하지 못했어요', true); openShop(); }
    finally { PAY.busy = false; }
  };
}
// 서버 결제로 산 것 되찾기 (다른 기기·백업에서): 서버의 주문 목록 중 이 기기에 없는 것만 넣어요
async function restoreBuys() {
  if (SHOP.mode !== 'server') return 0;
  await NET.ready(8000);
  const r = await NET.ask({ t: 'orders' }, 'orders', 10000);
  let n = 0; for (const o of r.list || []) if (applyGrant(o)) n++;
  return n;
}
$('bShop').onclick = openShop;
if (DotSafe.testMode && window.__dot) window.__dot.shop = { applyGrant, PAY, openShop, restoreBuys };
