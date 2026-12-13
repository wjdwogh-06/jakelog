# 캐릭터 동작 계획 (작업 메모)

브랜치 `motion` (origin/main 9b51016 위). 깃허브에는 아직 안 올림 — 미리보기(아티팩트)로 먼저 보여 주고 승인 받으면 올림.
예전 로컬 작업(v0.19~v0.21: 기술 잊기 흐름·렉 줄이기·UI 다듬기·움직임)은 `local-v021` 브랜치에 보관. 깃허브 쪽이 더 나은 건 그대로 두고, 없는 것만 옮김(렉 줄이기·타이틀 픽셀 맞춤·선택 창 UI).

## 방식
- 대기: 원본 칸을 정수 칸만큼 옮기는 역매핑(빈 구멍 없음). 숨쉬기 경계(목·엉덩이)는 위아래 줄이 가장 비슷한 줄을 자동으로 고름. 흔들기(머리카락·망토·불꽃·꼬리)는 색/영역 안에서만, 기본은 가장자리만.
- 동작: 그림을 부분으로 나눔(다리·몸통·머리·앞팔·뒷팔) → 부분마다 정수 이동, 팔 회전은 RotSprite(Scale2x 3번 → 회전 → 칸 중심 샘플). 가려진 곳은 아래 부분을 몇 줄 늘려 채움.
- 쓰러짐: 발 가운데 기준 뒤로 90° 회전(RotSprite) + 어두워짐 + 바이어 점 무늬로 사라짐. 떠 있는 캐릭터는 가라앉으며 사라짐.
- 이펙트(칼 궤적·충격 별·먼지·반짝임)는 도트로. 속성 이펙트는 게임의 기존 fx가 그대로 그림.

## 몸 종류(kind) / 공격(atk)
- biped 두 발 / quad 네 발 이상 / bird 새 / float 떠 있음 / heavy 덩치 / object 물건
- swing 팔(무기) 휘두르기 / thrust 앞으로 찌르기·던지기 / lunge 몸통 돌진 / peck 머리 쪼기 / slam 뛰어올라 내려찍기 / cast 기운 모으기(악기·마법)

| 그림 | kind | atk | 메모 |
|---|---|---|---|
| banshee, banshee_second | float | cast | 머리카락·옷자락 흔들림 |
| bone_bard, bone_bard_second | biped | cast | 악기 |
| book | float | lunge | 날개 |
| boot_kitten | biped | lunge | |
| boots | biped | swing | 모자 |
| braid_princess | biped | lunge | 땋은 머리 |
| braid_queen | biped | swing | 머리 올가미 |
| brim_witch | biped | swing | 빗자루 |
| brim_witch_final | heavy | cast | 앉음 |
| brim_witch_second | float | lunge | 빗자루 탐 |
| bucket, bucket_second | biped | cast | 물 |
| button_page | biped | thrust | 단추 방패 |
| candle_imp | biped | cast | 촛불 |
| captain | biped | thrust | |
| captain_second | heavy | slam | 배 |
| cat_marquis | biped | swing | 망토 |
| centaur, centaur_second | quad | thrust | |
| compass | biped | cast | |
| compass_second | object | cast | |
| contract_devil | biped | thrust | 꼬리 |
| croc, croc_second | biped | lunge | |
| cyclops, cyclops_second | heavy | slam | |
| diamond_lord | biped | swing | 홀 |
| diver | biped | thrust | |
| diver_second | heavy | slam | |
| dwarf, gem_apprentice | biped | slam | |
| elder_dragon | quad | cast | 날개 |
| ember, little_ember, flame_queen | biped | cast | 불꽃 머리 |
| flame_knight | biped | swing | 불꽃 |
| frog_king | heavy | swing | 홀 |
| frog_prince, hatchling | heavy | slam | |
| gargoyle, gargoyle_final | object | cast | 물줄기 |
| gargoyle_second | quad | lunge | 날개 |
| gem_goblin | biped | lunge | |
| glove | object | lunge | |
| glove_second | object | slam | |
| goose_king, puffin | bird | peck | |
| key_crow | bird | swing | 열쇠 |
| gorgon_queen, medusa, little_medusa | biped | cast | 뱀 머리 |
| grand_piper, piper | biped | cast | 피리 |
| granny_wolf | biped | lunge | 꼬리 |
| griffin, griffin_second, griffin_final | quad | lunge | 날개 |
| grove_golem, moss_golem | heavy | slam | |
| hound, hound_second, hound_final | quad | lunge | |
| imp_clerk | biped | thrust | 꼬리 |
| invisible, invisible_second | biped | swing | 지팡이 |
| junior_scientist, mad_doctor | biped | cast | 플라스크 |
| knot_wizard | biped | cast | 수염 |
| knot_wizard_second | float | cast | |
| labyrinth_lord, minotaur | heavy | slam | |
| lantern_fish, lantern_fish_second, lantern_fish_final | biped | lunge | 등불 |
| lantern_keeper | biped | swing | 등불 |
| little_pierrot | biped | lunge | 풍선 |
| little_rabbit, rabbit, time_rabbit | biped | lunge | |
| lost_calf | biped | lunge | |
| mandrake | object | cast | 잎 |
| meteor | float | lunge | 불꼬리 |
| meteor_second | heavy | slam | 불꽃 |
| mimic | object | lunge | 혀 |
| moon_jester, pierrot | biped | lunge | |
| nutcracker | biped | slam | |
| nutcracker_second | biped | cast | 북 |
| plague_doctor, plague_doctor_second, plague_doctor_final | biped | cast | |
| porter, porter_second | heavy | slam | |
| pumpkin | biped | lunge | 망토 |
| pumpkin_second | heavy | slam | |
| rain | biped | cast | 구름 |
| rain_second, sandman_second | float | cast | |
| rats, red_hood, sprout, sprout_nose, scarecrow_second, boot_kitten | biped | lunge | |
| rats_second, ruby_king, sandman | biped | cast | |
| scarecrow | biped | lunge | |
| scarecrow_final | heavy | slam | |
| shadow, shadow_second | biped | swing | 가위 |
| sleepy_knight | biped | slam | |
| snow_guardian, yeti, troll, troll_second, troll_final | heavy | slam | |
| sock_rogue | biped | thrust | 바늘 |
| soul_guide, warden | biped | swing | 지팡이 |
| spider, spider_second | quad | lunge | |
| thimble_captain, thimble_mouse | biped | thrust | |
| tower_girl | heavy | cast | 앉음 |
| warden_second | object | cast | 나뭇잎 |
| young_dragon | biped | lunge | 꼬리·날개 |
| yuzu_duke | biped | swing | 지팡이 |

## 전투 연결
- 기술 사용(공격) → attack, 변화기 → cast, 맞음 → hit, 기절 → faint(750ms 안에 끝남), 승리 → win
- 리그 없는 그림(자동 생성 캐릭터·최종보스)은 예전처럼 통째로 움직임
