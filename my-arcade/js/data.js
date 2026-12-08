/* MY ARCADE — data
   정적 데이터: 게임기 소개, 장식, 미션, 도감, 게시판 씨앗, 랭킹 씨앗.
   모든 상호/인물/기기는 이 앱을 위해 지어낸 오리지널이다. */
(function (w) {
  'use strict';

  var GAMES = {
    shooting: {
      cab: '#7e2b25', cabDark: '#48160f', trim: '#c9a24a', screen: '#071417',
      rank: 1, since: '1987', players: 4,
      line: '별을 부수고 보스까지. 한 손으로 쏘는 세로 스크롤.',
      how: '방향키로 움직이고 A를 누르고 있으면 연사. B는 폭탄.',
      secrets: ['보스가 붉게 물들면 3초 뒤 전탄 발사. 그때 폭탄.', '점수 3만마다 잔기 하나. 죽기 직전에 쏘면 더 붙는다.'],
      tips: ['파워업 P를 두 개 먹으면 3방향, 네 개면 5방향.', '적 탄은 흰색, 내 탄은 노란색. 색으로 먼저 본다.']
    },
    action: {
      cab: '#22355c', cabDark: '#101c33', trim: '#d9c9a3', screen: '#0b0d14',
      rank: 2, since: '1991', players: 3,
      line: '네온이 꺼지기 전에 끝까지 간다. 횡스크롤 격투.',
      how: '좌우로 걷고 A 연타로 3단 콤보. B 점프, C 필살기.',
      secrets: ['점프 중 A는 내려찍기. 보스 정수리에 맞으면 두 배.', '체력이 반 이하면 C가 화면 전체를 때린다.'],
      tips: ['적이 붉게 번쩍이면 곧 공격. 한 발 물러난다.', '쓰러진 적에게 다가가 A를 누르면 일어나기 전에 한 대 더.']
    },
    puzzle: {
      cab: '#d8c9a1', cabDark: '#8d7c58', trim: '#3e6b4c', screen: '#0d1410',
      rank: 3, since: '1993', players: 5,
      line: '같은 색 네 개를 붙이면 터진다. 연쇄가 점수.',
      how: '좌우로 옮기고 A로 회전, 아래로 내리면 떨어진다.',
      secrets: ['한 번에 다섯 개를 터트리면 다음 블록이 반짝인다.', '연쇄 5콤보에서 남은 시간이 3초 늘어난다.'],
      tips: ['바닥을 평평하게 두면 4연쇄가 쉽다.', '위험할 때는 세로로 한 줄만 지워 숨을 고른다.']
    },
    fighting: {
      cab: '#5c2a3e', cabDark: '#2c1220', trim: '#d4b26a', screen: '#120b10',
      rank: 4, since: '1994', players: 2,
      line: '주먹 하나로 3판 2선승. 199X년의 체급 싸움.',
      how: '좌우 이동, A 약공격, B 강공격, C 가드.',
      secrets: ['가드 직후 B는 패링. 상대 필살기를 되돌린다.', '게이지가 가득일 때 아래+B는 즉사기가 아니다. 한 번만 쓴다.'],
      tips: ['상대 발끝을 보면 다음 공격이 보인다.', '구석으로 몰면 강공격이 두 번 들어간다.']
    },
    racing: {
      cab: '#274a52', cabDark: '#0f262b', trim: '#e2b45c', screen: '#08110f',
      rank: 5, since: '1996', players: 3,
      line: '99번 국도, 밤의 질주. 드리프트로 니트로를 모은다.',
      how: '좌우로 핸들, A 가속, B 니트로, C 브레이크.',
      secrets: ['코너에서 브레이크를 살짝 밟으면 드리프트가 길게 남는다.', '3랩 연속 노콘택트면 마지막 랩에 유령차가 나온다.'],
      tips: ['니트로는 직선에서만. 코너에서 쓰면 벽이다.', '라이벌 뒤에 붙으면 슬립스트림으로 조금 빨라진다.']
    },
    classic: {
      cab: '#3e4a2a', cabDark: '#1d2411', trim: '#cfb46a', screen: '#0a110b',
      rank: 6, since: '1990', players: 2,
      line: '던전을 뛰어 넘고 코인을 줍는다. 한 번 죽으면 처음부터.',
      how: '좌우로 달리고 B로 점프. 공중에서 한 번 더.',
      secrets: ['두 번째 점프는 낙하 직전에 눌러야 높다.', '숨은 블록은 벽 앞에서 위로 점프하면 나온다.'],
      tips: ['가시 위에서는 점프가 반만 된다.', '보스의 눈이 깜빡이면 돌진. 옆으로 피한다.']
    }
  };

  var ORDER = ['shooting', 'action', 'puzzle', 'fighting', 'racing', 'classic'];
  var GENRE_OF = { shooting: 'SHOOTING', action: 'ACTION', puzzle: 'PUZZLE', fighting: 'FIGHTING', racing: 'RACING', classic: 'CLASSIC' };

  // 게임 파일의 id가 달라도 장르로 찾는다 (다른 사람이 만든 기계도 같은 자리에 앉힌다)
  function findGame(id) {
    var list = w.MY_ARCADE_GAMES || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    for (var j = 0; j < list.length; j++) {
      if (list[j].genre === GENRE_OF[id]) return list[j];
    }
    return null;
  }

  var LEVELS = [
    { lv: 1, xp: 0, name: '낡은 동네 오락실', tier: 1, light: '#c9a24a', desc: '간판 불이 하나 나가 있고, 바닥은 오래 밟아 반들거린다.' },
    { lv: 2, xp: 220, name: '단골이 있는 오락실', tier: 2, light: '#d8863a', desc: '주인이 컵라면을 끓여 준다. 문 옆에 단골 명단이 붙었다.' },
    { lv: 3, xp: 600, name: '번화가 오락실', tier: 3, light: '#e0b040', desc: '계단을 올라가면 2층. 화장실 옆에 뽑기 기계가 생겼다.' },
    { lv: 4, xp: 1200, name: '네온 오락실', tier: 4, light: '#49b8a0', desc: '밤 열 시가 지나도 꺼지지 않는 간판. 안에서 웃음소리가 샌다.' },
    { lv: 5, xp: 2200, name: '전설의 오락실', tier: 5, light: '#d8483a', desc: '전국에서 이름난 고수가 한 번씩 들른다는 곳. 바닥에 이름이 새겨져 있다.' },
    { lv: 6, xp: 3600, name: '그때 그 오락실', tier: 6, light: '#f0c060', desc: '시간이 멈춘 것 같은 방. 문을 열면 1998년 냄새가 난다.' }
  ];

  /* 장식·경품. price는 티켓. tier는 해금 레벨. */
  var DECOR = [
    { id: 'neon-open', name: 'OPEN 네온', kind: 'sign', price: 6, tier: 1, desc: '문 옆에서 깜빡이는 영업 표시.' },
    { id: 'neon-game', name: 'GAME 네온', kind: 'sign', price: 10, tier: 2, desc: '초록빛으로 흐르는 세 글자.' },
    { id: 'neon-coin', name: 'COIN 네온', kind: 'sign', price: 14, tier: 3, desc: '동전 모양이 한 바퀴 돌아간다.' },
    { id: 'neon-name', name: 'MY ARCADE 네온', kind: 'sign', price: 20, tier: 4, desc: '간판 위에 얹는 이름. 조금 크다.' },
    { id: 'poster-star', name: '은하 포스터', kind: 'wall', price: 4, tier: 1, desc: '모서리가 접힌 1987년 포스터.' },
    { id: 'poster-fist', name: '주먹 포스터', kind: 'wall', price: 6, tier: 2, desc: '빨간 글씨로 "3판 2선승".' },
    { id: 'poster-turbo', name: '야간 도로 포스터', kind: 'wall', price: 8, tier: 2, desc: '헤드라이트 두 줄이 지나간다.' },
    { id: 'poster-dungeon', name: '던전 포스터', kind: 'wall', price: 10, tier: 3, desc: '횃불 들고 뛰는 사람 그림.' },
    { id: 'wall-clock', name: '벽시계', kind: 'wall', price: 5, tier: 1, desc: '초침이 조금 느리게 간다.' },
    { id: 'wall-speaker', name: '벽 스피커', kind: 'wall', price: 7, tier: 2, desc: '지직거리지만 소리는 잘 나온다.' },
    { id: 'wall-tile', name: '벽 타일', kind: 'wall', price: 9, tier: 3, desc: '때가 탄 흰 타일. 닦아도 안 지워진다.' },
    { id: 'floor-gacha', name: '뽑기 기계', kind: 'floor', price: 18, tier: 3, desc: '티켓을 넣으면 장식이 하나 나온다.' },
    { id: 'floor-snack', name: '간식 자판기', kind: 'floor', price: 15, tier: 2, desc: '딱딱이 과자와 쫀드기가 들어 있다.' },
    { id: 'floor-sofa', name: '낡은 소파', kind: 'floor', price: 12, tier: 2, desc: '가죽이 갈라졌지만 앉으면 편하다.' },
    { id: 'floor-planter', name: '화분', kind: 'floor', price: 7, tier: 1, desc: '물을 자주 못 받아 잎이 조금 노랗다.' },
    { id: 'floor-stool', name: '플라스틱 의자', kind: 'floor', price: 3, tier: 1, desc: '줄 서서 앉아 있던 그 의자.' },
    { id: 'floor-counter', name: '카운터', kind: 'floor', price: 22, tier: 4, desc: '동전을 세던 유리 카운터.' },
    { id: 'floor-carpet', name: '별 카펫', kind: 'floor', price: 11, tier: 3, desc: '가운데 별이 닳아 흐려졌다.' },
    { id: 'ceil-lamp', name: '형광등', kind: 'ceiling', price: 4, tier: 1, desc: '한 번씩 깜빡이지만 밝다.' },
    { id: 'ceil-banner', name: '대회 현수막', kind: 'ceiling', price: 16, tier: 4, desc: '토요일 대회 안내. 날짜는 비어 있다.' },
    { id: 'ceil-disco', name: '돌아가는 공', kind: 'ceiling', price: 24, tier: 5, desc: '1998년 겨울에 달았던 미러볼.' }
  ];

  var CAB_SKINS = [
    { id: 'skin-stock', name: '기본 외형', price: 0, tier: 1, desc: '처음 그대로의 캐비닛.' },
    { id: 'skin-wood', name: '원목 마감', price: 12, tier: 2, desc: '합판 대신 나무를 덧댄다.' },
    { id: 'skin-chrome', name: '크롬 마감', price: 20, tier: 3, desc: '불빛이 길게 비친다.' },
    { id: 'skin-neon', name: '네온 마감', price: 28, tier: 4, desc: '모서리에서 초록빛이 샌다.' }
  ];

  var MISSIONS = [
    { id: 'm-play3', need: 3, label: '게임 3판 하기', reward: { coins: 2, tickets: 1 } },
    { id: 'm-score10000', need: 10000, label: '한 판에 10,000점 넘기기', reward: { coins: 2, tickets: 1 } },
    { id: 'm-score20000', need: 20000, label: '한 판에 20,000점 넘기기', reward: { coins: 3, tickets: 2 } },
    { id: 'm-combo8', need: 8, label: '연쇄 8콤보 만들기', reward: { coins: 2, tickets: 1 } },
    { id: 'm-nocontinue', need: 1, label: '컨티뉴 없이 한 판 끝내기', reward: { coins: 2, tickets: 1 } },
    { id: 'm-boss', need: 1, label: '보스 한 번 쓰러뜨리기', reward: { coins: 3, tickets: 2 } },
    { id: 'm-twogames', need: 2, label: '서로 다른 게임 2종 해 보기', reward: { coins: 2, tickets: 1 } },
    { id: 'm-tickets5', need: 5, label: '티켓 5장 모으기', reward: { coins: 2, tickets: 1 } },
    { id: 'm-score5000', need: 5000, label: '한 판에 5,000점 넘기기', reward: { coins: 1, tickets: 1 } },
    { id: 'm-cabinet', need: 1, label: '가구 하나 배치하기', reward: { coins: 1, tickets: 1 } }
  ];

  var ARCHIVE = [
    { id: 'a-galaxy', year: '1987', title: '갤럭시 브레이커', maker: '한별전자', genre: 'SHOOTING',
      story: '세로 화면에 별을 깔고 혼자 쏘는 게임. 기판이 자주 타서 주인이 예비 기판을 세 장이나 쌓아 뒀다. 2인용이 되면서 오른쪽 조이스틱이 먼저 망가졌다.',
      now: '지금은 이 방의 첫 번째 기계. 버튼 감이 조금 무르다.' },
    { id: 'a-neon', year: '1991', title: '네온 스트리트', maker: '동성게임', genre: 'ACTION',
      story: '밤 거리를 걸어가며 주먹으로 끝까지 가는 게임. 배경 간판이 시간에 따라 바뀌어서, 사람들은 간판 보려고 일부러 천천히 걸었다.',
      now: '두 번째 기계. 오른쪽 레버가 살짝 삐걱거린다.' },
    { id: 'a-block', year: '1993', title: '블록 마스터', maker: '픽셀공방', genre: 'PUZZLE',
      story: '같은 색을 네 개 붙이면 터지는 게임. 여학생들이 점심시간마다 달려와 줄을 섰고, 주인은 10분마다 한 번씩 동전을 돌려줬다.',
      now: '세 번째 기계. 화면이 다른 기계보다 밝다.' },
    { id: 'a-iron', year: '1994', title: '아이언 피스트', maker: '강철노리개', genre: 'FIGHTING',
      story: '캐릭터가 둘뿐인 격투 게임. 그런데 그 둘이 너무 세서, 이긴 사람이 다음 사람과 계속 붙는 규칙이 생겼다. 최고 기록은 17연승.',
      now: '네 번째 기계. 2P 버튼이 조금 뻑뻑하다.' },
    { id: 'a-turbo', year: '1996', title: '터보 하이웨이 99', maker: '남부전자', genre: 'RACING',
      story: '밤 국도를 달리는 레이싱. 핸들이 아니라 버튼으로 꺾는 방식이라 처음엔 다들 벽에 박았다. 니트로 소리가 유난히 컸다.',
      now: '다섯 번째 기계. 의자가 하나 없어서 서서 한다.' },
    { id: 'a-dungeon', year: '1990', title: '픽셀 던전 러너', maker: '한별전자', genre: 'CLASSIC',
      story: '점프 두 번으로 던전을 건너는 게임. 세 번째 스테이지 숨은 블록을 아는 사람이 없어서, 한참 뒤에야 공략이 돌았다.',
      now: '여섯 번째 기계. 옆면에 누가 연필로 낙서를 해 뒀다.' }
  ];

  var SNACKS = [
    { id: 's1', title: '오락실 앞 떡볶이', body: '동전을 다 쓰고 나오면 냄새가 먼저 맞는다. 국물이 조금 매웠고, 사장님은 항상 국물을 더 부어 주셨다. 지금 생각하면 그 국물이 제일 그립다.' },
    { id: 's2', title: '딱딱이 과자', body: '봉지가 크지 않아서 두 번에 나눠 먹었다. 손에 남은 가루를 바지에 닦으면 혼났다. 오락실 안에서는 먹으면 안 된다고 늘 적혀 있었는데 다들 먹었다.' },
    { id: 's3', title: '콜라 한 병, 빨대 두 개', body: '친구랑 나눠 마시려고 빨대를 두 개 꽂았다. 병뚜껑은 주머니에 넣고 다니다가 잃어버렸다. 병은 카운터에 돌려주면 50원을 줬다.' },
    { id: 's4', title: '쫀드기와 만화책', body: '기다리는 동안 구석에 쌓인 만화책을 봤다. 3권이 없어서 늘 2권 다음이 4권이었다. 누가 가져갔는지는 아무도 모른다.' },
    { id: 's5', title: '10분 남았을 때의 마음', body: '동전 하나가 남았을 때가 제일 긴장된다. 친구가 뒤에서 "아 그거 아껴"라고 하는데, 결국 그 판에 다 썼다. 집에 가는 길은 늘 조금 아쉬웠다.' }
  ];

  var POSTS = [
    { id: 'p1', name: 'ACE', when: 2, text: '우리 동네 오락실은 문이 반쯤 열려 있어서 안이 잘 보였다. 주인 아저씨가 늘 라디오를 틀어 놨어서, 게임 소리랑 노래가 섞여 들렸다.', likes: 6,
      comments: [{ name: 'NEO', text: '그 라디오 때문에 게임 브금이 안 들렸는데 그게 좋았음' }, { name: 'KAI', text: '문 반쯤 열린 데 진짜 많았지' }] },
    { id: 'p2', name: 'ROX', when: 5, text: '블록 게임에서 4연쇄 터뜨렸을 때 뒤에 서 있던 형이 "오" 했던 게 아직 기억난다. 그날 집에 가서 팔이 아팠다.', likes: 11,
      comments: [{ name: 'ACE', text: '그 "오" 한 마디가 그날 하루를 만듦' }] },
    { id: 'p3', name: 'KAI', when: 9, text: '오락실 주인 아저씨가 동전 교환기 앞에서 늘 졸고 있었다. 우리가 몰래 한 개씩 더 눌러도 모르셨다. 지금 생각하면 다 아셨을 것 같다.', likes: 8, comments: [] },
    { id: 'p4', name: 'VEX', when: 14, text: '고등학교 때 친구랑 2인용 격투 게임만 하다가, 친구가 이기면 다음 판은 꼭 내가 이겼다. 지금은 그 친구가 어디 사는지 모른다.', likes: 4,
      comments: [{ name: 'JIN', text: '이런 글 좋다. 나도 한 명 생각난다' }] }
  ];

  var TIP_POSTS = [
    { id: 't1', game: 'shooting', name: 'NEO', when: 3, likes: 9,
      text: '보스전에서 위로 붙으면 탄이 거의 안 맞습니다. 화면 위쪽 1/4에서만 움직이면 2페이즈는 그냥 넘어가요.', comments: [{ name: 'ACE', text: '이거 해보니 진짜 됨' }] },
    { id: 't2', game: 'action', name: 'ROX', when: 6, likes: 7,
      text: '브루트는 두 대 때리고 한 번 빠지는 리듬. 욕심내면 팔이 아픕니다. 구석에 몰면 3콤보가 다 들어갑니다.', comments: [] },
    { id: 't3', game: 'puzzle', name: 'KAI', when: 8, likes: 12,
      text: '바닥을 평평하게 두다가 한 줄만 남기면 4연쇄가 쉽습니다. 위에서부터 쌓지 말고 아래부터 채우세요.', comments: [{ name: 'JIN', text: '4연쇄 처음 해봄' }] }
  ];

  var SEED_RANKS = [
    { initials: 'ACE', game: 'shooting', score: 28400 },
    { initials: 'NEO', game: 'shooting', score: 21800 },
    { initials: 'KAI', game: 'shooting', score: 16900 },
    { initials: 'ROX', game: 'shooting', score: 12800 },
    { initials: 'VEX', game: 'shooting', score: 9400 },
    { initials: 'JIN', game: 'shooting', score: 6100 },

    { initials: 'KAI', game: 'action', score: 16800 },
    { initials: 'ACE', game: 'action', score: 13900 },
    { initials: 'VEX', game: 'action', score: 11200 },
    { initials: 'NEO', game: 'action', score: 8700 },
    { initials: 'JIN', game: 'action', score: 6100 },
    { initials: 'ROX', game: 'action', score: 3800 },

    { initials: 'NEO', game: 'puzzle', score: 19600 },
    { initials: 'JIN', game: 'puzzle', score: 15200 },
    { initials: 'ACE', game: 'puzzle', score: 11800 },
    { initials: 'KAI', game: 'puzzle', score: 9200 },
    { initials: 'ROX', game: 'puzzle', score: 6400 },
    { initials: 'VEX', game: 'puzzle', score: 3900 },

    { initials: 'ROX', game: 'fighting', score: 26800 },
    { initials: 'ACE', game: 'fighting', score: 21400 },
    { initials: 'VEX', game: 'fighting', score: 17600 },
    { initials: 'KAI', game: 'fighting', score: 12400 },
    { initials: 'NEO', game: 'fighting', score: 7200 },

    { initials: 'VEX', game: 'racing', score: 17200 },
    { initials: 'KAI', game: 'racing', score: 13600 },
    { initials: 'ROX', game: 'racing', score: 10800 },
    { initials: 'ACE', game: 'racing', score: 8100 },
    { initials: 'JIN', game: 'racing', score: 4200 },

    { initials: 'JIN', game: 'classic', score: 12800 },
    { initials: 'ROX', game: 'classic', score: 10100 },
    { initials: 'NEO', game: 'classic', score: 8200 },
    { initials: 'VEX', game: 'classic', score: 5700 },
    { initials: 'KAI', game: 'classic', score: 3100 }
  ];

  var LEGEND_TITLES = {
    shooting: '별의 파괴자', action: '네온의 왕', puzzle: '블록의 지배자',
    fighting: '강철 주먹', racing: '고속도로의 유령', classic: '던전의 정점'
  };

  var TIPS = [
    '동전은 하루에 한 번, 교환기에서 무료로 받을 수 있어요.',
    '컨티뉴는 9초 안에 결정하면 됩니다. 늦으면 그 판은 끝.',
    '티켓은 점수보다 오래 걸립니다. 장식부터 천천히 모으세요.',
    '스티커의 비밀 기술은 진짜로 됩니다. 한 번 읽어 보세요.',
    '랭킹은 하루가 지나면 일일 기록에서 빠집니다.'
  ];

  w.ARCADE_DATA = {
    GAMES: GAMES, ORDER: ORDER, LEVELS: LEVELS, DECOR: DECOR, CAB_SKINS: CAB_SKINS,
    MISSIONS: MISSIONS, ARCHIVE: ARCHIVE, SNACKS: SNACKS, POSTS: POSTS, TIP_POSTS: TIP_POSTS,
    SEED_RANKS: SEED_RANKS, LEGEND_TITLES: LEGEND_TITLES, TIPS: TIPS,
    GENRE_OF: GENRE_OF, findGame: findGame
  };
})(window);
