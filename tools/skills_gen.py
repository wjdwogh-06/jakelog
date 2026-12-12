# 도트로그 기술 180개 + 효과 사전 + 공통 규칙 → design/skills.json · CSV, tests/out/skills.xlsx (레포 맨 위에서 python3 tools/skills_gen.py)
import json, csv, re, collections

T = {'fire': '불꽃', 'water': '물', 'leaf': '식물', 'elec': '전기', 'metal': '철', 'ice': '얼음', 'shadow': '그림자', 'normal': '노말'}
TIER = {1: '1 초반(Lv1~)', 2: '2 중반(Lv15~)', 3: '3 후반(Lv30~)', 4: '특수(기술책·보상·고유)'}
S = []
def m(id, name, typ, cat, pow, acc, pri, eff, tag, tier, insp=''):
    S.append(dict(id=id, name=name, type=typ, cat=cat, pow=pow, acc=acc, pri=pri, eff=eff, tag=tag, tier=tier, insp=insp))
A, V = '공격', '변화'
MULTI = '2~5번 연속으로 때림(2·3번 35%, 4·5번 15%). 맞을 때마다 급소 판정.'

# ───────── 불꽃 20 ─────────
f = 'fire'
m('fire1', '불씨', f, A, 40, 100, 0, '10% 확률로 화상.', '기본', 1)
m('fire_fist', '불주먹', f, A, 50, 100, 0, '추가 효과 없음.', '기본(단일)', 1)
m('fire_flurry', '불꽃 연타', f, A, 18, 95, 0, MULTI, '기본(연속)', 2)
m('fire2', '화염돌진', f, A, 70, 95, 0, '15% 확률로 화상.', '기본', 2)
m('fire3', '업화', f, A, 105, 85, 0, '20% 확률로 화상.', '기본', 3)
m('fire_wisp', '홀린 불씨', f, V, None, 85, 0, '상대를 화상 상태로 만든다.', '상태이상', 2, 'Pokémon Will-O-Wisp')
m('fire_brand', '과열 각인', f, A, 50, 95, 0, '상대에게 과열 1개.', '쌓이는 효과', 2, 'Wildfrost Overburn')
m('fire_kindle', '불씨 심기', f, V, None, 100, 0, '상대에게 과열 2개.', '쌓이는 효과', 2, 'Wildfrost Overburn')
m('fire_ignite', '점화', f, A, '변동', 100, 0, '위력 = 40 + 상대 과열 1개마다 40(0개 40 · 1개 80 · 2개 120). 맞히면 상대 과열이 0개가 된다.', '조건부', 3, 'StS 독 터뜨리기류')
m('fire_cage', '불길 가두기', f, A, 35, 85, 0, '상대를 불길 감옥에 가둔다(3턴 동안 교체 불가, 매 턴 끝 과열 1개 → 3턴이면 터짐).', '쌓이는 효과', 2, 'Wildfrost Overburn + Fire Spin')
m('fire_blaze', '불덩이 돌격', f, A, 120, 100, 0, '준 피해의 1/3을 반동으로 받는다. 10% 확률로 화상.', '반동', 3, 'Pokémon Flare Blitz')
m('fire_lava', '솟구치는 용암', f, A, '변동', 100, 0, '위력 = 150 × 내 남은 체력 비율(최소 20). 체력이 꽉 찼을 때 가장 강하다.', '조건부', 3, 'Pokémon Eruption')
m('fire_blood', '끓는 피', f, V, None, '—', 0, '내 최대 체력 1/8을 잃고 공격 +2, 속도 +1.', '능력', 2)
m('fire_dash', '불꽃 질주', f, A, 50, 100, 0, '내 속도 +1.', '능력', 1, 'Pokémon Flame Charge')
m('fire_ground', '뜨거운 땅', f, V, None, '—', 0, '장판 5턴: 불꽃 기술 위력 ×1.3, 매 턴 끝 불꽃 속성이 아닌 쪽이 최대 체력 1/16 피해.', '장판', 3)
m('fire_stoke', '덧불', f, A, 60, 100, 0, '상대가 화상이면 위력 2배(120).', '조건부', 2, 'Pokémon Hex/Venoshock')
m('fire_fuse', '시한 화약', f, A, 120, '반드시', 0, '쓴 턴에는 아무 일도 없고, 2턴 뒤 끝에 상대 자리에 터진다(그때 나와 있는 상대가 맞음). 이미 설치돼 있으면 실패.', '지연', 3, 'Pokémon Future Sight')
m('fire_mantle', '불꽃 갑옷', f, V, None, '—', 0, '방어 +1. 3턴 동안 나를 공격한 상대는 30% 확률로 화상.', '방어', 2, 'Pokémon Beak Blast/Flame Body')
m('fire_burnout', '소진', f, A, 140, 90, 0, '쓴 뒤 내 공격 −2.', '강타', 3, 'Pokémon Overheat')
m('fire_sacrifice', '불꽃 산화', f, A, 200, 100, 0, '쓴 뒤 나는 쓰러진다(빗나가도 쓰러짐).', '희생', 4, 'Pokémon Explosion')

# ───────── 물 20 ─────────
w = 'water'
m('water1', '물방울', w, A, 40, 100, 0, '10% 확률로 상대 속도 −1.', '기본', 1)
m('water_ram', '물살 박치기', w, A, 50, 100, 0, '추가 효과 없음.', '기본(단일)', 1)
m('water_flurry', '물보라 연타', w, A, 18, 95, 0, MULTI, '기본(연속)', 2)
m('water2', '물줄기', w, A, 70, 95, 0, '15% 확률로 상대 공격 −1.', '기본', 2)
m('water3', '해일', w, A, 105, 85, 0, '20% 확률로 상대 속도 −1.', '기본', 3)
m('water_rain', '비 부르기', w, V, None, '—', 0, '장판 5턴(비): 물 기술 위력 ×1.3, 불꽃 기술 위력 ×0.7. 전기 기술 "벼락"이 반드시 맞는다.', '장판', 3, 'Pokémon 날씨')
m('water_soak', '물 끼얹기', w, V, None, 100, 0, '상대를 흠뻑 젖음 상태로 만든다(3턴).', '약점 만들기', 2, 'Divinity 젖음+전기')
m('water_mirror', '물거울', w, V, None, '—', 4, '이번 턴 나에게 오는 변화 기술(상태이상·나쁜 효과·능력 내리기)을 쓴 상대에게 그대로 되돌린다. 연달아 쓰면 실패.', '반격', 3, 'Pokémon Magic Coat')
m('water_ring', '치유의 물결', w, V, None, '—', 0, '나에게 새살 5턴(매 턴 끝 최대 체력 1/10 회복).', '회복', 2, 'Pokémon Aqua Ring')
m('water_wash', '씻어내기', w, V, None, '—', 0, '내 큰 상태이상과 나쁜 효과(출혈·과열·냉기·균열 등), 내려간 능력 단계를 모두 없앤다.', '회복', 3)
m('water_ride', '물살 타고 빠지기', w, A, 60, 100, 0, '때린 뒤 파티의 다른 동료와 교체한다. 들어오는 동료는 나쁜 효과(출혈·과열·냉기·균열 등)가 씻겨 나간다. 동료가 없으면 교체 없음.', '교체', 2, 'Pokémon U-turn')
m('water_jet', '고압 물줄기', w, A, 120, 80, 0, '추가 효과 없음. 물 기술 중 위력이 가장 높다.', '강타', 3, 'Pokémon Hydro Pump')
m('water_bubble', '거품 막', w, V, None, '—', 0, '5턴 동안 우리 편 모두 보호 거품(큰 상태이상·나쁜 효과에 안 걸림, 교체해도 유지).', '방어', 2, 'Pokémon Safeguard')
m('water_backwash', '역류', w, A, 60, 100, '후공', '이번 턴에 내가 이미 공격을 맞았으면 위력 2배(120).', '반격', 2, 'Pokémon Avalanche')
m('water_poke', '물살 찌르기', w, A, 40, 100, 1, '추가 효과 없음.', '선공', 1, 'Pokémon Aqua Jet')
m('water_tide', '밀물 썰물', w, A, '변동', 100, 0, '이 전투에서 홀수 번째로 쓰면 위력 50, 짝수 번째로 쓰면 위력 110.', '조건부', 3)
m('water_brine', '짠물 끼얹기', w, A, 65, 100, 0, '상대 체력이 절반 이하면 위력 2배(130).', '조건부', 2, 'Pokémon Brine')
m('water_mist', '물안개 뿜기', w, V, None, 100, 0, '상대를 눈부심 상태로 만든다(3턴).', '방해', 2)
m('water_dive', '잠수 습격', w, A, 90, 100, 0, '1턴째 물속으로 숨어 그 턴의 공격을 모두 피하고, 2턴째 공격한다.', '2턴 기술', 3, 'Pokémon Dive')
m('water_drag', '물귀신 작전', w, A, '변동', 100, 0, '상대 체력을 지금 내 체력과 같게 깎는다(내가 더 많으면 실패). 보스에게는 최대 체력 1/3까지만 깎는다.', '고정 피해', 4, 'Pokémon Endeavor')

# ───────── 식물 20 ─────────
l = 'leaf'
m('leaf1', '잎날리기', l, A, 40, 100, 0, '10% 확률로 잠듦.', '기본', 1)
m('leaf_ram', '통나무 박치기', l, A, 50, 100, 0, '추가 효과 없음.', '기본(단일)', 1)
m('leaf_flurry', '씨앗 연사', l, A, 18, 95, 0, MULTI, '기본(연속)', 2, 'Pokémon Bullet Seed')
m('leaf2', '가시덩굴', l, A, 70, 95, 0, '30% 확률로 출혈 1개.', '기본', 2)
m('leaf3', '꽃폭풍', l, A, 105, 85, 0, '20% 확률로 잠듦.', '기본', 3)
m('leaf_seed', '기생 씨앗', l, V, None, 90, 0, '상대에게 기생 씨앗을 심는다. 식물 속성에는 안 통한다.', '지속 피해', 2, 'Pokémon Leech Seed')
m('leaf_sap', '양분 빨기', l, A, 50, 100, 0, '준 피해의 1/2만큼 회복.', '흡수', 1, 'Pokémon Mega Drain')
m('leaf_root', '뿌리 흡수', l, A, 80, 100, 0, '준 피해의 1/2만큼 회복. 체력이 꽉 차서 넘치는 회복량은 보호막이 된다.', '흡수', 3, 'Pokémon Giga Drain')
m('leaf_pollen', '졸음 꽃가루', l, V, None, 75, 0, '상대를 잠들게 한다.', '상태이상', 2, 'Pokémon Sleep Powder')
m('leaf_sun', '햇빛 쬐기', l, V, None, '—', 0, '내 최대 체력 1/2 회복(꽃밭 장판이면 2/3). 쿨타임 2턴.', '회복', 2, 'Pokémon Synthesis')
m('leaf_meadow', '꽃밭', l, V, None, '—', 0, '장판 5턴: 매 턴 끝 양쪽 모두 최대 체력 1/16 회복, 식물 기술 위력 ×1.3.', '장판', 3)
m('leaf_anchor', '땅에 뿌리 내리기', l, V, None, '—', 0, '이 캐릭터가 나와 있는 동안 매 턴 끝 최대 체력 1/10 회복. 대신 교체·도망을 못 한다.', '회복', 2, 'Pokémon Ingrain')
m('leaf_grow', '쑥쑥 자라기', l, V, None, '—', 0, '공격 +1, 방어 +1.', '능력', 2, 'Pokémon Bulk Up')
m('leaf_thorns', '가시 두르기', l, V, None, '—', 0, '나에게 가시 갑옷 3턴(맞으면 받은 피해의 1/4을 공격자에게 돌려줌).', '방어', 2, 'StS Thorns')
m('leaf_bind', '덩굴 묶기', l, A, 35, 90, 0, '상대를 휘감김 상태로 만든다(4턴).', '지속 피해', 2, 'Pokémon Wrap')
m('leaf_rings', '나이테 치기', l, A, '변동', 100, 0, '위력 = 30 + 이 전투에서 지난 턴 수 × 10(최대 150). 전투가 길어질수록 강하다.', '조건부', 3)
m('leaf_petals', '광란의 덩굴', l, A, 120, 100, 0, '2~3턴 동안 저절로 이 기술만 쓰고, 끝나면 내가 어지러움.', '강타', 3, 'Pokémon Outrage')
m('leaf_cone', '솔방울 투척', l, A, 85, 90, 0, '20% 확률로 상대 방어 −1.', '기본', 3)
m('leaf_whistle', '나른한 휘파람', l, V, None, 100, 0, '상대를 꾸벅꾸벅 상태로 만든다(다음 턴 끝에 잠듦).', '상태이상', 2, 'Pokémon Yawn')
m('leaf_last', '마지막 꽃', l, A, '변동', 100, 0, '내 남은 체력이 적을수록 강하다: 70% 이상 20 · 35% 이상 40 · 20% 이상 80 · 10% 이상 100 · 4% 이상 150 · 그 아래 200.', '조건부', 3, 'Pokémon Flail')

# ───────── 전기 20 ─────────
e = 'elec'
m('elec1', '찌릿', e, A, 40, 100, 0, '10% 확률로 마비.', '기본', 1)
m('elec_ram', '정전기 박치기', e, A, 50, 100, 0, '추가 효과 없음.', '기본(단일)', 1)
m('elec_flurry', '번개 연타', e, A, 18, 95, 0, MULTI, '기본(연속)', 2)
m('elec2', '고압 전류', e, A, 70, 95, 0, '15% 확률로 마비.', '기본', 2)
m('elec3', '과부하', e, A, 105, 85, 0, '20% 확률로 마비.', '기본', 3)
m('elec_wave', '저릿한 파동', e, V, None, 90, 0, '상대를 마비시킨다.', '상태이상', 2, 'Pokémon Thunder Wave')
m('elec_needle', '정전기 바늘', e, A, 45, 100, 0, '상대를 감전 상태로 만든다.', '방해', 2, 'Hades Jolted')
m('elec_store', '전기 모으기', e, V, None, '—', 0, '나에게 전기 머금음(다음 전기 기술 위력 2배) + 방어 +1.', '능력', 2, 'Pokémon Charge')
m('elec_orb', '전격구', e, A, '변동', 100, 0, '내 속도가 상대의 몇 배인지로 위력 결정: 1배 미만 40 · 1배 이상 60 · 2배 이상 80 · 3배 이상 120 · 4배 이상 150.', '조건부', 3, 'Pokémon Electro Ball')
m('elec_field', '자기 폭풍', e, V, None, '—', 0, '장판 5턴: 전기 기술 위력 ×1.3, 모든 기술 명중 +10.', '장판', 3)
m('elec_flash', '번쩍 찌르기', e, A, 30, 100, 2, '추가 효과 없음. 다른 선공 기술보다도 먼저 움직인다.', '선공', 1, 'Pokémon Extreme Speed')
m('elec_chain', '연쇄 번개', e, A, 60, 90, 0, '내 직전 행동이 맞힌 전기 기술이었으면 위력 2배(120).', '조건부', 2)
m('elec_bolt', '벼락', e, A, 120, 70, 0, '30% 확률로 마비. 비 장판이면 반드시 맞는다.', '강타', 3, 'Pokémon Thunder')
m('elec_surge', '과전류', e, A, 100, 100, 0, '쓴 뒤 내 속도 −1.', '강타', 3, 'Pokémon Hammer Arm')
m('elec_net', '전기 그물', e, A, 55, 95, 0, '상대 속도 −1.', '방해', 2, 'Pokémon Electroweb')
m('elec_hop', '전기 줄타기', e, A, 70, 100, 0, '때린 뒤 파티의 다른 동료와 교체한다. 들어오는 동료 속도 +1.', '교체', 2, 'Pokémon Volt Switch')
m('elec_blackout', '정전시키기', e, V, None, 100, 0, '상대를 봉쇄 상태로 만든다(상대가 마지막에 쓴 기술을 3턴 동안 못 씀).', '방해', 2, 'Pokémon Disable')
m('elec_short', '합선', e, A, 50, 100, 0, '맞히면 상대의 올라간 능력 단계와 보호막·분신·전기 머금음·조준을 모두 없앤다.', '방해', 2, 'Pokémon Clear Smog')
m('elec_therapy', '전기 충격 요법', e, V, None, '—', 0, '내 마비·동상·냉기·감전을 고치고 속도 +1.', '회복', 2)
m('elec_max', '최대 출력', e, A, 150, 90, 0, '쿨타임 2턴(쓴 뒤 2턴 동안 이 기술을 못 고름).', '강타', 4)

# ───────── 철 20 ─────────
t = 'metal'
m('metal1', '쇠구슬', t, A, 40, 100, 0, '10% 확률로 상대 방어 −1.', '기본', 1)
m('metal_ram', '강철박치기', t, A, 50, 100, 0, '추가 효과 없음.', '기본(단일)', 1)
m('metal_flurry', '못 연사', t, A, 18, 95, 0, MULTI, '기본(연속)', 2)
m('metal2', '강철 송곳', t, A, 70, 95, 0, '15% 확률로 상대 방어 −1.', '기본', 2)
m('metal3', '쇠망치', t, A, 105, 85, 0, '20% 확률로 상대에게 균열 1개.', '기본', 3)
m('metal_plate', '철갑 두르기', t, V, None, '—', 0, '방어 +2.', '능력', 2, 'Pokémon Iron Defense')
m('metal_top', '팽이 쇠공', t, A, '변동', 100, 0, '위력 = 25 × 상대 속도 ÷ 내 속도(20~150). 내가 느릴수록 강하다.', '조건부', 3, 'Pokémon Gyro Ball')
m('metal_weight', '무게 싣기', t, A, '변동', 100, 0, '내 방어가 상대 방어의 몇 배인지로 위력 결정: 1배 미만 40 · 1배 이상 60 · 1.5배 이상 80 · 2배 이상 100 · 3배 이상 120.', '조건부', 3, 'Pokémon Heavy Slam')
m('metal_crack', '금 가게 하기', t, A, 50, 95, 0, '상대에게 균열 1개.', '쌓이는 효과', 2, 'Wildfrost Bom')
m('metal_rust', '녹 뿌리기', t, V, None, 90, 0, '상대를 부식 상태로 만든다(3턴).', '방해', 2, 'Pokémon Octolock')
m('metal_dust', '쇳가루 바람', t, V, None, '—', 0, '장판 5턴: 철 기술 위력 ×1.3, 철 속성이 아닌 쪽 명중 −10(눈에 쇳가루).', '장판', 3, 'Pokémon Sandstorm')
m('metal_mirror', '반사 장갑', t, V, None, '—', 4, '이번 턴 받는 공격 피해를 절반으로 줄이고, 줄어든 만큼을 공격자에게 돌려준다. 연달아 쓰면 성공률이 1/2씩 줄어든다.', '반격', 3, 'Pokémon Metal Burst')
m('metal_shield', '방패 세우기', t, V, None, '—', 4, '이번 턴 공격 기술을 막는다(변화 기술은 못 막음). 막으면 공격자 공격 −1. 연달아 쓰면 성공률이 1/2씩 줄어든다.', '방어', 3, "Pokémon King's Shield")
m('metal_blade', '쇠칼 베기', t, A, 75, 95, 0, '급소에 잘 맞는다. 30% 확률로 출혈 1개.', '기본', 2, 'DD Bleed')
m('metal_magnet', '자석 붙이기', t, V, None, 100, 0, '4턴 동안 상대는 교체·도망을 못 하고, 상대 속도 −1.', '방해', 2)
m('metal_screech', '쇠 긁는 소리', t, V, None, 85, 0, '상대 방어 −2.', '방해', 2, 'Pokémon Metal Sound')
m('metal_split', '균열 가르기', t, A, '변동', 95, 0, '위력 60 + 상대 균열 1개마다 30(최대 210). 맞히면 상대 균열이 0개가 된다.', '조건부', 3)
m('metal_coins', '동전 뿌리기', t, A, 40, 100, 0, '우리 편이 쓰면 전투에서 이겼을 때 레벨 × 3 골드를 더 받는다(쓸 때마다 쌓임).', '로그라이크(돈)', 2, 'Pokémon Pay Day')
m('metal_cannon', '철포 발사', t, A, 140, 85, 0, '맞히든 못 맞히든 다음 턴은 쉰다(행동 못 함).', '강타', 3, 'Pokémon Hyper Beam')
m('metal_shed', '갑옷 벗어던지기', t, V, None, '—', 0, '방어 −1, 공격 +2, 속도 +2.', '능력', 4, 'Pokémon Shell Smash')

# ───────── 얼음 20 ─────────
i_ = 'ice'
m('ice1', '얼음조각', i_, A, 40, 100, 0, '20% 확률로 냉기 1개.', '기본', 1)
m('ice_ram', '얼음 박치기', i_, A, 50, 100, 0, '추가 효과 없음.', '기본(단일)', 1)
m('ice_flurry', '우박 연타', i_, A, 18, 95, 0, MULTI, '기본(연속)', 2)
m('ice2', '고드름', i_, A, 70, 95, 0, '30% 확률로 냉기 1개.', '기본', 2)
m('ice3', '설폭풍', i_, A, 105, 85, 0, '40% 확률로 냉기 1개.', '기본', 3)
m('ice_breath', '서리 입김', i_, V, None, 90, 0, '상대에게 냉기 1개 + 상대 속도 −1.', '쌓이는 효과', 2, 'Temtem Cold')
m('ice_frostbite', '살 에는 한기', i_, V, None, 85, 0, '상대를 동상 상태로 만든다.', '상태이상', 2, 'Monster Train Frostbite')
m('ice_shatter', '산산조각', i_, A, 60, 100, 0, '상대가 얼어붙음 상태면 위력 3배(180)이고 얼음이 깨져 풀린다.', '조건부', 3, 'Hades Winter Harvest')
m('ice_snowball', '눈덩이 굴리기', i_, A, '변동', 90, 0, '연달아 쓸 때마다 위력 2배: 30 → 60 → 120 → 200(최대). 빗나가거나 다른 행동을 하면 30부터 다시.', '조건부', 2, 'Pokémon Rollout')
m('ice_armor', '얼음 갑주', i_, V, None, '—', 0, '나에게 보호막(최대 체력의 25%).', '방어', 3)
m('ice_snow', '함박눈', i_, V, None, '—', 0, '장판 5턴: 얼음 기술 위력 ×1.3, 얼음 속성이 아닌 쪽 속도 ×0.8.', '장판', 3, 'Pokémon Hail')
m('ice_pillar', '얼음 기둥 낙하', i_, A, 85, 90, 0, '30% 확률로 움찔.', '기본', 3, 'Pokémon Icicle Crash')
m('ice_lance', '빙창', i_, A, 75, 95, 0, '급소에 잘 맞는다. 급소에 맞으면 냉기 1개.', '기본', 2)
m('ice_arrow', '얼음 화살', i_, A, 40, 100, 1, '급소에 잘 맞는다.', '선공', 2, 'Pokémon Ice Shard')
m('ice_deepfreeze', '혹한의 일격', i_, A, 120, 80, 0, '맞히면 반드시 냉기 1개.', '강타', 3)
m('ice_mantle', '서리 갑옷', i_, V, None, '—', 0, '3턴 동안 나를 공격한 상대에게 냉기 1개.', '방어', 2)
m('ice_aim', '냉정한 조준', i_, V, None, '—', 0, '나에게 조준(다음 공격은 반드시 급소) + 공격 +1.', '능력', 3, 'DD2 Crit token')
m('ice_coffin', '얼음 관', i_, A, '일격', 30, 0, '맞히면 상대가 바로 쓰러진다. 상대 레벨이 나보다 높으면 실패. 보스·트레이너 대장에게는 최대 체력 1/4 피해. 쿨타임 3턴.', '도박', 4, 'Pokémon Sheer Cold')
m('ice_snowman', '눈사람 만들기', i_, V, None, '—', 0, '내 최대 체력 1/4을 써서 분신을 만든다. 체력이 1/4 이하면 실패.', '방어', 3, 'Pokémon Substitute')
m('ice_flash', '급속 냉동', i_, A, 60, 100, 0, '상대가 흠뻑 젖음이면 위력 2배(120)이고 냉기 2개(바로 얼어붙음). 물 기술과 이어 쓰는 기술.', '조건부', 3, 'Pokémon Freeze-Dry')

# ───────── 그림자 20 ─────────
s = 'shadow'
m('shadow1', '그림자손톱', s, A, 40, 100, 0, '10% 확률로 독.', '기본', 1)
m('shadow_ram', '그림자 박치기', s, A, 50, 100, 0, '추가 효과 없음.', '기본(단일)', 1)
m('shadow_flurry', '어둠 연타', s, A, 18, 95, 0, MULTI, '기본(연속)', 2)
m('shadow2', '어둠찌르기', s, A, 70, 95, 0, '15% 확률로 독.', '기본', 2)
m('shadow3', '심연', s, A, 105, 85, 0, '20% 확률로 독.', '기본', 3)
m('shadow_fog', '독 안개', s, V, None, 90, 0, '상대를 독 상태로 만든다.', '상태이상', 2)
m('shadow_rot', '썩은 손길', s, V, None, 85, 0, '상대를 부패 상태로 만든다.', '지속 피해', 3, 'Pokémon Toxic')
m('shadow_weak', '약점 파고들기', s, A, 50, 100, 0, '상대가 큰 상태이상이거나 나쁜 효과(출혈·과열·냉기·균열·표식 등)가 하나라도 있으면 위력 2배(100).', '조건부', 2, 'Pokémon Hex')
m('shadow_doom', '파멸의 낙인', s, V, None, 90, 0, '상대에게 파멸 예고. 보스에게는 피해가 최대 체력 1/6.', '지연', 3, 'Hades Doom / Temtem Doomed')
m('shadow_grudge', '원념 걸기', s, V, None, '반드시', 0, '내 최대 체력 1/2을 잃고 상대에게 원념. 보스에게는 원념 피해가 1/8.', '지속 피해', 3, 'Pokémon Curse(고스트)')
m('shadow_bond', '저승길 동행', s, V, None, '—', 0, '다음 내 차례 전까지 내가 쓰러지면, 쓰러뜨린 상대도 같이 쓰러진다(보스는 최대 체력 1/3 피해). 연달아 쓰면 실패.', '희생', 4, 'Pokémon Destiny Bond')
m('shadow_knell', '마지막 종소리', s, V, None, '—', 0, '지금 싸우는 둘 모두 3턴 뒤 쓰러진다. 교체하면 풀린다. 보스는 쓰러지는 대신 최대 체력 1/3 피해.', '희생', 4, 'Pokémon Perish Song')
m('shadow_threat', '그림자 위협', s, V, None, 90, 0, '상대를 겁먹음 상태로 만든다(다음 1턴 공격 기술을 못 씀).', '방해', 2)
m('shadow_lure', '홀리는 빛', s, V, None, 90, 0, '상대를 어지러움 상태로 만든다(2~4턴).', '방해', 2, 'Pokémon Confuse Ray')
m('shadow_mark', '사냥감 표시', s, V, None, 100, 0, '상대에게 표식(2턴 동안 받는 피해 +30%).', '약점 만들기', 2, 'Darkest Dungeon Mark')
m('shadow_drain', '생명 갈취', s, A, 70, 100, 0, '준 피해의 1/2만큼 회복. 상대가 독·부패면 준 피해만큼 전부 회복.', '흡수', 2, 'Pokémon Leech Life')
m('shadow_backstab', '뒤통수 치기', s, A, 70, 100, 1, '상대가 이번 턴에 공격 기술을 골랐을 때만 성공한다.', '선공', 3, 'Pokémon Sucker Punch')
m('shadow_pact', '어둠의 계약', s, V, None, '—', 0, '내 최대 체력 1/4을 바치고, 이 전투 동안 내 그림자 기술 위력 ×1.5(한 번만).', '능력', 3)
m('shadow_warp', '뒤틀린 시간', s, V, None, '—', -7, '5턴 동안 느린 쪽이 먼저 움직인다(선공 기술은 그대로 먼저). 그동안 다시 쓰면 풀린다.', '장판', 4, 'Pokémon Trick Room')
m('shadow_share', '생명의 저울', s, V, None, '—', 0, '나와 상대의 지금 체력을 더해 반씩 나눠 갖는다. 보스의 체력은 최대 체력 1/6까지만 변한다.', '고정 피해', 3, 'Pokémon Pain Split')

# ───────── 노말 40 ─────────
n = 'normal'
m('tackle', '박치기', n, A, 40, 100, 0, '추가 효과 없음.', '기본(단일)', 1)
m('normal2', '연속 박치기', n, A, 15, 95, 0, MULTI, '기본(연속)', 1)
m('normal1', '긁기', n, A, 40, 100, 0, '30% 확률로 출혈 1개.', '기본', 1, 'DD Bleed')
m('slam', '들이받기', n, A, 75, 90, 0, '추가 효과 없음.', '기본', 2)
m('normal3', '혼신의 일격', n, A, 105, 85, 0, '20% 확률로 움찔.', '기본', 3)
m('glare', '째려보기', n, V, None, '—', 0, '아무 효과 없음. (기획자 지정: 그냥 째려본다)', '장난', 1)
m('wary', '경계하기', n, V, None, '—', 0, '아무 효과 없음. (기획자 지정: 그냥 경계한다)', '장난', 1)
m('focus', '기합넣기', n, V, None, '—', 0, '공격 +1.', '능력', 1)
m('guard', '움츠리기', n, V, None, '—', 0, '방어 +1.', '능력', 1)
m('normal_shout', '전투 함성', n, V, None, '—', 0, '공격 +2.', '능력', 2, 'Pokémon Swords Dance')
m('normal_sprint', '질주', n, V, None, '—', 0, '속도 +2.', '능력', 2, 'Pokémon Agility')
m('normal_momentum', '기세 올리기', n, V, None, '—', 0, '공격 +1, 속도 +1.', '능력', 3, 'Pokémon Dragon Dance')
m('normal_allin', '벼랑 끝 기합', n, V, None, '—', 0, '내 최대 체력 1/2을 잃고 공격을 최대(+6)로 올린다. 체력이 1/2 이하면 실패.', '능력', 4, 'Pokémon Belly Drum')
m('normal_block', '막기', n, V, None, '—', 4, '이번 턴 상대 기술을 모두 막는다(변화 기술 포함). 연달아 쓰면 성공률이 1/2씩 줄어든다.', '방어', 2, 'Pokémon Protect')
m('normal_grit', '이 악물기', n, V, None, '—', 4, '이번 턴에는 어떤 공격을 맞아도 체력 1이 남는다. 연달아 쓰면 성공률이 1/2씩 줄어든다.', '방어', 3, 'Pokémon Endure')
m('normal_sleep', '푹 자기', n, V, None, '—', 0, '체력을 모두 회복하고 큰 상태이상을 고친 뒤 2턴 동안 잠든다.', '회복', 3, 'Pokémon Rest')
m('normal_bandage', '붕대 감기', n, V, None, '—', 0, '내 최대 체력 1/3 회복 + 출혈 모두 제거. 쿨타임 1턴.', '회복', 2)
m('normal_clap', '기습 손뼉', n, A, 40, 100, 3, '전투에 나온 첫 턴에만 성공한다. 맞히면 반드시 움찔.', '선공', 2, 'Pokémon Fake Out')
m('normal_gentle', '살살 치기', n, A, 40, 100, 0, '상대 체력을 반드시 1 이상 남긴다. 잡을 때 쓴다.', '로그라이크(포획)', 1, 'Pokémon False Swipe')
m('normal_feed', '먹이 주기', n, V, None, '—', 0, '야생 상대에게만: 이 전투 동안 볼 포획률 ×1.5, 상대 공격 −1. 한 전투에 한 번.', '로그라이크(포획)', 2)
m('normal_train', '실전 수련', n, V, None, '—', 0, '이 전투에서 내가 얻는 경험치 ×1.5. 한 전투에 한 번.', '로그라이크(성장)', 2)
m('normal_sniff', '보물 냄새 맡기', n, V, None, '—', 0, '우리 편이 쓰면 이 전투에서 이겼을 때 보상 선택지가 1개 늘어난다. 한 전투에 한 번.', '로그라이크(보상)', 3, 'Pokémon Pickup')
m('normal_dice', '주사위 던지기', n, A, '변동', 100, 0, '1~16 주사위를 굴려 위력 = 나온 수 × 10(10~160).', '도박', 4)
m('normal_coin', '동전 던지기', n, A, '변동', 100, 0, '앞면(50%): 위력 100으로 공격. 뒷면: 아무것도 못 하고, 우리 편이면 레벨만큼 골드를 잃는다.', '도박', 4)
m('normal_random', '아무거나 해보기', n, V, None, '—', 0, '180개 기술 중 무작위 하나를 쓴다("아무거나 해보기"·"베껴 쓰기"·"모습 베끼기"는 제외).', '도박', 4, 'Pokémon Metronome')
m('normal_sketch', '베껴 쓰기', n, V, None, '—', 0, '상대가 마지막에 쓴 기술을 이 칸에 영원히(이번 판 동안) 배운다. 이 기술은 사라진다. 상대가 아직 기술을 안 썼으면 실패.', '로그라이크(성장)', 4, 'Pokémon Sketch')
m('normal_copyform', '모습 베끼기', n, V, None, '—', 0, '교체될 때까지 상대의 모습·속성·능력치(체력 제외)·기술을 그대로 베낀다.', '변신', 4, 'Pokémon Transform')
m('normal_halve', '반토막 내기', n, A, '변동', 90, 0, '상대의 지금 체력 1/2만큼 피해(보스는 1/4).', '고정 피해', 3, 'Pokémon Super Fang')
m('normal_gamble', '모든 걸 걸기', n, A, '변동', 100, 0, '지금 내 체력만큼 피해를 주고 나는 쓰러진다. 빗나가면 쓰러지지 않는다.', '희생', 4, 'Pokémon Final Gambit')
m('normal_counter', '되받아치기', n, V, None, '—', '후공', '이번 턴에 받은 공격 피해의 2배를 그 공격자에게 돌려준다. 안 맞았으면 실패.', '반격', 3, 'Pokémon Counter')
m('normal_stored', '쌓인 힘', n, A, '변동', 100, 0, '위력 = 20 + 내가 올린 능력 단계 합 × 20(최대 200).', '조건부', 3, 'Pokémon Stored Power')
m('normal_echo', '메아리 외침', n, A, '변동', 100, 0, '위력 40. 턴마다 연달아 쓸수록 40씩 커진다(최대 200). 한 턴이라도 쉬면 40으로.', '조건부', 2, 'Pokémon Echoed Voice')
m('normal_bag', '가방 휘두르기', n, A, '변동', 100, 0, '위력 = 30 + 내가 지닌 도구 종류 수 × 15(최대 150).', '로그라이크(도구)', 3)
m('normal_cash', '돈다발 후려치기', n, A, '변동', 100, 0, '우리 편이 쓰면 위력 = 20 + 가진 골드 100마다 10(최대 150). 적이 쓰면 위력 60.', '로그라이크(돈)', 3)
m('normal_knock', '도구 털기', n, A, 65, 100, 0, '상대가 도구를 지녔으면 위력 1.5배(97)이고, 이 전투 동안 그 도구 효과를 끈다.', '방해', 2, 'Pokémon Knock Off')
m('normal_baton', '기세 물려주기', n, V, None, '—', 0, '파티의 다른 동료와 교체하면서 내 능력 변화·보호막·분신·전기 머금음·조준을 넘겨준다.', '교체', 3, 'Pokémon Baton Pass')
m('normal_hush', '입막음', n, V, None, 100, 0, '상대를 입막음 상태로 만든다(2턴 동안 변화 기술을 못 씀).', '방해', 2, 'Pokémon Taunt')
m('normal_bustle', '왁자지껄', n, V, None, '—', 0, '장판 5턴: 아무도 잠들지 않는다(자던 쪽도 깸), 노말 기술 위력 ×1.3.', '장판', 3, 'Pokémon Uproar')
m('normal_bluff', '허세 부리기', n, V, None, '—', 0, '50%: 공격 +2. 50%: 창피해서 아무 일도 없다.', '장난', 2)
m('normal_yawn', '졸음 전염', n, V, None, '—', 0, '나와 상대 모두 꾸벅꾸벅 상태가 된다(다음 턴 끝에 둘 다 잠듦).', '장난', 2)

# ───────── 효과 사전 ─────────
G = []
def g(name, kind, rule, dur, note, insp=''):
    G.append(dict(name=name, kind=kind, rule=rule, dur=dur, note=note, insp=insp))
B, K, Q, ME, FI = '큰 상태이상(하나만)', '쌓이는 효과', '일시 효과', '자기 강화', '장판'
g('화상', B, '매 턴 끝 최대 체력 1/16 피해, 공격 ×0.7.', '나을 때까지', '불꽃 속성은 안 걸림. 동상과 서로 덮어씀.', '지금 게임 그대로')
g('독', B, '매 턴 끝 최대 체력 1/8 피해.', '나을 때까지', '철 속성은 안 걸림.', '지금 게임 그대로')
g('부패', B, '매 턴 끝 피해가 1/16 → 2/16 → 3/16 … 로 커짐(최대 8/16).', '나을 때까지', '교체하면 1/16부터 다시. 철 속성은 안 걸림.', 'Pokémon Toxic')
g('마비', B, '속도 ×0.5, 25% 확률로 행동 못 함.', '나을 때까지', '전기 속성은 안 걸림.', '지금 게임 그대로')
g('잠듦', B, '1~3턴 행동 못 함.', '1~3턴', '왁자지껄 장판에서는 안 걸림.', '지금 게임 그대로')
g('동상', B, '매 턴 끝 최대 체력 1/16 피해, 속도 ×0.75.', '나을 때까지', '얼음 속성은 안 걸림. 화상과 서로 덮어씀.', 'Monster Train Frostbite / Temtem')
g('과열', K, '최대 3개. 3개가 되는 순간 터져 최대 체력 1/4 피해, 0개로.', '전투 끝까지', '불꽃 속성은 터질 때 피해 절반. 점화가 과열을 모두 써서 위력으로 바꿈.', 'Wildfrost Overburn')
g('출혈', K, '최대 5개. 매 턴 끝 개수 × 최대 체력 3% 피해, 그 뒤 1개 줄어듦.', '줄어들 때까지', '붕대 감기·씻어내기로 제거.', 'Darkest Dungeon Bleed')
g('냉기', K, '2개가 되면 얼어붙음이 되고 0개로.', '교체 전까지', '얼음 속성은 안 걸림. 불꽃 기술에 맞으면 냉기·얼어붙음이 풀림.', 'Temtem Cold→Frozen')
g('얼어붙음', Q, '다음 1번 행동 못 함.', '1번', '산산조각에 3배 피해. 불꽃 기술에 맞으면 풀림.', 'Temtem Frozen')
g('균열', K, '최대 5개. 1개마다 받는 피해 +10%.', '전투 끝까지(교체해도 남음)', '균열 가르기가 균열을 모두 써서 위력으로 바꿈.', 'Wildfrost Bom')
g('기생 씨앗', Q, '매 턴 끝 최대 체력 1/10을 빼앗고, 반대편 나와 있는 캐릭터가 그만큼 회복.', '교체 전까지', '식물 속성은 안 걸림.', 'Pokémon Leech Seed')
g('휘감김', Q, '매 턴 끝 최대 체력 1/12 피해, 교체·도망 못 함.', '4턴', '건 쪽이 교체되면 풀림.', 'Pokémon Bind')
g('원념', Q, '매 턴 끝 최대 체력 1/4 피해(보스 1/8).', '교체 전까지', '교체하면 풀림.', 'Pokémon Curse')
g('파멸 예고', Q, '3턴 뒤 턴 끝에 최대 체력 1/3 피해(보스 1/6).', '3턴', '교체해도 그 캐릭터에 남음.', 'Hades Doom / Temtem Doomed')
g('마지막 종소리', Q, '3턴 뒤 쓰러짐(보스는 최대 체력 1/3 피해).', '3턴', '교체하면 풀림.', 'Pokémon Perish Song')
g('흠뻑 젖음', Q, '전기·얼음 기술에 받는 피해 ×1.5, 불꽃 기술에 받는 피해 ×0.5.', '3턴', '', 'Divinity 젖음')
g('감전', Q, '다음에 공격 기술을 쓰면 내 최대 체력 1/8 피해를 받고 풀림.', '최대 3턴', '', 'Hades Jolted')
g('부식', Q, '매 턴 끝 방어 −1.', '3턴', '', 'Pokémon Octolock')
g('표식', Q, '받는 피해 +30%.', '2턴', '약점 파고들기의 조건이 됨.', 'Darkest Dungeon Mark')
g('눈부심', Q, '명중 −30.', '3턴', '', '')
g('어지러움', Q, '행동할 때 33% 확률로 기술 대신 나를 위력 40으로 때림.', '2~4턴', '', 'Pokémon Confusion')
g('움찔', Q, '그 턴 행동 못 함.', '1턴', '상대보다 늦게 움직일 때만 의미가 있음.', 'Pokémon Flinch')
g('꾸벅꾸벅', Q, '다음 턴 끝에 잠듦.', '1턴', '이미 큰 상태이상이면 잠들지 않음.', 'Pokémon Yawn')
g('겁먹음', Q, '공격 기술을 못 씀(변화 기술만).', '1턴', '', '')
g('입막음', Q, '변화 기술을 못 씀(공격 기술만).', '2턴', '', 'Pokémon Taunt / Wildfrost Ink')
g('봉쇄', Q, '마지막에 쓴 기술을 못 씀.', '3턴', '', 'Pokémon Disable')
g('불길 감옥', Q, '교체·도망 못 함, 매 턴 끝 과열 1개.', '3턴', '건 쪽이 교체되면 풀림.', '')
g('교체 불가', Q, '교체·도망 못 함.', '기술마다 다름', '휘감김·자석 붙이기·뿌리 내리기.', '')
g('보호 거품', ME, '우리 편 모두 큰 상태이상·나쁜 효과에 안 걸림.', '5턴', '교체해도 유지. 이미 걸린 것은 안 풀림.', 'Pokémon Safeguard')
g('보호막', ME, '정한 양만큼 피해를 먼저 막아 줌.', '교체 전까지', '', 'StS Block')
g('분신', ME, '최대 체력 1/4로 만든 분신이 공격·상태이상 기술을 대신 맞음.', '부서질 때까지', '', 'Pokémon Substitute')
g('새살', ME, '매 턴 끝 최대 체력 1/10 회복.', '기술마다 다름', '', 'DD2 Regeneration')
g('전기 머금음', ME, '다음 전기 기술 위력 ×2.', '다음 전기 기술까지', '', 'Pokémon Charge')
g('조준', ME, '다음 공격이 반드시 급소.', '다음 공격까지', '', 'DD2 Crit token')
g('가시 갑옷', ME, '맞으면 받은 피해의 1/4을 공격자에게 돌려줌.', '3턴', '', 'StS Thorns')
g('불꽃 갑옷 / 서리 갑옷', ME, '나를 공격한 상대에게 30% 화상 / 냉기 1개.', '3턴', '', '')
g('어둠의 계약', ME, '그림자 기술 위력 ×1.5.', '전투 끝까지', '한 번만.', '')
g('기술 장판', FI, '뜨거운 땅·비·꽃밭·자기 폭풍·쇳가루 바람·함박눈·왁자지껄 중 하나만. 새로 펼치면 덮어씀.', '5턴', '주사위 효과와는 곱해짐. 뒤틀린 시간은 장판과 따로 겹침.', 'Pokémon 날씨/필드')

# ───────── 공통 규칙 ─────────
RULES = [
    ('연속', '2~5번 때림. 2번 35% · 3번 35% · 4번 15% · 5번 15%. 맞을 때마다 급소 판정, 첫 번째만 명중 판정.'),
    ('선공 / 후공', '숫자가 큰 기술이 속도와 상관없이 먼저. 같으면 속도 순. "후공"은 항상 마지막.'),
    ('반동', '준 피해에 비례해 내가 받는 피해.'),
    ('흡수', '준 피해에 비례해 회복.'),
    ('쉼', '다음 턴 행동 못 함(교체는 가능).'),
    ('쿨타임 N', '쓴 뒤 N턴 동안 그 기술을 고를 수 없음.'),
    ('급소에 잘 맞는다', '급소 확률 1/16 → 1/8.'),
    ('능력 단계', '공격·방어·속도 ±6까지(지금은 +3까지라 넓힘). +1 = ×1.5, +2 = ×2, −1 = ×0.67 (지금 게임 공식 그대로). 교체하면 초기화.'),
    ('보스 예외', '즉사·고정 피해·체력 나누기 기술은 보스·최종보스에게 효과가 줄어듦(기술마다 적어 둠).'),
    ('"우리 편이 쓰면"', '돈·경험치·포획 같은 판 전체 효과는 플레이어 쪽이 쓸 때만. 적이 쓰면 그 부분은 없음.'),
    ('PP', '이 게임은 PP가 없음. 대신 강한 기술은 명중·반동·쉼·쿨타임으로 균형을 잡음.'),
    ('같은 틀 허용', '속성마다 단일(위력 50) 1개 + 연속 1개만 같은 틀. 나머지는 효과가 모두 다름.'),
    ('얼음 기술', '지금 엔진은 얼음 기술이 마비를 거는데, 냉기를 쌓는 것으로 바꿈.'),
    ('이름', '포켓몬 기술 이름은 쓰지 않음. 박치기·째려보기는 일상 단어라 기획자 지정대로 둠.'),
]

# ───────── 검사 ─────────
assert len(S) == 180, len(S)
cnt = collections.Counter(x['type'] for x in S)
assert all(cnt[k] == 20 for k in T if k != 'normal') and cnt['normal'] == 40, cnt
ids = [x['id'] for x in S]; names = [x['name'] for x in S]
assert len(set(ids)) == 180, [k for k, v in collections.Counter(ids).items() if v > 1]
assert len(set(names)) == 180, [k for k, v in collections.Counter(names).items() if v > 1]
for x in S:
    assert x['cat'] in (A, V)
    if x['cat'] == V: assert x['pow'] is None, x['name']
    assert x['tier'] in TIER
# 포켓몬 기술 한국어 이름과 겹치는지(아는 이름 목록)
POKE = '''몸통박치기 막치기 할퀴기 전광석화 울음소리 꼬리흔들기 물기 깨물어부수기 연속뺨치기 마구할퀴기 마구찌르기 돌진 이판사판태클 파괴광선 기가임팩트 칼춤 고속이동 단단해지기 철벽 웅크리기 잠자기 코골기 잠꼬대 하품 대타출동 방어 판별 버티기 바톤터치 유턴 볼트체인지 카운터 미러코트 메탈버스트 참기 분노 바둥바둥 기사회생 분화 해수스파우팅 자이로볼 일렉트릭볼 어시스트파워 도둑질 탁쳐서떨구기 내던지기 트릭 고양이돈받기 미래예지 파멸의소원 멸망의노래 길동무 트릭룸 병상첨병 흉내내기 손가락흔들기 튀어오르기 발버둥 자폭 대폭발 추억의선물 치유소원 희망사항 아쿠아링 뿌리박기 흡수 메가드레인 기가드레인 흡혈 드레인펀치 꿈먹기 아픔나누기 죽기살기 목숨걸기 분노의앞니 지구던지기 나이트헤드 용의분노 소닉붐 절대영도 뿔드릴 가위자르기 구르기 연속자르기 선물 매그니튜드 지진 불꽃세례 화염방사 불대문자 화염바퀴 불꽃펀치 불꽃엄니 도깨비불 불꽃소용돌이 오버히트 니트로차지 플레어드라이브 열풍 쾌청 블래스트번 성스러운불꽃 물대포 하이드로펌프 파도타기 거품 거품광선 아쿠아제트 아쿠아테일 폭포오르기 다이빙 소용돌이 열탕 염수 비바라기 덩굴채찍 잎날가르기 솔라빔 씨뿌리기 광합성 꽃잎댄스 씨폭탄 씨기관총 우드해머 리프스톰 에너지볼 수면가루 저리가루 독가루 버섯포자 성장 풀피리 전기쇼크 10만볼트 번개 전기자석파 방전 볼트태클 스파크 번개펀치 번개엄니 충전 전자포 와일드볼트 일렉트릭네트 강철날개 아이언테일 메탈클로 코멧펀치 아이언헤드 러스터캐논 금속음 불릿펀치 냉동빔 눈보라 얼다바람 얼음뭉치 고드름침 고드름떨구기 냉동펀치 얼음엄니 싸라기눈 오로라빔 흑안개 흰안개 섀도볼 섀도크루 섀도펀치 섀도다이브 핥기 이상한빛 원한 저주 악의파동 기습 속이다 도발 앙코르 사슬묶기 봉인 독찌르기 독침 오물폭탄 맹독 독압정 용해액 칼등치기 거짓울음 애교부리기 겁나는얼굴 뱀눈초리 리플렉터 빛의장막 신비의부적 자기암시 매직코트 변신 스케치 모래바람 뽐내기 알낳기 우유마시기 날개쉬기 달의불빛 아침햇살 얼어붙은바람 배수의진 물붓기 치유파동 불사르기 꽃보라 얼음숨결 탁류 물수리검 셸블레이드 퀵턴 그래스필드 일렉트릭필드 플라워가드 니들가드 킹실드 껍질깨기 헤비봄버 기충전 힘껏펀치 누르기 뿔찌르기 전자부유 자기장조작 뇌격 연옥 프레젠트 소란피기 에코보이스 용의춤 배북 아이스볼 충전 축전 피뢰침 신비의부적 프리즈드라이 역린 픽업 꽃잎댄스 아픔나누기'''.split()
clash = [x['name'] for x in S if x['name'].replace(' ', '') in POKE and x['id'] not in ('tackle', 'glare')]
assert not clash, clash

# ───────── 저장 ─────────
def powtxt(p): return '—' if p is None else str(p)
def pritxt(p):
    if p == '후공': return '후공'
    if isinstance(p, int) and p > 0: return f'+{p}'
    if isinstance(p, int) and p < 0: return '특수'
    return '0'
def eff_full(x):
    p = x['pri']
    if p == '후공': return '항상 마지막에 움직인다. ' + x['eff']
    if isinstance(p, int) and p > 0: return f'선공 +{p}. ' + x['eff']
    if isinstance(p, int) and p < 0: return '항상 마지막에 움직인다. ' + x['eff']
    return x['eff']
rows = []
for k, x in enumerate(S, 1):
    rows.append([k, x['name'], T[x['type']], x['cat'], powtxt(x['pow']), str(x['acc']), pritxt(x['pri']), eff_full(x), x['tag'], TIER[x['tier']], x['insp'], x['id']])
HEAD = ['번호', '이름', '속성', '분류', '위력', '명중', '우선', '효과', '종류', '배우는 시기', '영감(참고만)', 'id']
import os
os.makedirs('design', exist_ok=True)
json.dump({'moves': S, 'glossary': G, 'rules': [dict(name=a, rule=b) for a, b in RULES], 'types': T, 'tiers': TIER},
          open('design/skills.json', 'w'), ensure_ascii=False, indent=1)
with open('design/skills.csv', 'w', newline='', encoding='utf-8-sig') as fp:
    wr = csv.writer(fp); wr.writerow(HEAD); wr.writerows(rows)
print('ok', len(S), dict(cnt))
print('tags', collections.Counter(x['tag'] for x in S).most_common())
print('tiers', collections.Counter(x['tier'] for x in S))

# 효과 사전 CSV
with open('design/skills_glossary.csv', 'w', newline='', encoding='utf-8-sig') as fp:
    wr = csv.writer(fp); wr.writerow(['이름', '종류', '규칙', '지속', '메모', '영감(참고만)'])
    for x in G: wr.writerow([x['name'], x['kind'], x['rule'], x['dur'], x['note'], x['insp']])

# 시트로 들여올 .xlsx (기술 180 · 효과 사전 · 공통 규칙)
from openpyxl import Workbook
from openpyxl.styles import PatternFill, Alignment
from openpyxl.worksheet.table import Table
wb = Workbook()
HF = PatternFill('solid', fgColor='F3F3F3')
TOP = Alignment(vertical='top'); MID = Alignment(horizontal='center', vertical='top'); WRAP = Alignment(vertical='top', wrap_text=True)
TF = {'불꽃': 'FDE2DD', '물': 'DBE8FB', '식물': 'DCF2E0', '전기': 'FDF3C4', '철': 'E6E6E6', '얼음': 'D9F2F2', '그림자': 'E9DEF7', '노말': 'F1EDE4'}
def num(v):
    return int(v) if isinstance(v, str) and v.isdigit() else v
def sheet(ws, head, data, widths, center=(), wrap=(), tname='T'):
    ws.append(head)
    for r in data: ws.append([num(v) for v in r])
    for c in range(1, len(head) + 1):
        ws.cell(1, c).fill = HF
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            col = cell.column
            cell.alignment = MID if col in center else WRAP if col in wrap else TOP
    for k, wdt in enumerate(widths):
        ws.column_dimensions[chr(65 + k)].width = wdt
    ws.freeze_panes = 'A2'
    ws.add_table(Table(displayName=tname, ref=f'A1:{chr(64 + len(head))}{len(data) + 1}'))
ws = wb.active; ws.title = '기술 180'
H2 = ['번호', '이름', '속성', '위력', '명중', '효과', '분류', '우선', '종류', '배우는 시기', '영감(참고만)', 'id']
d2 = [[r[0], r[1], r[2], r[4], r[5], r[7], r[3], r[6], r[8], r[9], r[10], r[11]] for r in rows]
sheet(ws, H2, d2, [6, 18, 8, 7, 8, 48, 7, 7, 14, 20, 28, 16], center=(1, 3, 4, 5, 7, 8), wrap=(6,), tname='Moves')
for k in range(2, len(d2) + 2):
    c = ws.cell(k, 3); c.fill = PatternFill('solid', fgColor=TF[c.value])
ws2 = wb.create_sheet('효과 사전')
sheet(ws2, ['이름', '종류', '규칙', '지속', '메모', '영감(참고만)'], [[x['name'], x['kind'], x['rule'], x['dur'], x['note'], x['insp']] for x in G],
      [16, 18, 44, 16, 36, 26], wrap=(3, 5), tname='Glossary')
ws3 = wb.create_sheet('공통 규칙')
sheet(ws3, ['항목', '내용'], [list(x) for x in RULES], [18, 70], wrap=(2,), tname='Rules')
os.makedirs('tests/out', exist_ok=True)
wb.save('tests/out/skills.xlsx')
print('xlsx ok', len(d2), len(G), len(RULES))
