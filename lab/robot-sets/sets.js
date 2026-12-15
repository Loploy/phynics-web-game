// 카드와 컨셉 선택 메뉴에서 같은 이름을 사용함.
const robotSetConcepts = {
  rescue: "구조",
  detection: "탐지",
  airflow: "송풍",
  delivery: "배달",
  companion: "동행",
  dialogue: "대화",
  survey: "정찰",
  climbing: "등반",
  watering: "급수",
  dinosaur: "공룡",
  appliance: "가전",
  retro: "레트로",
  vehicle: "탈것",
  capsule: "캡슐 뽑기",
};

// 슬롯 이름과 부품 ID는 catalog.js의 장착점과 같음. 이동 장치는 양쪽 골반에 한 쌍으로 적음.
const robotSets = [
  {
    id: "cave-rescue", name: "굴길 구조차", family: "rescue", concepts: ["rescue", "vehicle"],
    slots: {
      body: "low-body", neck: "scout-head", "left-shoulder": "rescue-cradle", "right-shoulder": "loader-arm",
      "left-hip": "wide-track", "right-hip": "wide-track",
    },
    needsModel: ["머리 보호 프레임"],
  },
  {
    id: "rubble-rescue", name: "납작 구조차", family: "rescue", concepts: ["rescue", "vehicle"],
    slots: {
      body: "survey-body", "left-shoulder": "camera-light", "right-shoulder": "crane-arm",
      "left-hip": "terrain", "right-hip": "terrain",
    },
    needsModel: ["조명 내장 보호 머리", "등판형 구조 받침대"],
  },
  {
    id: "tidal-recovery", name: "갯벌 반지꾼", family: "detection", concepts: ["detection", "vehicle"],
    slots: {
      body: "sealed", neck: "scout-head", "right-shoulder": "claw", "left-hip": "wide-track", "right-hip": "wide-track",
    },
    needsModel: ["유도 코일 금속탐지기"],
  },
  {
    id: "mudflat-search", name: "물가 금속 수색차", family: "detection", concepts: ["detection", "vehicle"],
    slots: {
      body: "sealed", neck: "cyclops-head", "left-shoulder": "soft-grip", "right-shoulder": "soft-grip",
      "left-hip": "terrain", "right-hip": "terrain",
    },
    needsModel: ["펄스 유도 금속탐지 팩"],
  },
  {
    id: "pool-diver", name: "잠수 반지꾼", family: "detection", concepts: ["detection"],
    slots: {
      body: "capsule-body", neck: "scout-head", "right-shoulder": "claw", "left-hip": "underwater", "right-hip": "underwater",
    },
    needsModel: ["펄스 유도 금속탐지 팩"],
  },
  {
    id: "clip-cart", name: "클립 청소차", family: "detection", concepts: ["detection", "vehicle"],
    slots: {
      body: "sealed", neck: "searchlight-head", "right-shoulder": "claw", "left-hip": "magnet-drive", "right-hip": "magnet-drive",
    },
    needsModel: ["유도 코일 금속탐지기"],
  },
  {
    id: "school-post", name: "하굣길 우체부", family: "companion", concepts: ["companion", "delivery"],
    slots: { body: "torso", "left-shoulder": "arm", "right-shoulder": "arm", "left-hip": "leg", "right-hip": "leg" },
    needsModel: ["라이다·RGB 탐색 머리", "GPS·자이로 항법 팩", "접이식 우산"],
  },
  {
    id: "walking-post", name: "보폭 맞춤 배달원", family: "delivery", concepts: ["delivery", "companion"],
    slots: { body: "torso", neck: "scout-head" },
    needsModel: ["손잡이형 휴머노이드 팔", "자이로 내장 휴머노이드 다리", "라이다·GPS 길찾기 팩", "우편물 방수 덮개"],
  },
  {
    id: "study-cat", name: "말동무 고양이", family: "dialogue", concepts: ["dialogue", "companion"],
    slots: { body: "companion", neck: "guide-head", "left-hip": "quiet", "right-hip": "quiet", ornament: "stub-tail" },
    needsModel: [],
  },
  {
    id: "quiet-guide", name: "조용한 길동무", family: "dialogue", concepts: ["dialogue", "companion", "survey"],
    slots: {
      body: "capsule-body", neck: "scout-head", "left-shoulder": "conversation",
      "left-hip": "quiet", "right-hip": "quiet", back: "speaker-pack",
    },
    needsModel: ["초음파 거리 센서"],
  },
  {
    id: "bench-fan", name: "바람 정비차", family: "airflow", concepts: ["airflow", "vehicle"],
    slots: {
      body: "low-body", neck: "searchlight-head", "right-shoulder": "airflow",
      "left-hip": "quiet", "right-hip": "quiet", ornament: "beacon",
    },
    needsModel: ["접촉 온도 프로브"],
  },
  {
    id: "fan-glider", name: "작업대 바람새", family: "airflow", concepts: ["airflow", "vehicle"],
    slots: {
      body: "drone", neck: "cyclops-head", "left-shoulder": "thermal",
      "left-hip": "propeller", "right-hip": "propeller", back: "solar-pack",
    },
    needsModel: [],
  },
  {
    id: "magnet-climber", name: "자석 네발 등반차", family: "climbing", concepts: ["climbing", "detection"],
    slots: { body: "loader-body", "right-shoulder": "suction-arm", ornament: "flag" },
    needsModel: ["펄스 유도 금속탐지 팩", "전자석 포집 머리", "자석 보행 네 발"],
  },
  {
    id: "suction-rescue", name: "굴벽 도우미", family: "climbing", concepts: ["climbing", "rescue"],
    slots: { body: "low-body", neck: "scout-head", "left-shoulder": "rescue-cradle", "right-shoulder": "suction-arm" },
    needsModel: ["흡착 보행 네 발"],
  },
  {
    id: "flower-tender", name: "화단 물지기", family: "watering", concepts: ["watering"],
    slots: {
      body: "survey-body", neck: "searchlight-head", "right-shoulder": "fluid-pump",
      "left-hip": "quiet", "right-hip": "quiet", ornament: "name-tag",
    },
    needsModel: ["토양 습도 감지기"],
  },
  {
    id: "pot-tender", name: "화분 돌봄차", family: "watering", concepts: ["watering", "vehicle"],
    slots: { body: "low-body", neck: "cyclops-head", "right-shoulder": "fluid-pump", "left-hip": "wide-track", "right-hip": "wide-track" },
    needsModel: ["화분 무게 감지 받침대"],
  },
  {
    id: "treetop-survey", name: "나무길 정찰차", family: "survey", concepts: ["survey", "rescue", "vehicle"],
    slots: { body: "heavy", "left-hip": "wheel", "right-hip": "wheel", back: "rear-camera" },
    needsModel: ["초음파 카메라 머리", "다단 신축 구조 팔"],
  },
  {
    id: "rex-snack", name: "붕어빵 도둑 티라노", family: "fun", concepts: ["dinosaur", "airflow"],
    slots: {
      body: "rex-body", neck: "rex-head", "left-shoulder": "rex-arm", "right-shoulder": "airflow",
      "left-hip": "rex-leg", "right-hip": "rex-leg", ornament: "fish-charm",
    },
    needsModel: [],
  },
  {
    id: "tin-applause", name: "깡통 박수단장", family: "fun", concepts: ["retro", "airflow"],
    slots: {
      body: "tin-body", neck: "crt-head", "left-shoulder": "clap-arm", "right-shoulder": "clap-arm",
      "left-hip": "propeller", "right-hip": "propeller", ornament: "bent-antenna",
    },
    needsModel: [],
  },
  {
    id: "vending-sold-out", name: "품절 문구만 나오는 자판기", family: "fun", concepts: ["appliance", "airflow"],
    slots: {
      body: "vending-body", neck: "sign-head", "left-shoulder": "thermal", "right-shoulder": "airflow",
      "left-hip": "mono-wheel", "right-hip": "mono-wheel", ornament: "name-tag",
    },
    needsModel: [],
  },
  {
    id: "brachio-king", name: "왕관 쓴 브라키오", family: "fun", concepts: ["dinosaur", "rescue"],
    slots: {
      body: "brachio-body", neck: "brachio-head", "left-shoulder": "brachio-arm", "right-shoulder": "crane-arm",
      "left-hip": "brachio-leg", "right-hip": "brachio-leg", ornament: "crown", back: "rear-camera",
    },
    needsModel: [],
  },
  {
    id: "capsule-spring", name: "뽑기통에서 나온 용수철", family: "fun", concepts: ["capsule", "dialogue"],
    slots: {
      body: "capsule-body", neck: "guide-head", "left-shoulder": "clap-arm", "right-shoulder": "clap-arm",
      "left-hip": "spring-leg", "right-hip": "spring-leg", ornament: "flag",
    },
    needsModel: [],
  },
].map(describeRobotSet);

// 양쪽 슬롯의 같은 부품도 세트 하나에 한 번만 포함함.
const robotSetsByPartId = new Map();
for (const set of robotSets) {
  for (const id of new Set(Object.values(set.slots))) {
    if (!robotSetsByPartId.has(id)) robotSetsByPartId.set(id, []);
    robotSetsByPartId.get(id).push(set);
  }
}

/** 모델 대기 부품 이름을 해당 슬롯에 연결함. */
function getRobotSetModelSlots(set) {
  const slots = {};
  for (const name of set.needsModel) {
    for (const slot of robotSetUnmodeledParts[name].slots) slots[slot] = name;
  }
  return slots;
}

/** 장착 부품을 기능 사전과 대조함. 모델 대기 구성을 포함할 수 있음. */
function getRobotSetFunctions(set, includeUnmodeled = true) {
  const unmodeledSlots = includeUnmodeled ? getRobotSetModelSlots(set) : {};
  const slots = new Set([...Object.keys(set.slots), ...Object.keys(unmodeledSlots)]);
  const functions = [];
  for (const [id, rule] of Object.entries(robotSetFunctions)) {
    const providingSlots = new Set();
    for (const slot of slots) {
      const unmodeled = robotSetUnmodeledParts[unmodeledSlots[slot]];
      if (rule.partIds.includes(set.slots[slot]) || unmodeled?.functions.includes(id)) providingSlots.add(slot);
    }
    if (providingSlots.size && (!rule.allSlots || rule.allSlots.every(slot => providingSlots.has(slot)))) {
      functions.push(id);
    }
  }
  return functions;
}

/** 기능 배열과 모든 요구 항목을 충족하는 미션 번호를 구성에서 도출함. */
function describeRobotSet(set) {
  const functions = getRobotSetFunctions(set);
  const missions = robotSetMissions.filter(matchesMission).map(mission => mission.id);
  return { ...set, functions, missions };

  /** 배점 없이 필요한 항목을 모두 충족하는지 확인함. */
  function matchesMission(mission) {
    return countRobotSetNeeds(functions, mission) === mission.needs.length;
  }
}
