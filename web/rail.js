// The steps of the design rail. Text is keyed by language; only Korean is written so far, and
// app.js falls back to it. Field types:
//   text: one line          list: one line per item (min..max)     one: pick one option
//   multi: pick any options  rows: repeated rows of short columns   yesno: yes or no
// A field may have a hint: one line shown under its label.
// A card is done when every required field has an answer (rules in app.js, isFilled()).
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
          help: { ko: '나머지 설계는 모두 이 재미를 돕기 위해 있어요. 1–3개로 좁혀 보세요. "행동 — 이유" 꼴로 쓰면 다음 단계에서 각 시스템이 어떤 재미를 돕는지 연결하기 쉬워져요.' },
          example: { ko: '골목을 탐색해 지름길을 찾는다 — 머릿속 지도가 점점 완성되는 느낌이 좋아서\n배달 시간을 줄인다 — 지난 기록을 깨는 성취감이 있어서' },
          fields: [
            { id: 'items', type: 'list', required: true, min: 1, max: 3, placeholder: { ko: '○○를 반복한다 — △△가 재미있어서' } },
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
    { id: 'systems', title: { ko: '핵심 시스템' }, soon: true, cards: [] },
  ],
};
