// 판 행동 기록 다시 돌리기 (버그 재현)
// 사용법: node tools/replay.js 파일 [--upto N]
//   파일: 게임의 '판 행동 기록 복사'로 받은 DOTREPLAY… 코드(버그 신고 글에 섞여 있어도 됨), 또는 저장된 판 JSON(dotrogue_run 값)
//   --upto N: 기록 앞에서 N개까지만 (오류가 난 행동 바로 앞에서 멈춰 보기)
// 같은 버전 엔진으로 처음부터 다시 돌려서 층·파티·돈을 보여 주고, 기록에 그때 판 모습(state)이 있으면 똑같은지 비교해요.
const fs = require('fs');
global.localStorage = undefined;
const S = require('../src/safety.js'), E = require('../src/engine.js'), D = require('../src/data.js');
(async () => {
  const [file, ...rest] = process.argv.slice(2);
  if (!file) { console.log('사용법: node tools/replay.js 파일 [--upto N]'); process.exit(1); }
  const txt = fs.readFileSync(file, 'utf8'), upto = rest[0] === '--upto' ? +rest[1] : null;
  let r;
  const code = (txt.match(/DOTREPLAY[01]\.[A-Za-z0-9_\-\s]+/) || [])[0];
  if (code) r = await S.readReplay(code.replace(/\s+/g, ''));
  else { const o = JSON.parse(txt); r = { start: o.recStart, rec: o.rec, wave: o.wave, state: txt }; }
  if (!r || !r.start || !Array.isArray(r.rec)) { console.log('기록이 없어요'); process.exit(1); }
  console.log(`버전 ${r.ver || '?'} · 시드 ${r.start.seed} · ${r.start.mode} · 스타터 ${r.start.lineIds.map(i => D.LINES[i] ? D.LINES[i].forms[0].name : i).join(', ')} · 기록 ${r.rec.length}개`);
  const count = {}; r.rec.forEach(x => count[x[0]] = (count[x[0]] || 0) + 1);
  console.log('행동:', Object.entries(count).map(([k, v]) => `${k} ${v}`).join(' · '));
  let run;
  try { run = E.replayRun(r.start, r.rec, upto); }
  catch (e) { console.log('\n다시 돌리다 오류 (여기가 버그 자리):\n' + e.stack.split('\n').slice(0, 6).join('\n')); const i = +((e.message.match(/기록 (\d+)/) || [])[1]); if (i >= 0) console.log('그 행동:', JSON.stringify(r.rec[i]), '\n바로 앞 5개:', JSON.stringify(r.rec.slice(Math.max(0, i - 5), i))); process.exit(2); }
  console.log(`\n${run.wave}층 · ${D.BIOMES[run.biome].name} · 돈 ${run.money} · ${run.over ? (run.won ? '클리어' : '게임 오버') : '진행 중'}`);
  for (const m of run.party) console.log(`  ${E.formOf(m).name} Lv${m.level} 체력 ${m.hp}/${E.maxHp(m)} · ${m.moves.join(', ')}`);
  if (r.state && upto == null) {
    const st = E.unpackRun(r.state), d = st && E.runDiff(run, st);
    console.log(d ? `\n기록 당시 판과 '${d}' 가 달라요 (버전이 다르거나, 기록 밖에서 판이 바뀜)` : '\n기록 당시 판과 똑같아요');
  }
})().catch(e => { console.log(e.message); process.exit(1); });
