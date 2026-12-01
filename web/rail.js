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
              id: 'rows', type: 'rows', required: true, min: 1, max: 12, optionalBelow: 2,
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
              id: 'rows', type: 'rows', required: true, min: 1, max: 20,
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
              id: 'rows', type: 'rows', required: true, min: 1, max: 40, optionalBelow: 2,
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
      ],
    },
  ],
};
