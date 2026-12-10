// 슬롯은 공용 규격으로 분류함. 좌표는 몸통 연결점 기준이며 +Y는 전면, +Z는 위쪽임.
const parts = [
  { id: "torso", label: "휴머노이드 몸통", fits: "body", scale: [0.85, 1, 1] },
  { id: "head", label: "휴머노이드 머리", fits: "neck", description: "기본 시야 확보" },
  { id: "scout-head", label: "탐색 카메라 머리", fits: "neck", description: "조명과 카메라로 어두운 곳 탐색" },
  { id: "guide-head", label: "안내·대화 머리", fits: "neck", description: "목소리를 듣고 응답" },
  { id: "arm", label: "휴머노이드 팔", fits: "shoulder" },
  { id: "leg", label: "휴머노이드 다리", fits: "hip", scale: [1, 1, 1.18] },
  { id: "wheel", label: "자동차 바퀴", fits: "hip", scale: [0.45, 0.45, 0.45] },
  { id: "robot-arm", label: "로봇 팔", fits: "shoulder" },
  { id: "low-body", label: "낮은 로봇개 몸통", fits: "body" },
  { id: "wide-track", label: "광폭 무한궤도", fits: "hip" },
  { id: "rescue-cradle", label: "구조용 운반 받침대", fits: "shoulder" },
  { id: "heavy", label: "운반차 몸통", fits: "body" },
  { id: "drone", label: "드론 몸통", fits: "body" },
  { id: "sealed", label: "방수 몸통", fits: "body" },
  { id: "companion", label: "고양이 친구 몸통", fits: "body" },
  { id: "claw", label: "탐지 집게", fits: "shoulder" },
  { id: "sensor", label: "구조 탐색 센서", fits: "shoulder" },
  { id: "lidar", label: "라이다 균형 장치", fits: "shoulder" },
  { id: "conversation", label: "듣고 말하는 대화 모듈", fits: "shoulder" },
  { id: "terrain", label: "울퉁불퉁한 바퀴", fits: "hip" },
  { id: "spider", label: "거미형 다리", fits: "hip" },
  { id: "propeller", label: "비행 프로펠러", fits: "hip" },
  { id: "underwater", label: "수중 추진기", fits: "hip" },
  { id: "quiet", label: "저소음 바퀴", fits: "hip" },
  { id: "thermal", label: "온도 센서", fits: "shoulder" },
  { id: "airflow", label: "송풍·흡입 모듈", fits: "shoulder" },
  { id: "magnet-drive", label: "전자석 구동부", fits: "hip" },
  { id: "camera-light", label: "조명 카메라", fits: "shoulder" },
  { id: "fluid-pump", label: "급수 펌프", fits: "shoulder" },
  { id: "survey-body", label: "납작한 탐사 몸통", fits: "body" },
  { id: "loader-body", label: "중장비 몸통", fits: "body" },
  { id: "capsule-body", label: "투명 캡슐 몸통", fits: "body" },
  { id: "vending-body", label: "자판기 몸통", fits: "body" },
  { id: "tin-body", label: "깡통 몸통", fits: "body" },
  { id: "rex-body", label: "티라노 몸통", fits: "body" },
  { id: "brachio-body", label: "브라키오 몸통", fits: "body" },
  { id: "sign-head", label: "전광판 머리", fits: "neck" },
  { id: "searchlight-head", label: "탐조등 머리", fits: "neck" },
  { id: "cyclops-head", label: "외눈 카메라 머리", fits: "neck" },
  { id: "crt-head", label: "브라운관 머리", fits: "neck" },
  { id: "traffic-head", label: "신호등 머리", fits: "neck" },
  { id: "mole-head", label: "두더지 탐사 머리", fits: "neck" },
  { id: "rex-head", label: "티라노 턱 머리", fits: "neck" },
  { id: "brachio-head", label: "브라키오 긴 목 머리", fits: "neck" },
  { id: "soft-grip", label: "부드러운 집게 팔", fits: "shoulder", articulated: true, paired: true },
  { id: "loader-arm", label: "중장비 집게 팔", fits: "shoulder", articulated: true },
  { id: "crane-arm", label: "접이식 크레인 팔", fits: "shoulder", articulated: true },
  { id: "suction-arm", label: "고무 흡착 팔", fits: "shoulder", articulated: true },
  { id: "clap-arm", label: "박수 팔", fits: "shoulder", articulated: true, paired: true },
  { id: "rex-arm", label: "티라노 앞발", fits: "shoulder", articulated: true, paired: true },
  { id: "brachio-arm", label: "브라키오 앞발", fits: "shoulder", articulated: true, paired: true },
  { id: "spring-leg", label: "스프링 다리", fits: "hip" },
  { id: "mono-wheel", label: "외발 바퀴", fits: "hip" },
  { id: "rex-leg", label: "티라노 두발", fits: "hip", articulated: true },
  { id: "brachio-leg", label: "브라키오 네발", fits: "hip", articulated: true },
  { id: "carrier-pack", label: "등짐 받침대", fits: "back" },
  { id: "chute-pack", label: "낙하산 팩", fits: "back" },
  { id: "drone-pack", label: "탐사 드론 팩", fits: "back" },
  { id: "solar-pack", label: "접이식 태양광판", fits: "back" },
  { id: "rear-camera", label: "뒤보기 카메라", fits: "back" },
  { id: "speaker-pack", label: "스피커 팩", fits: "back" },
  { id: "bent-antenna", label: "꺾인 안테나", fits: "ornament" },
  { id: "flag", label: "깃발", fits: "ornament" },
  { id: "crown", label: "테이프 왕관", fits: "ornament" },
  { id: "fish-charm", label: "붕어빵 키링", fits: "ornament" },
  { id: "stub-tail", label: "작은 꼬리", fits: "ornament" },
  { id: "beacon", label: "경광등", fits: "ornament" },
  { id: "name-tag", label: "종이 이름표", fits: "ornament" },
  { id: "rex-tail", label: "티라노 꼬리", fits: "ornament" },
  { id: "brachio-tail", label: "브라키오 꼬리", fits: "ornament" },
];
const assembly = {
  focus: [0, 0, 7],
  span: 106,
  // 낮은 차체를 선택하면 목과 양쪽 어깨 장착점도 낮아짐.
  bodySlotHeightOffset: {
    "survey-body": { neck: -11, "left-shoulder": -9, "right-shoulder": -9 },
    "low-body": { neck: -12, "left-shoulder": -10, "right-shoulder": -10 },
    drone: { neck: -10, "left-shoulder": -10, "right-shoulder": -10 },
    companion: { neck: -7, "left-shoulder": -4, "right-shoulder": -4 },
  },
  slots: [
    { id: "back", label: "보조장비", fits: "back", at: [0,-9,16] },
    { id: "ornament", label: "장식", fits: "ornament", at: [0,-10,9] },
    { id: "body", label: "몸통", fits: "body", at: [0,0,0], initial: "torso" },
    { id: "neck", label: "목", fits: "neck", at: [0,0,29], initial: "head" },
    { id: "left-shoulder", label: "왼쪽 어깨", fits: "shoulder", at: [-20.5,0,21], initial: "arm",
      joint: { min: -35, max: 95 }, mounts: { "robot-arm": { at: [-20.5,0,22], pitch: 0, yaw: 0 } } },
    { id: "right-shoulder", label: "오른쪽 어깨", fits: "shoulder", at: [20.5,0,21], initial: "arm",
      joint: { min: -35, max: 95 }, mounts: { "robot-arm": { at: [20.5,0,22], pitch: 0, yaw: 0 } } },
    { id: "left-hip", label: "왼쪽 골반", fits: "hip", at: [-9,0,3], initial: "leg",
      mounts: { wheel: { at: [-12,0,-5] }, "wide-track": { at: [-13,0,3] }, propeller: { at: [-22,18,-13] }, underwater: { at: [-13,0,3] } } },
    { id: "right-hip", label: "오른쪽 골반", fits: "hip", at: [9,0,3], initial: "leg",
      mounts: { wheel: { at: [12,0,-5] }, "wide-track": { at: [13,0,3] }, propeller: { at: [22,18,-13] }, underwater: { at: [13,0,3] } } },
  ],
};

// MVP 임시 배점. 미션별 가점 합은 100점이며 코인 상한은 별도로 조정함.
const missions = [
  { title: "동굴에 고립된 강아지 구조", checks: [
    { label: "낮은 차체", slot: "body", parts: ["low-body"], points: 55 },
    { label: "안전 운반", slot: "left-shoulder", parts: ["rescue-cradle"], points: 45 },
  ] },
  { title: "갯벌에 빠진 휴대폰 회수", checks: [
    { label: "갯벌 주행", slot: "left-hip", parts: ["wide-track", "spider"], points: 55 },
    { label: "휴대폰 집기", slot: "left-shoulder", parts: ["robot-arm", "claw"], points: 45 },
  ], penalties: [
    { label: "일반 바퀴의 갯벌 주행 불리", slot: "left-hip", parts: ["wheel"], points: 15 },
  ] },
  { title: "무너진 건물 속 사람 구조", checks: [
    { label: "잔해 이동", slot: "left-hip", parts: ["wide-track", "leg", "terrain", "spider", "propeller"], points: 35 },
    { label: "구조 장비", slot: "left-shoulder", parts: ["rescue-cradle", "sensor"], points: 45 },
    { label: "현장 대응 몸통", slot: "body", parts: ["heavy", "drone"], points: 20 },
  ] },
  { title: "아이의 하원 동행", checks: [
    { label: "휴머노이드 몸통", slot: "body", parts: ["torso"], points: 40 },
    { label: "보행", slot: "left-hip", parts: ["leg", "quiet"], points: 40 },
    { label: "거리와 균형 확인", slot: "left-shoulder", parts: ["lidar"], points: 20 },
  ] },
  { title: "수영장에 빠진 반지 회수", checks: [
    { label: "반지 집기", slot: "left-shoulder", parts: ["robot-arm", "claw"], points: 45 },
    { label: "방수 차체", slot: "body", parts: ["sealed"], points: 30 },
    { label: "수중 이동", slot: "left-hip", parts: ["underwater"], points: 25 },
  ] },
  { title: "공부에 지친 학생과 교감", checks: [
    { label: "친근한 외형", slot: "body", parts: ["companion", "torso"], points: 40 },
    { label: "대화 기능", slot: "left-shoulder", parts: ["conversation"], headAlternative: "guide-head", points: 40 },
    { label: "조용한 이동", slot: "left-hip", parts: ["quiet"], points: 20 },
  ] },
  { title: "아파트 4층 아기 구조", checks: [
    { label: "계단을 오를 다리", slot: "left-hip", parts: ["leg"], points: 60 },
    { label: "아기를 안전하게 옮길 받침대", slot: "left-shoulder", parts: ["rescue-cradle"], points: 40 },
  ] },
  { title: "라면 끓이기", checks: [
    { label: "용기·조리 도구 다루기", slot: "left-shoulder", parts: ["robot-arm", "claw", "arm"], points: 70 },
    { label: "고정 작업 지지", slot: "left-hip", parts: ["leg", "wide-track"], points: 30 },
  ] },
  { title: "과열된 장치 표시하기", checks: [
    { label: "온도 이상 감지", slot: "left-shoulder", parts: ["thermal"], points: 65 },
    { label: "표시 위치까지 이동", slot: "left-hip", parts: ["wheel", "quiet", "leg"], points: 35 },
  ] },
  { title: "뜨거워진 작업대 식히기", checks: [
    { label: "송풍으로 냉각", slot: "left-shoulder", parts: ["airflow"], points: 70 },
    { label: "정지 상태 유지", slot: "left-hip", parts: ["leg", "wide-track"], points: 30 },
  ] },
  { title: "흩어진 금속 클립 모으기", checks: [
    { label: "금속을 붙잡을 전자석", slot: "left-hip", parts: ["magnet-drive"], points: 60 },
    { label: "모은 금속 운반", slot: "left-shoulder", parts: ["rescue-cradle", "claw"], points: 40 },
  ] },
  { title: "카페 음료 배달하기", checks: [
    { label: "평지 주행", slot: "left-hip", parts: ["wheel", "quiet"], points: 45 },
    { label: "음료 안정 운반", slot: "left-shoulder", parts: ["rescue-cradle"], points: 55 },
  ] },
  { title: "축제장 낙엽 모으기", checks: [
    { label: "이동하며 작업", slot: "left-hip", parts: ["wheel", "terrain", "wide-track"], points: 45 },
    { label: "낙엽을 모을 바람", slot: "left-shoulder", parts: ["airflow"], points: 55 },
  ] },
  { title: "철제 벽 꼭대기까지 올라가기", checks: [
    { label: "철제 벽에 부착해 이동", slot: "left-hip", parts: ["magnet-drive"], points: 70 },
    { label: "벽 가까이 붙는 차체", slot: "body", parts: ["low-body", "drone"], points: 30 },
  ] },
  { title: "낮고 어두운 통로 안쪽 확인하기", checks: [
    { label: "낮은 몸체", slot: "body", parts: ["low-body"], points: 45 },
    { label: "조명과 영상 확인", slot: "left-shoulder", parts: ["camera-light"], headAlternative: "scout-head", points: 55 },
  ] },
  { title: "잔해로 막힌 탈출로 열기", checks: [
    { label: "잔해를 넘는 구동부", slot: "left-hip", parts: ["leg", "wide-track", "spider"], points: 40 },
    { label: "잔해를 옮기는 팔 또는 받침대", slot: "left-shoulder", parts: ["robot-arm", "claw", "rescue-cradle"], points: 60 },
  ] },
  { title: "건물 외벽 환기구 복구하기", checks: [
    { label: "철제 벽에 붙어 이동", slot: "left-hip", parts: ["magnet-drive"], points: 40 },
    { label: "환기구 조작 또는 상태 점검", slot: "left-shoulder", parts: ["airflow", "robot-arm", "thermal"], points: 60 },
  ] },
  { title: "우주정거장 내부의 공구 회수하기", checks: [
    { label: "공기 추진", slot: "left-hip", parts: ["propeller"], points: 55 },
    { label: "공구를 집거나 고정", slot: "left-shoulder", parts: ["claw", "robot-arm"], points: 45 },
  ] },
  { title: "아파트 화재 구조", checks: [
    { label: "계단 이동", slot: "left-hip", parts: ["leg"], points: 45 },
    { label: "구조 대상 안전 운반", slot: "left-shoulder", parts: ["rescue-cradle"], points: 55 },
  ] },
  { title: "산불 진압", checks: [
    { label: "험지 접근", slot: "left-hip", parts: ["terrain", "wide-track", "propeller"], points: 45 },
    { label: "진압용 물 공급", slot: "left-shoulder", parts: ["fluid-pump"], points: 55 },
  ] },
  { title: "냉장고 온도 이상 알리기", checks: [
    { label: "온도 측정", slot: "left-shoulder", parts: ["thermal"], points: 70 },
    { label: "좁은 설치 공간에 접근", slot: "body", parts: ["low-body"], points: 30 },
  ] },
  { title: "화분 자동 급수", checks: [
    { label: "물 공급량 제어", slot: "left-shoulder", parts: ["fluid-pump"], points: 70 },
    { label: "급수 위치까지 안정적으로 이동", slot: "left-hip", parts: ["wheel", "quiet"], points: 30 },
  ] },
  { title: "누수 경보", checks: [
    { label: "새는 위치 확인", slot: "left-shoulder", parts: ["camera-light", "sensor"], points: 55 },
    { label: "물이 고인 장소 접근", slot: "body", parts: ["sealed"], points: 45 },
  ] },
  { title: "좁은 구역 먼지 흡입", checks: [
    { label: "좁은 공간 진입", slot: "body", parts: ["low-body"], points: 50 },
    { label: "먼지 흡입", slot: "left-shoulder", parts: ["airflow"], points: 50 },
  ] },
  { title: "컨베이어로 상자 이동", checks: [
    { label: "상자를 올리고 내릴 장치", slot: "left-shoulder", parts: ["rescue-cradle", "robot-arm"], points: 55 },
    { label: "연속 이동을 표현하는 궤도", slot: "left-hip", parts: ["wide-track"], points: 45 },
  ] },
  // 원안과 별도로 시험하는 재구성 후보임.
  { title: "동굴 속 강아지 데려오기", checks: [
    { label: "낮은 통로로 접근", slot: "body", parts: ["low-body"], points: 45 },
    { label: "강아지를 불러 출구로 유도", slot: "left-shoulder", parts: ["conversation"], headAlternative: "guide-head", points: 55 },
  ] },
  { title: "갯벌에 빠진 휴대폰 꺼내기", checks: [
    { label: "방수 차체", slot: "body", parts: ["sealed"], points: 25 },
    { label: "빠지지 않고 접근", slot: "left-hip", parts: ["wide-track", "spider"], points: 40 },
    { label: "휴대폰을 집어 운반", slot: "left-shoulder", parts: ["claw", "robot-arm"], points: 35 },
  ] },
  { title: "잔해 속 사람 찾아 알리기", checks: [
    { label: "불규칙한 바닥 이동", slot: "left-hip", parts: ["wide-track", "spider", "leg"], points: 45 },
    { label: "어두운 잔해 안쪽 확인", slot: "left-shoulder", parts: ["camera-light"], headAlternative: "scout-head", points: 55 },
  ] },
  { title: "아이와 함께 집에 가기", checks: [
    { label: "계단 구간 동행", slot: "left-hip", parts: ["leg"], points: 55 },
    { label: "아이의 부름에 응답", slot: "left-shoulder", parts: ["conversation"], headAlternative: "guide-head", points: 45 },
  ] },
  { title: "수영장 속 반지 찾아 표시하기", checks: [
    { label: "방수 몸체", slot: "body", parts: ["sealed"], points: 30 },
    { label: "수영장 바닥까지 이동", slot: "left-hip", parts: ["underwater"], points: 35 },
    { label: "조명으로 위치 표시", slot: "left-shoulder", parts: ["camera-light"], headAlternative: "scout-head", points: 35 },
  ] },
  { title: "지친 학생의 말동무 되기", checks: [
    { label: "친근한 동물형 외형", slot: "body", parts: ["companion", "low-body"], points: 40 },
    { label: "말을 듣고 응답", slot: "left-shoulder", parts: ["conversation"], headAlternative: "guide-head", points: 60 },
  ] },
];

// 조립 화면에서 로봇 시점을 직접 돌리지 않은 시간을 기준으로 동작함.
const roverMotion = {
  idleDelayMs: 4000,
  returnDurationMs: 460,
  frontHoldMs: 750,
  frontPitch: 0.16,
  speedRadPerSecond: 0.34,
  dragSensitivity: 0.012,
};

// 외장, 강조색, 어두운 재질, 관절, 얼굴 유리, 조명, 포인트, 밑창, 테두리 순서임.
const humanoidPaint = [0xf1ebdc, 0x82c6b6, 0x26505a, 0x384850, 0x173746, 0xb2f5da, 0xf08262, 0x556973, 0xcad7cb];
const skinPalettes = [
  { label: "기본 민트", colors: humanoidPaint },
  { label: "레드 · 차콜", colors: [0xe94c4e, 0x393943, 0x33343c, 0x484954, 0x201f2a, 0xffd2bf, 0xffbc8c, 0x51525c, 0xf4eadb] },
  { label: "블루 · 화이트", colors: [0xf1f3fa, 0x4269d4, 0x28446c, 0x3a4c6d, 0x152b53, 0xbce9ff, 0x76c9ff, 0x556887, 0xa9c8f4] },
  { label: "옐로 · 네이비", colors: [0xefb744, 0x354d75, 0x273957, 0x3e506e, 0x192941, 0xffeba7, 0xf8e3ae, 0x50627b, 0xf7eacb] },
  { label: "베테랑 · 마모 도장", pattern: 1, colors: [0x95846a,0x605f50,0x423f39,0x373b39,0x222a29,0xffcd84,0xc38256,0x54534e,0xb7ab89] },
  { label: "구조대 · 경고선", pattern: 2, colors: [0xee7847,0xf3e3bf,0x404d4f,0x434646,0x25363a,0xc8ffed,0xffc848,0x50575b,0xf3c28c] },
  { label: "레이싱 · 더블 스트라이프", pattern: 3, colors: [0x3158b3,0xe6edf9,0x203961,0x424c5d,0x15263d,0xafecff,0xea6053,0x545d6b,0xaccce3] },
  { label: "탐사대 · 사막 원정", pattern: 4, colors: [0xd5b780,0x43776e,0x334f4d,0x424940,0x233735,0xffdd88,0xce7651,0x756757,0xebe0bf] },
  { label: "정비 중 · 교체 패널", pattern: 5, colors: [0xa9b0a9,0x86c3b2,0x425657,0x474b4a,0x25393b,0xc2ffe3,0xe7a15e,0x56605f,0xd4d9ce] },
  { label: "티라노인 척 · 올리브", pattern: 6, colors: [0x82955c,0xe5d6a2,0x4a613e,0x484e40,0x29392e,0xffdc80,0xd68958,0x5a6250,0xc0c291] },
];
