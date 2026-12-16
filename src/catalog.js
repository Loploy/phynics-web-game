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
    { id: "left-shoulder", label: "왼쪽 팔", fits: "shoulder", at: [-20.5,0,21], initial: "arm",
      joint: { min: -35, max: 95 }, mounts: { "robot-arm": { at: [-20.5,0,22], pitch: 0, yaw: 0 } } },
    { id: "right-shoulder", label: "오른쪽 팔", fits: "shoulder", at: [20.5,0,21], initial: "arm",
      joint: { min: -35, max: 95 }, mounts: { "robot-arm": { at: [20.5,0,22], pitch: 0, yaw: 0 } } },
    { id: "left-hip", label: "왼쪽 골반", fits: "hip", at: [-9,0,3], initial: "leg",
      mounts: { wheel: { at: [-12,0,-5] }, "wide-track": { at: [-13,0,3] }, propeller: { at: [-22,18,-13] }, underwater: { at: [-13,0,3] } } },
    { id: "right-hip", label: "오른쪽 골반", fits: "hip", at: [9,0,3], initial: "leg",
      mounts: { wheel: { at: [12,0,-5] }, "wide-track": { at: [13,0,3] }, propeller: { at: [22,18,-13] }, underwater: { at: [13,0,3] } } },
  ],
};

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
  // 세트 전시(lab/robot-sets)에서 만든 일반 스킨 22종. 번호 10~31. 순서를 바꾸지 않음.
  { label: "빨강 · 경고선", pattern: 2, colors: [0xc22b50,0xffc3c9,0x512433,0x6d3545,0x381e31,0xffeef2,0xff8e9a,0x663544,0xffa7b6] },
  { label: "분홍 · 경고선", pattern: 2, colors: [0xff7186,0x871533,0x552032,0x7b4352,0x3f1d32,0xffe5d3,0xffa7a1,0x70394c,0xffb2be] },
  { label: "청록 · 교체 패널", pattern: 5, colors: [0x0e8e8b,0x8ff0df,0x184b51,0x2c6464,0x133943,0xc9fff5,0xffd390,0x35676a,0x67d8cd] },
  { label: "밝은 청록 · 교체 패널", pattern: 5, colors: [0x67ddc9,0x126663,0x16444d,0x296960,0x15383e,0xcffff1,0xffe29b,0x356a60,0xa8f0de] },
  { label: "진한 청록 · 교체 패널", pattern: 5, colors: [0x21655e,0x55d0ae,0x153c3c,0x2d5354,0x112e34,0xaffffa,0xe6ff96,0x36565a,0x78c9b3] },
  { label: "연한 청록 · 교체 패널", pattern: 5, colors: [0x31c1ba,0x154a51,0x144354,0x256179,0x172f43,0xbefff0,0xffd3ab,0x376069,0x84ece4] },
  { label: "연두 · 더블 스트라이프", pattern: 3, colors: [0xd0ec55,0x537627,0x3c4d21,0x526337,0x263927,0xf1ffc9,0xbef169,0x5c6f40,0xf1f8a4] },
  { label: "주황 · 더블 스트라이프", pattern: 3, colors: [0xc0781f,0xffd487,0x53351e,0x71502d,0x35291f,0xffecbd,0xffad58,0x725238,0xeab068] },
  { label: "연한 자주 · 교체 패널", pattern: 5, colors: [0xe992cf,0x9a3d83,0x573555,0x795271,0x3d2549,0xffe5fa,0xffc5ed,0x7b5473,0xf9c2e8] },
  { label: "진한 자주 · 교체 패널", pattern: 5, colors: [0x9a3a86,0xffaadc,0x50244e,0x744167,0x38213e,0xffdaf3,0xffbedb,0x76526f,0xe989c1] },
  { label: "진한 파랑 · 더블 스트라이프", pattern: 3, colors: [0x5846c6,0xc1b7ff,0x332c60,0x48437d,0x252447,0xd4e9ff,0x92dcff,0x514b80,0xa698f0] },
  { label: "연한 파랑 · 더블 스트라이프", pattern: 3, colors: [0x9788f5,0x4737a9,0x383066,0x5b5186,0x2c2952,0xe9e7ff,0x9ef8fc,0x675d91,0xd2c9ff] },
  { label: "진한 보라 · 먼지", pattern: 4, colors: [0x692d91,0xd4a0ec,0x3c2648,0x573763,0x2b2038,0xf8d6ff,0xffc49c,0x61476b,0xbd7bdb] },
  { label: "연한 보라 · 먼지", pattern: 4, colors: [0xb16acb,0x592577,0x49294f,0x684174,0x312337,0xf5ddff,0xffe0a1,0x735582,0xe5adf4] },
  { label: "진한 초록 · 먼지", pattern: 4, colors: [0x17854c,0xa4ec9a,0x25452d,0x365f42,0x152f27,0xe0ffc6,0xffcfb9,0x466752,0x76c585] },
  { label: "연한 초록 · 먼지", pattern: 4, colors: [0x74ce7b,0x24643b,0x244c32,0x437754,0x193629,0xe8ffdb,0xffc7a3,0x577452,0xb8efad] },
  { label: "하늘 · 마모 도장", pattern: 1, colors: [0x43addc,0x16475d,0x183b53,0x335b72,0x142c42,0xd8f6ff,0x96ecff,0x3e6070,0xa3e1fa] },
  { label: "진한 살구 · 비늘 무늬", pattern: 6, colors: [0xffad8b,0x9d4e39,0x663d39,0x85534d,0x44272b,0xfff0cb,0xffcf84,0x89574c,0xffd4b7] },
  { label: "빨강 · 마모 도장", pattern: 1, colors: [0xa85847,0xffc0a3,0x513737,0x744e4d,0x3e292e,0xffe3d4,0xffa59a,0x76524e,0xe9a289] },
  { label: "분홍 · 교체 패널", pattern: 5, colors: [0xff866b,0xffedce,0x62352e,0x965246,0x3f2932,0xffe7b4,0xffcc91,0x87504b,0xffb599] },
  { label: "연한 살구 · 비늘 무늬", pattern: 6, colors: [0xffdec4,0xbf644c,0x6c463d,0x9a6557,0x50383b,0xfff4cf,0xf8b969,0xa4755d,0xffeed5] },
  { label: "빨강 · 더블 스트라이프", pattern: 3, colors: [0xd9715d,0xffc49d,0x643e41,0x8b5c52,0x47313e,0xffead3,0xffb2a1,0x875c5c,0xf5a689] },
];

// 프로필 기본 아바타. 캠프에서 걷는 작은 로봇 모양(lab/home-design/buildings.svg의 #robot)에 몸·머리 색만 바꿔 보여 줌
// 배경은 내 로봇 아바타와 같은 초록 틀을 쓰므로 색이 없음. 번호가 저장에 쓰이므로 순서를 바꾸거나 중간에 끼워 넣지 않음
// 첫 번째는 아바타를 고르지 않았을 때 보이는 기본 모양(캠프에서 로딩 중에 보이는 로봇과 같은 색)임
const avatarPresets = [
  { label: "민트", body: "#afcdb0" },
  { label: "주황", body: "#ee7847" },
  { label: "노랑", body: "#efb744" },
  { label: "빨강", body: "#e94c4e" },
  { label: "파랑", body: "#4269d4" },
  { label: "하양", body: "#f1f3fa" },
  { label: "보라", body: "#9b86d6" },
  { label: "분홍", body: "#f0a6b8" },
  { label: "연두", body: "#a6d65a" },
  { label: "모래", body: "#d5b780" },
  // 10번부터는 얼굴만 있는 둥근 로봇 아이콘(face). 배경 그라데이션(위, 아래), 로봇 색, 얼굴 창 색
  { kind: "face", label: "얼굴 민트", bg: ["#62896d", "#284d3b"], body: "#ecf0cd", visor: "#203b2e" },
  { kind: "face", label: "얼굴 노랑", bg: ["#f2c94c", "#c98d1a"], body: "#3b2a10", visor: "#f6dc8a" },
  { kind: "face", label: "얼굴 하늘", bg: ["#7cc6e8", "#3a7ca8"], body: "#0f2b3d", visor: "#bfe6f7" },
  { kind: "face", label: "얼굴 보라", bg: ["#9b86d6", "#5a47a0"], body: "#f1ecff", visor: "#3b2d73" },
  { kind: "face", label: "얼굴 분홍", bg: ["#f0a6b8", "#c25a78"], body: "#4a1626", visor: "#fbd6e0" },
  { kind: "face", label: "얼굴 빨강", bg: ["#e0605a", "#9c2f2f"], body: "#fff0ea", visor: "#6e1f1f" },
  { kind: "face", label: "얼굴 파랑", bg: ["#4a73d6", "#25408f"], body: "#eef3ff", visor: "#1b2f69" },
  { kind: "face", label: "얼굴 연두", bg: ["#a6d65a", "#5d9a2a"], body: "#17300d", visor: "#d9f0a8" },
  { kind: "face", label: "얼굴 회색", bg: ["#9aa7a0", "#56635c"], body: "#f4f8ef", visor: "#2f3a35" },
  { kind: "face", label: "얼굴 검정", bg: ["#3a4742", "#14201b"], body: "#ffaa4c", visor: "#0d1612" }
];

// 프로필 아바타 칸 배경. 저장에는 번호만 쓰이므로 순서를 바꾸거나 중간에 끼우지 않고 뒤에만 추가함
// 0번은 기본 배경(스타일을 덮어쓰지 않음)이라 css가 비어 있음. 아바타 그림은 투명 배경이라 이 색이 비침
const profileBackgrounds = [
  { label: "기본", css: "" },
  { label: "숲", css: "linear-gradient(155deg, #3f7a5c, #1b3d2f)" },
  { label: "노을", css: "linear-gradient(155deg, #ffb870, #c45a3a)" },
  { label: "바다", css: "linear-gradient(155deg, #4aa3d6, #1f4f8f)" },
  { label: "보라", css: "linear-gradient(155deg, #9a7be0, #4a2f8f)" },
  { label: "분홍", css: "linear-gradient(155deg, #f08ab0, #b04a78)" },
  { label: "황금", css: "linear-gradient(155deg, #f5d36a, #b8862a)" },
  { label: "밤하늘", css: "radial-gradient(circle at 30% 20%, #3a4a8a, #0d1230 75%)" },
  { label: "회색", css: "linear-gradient(155deg, #8d9a94, #4a5650)" },
  { label: "검정", css: "linear-gradient(155deg, #2e3a35, #0c1411)" }
];

// 프로필 아바타 칸 테두리. 번호 저장 규칙은 배경과 같음(앞의 번호는 바꾸지 않고 뒤에만 추가함). 0번은 기본 테두리(스타일을 덮어쓰지 않음)
//   border: 테두리 굵기·모양·색. ring이 있으면 색은 투명으로 두고 ring 그림이 테두리 자리에 보임
//   ring: 그라데이션 테두리용 배경(border-box에 깔림). glow: 바깥 빛·겹 링용 box-shadow
const profileFrames = [
  { label: "기본", border: "", ring: "", glow: "" },
  { label: "주황", border: "3px solid #ffaa4c", ring: "", glow: "" },
  { label: "하양", border: "3px solid #f4f8ef", ring: "", glow: "" },
  { label: "민트", border: "3px solid #5ce6b5", ring: "", glow: "0 0 8px #5ce6b599" },
  { label: "금색", border: "3px solid #f5d36a", ring: "", glow: "0 0 8px #f5d36a99" },
  { label: "빨강", border: "3px solid #e0605a", ring: "", glow: "" },
  { label: "이중", border: "5px double #ffaa4c", ring: "", glow: "" },
  { label: "점선", border: "3px dashed #f4f8ef", ring: "", glow: "" },
  { label: "금장", border: "5px ridge #d9a93a", ring: "", glow: "0 0 6px #d9a93a80" },
  { label: "은장", border: "5px groove #c7d0cc", ring: "", glow: "0 0 6px #c7d0cc66" },
  { label: "황금빛", border: "4px solid transparent", ring: "linear-gradient(135deg, #fff3b0, #e0a82e 45%, #8a5a12 55%, #ffe58a)", glow: "0 0 8px #e0a82e80" },
  { label: "무지개", border: "4px solid transparent", ring: "conic-gradient(#ff5a5a, #ffb84a, #f2e64a, #5be37a, #4ac3ff, #8a6bff, #ff5ad0, #ff5a5a)", glow: "" },
  { label: "노을", border: "4px solid transparent", ring: "linear-gradient(160deg, #ffd36e, #ff7a59 50%, #8a4adf)", glow: "" },
  { label: "오로라", border: "4px solid transparent", ring: "linear-gradient(200deg, #5cf2c0, #4aa3ff 50%, #b06bff)", glow: "0 0 8px #5cf2c066" },
  { label: "네온 파랑", border: "2px solid #7fe9ff", ring: "", glow: "0 0 5px #4ad6ff, 0 0 12px #4ad6ff, inset 0 0 6px #4ad6ff99" },
  { label: "네온 분홍", border: "2px solid #ffa0e0", ring: "", glow: "0 0 5px #ff5ad0, 0 0 12px #ff5ad0, inset 0 0 6px #ff5ad099" },
  { label: "메달", border: "3px solid #f5d36a", ring: "", glow: "0 0 0 2px #2a1a08, 0 0 0 3px #f5d36a" },
  // 아래부터는 액자 장식 테두리. deco의 corner·edge는 12x12 칸 안에 그린 SVG 조각이고 home-lab-profile.js가 36x36 그림 한 장으로 조립함
  //   corner: 왼쪽 위 모서리 조각(나머지 모서리는 뒤집어 씀). edge: 위쪽 가장자리 한 칸(y 0이 바깥쪽, y 12가 안쪽). 나머지 변은 돌려 씀
  { label: "볼트 판", border: "", ring: "", glow: "", deco: {
    corner: '<rect width="12" height="12" fill="#8d99a3"/><rect width="12" height="2" fill="#d5dde2"/><rect width="2" height="12" fill="#d5dde2"/><circle cx="6" cy="6" r="3" fill="#5a666e" stroke="#e8eef1" stroke-width="1"/><path d="M4.5 7.5l3-3" stroke="#e8eef1" stroke-width="1"/>',
    edge: '<rect width="12" height="12" fill="#8d99a3"/><rect width="12" height="2" fill="#d5dde2"/><rect y="10" width="12" height="2" fill="#4a555d"/>' } },
  { label: "경고", border: "", ring: "", glow: "", deco: {
    corner: '<rect width="12" height="12" fill="#f2c230"/><rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="#1b1b1b" stroke-width="2"/>',
    edge: '<rect width="12" height="12" fill="#f2c230"/><path d="M-1 12L5 0h4L3 12zM7 12L13 0h-1l-6 12z" fill="#1b1b1b"/>' } },
  { label: "톱니바퀴", border: "", ring: "", glow: "", deco: {
    corner: '<rect width="12" height="12" fill="#3a4046"/><circle cx="6" cy="6" r="4.6" fill="#ffaa4c"/><circle cx="6" cy="6" r="1.8" fill="#3a4046"/>',
    edge: '<rect width="12" height="12" fill="#3a4046"/><rect x="2" y="1" width="8" height="5" fill="#ffaa4c"/><rect y="9" width="12" height="3" fill="#2a3035"/>' } },
  { label: "회로", border: "", ring: "", glow: "", deco: {
    corner: '<rect width="12" height="12" fill="#0f3b2e"/><circle cx="6" cy="6" r="3" fill="#0f3b2e" stroke="#5cf2c0" stroke-width="1.4"/><circle cx="6" cy="6" r="1" fill="#5cf2c0"/>',
    edge: '<rect width="12" height="12" fill="#0f3b2e"/><path d="M0 4h5l2 4h5" fill="none" stroke="#5cf2c0" stroke-width="1.3"/><circle cx="7" cy="8" r="1.2" fill="#5cf2c0"/>' } },
  { label: "용수철", border: "", ring: "", glow: "", deco: {
    corner: '<rect width="12" height="12" fill="#2e3b36"/><rect x="2" y="2" width="8" height="8" rx="2" fill="#9ff0cf"/><rect x="4" y="4" width="4" height="4" rx="1" fill="#2e3b36"/>',
    edge: '<rect width="12" height="12" fill="#2e3b36"/><path d="M0 6L3 1.5 6 10.5 9 1.5 12 6" fill="none" stroke="#9ff0cf" stroke-width="2" stroke-linejoin="round"/>' } },
  { label: "배터리", border: "", ring: "", glow: "", deco: {
    corner: '<rect width="12" height="12" fill="#1a2b22"/><rect x="2" y="2" width="8" height="8" rx="1.5" fill="#f2c230"/><path d="M6 4v4M4 6h4" stroke="#1a2b22" stroke-width="1.4"/>',
    edge: '<rect width="12" height="12" fill="#1a2b22"/><rect x="1" y="2" width="10" height="8" rx="1.5" fill="#5be37a"/><rect x="1" y="2" width="10" height="3" rx="1.5" fill="#9bf5b2"/>' } },
  { label: "원자", border: "", ring: "", glow: "", deco: {
    corner: '<rect width="12" height="12" fill="#14203a"/><circle cx="6" cy="6" r="4.8" fill="none" stroke="#8ab4ff" stroke-width="1"/><circle cx="6" cy="6" r="2.6" fill="#ffb84a"/>',
    edge: '<rect width="12" height="12" fill="#14203a"/><ellipse cx="6" cy="6" rx="6.5" ry="3" fill="none" stroke="#8ab4ff" stroke-width="1"/><circle cx="10" cy="4.5" r="1.4" fill="#ffb84a"/>' } }
];
