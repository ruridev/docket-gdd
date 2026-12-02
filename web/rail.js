// The steps of the design rail. Text is keyed by language; only Korean is written so far, and
// app.js falls back to it. Field types:
//   text: one line          list: one line per item (min..max)     one: pick one option
//   multi: pick any options  rows: repeated rows of short columns   yesno: yes or no
//   wire: a wireframe of boxes for each item of its { ref } (wire.js)
// A text field or a rows column with `long` is still one line, but its box wraps and grows.
// A field may have a hint: one line shown under its label. A rows column may have { ref }: it
// picks an item of another card's field instead of taking text (see logic.js), and `optional`:
// a row is complete without it. A card may list
// `context`: earlier cards whose answers are shown above it, as material to write from.
// A card's status (done, empty, needs review) comes from logic.js.
window.RAIL = {
  steps: [
    {
      id: 'concept',
      title: { ko: '콘셉트' },
      cards: [
        {
          id: 'pitch',
          title: { ko: '한 줄 소개' },
          question: { ko: '이 게임을 한 문장으로 소개하면?' },
          help: { ko: '처음 듣는 사람이 "아, 그런 게임이구나" 하고 바로 떠올릴 수 있으면 충분해요. 누가(주인공이나 플레이어) 무엇을 하는지 넣어 보세요. 나중에 얼마든지 고칠 수 있어요.' },
          example: { ko: '길 잃은 우체부 고양이가 무너진 도시를 누비며 편지를 배달하는 탐험 게임' },
          fields: [
            { id: 'text', type: 'text', required: true, placeholder: { ko: '이 게임은 ○○가 △△하는 게임' } },
          ],
        },
        {
          id: 'audience',
          title: { ko: '누가, 어디서' },
          question: { ko: '누가, 어떤 기기로, 한 번에 얼마나 플레이하나요?' },
          help: { ko: '타깃을 좁힐수록 뒤의 결정(조작, 한 번에 하는 시간, 난이도)이 쉬워져요. "모든 사람"보다 "출퇴근길에 짧게 즐기는 직장인"처럼 구체적으로 써 보세요.' },
          example: { ko: '타깃: 퍼즐을 좋아하지만 긴 시간을 내기 어려운 직장인 · 플랫폼: 모바일 · 한 번에: 5–30분' },
          fields: [
            { id: 'player', type: 'text', required: true, label: { ko: '타깃 플레이어' }, placeholder: { ko: '어떤 사람이 이 게임을 하나요?' } },
            { id: 'platforms', type: 'multi', required: true, label: { ko: '플랫폼' }, options: [['pc', { ko: 'PC' }], ['mobile', { ko: '모바일' }], ['console', { ko: '콘솔' }], ['web', { ko: '웹 브라우저' }], ['other', { ko: '기타' }]] },
            { id: 'session', type: 'one', required: true, label: { ko: '한 번에 플레이하는 시간' }, hint: { ko: '게임을 켜서 끌 때까지 보통 얼마나 하나요? 엔딩까지 걸리는 전체 시간이 아니에요.' }, options: [['short', { ko: '5분 이하' }], ['mid', { ko: '5–30분' }], ['long', { ko: '30분–2시간' }], ['longer', { ko: '그 이상' }]] },
          ],
        },
        {
          id: 'fun',
          title: { ko: '핵심 재미' },
          question: { ko: '플레이어가 가장 많이 반복하는 행동은 무엇이고, 그게 왜 재미있나요?' },
          help: { ko: '나머지 설계는 모두 이 재미를 돕기 위해 있어요. 1–3개로 좁혀 보세요. 플레이어가 가장 자주 하는 행동부터 적고, 그때 왜 즐거운지를 옆에 써요. "도전과제", "지식이 쌓인다"처럼 기능이나 결과만 떠오른다면, 그걸 얻으려고 플레이어가 무엇을 하는지를 행동 칸에 적어 보세요.' },
          example: { ko: '행동: 골목을 탐색해 지름길을 찾는다 · 왜: 머릿속 지도가 점점 완성되는 느낌\n행동: 배달 시간을 줄인다 · 왜: 지난 기록을 깨는 성취감' },
          context: ['pitch'],
          fields: [
            { id: 'rows', type: 'rows', required: true, min: 1, max: 3, columns: [['act', { ko: '반복하는 행동' }], ['why', { ko: '왜 재미있나' }]] },
          ],
        },
        {
          id: 'refs',
          title: { ko: '레퍼런스' },
          question: { ko: '참고하는 게임은 무엇이고, 무엇을 빌려 오고 무엇을 다르게 하나요?' },
          help: { ko: '비슷한 게임을 알면 설명이 쉬워지고, "다르게 할 것"이 이 게임만의 차별점이 돼요. 게임이 아니어도(영화, 보드게임, 장난감) 괜찮아요. 한 줄을 다 채운 레퍼런스가 하나 이상 있으면 완료예요.' },
          example: { ko: '좋아하는 오픈월드 탐험 게임 · 빌려 올 것: 지도를 직접 밝혀 가는 방식 · 다르게 할 것: 전투 대신 배달 시간 압박으로 긴장감을 준다' },
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 5,
              columns: [['name', { ko: '게임 (또는 작품)' }], ['borrow', { ko: '빌려 올 것' }], ['differ', { ko: '다르게 할 것' }]],
            },
          ],
        },
        {
          id: 'traits',
          title: { ko: '게임 특성' },
          question: { ko: '이 게임에 아래 요소가 있나요?' },
          help: { ko: '"없음"을 고른 요소는 뒤 단계에서 그 설계가 빠져요. 확실하지 않으면 "있음"으로 두고 나중에 바꿔도 돼요.' },
          example: { ko: '배달 탐험 게임이라면: 전투 없음 · 성장 있음(이동 수단 업그레이드) · 퀘스트 있음(배달 의뢰) · 스토리 있음 · 경제 있음(배달 수입) · 멀티플레이 없음 · 창작·공유 없음 · 도전과제 있음(모든 골목 배달 완료)' },
          fields: [
            { id: 'combat', type: 'yesno', required: true, label: { ko: '전투' } },
            { id: 'growth', type: 'yesno', required: true, label: { ko: '성장 (레벨, 장비, 능력이 강해짐)' } },
            { id: 'quest', type: 'yesno', required: true, label: { ko: '퀘스트·의뢰' } },
            { id: 'story', type: 'yesno', required: true, label: { ko: '스토리' } },
            { id: 'economy', type: 'yesno', required: true, label: { ko: '경제 (재화를 벌고 씀)' } },
            { id: 'multiplayer', type: 'yesno', required: true, label: { ko: '멀티플레이' }, hint: { ko: '다른 플레이어와 같은 판을 함께 하는 것(협동, 대전). 만든 것 공유나 랭킹은 해당하지 않아요.' } },
            { id: 'creation', type: 'yesno', required: true, label: { ko: '플레이어 창작·공유' }, hint: { ko: '레벨, 아이템, 스킨을 만들어 다른 사람과 나눠요. 예: 창작마당, 레벨 공유' } },
            { id: 'achievements', type: 'yesno', required: true, label: { ko: '도전과제' }, hint: { ko: '정해 둔 목표를 이루면 기록이나 보상이 남아요. 예: 스팀 도전과제, "한 번도 맞지 않고 보스 처치"' } },
          ],
        },
      ],
    },
    {
      id: 'systems',
      title: { ko: '핵심 시스템' },
      cards: [
        {
          id: 'loop',
          title: { ko: '핵심 루프' },
          question: { ko: '플레이어는 무엇을 하고, 무엇을 얻고, 어떻게 달라져서, 왜 다시 하나요?' },
          help: { ko: '게임을 계속 돌아가게 하는 반복이에요. 네 칸이 한 바퀴로 이어지면 좋아요. 1단계의 핵심 재미가 "하는 것"이나 "다시 하는 이유"에 들어가 있는지 살펴보세요.' },
          example: { ko: '하는 것: 골목을 누비며 편지를 배달한다 · 얻는 것: 배달 수입과 새 지도 조각 · 달라지는 것: 더 빠른 이동 수단, 더 넓은 구역 · 다시 하는 이유: 새 구역에 더 먼 배달이 기다린다' },
          fields: [
            { id: 'act', type: 'text', long: true, required: true, label: { ko: '하는 것' }, placeholder: { ko: '플레이어가 직접 하는 행동' } },
            { id: 'gain', type: 'text', long: true, required: true, label: { ko: '얻는 것' }, placeholder: { ko: '행동의 결과로 받는 보상' } },
            { id: 'change', type: 'text', long: true, required: true, label: { ko: '달라지는 것' }, placeholder: { ko: '보상으로 무엇이 강해지거나 넓어지나요?' } },
            { id: 'again', type: 'text', long: true, required: true, label: { ko: '다시 하는 이유' }, placeholder: { ko: '왜 한 번 더 하고 싶어지나요?' } },
          ],
        },
        {
          id: 'goal',
          title: { ko: '목표와 끝' },
          question: { ko: '플레이어는 무엇을 목표로 하고, 게임은 어떻게 끝나나요?' },
          help: { ko: '목표가 분명하면 플레이어가 지금 무엇을 해야 할지 알아요. 끝이 없는 게임이라면 계속 하게 만드는 목표를 적어 보세요. 실패가 없는 게임도 있어서 실패는 비워 둬도 돼요.' },
          example: { ko: '목표: 도시의 모든 구역에 우편길을 다시 잇는다 · 실패하면: 시간 안에 배달하지 못한 의뢰만 다시 한다 · 전체 시간: 10–40시간' },
          fields: [
            { id: 'goal', type: 'text', long: true, required: true, label: { ko: '플레이어의 목표' }, placeholder: { ko: '무엇을 이루려고 플레이하나요?' } },
            { id: 'fail', type: 'text', long: true, label: { ko: '실패하면 (선택)' }, placeholder: { ko: '실패하면 무엇을 잃거나 다시 하나요?' } },
            {
              id: 'length', type: 'one', required: true, label: { ko: '엔딩까지 걸리는 전체 시간' },
              hint: { ko: '처음 시작해서 엔딩을 볼 때까지 대략 몇 시간인가요?' },
              options: [['h1', { ko: '1시간 이하' }], ['h10', { ko: '1–10시간' }], ['h40', { ko: '10–40시간' }], ['more', { ko: '40시간 이상' }], ['endless', { ko: '끝이 없음' }]],
            },
          ],
        },
        {
          id: 'systems',
          title: { ko: '시스템 목록' },
          question: { ko: '이 게임은 어떤 시스템들로 이루어지나요?' },
          help: { ko: '시스템은 플레이어가 다루는 규칙 묶음이에요(전투, 상점, 배달 의뢰처럼). 시스템마다 하는 일을 적고, 1단계의 핵심 재미 중 무엇을 돕는지 골라 보세요. 어떤 재미도 돕지 않는다면 정말 필요한지 다시 생각해 볼 때예요. 위의 "앞에서 쓴 내용"에서 루프와 목표에 나온 것들(얻는 것, 사는 것, 평가, 실패 조건 등)이 대부분 시스템 후보예요.' },
          example: { ko: '배달 의뢰 · 하는 일: 목적지와 제한 시간이 있는 의뢰를 준다 · 돕는 재미: 배달 시간을 줄인다' },
          context: ['loop', 'goal', 'fun'],
          // Buttons for the traits answered "yes" in step 1; a click adds a row with that name.
          suggest: {
            field: 'rows', col: 'name', card: 'traits',
            names: { combat: { ko: '전투' }, growth: { ko: '성장' }, quest: { ko: '퀘스트' }, story: { ko: '스토리 진행' }, economy: { ko: '경제' }, multiplayer: { ko: '멀티플레이' }, creation: { ko: '창작·공유' }, achievements: { ko: '도전과제' } },
          },
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 12,
              columns: [['name', { ko: '시스템' }], ['rule', { ko: '하는 일' }, { long: true }], ['fun', { ko: '돕는 재미' }, { ref: { card: 'fun', field: 'rows', col: 'act' } }]],
            },
          ],
        },
        {
          id: 'links',
          title: { ko: '시스템 관계' },
          question: { ko: '시스템끼리 무엇을 주고받나요?' },
          help: { ko: '한 시스템이 만든 것(돈, 아이템, 경험치…)이 다른 시스템에서 쓰이면 시스템들이 맞물려 돌아가요. 아무것도 주고받지 않는 시스템은 따로 노는 느낌을 줘요. 시스템이 두 개 이상이면 관계를 하나 이상 적어 보세요. 핵심 루프의 하는 것 → 얻는 것 → 달라지는 것 순서가 그대로 첫 관계가 되는 경우가 많아요.' },
          example: { ko: '배달 의뢰 → 배달 수입 → 업그레이드 상점' },
          context: ['loop', 'systems'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 16, optionalBelow: 2,
              columns: [
                ['from', { ko: '주는 시스템' }, { ref: { card: 'systems', field: 'rows', col: 'name' } }],
                ['gives', { ko: '주는 것' }, { long: true }],
                ['to', { ko: '받는 시스템' }, { ref: { card: 'systems', field: 'rows', col: 'name' } }],
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'content',
      title: { ko: '콘텐츠와 수치' },
      cards: [
        {
          id: 'detail',
          title: { ko: '시스템 상세' },
          question: { ko: '각 시스템에서 플레이어는 어떤 순서로 무엇을 하나요?' },
          help: { ko: '2단계의 "하는 일"이 무엇을 하는 시스템인지였다면, 여기는 그 시스템을 실제로 만들 수 있을 만큼 자세히 적는 곳이에요. 플레이어가 하는 순서, 성공과 실패를 가르는 기준, 예외를 적어 보세요. 단순한 시스템은 건너뛰어도 돼요.' },
          example: { ko: '배달 의뢰 · 순서와 규칙: ①게시판에서 의뢰를 고른다 ②지도에 목적지가 표시된다 ③제한 시간 안에 도착하면 성공, 넘기면 보수가 절반이 된다' },
          context: ['systems'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 12,
              columns: [['system', { ko: '시스템' }, { ref: { card: 'systems', field: 'rows', col: 'name' } }], ['how', { ko: '순서와 규칙' }, { long: true }]],
            },
          ],
        },
        {
          id: 'items',
          title: { ko: '콘텐츠 목록' },
          question: { ko: '게임에는 어떤 것들이 나오나요?' },
          help: { ko: '플레이어가 얻고, 쓰고, 사는 것들(아이템, 도구, 재료, 장소, 캐릭터…)을 적어요. 하나마다 어떻게 얻는지와 어느 시스템에서 쓰는지를 적으면, 얻을 방법이 없는 것이나 쓸 곳이 없는 것이 바로 보여요. 처음부터 다 적지 않아도 돼요. 대표적인 것부터 적어 보세요.' },
          example: { ko: '자전거 · 종류: 탈것 · 얻는 방법: 상점에서 구매 · 쓰는 시스템: 배달 의뢰' },
          context: ['systems', 'loop'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 40,
              columns: [
                ['name', { ko: '이름' }],
                ['kind', { ko: '종류' }],
                ['get', { ko: '얻는 방법' }],
                ['use', { ko: '쓰는 시스템' }, { ref: { card: 'systems', field: 'rows', col: 'name' } }],
              ],
            },
          ],
        },
        {
          id: 'pacing',
          title: { ko: '진행 흐름' },
          question: { ko: '처음부터 엔딩까지, 구간마다 무엇이 열리고 무엇이 어려워지나요?' },
          help: { ko: '게임을 몇 개의 구간(초반, 중반, 후반이나 "첫 기계를 사기 전"처럼)으로 나눠 보세요. 구간마다 새로 할 수 있게 되는 것과 더 어려워지는 것이 있으면 플레이어가 지루해지지 않아요. 2단계의 엔딩까지 걸리는 시간을 구간에 나눠 적어 보면 각 구간의 길이도 정해져요.' },
          example: { ko: '초반(1–3시간) · 열리는 것: 동네 배달, 자전거 · 어려워지는 것: 없음(조작 익히기)' },
          context: ['goal', 'loop'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 8,
              columns: [['when', { ko: '구간' }], ['opens', { ko: '열리는 것' }], ['harder', { ko: '어려워지는 것' }]],
            },
          ],
        },
        {
          id: 'money',
          when: 'economy',
          title: { ko: '돈의 흐름' },
          question: { ko: '돈은 어디서 들어오고 어디로 나가나요? 대략 얼마인가요?' },
          help: { ko: '1단계에서 경제가 "있음"이라 나타난 카드예요. 돈을 버는 곳과 쓰는 곳을 대략적인 금액과 함께 적어요. 정확하지 않아도 괜찮아요. "수리 1번에 50–100원"처럼 범위로 적고, 버는 속도와 사야 할 것의 값이 엔딩까지의 시간에 맞는지 보면 돼요.' },
          example: { ko: '배달 보수 · 들어옴/나감: 들어옴 · 대략 금액: 30–80원 · 얼마나 자주: 의뢰 1번마다(약 5분)' },
          context: ['loop', 'goal', 'items'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 20,
              columns: [['item', { ko: '항목' }], ['way', { ko: '들어옴/나감' }], ['amount', { ko: '대략 금액' }], ['often', { ko: '얼마나 자주' }]],
            },
          ],
        },
        // The cards below appear only when their step 1 trait is answered yes, like the money card.
        {
          id: 'growth',
          when: 'growth',
          title: { ko: '성장' },
          question: { ko: '무엇이 어떻게 강해지나요?' },
          help: { ko: '1단계에서 성장이 "있음"이라 나타난 카드예요. 강해지는 것(캐릭터, 장비, 탈것, 능력…)마다 무엇으로 올리는지와 처음과 끝이 얼마나 다른지 적어요. 처음과 끝의 차이를 보면 성장이 너무 빠르거나 느린 곳이 보여요.' },
          example: { ko: '자전거 속도 · 올리는 방법: 정비소에서 배달 수입으로 업그레이드 · 처음 → 끝: 걷기의 2배 → 5배' },
          context: ['loop', 'pacing'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 12,
              columns: [['what', { ko: '강해지는 것' }], ['how', { ko: '올리는 방법' }, { long: true }], ['range', { ko: '처음 → 끝' }]],
            },
          ],
        },
        {
          id: 'combat',
          when: 'combat',
          title: { ko: '전투' },
          question: { ko: '전투는 어떻게 진행되고, 무엇과 싸우나요?' },
          help: { ko: '1단계에서 전투가 "있음"이라 나타난 카드예요. 전투 한 번이 어떻게 흘러가는지(누가 언제 움직이는지, 무엇으로 이기고 지는지) 적고, 적마다 특징과 플레이어가 대처하는 방법을 적어요. 대처법이 모두 같으면 전투가 단조로워져요.' },
          example: { ko: '전투 규칙: 실시간으로 쫓아오는 개를 피하거나 간식으로 달랜다 · 떠돌이 개 · 특징: 가까이 가면 쫓아온다 · 대처법: 간식을 던지면 멈춘다' },
          context: ['loop', 'systems'],
          fields: [
            { id: 'rule', type: 'text', long: true, required: true, label: { ko: '전투 규칙' }, placeholder: { ko: '전투 한 번이 어떻게 시작되고 끝나나요?' } },
            {
              id: 'enemies', type: 'rows', required: true, min: 1, max: 20, label: { ko: '적' },
              columns: [['name', { ko: '적' }], ['trait', { ko: '특징' }, { long: true }], ['counter', { ko: '대처법' }, { long: true }]],
            },
          ],
        },
        {
          id: 'quests',
          when: 'quest',
          title: { ko: '퀘스트' },
          question: { ko: '어떤 퀘스트가 있고, 어디서 받아 무엇을 얻나요?' },
          help: { ko: '1단계에서 퀘스트·의뢰가 "있음"이라 나타난 카드예요. 퀘스트 종류마다 받는 곳, 해내는 조건, 보상을 적어요. 보상이 콘텐츠 목록이나 돈의 흐름에 있는지 보면 줄 수 없는 보상이 보여요.' },
          example: { ko: '급한 배달 · 받는 곳: 우체국 게시판 · 해내는 조건: 10분 안에 배달 · 보상: 배달 수입 2배' },
          context: ['systems', 'items'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 20,
              columns: [['kind', { ko: '퀘스트' }], ['from', { ko: '받는 곳' }], ['goal', { ko: '해내는 조건' }, { long: true }], ['reward', { ko: '보상' }]],
            },
          ],
        },
        {
          id: 'story',
          when: 'story',
          title: { ko: '이야기' },
          question: { ko: '누가 나오고, 이야기는 언제 어떻게 드러나나요?' },
          help: { ko: '1단계에서 스토리가 "있음"이라 나타난 카드예요. 등장인물마다 역할과 다른 인물과의 관계를 적고, 이야기가 드러나는 순서를 적어요. 드러나는 때를 진행 흐름의 구간이나 플레이어의 행동(예: 새 구역에 처음 들어감)에 묶으면 플레이와 이야기가 따로 놀지 않아요.' },
          example: { ko: '우체부 고양이 · 역할과 관계: 주인공, 사라진 우체국장을 찾는다 · 새 구역에 처음 들어갈 때 · 드러나는 이야기: 우체국장이 남긴 편지를 한 통씩 찾는다' },
          context: ['pitch', 'goal', 'pacing'],
          fields: [
            {
              id: 'characters', type: 'rows', required: true, min: 1, max: 12, label: { ko: '등장인물' },
              columns: [['name', { ko: '인물' }], ['role', { ko: '역할과 관계' }, { long: true }]],
            },
            {
              id: 'beats', type: 'rows', required: true, min: 1, max: 20, label: { ko: '이야기가 드러나는 순서' },
              columns: [['when', { ko: '언제' }], ['what', { ko: '드러나는 이야기' }, { long: true }]],
            },
          ],
        },
        {
          id: 'creation',
          when: 'creation',
          title: { ko: '창작과 공유' },
          question: { ko: '플레이어는 무엇을 만들고, 무엇을 나누나요?' },
          help: { ko: '1단계에서 창작·공유가 "있음"이라 나타난 카드예요. 만들 수 있는 것마다 바꿀 수 있는 부분을 적고, 공유하면 무엇이 넘어가고 다른 플레이어는 그것으로 무엇을 할 수 있는지 적어요. 공유받은 것을 자기 게임에서 쓸 수 있는지(진행에 영향이 있는지)도 정해 두세요.' },
          example: { ko: '우편함 · 바꿀 수 있는 부분: 모양, 색, 스티커 · 공유하면: 다른 플레이어의 마을에 내 우편함이 보이고 편지를 넣어 볼 수 있다(진행에는 영향 없음)' },
          context: ['systems', 'detail'],
          fields: [
            {
              id: 'makes', type: 'rows', required: true, min: 1, max: 10, label: { ko: '만드는 것' },
              columns: [['what', { ko: '만드는 것' }], ['parts', { ko: '바꿀 수 있는 부분' }, { long: true }]],
            },
            { id: 'share', type: 'text', long: true, required: true, label: { ko: '공유하면' }, placeholder: { ko: '무엇이 공유되고, 다른 플레이어는 무엇을 할 수 있나요?' } },
          ],
        },
        {
          id: 'achievements',
          when: 'achievements',
          title: { ko: '도전과제' },
          question: { ko: '어떤 도전과제가 있고, 무엇을 해야 이루나요?' },
          help: { ko: '1단계에서 도전과제가 "있음"이라 나타난 카드예요. 도전과제마다 이루는 조건을 적어요. 숨겨진 도전과제는 이름 앞에 (숨김)을 붙이고, 보상이 없으면 비워 둬요. 1단계의 핵심 재미와 이어지는 조건이면 도전과제가 플레이를 더 깊게 해요.' },
          example: { ko: '골목 정복 · 이루는 조건: 모든 골목에 한 번 이상 배달 · 보상: (비움)' },
          context: ['fun', 'systems'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 40,
              columns: [['name', { ko: '이름' }], ['cond', { ko: '이루는 조건' }, { long: true }], ['reward', { ko: '보상 (없으면 비움)' }, { optional: true }]],
            },
          ],
        },
        {
          id: 'multiplayer',
          when: 'multiplayer',
          title: { ko: '멀티플레이' },
          question: { ko: '몇 명이 어떻게 함께 하나요?' },
          help: { ko: '1단계에서 멀티플레이가 "있음"이라 나타난 카드예요. 몇 명이 어떤 방식(같은 화면, 온라인)으로 함께 하는지, 서로 돕는지 겨루는지, 무엇을 같이 쓰고 무엇을 각자 갖는지 적어요.' },
          example: { ko: '인원과 방식: 2명, 같은 화면 · 관계: 협동 · 함께 하는 것과 나뉘는 것: 배달 구역은 같이 쓰고, 배달 수입은 각자 갖는다' },
          context: ['loop', 'systems'],
          fields: [
            { id: 'players', type: 'text', required: true, label: { ko: '인원과 방식' }, placeholder: { ko: '예: 2–4명, 온라인' } },
            { id: 'mode', type: 'one', required: true, label: { ko: '관계' }, options: [['coop', { ko: '협동' }], ['versus', { ko: '대전' }], ['both', { ko: '둘 다' }]] },
            { id: 'together', type: 'text', long: true, required: true, label: { ko: '함께 하는 것과 나뉘는 것' }, placeholder: { ko: '무엇을 같이 하고, 무엇은 각자 갖나요?' } },
          ],
        },
      ],
    },
    {
      id: 'ui',
      title: { ko: '화면과 흐름' },
      cards: [
        {
          id: 'screens',
          title: { ko: '화면 목록' },
          question: { ko: '플레이어가 보게 되는 화면은 무엇이 있나요?' },
          help: { ko: '타이틀, 메인 화면, 메뉴, 상점처럼 플레이어가 오가는 화면을 적어요. 화면마다 거기서 하는 일을 적고, 그 화면이 어느 시스템을 쓰는지 고르면 시스템은 있는데 쓸 화면이 없는 곳이 보여요. 타이틀이나 설정처럼 시스템과 상관없는 화면은 시스템을 비워 둬도 돼요.' },
          example: { ko: '상점 · 하는 일: 부품을 고르고 산다 · 쓰는 시스템: 도구와 기계 구매' },
          context: ['systems', 'loop'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 30,
              columns: [
                ['name', { ko: '화면 이름' }],
                ['does', { ko: '하는 일' }, { long: true }],
                ['system', { ko: '쓰는 시스템 (없으면 비움)' }, { ref: { card: 'systems', field: 'rows', col: 'name' }, optional: true }],
              ],
            },
          ],
        },
        {
          id: 'flow',
          title: { ko: '화면 흐름' },
          question: { ko: '어느 화면에서 무엇을 하면 어느 화면으로 가나요?' },
          help: { ko: '화면 사이를 오가는 길을 한 줄에 하나씩 적어요. 모든 화면에 들어오는 길과 나가는 길이 있는지 보면, 들어갈 수 없거나 빠져나올 수 없는 화면이 보여요.' },
          example: { ko: '타이틀 · 무엇을 하면: 시작 버튼을 누른다 · 가는 화면: 공방' },
          context: ['screens'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 60, optionalBelow: 2,
              columns: [
                ['from', { ko: '있는 화면' }, { ref: { card: 'screens', field: 'rows', col: 'name' } }],
                ['action', { ko: '무엇을 하면' }, { long: true }],
                ['to', { ko: '가는 화면' }, { ref: { card: 'screens', field: 'rows', col: 'name' } }],
              ],
            },
          ],
        },
        {
          id: 'wires',
          title: { ko: '와이어프레임' },
          question: { ko: '화면마다 무엇이 어디에 놓이나요?' },
          help: { ko: '화면 목록의 화면마다 간단한 상자로 배치를 그려요. 빈 곳을 끌면 상자가 생기고, 상자를 끌면 옮겨지고, 오른쪽 아래 모서리를 끌면 크기가 바뀌어요. 상자를 고르면 종류와 이름표를 바꿀 수 있어요. 예쁘게 그릴 필요는 없어요. 무엇이 어디쯤 있는지만 보이면 돼요.' },
          example: { ko: '상점 · 위: 글자 "상점" · 왼쪽: 목록 "살 수 있는 부품" · 오른쪽: 그림 "고른 부품" · 아래: 버튼 "사기"' },
          context: ['screens'],
          fields: [
            { id: 'frames', type: 'wire', required: true, ref: { card: 'screens', field: 'rows', col: 'name' } },
          ],
        },
        {
          id: 'controls',
          title: { ko: '조작' },
          question: { ko: '플레이어는 무엇을 어떤 입력으로 하나요?' },
          help: { ko: '먼저 1단계 플랫폼에 맞는 입력 장치를 고르고, 플레이어가 하는 동작마다 어떤 입력으로 하는지 적어요. 같은 입력이 화면마다 다른 일을 하면 화면을 골라 따로 적고, 어디서나 같으면 화면을 비워 둬요. 자주 하는 동작일수록 쉬운 입력에 두고, 한 동작에 누르는 단계가 많으면 줄일 수 있는지 살펴보세요.' },
          example: { ko: '입력 장치: 마우스와 키보드 · 편지 집기 · 입력: 왼쪽 클릭 · 화면: 우체국 · 지도 열기 · 입력: M 키 · 화면: (비움, 어디서나)' },
          context: ['audience', 'loop', 'screens'],
          fields: [
            { id: 'devices', type: 'multi', required: true, label: { ko: '입력 장치' }, options: [['mouse', { ko: '마우스와 키보드' }], ['pad', { ko: '게임패드' }], ['touch', { ko: '터치' }], ['other', { ko: '기타' }]] },
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 40, label: { ko: '동작' },
              columns: [
                ['action', { ko: '동작' }],
                ['input', { ko: '입력' }],
                ['screen', { ko: '화면 (어디서나면 비움)' }, { ref: { card: 'screens', field: 'rows', col: 'name' }, optional: true }],
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'production',
      title: { ko: '제작 준비' },
      cards: [
        {
          id: 'art',
          title: { ko: '아트 방향' },
          question: { ko: '게임은 어떻게 보이나요?' },
          help: { ko: '그림체, 시점, 색과 분위기를 정해 두면 그림을 그리거나 에셋을 고를 때 기준이 생겨요. 말로 설명하기 어려우면 비슷한 게임이나 그림을 참고로 적어 보세요. 1단계 레퍼런스와 겹쳐도 괜찮아요.' },
          example: { ko: '그림체: 손으로 그린 듯한 수채화 · 시점: 위에서 내려다보는 2D · 색과 분위기: 따뜻한 노을빛, 비 오는 날은 푸른빛 · 참고: 동화책 삽화, 오래된 우표 그림' },
          context: ['pitch', 'refs'],
          fields: [
            { id: 'style', type: 'text', required: true, label: { ko: '그림체' }, placeholder: { ko: '예: 픽셀아트, 손그림, 로우폴리 3D' } },
            { id: 'view', type: 'text', required: true, label: { ko: '시점' }, placeholder: { ko: '예: 1인칭, 위에서 내려다보는 2D, 옆에서 보는 2D' } },
            { id: 'mood', type: 'text', long: true, required: true, label: { ko: '색과 분위기' }, placeholder: { ko: '어떤 색이 많고, 어떤 느낌이 드나요?' } },
            { id: 'refs', type: 'list', max: 8, label: { ko: '참고 (선택)' }, placeholder: { ko: '비슷한 게임, 그림, 영화' } },
          ],
        },
        {
          id: 'sound',
          title: { ko: '사운드 방향' },
          question: { ko: '게임은 어떻게 들리나요?' },
          help: { ko: '음악의 분위기와 효과음에서 가장 중요한 소리를 정해요. 플레이어가 소리로 알아야 하는 것(성공, 실패, 위험…)이 있으면 꼭 적어 두세요. 화면을 보지 않아도 무슨 일이 일어났는지 알 수 있게 돼요.' },
          example: { ko: '음악: 느긋한 어쿠스틱 기타, 비 오는 날은 피아노 · 중요한 효과음: 편지가 우편함에 들어가는 소리(배달 성공) · 참고: 오래된 라디오 음악' },
          context: ['pitch', 'loop'],
          fields: [
            { id: 'music', type: 'text', long: true, required: true, label: { ko: '음악' }, placeholder: { ko: '어떤 분위기의 음악이 흐르나요?' } },
            { id: 'sfx', type: 'text', long: true, required: true, label: { ko: '중요한 효과음' }, placeholder: { ko: '플레이어가 소리로 알아야 하는 것' } },
            { id: 'refs', type: 'list', max: 8, label: { ko: '참고 (선택)' }, placeholder: { ko: '비슷한 게임, 음악' } },
          ],
        },
        {
          id: 'milestones',
          title: { ko: '만들 순서' },
          question: { ko: '어떤 순서로 만들고, 단계마다 어디까지 되면 끝인가요?' },
          help: { ko: '한 번에 다 만들려고 하면 끝나지 않아요. 첫 단계는 핵심 루프가 한 바퀴 도는 가장 작은 버전으로 잡고, 단계마다 포함하는 것과 "끝났다"고 볼 기준을 적어요. 기준은 직접 해 보고 확인할 수 있는 것이 좋아요. 2단계 시스템이 모두 어느 단계엔가 들어갔는지 살펴보세요.' },
          example: { ko: '최소 버전 · 포함하는 것: 동네 한 구역, 걸어서 배달, 의뢰 3개 · 끝 기준: 의뢰를 받고 배달해서 보수를 받는 한 바퀴를 끝까지 할 수 있다' },
          context: ['loop', 'systems', 'pacing'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 10,
              columns: [['name', { ko: '단계' }], ['includes', { ko: '포함하는 것' }, { long: true }], ['done', { ko: '끝 기준' }, { long: true }]],
            },
          ],
        },
        {
          id: 'risks',
          title: { ko: '위험 요소' },
          question: { ko: '무엇이 잘 안 될 수 있고, 그러면 어떻게 하나요?' },
          help: { ko: '기술적으로 어려운 것, 재미가 아직 확인되지 않은 것, 만들 양이 너무 많은 것처럼 계획을 막을 수 있는 것을 적고, 그때 할 일을 적어요. 위험이 큰 것은 만들 순서의 앞쪽에서 먼저 확인하면 나중에 크게 고치는 일이 줄어요.' },
          example: { ko: '비 오는 날 물웅덩이 표현이 어려울 수 있음 · 대비책: 최소 버전에서 먼저 만들어 보고, 안 되면 빗소리와 색만 바꾼다' },
          context: ['milestones', 'systems'],
          fields: [
            {
              id: 'rows', type: 'rows', required: true, min: 1, max: 12,
              columns: [['risk', { ko: '위험' }, { long: true }], ['plan', { ko: '대비책' }, { long: true }]],
            },
          ],
        },
      ],
    },
  ],
};
