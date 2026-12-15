// 전시용 기능 해석안임. 게임 부품 설명과 미션 문서를 바탕으로 기능을 연결함.
const robotSetFunctions = {
  lowBody: { name: "낮은 몸", partIds: ["low-body", "survey-body"] },
  light: { name: "전등", partIds: ["scout-head", "searchlight-head", "camera-light"] },
  cradle: { name: "구조용 운반 받침대", partIds: ["rescue-cradle"] },
  wideWheels: { name: "넓은 접지면", partIds: ["wide-track", "terrain"] },
  metalDetection: { name: "금속탐지기", partIds: [], missing: true },
  grip: { name: "회수용 집게", partIds: ["claw", "soft-grip"] },
  hardHead: { name: "단단한 머리", partIds: [], missing: true },
  debrisArm: { name: "잔해 제거 팔", partIds: ["loader-arm", "crane-arm"] },
  humanoidArms: { name: "휴머노이드 팔", partIds: ["arm"], allSlots: ["left-shoulder", "right-shoulder"] },
  humanoidLegs: { name: "휴머노이드 다리", partIds: ["leg"], allSlots: ["left-hip", "right-hip"] },
  lidar: { name: "라이다", partIds: ["lidar"] },
  gyro: { name: "자이로 센서", partIds: [], missing: true },
  // 탐색 카메라에 신호 색을 판별하는 처리를 더하는 전시용 가정임.
  signalDetection: { name: "RGB 신호 감지", partIds: ["scout-head"] },
  // 수중 추진 방식은 몸통과 외부 장비를 함께 밀봉하는 구성을 전제로 함.
  waterproof: { name: "수중 방수", partIds: ["sealed", "underwater"] },
  speaker: { name: "스피커", partIds: ["guide-head", "conversation", "speaker-pack"] },
  voice: { name: "음성 인식", partIds: ["guide-head", "conversation"] },
  temperature: { name: "온도 감지", partIds: ["thermal"] },
  airflow: { name: "송풍", partIds: ["airflow", "propeller"] },
  electromagnet: { name: "전자석", partIds: ["magnet-drive"] },
  gps: { name: "GPS", partIds: [], missing: true },
  fourFootAdhesion: { name: "접착형 네 발", partIds: [], missing: true },
  moisture: { name: "토양 수분 감지", partIds: [], missing: true },
  waterPump: { name: "급수 펌프", partIds: ["fluid-pump"] },
  longArm: { name: "긴 구조 팔", partIds: ["crane-arm"] },
  camera: { name: "카메라", partIds: ["scout-head", "camera-light", "cyclops-head", "rear-camera"] },
  ultrasound: { name: "초음파 센서", partIds: [], missing: true },
  wheels: { name: "바퀴", partIds: ["wheel", "terrain", "quiet", "mono-wheel"] },
  rainCover: { name: "우편물 비 가림", partIds: ["sealed"] },
  dinosaur: { name: "공룡 외형", partIds: ["rex-body", "brachio-body"] },
  applause: { name: "박수", partIds: ["clap-arm"] },
  springStep: { name: "스프링 걸음", partIds: ["spring-leg"] },
  display: { name: "화면 장식", partIds: ["sign-head", "crt-head"] },
};

// 이름으로만 참조하는 모델링 후보임. 기존 부품 ID와 별도로 장착 위치를 기록함.
const robotSetUnmodeledParts = {
  "머리 보호 프레임": { slots: ["ornament"], functions: ["hardHead"] },
  "조명 내장 보호 머리": { slots: ["neck"], functions: ["hardHead", "light"] },
  "등판형 구조 받침대": { slots: ["back"], functions: ["cradle"] },
  "유도 코일 금속탐지기": { slots: ["left-shoulder"], functions: ["metalDetection"] },
  "펄스 유도 금속탐지 팩": { slots: ["back"], functions: ["metalDetection"] },
  "라이다·RGB 탐색 머리": { slots: ["neck"], functions: ["lidar", "signalDetection", "camera"] },
  "GPS·자이로 항법 팩": { slots: ["back"], functions: ["gps", "gyro"] },
  "접이식 우산": { slots: ["ornament"], functions: ["rainCover"] },
  "손잡이형 휴머노이드 팔": { slots: ["left-shoulder", "right-shoulder"], functions: ["humanoidArms"] },
  "자이로 내장 휴머노이드 다리": { slots: ["left-hip", "right-hip"], functions: ["humanoidLegs", "gyro"] },
  "라이다·GPS 길찾기 팩": { slots: ["back"], functions: ["lidar", "gps"] },
  "우편물 방수 덮개": { slots: ["ornament"], functions: ["rainCover"] },
  "초음파 거리 센서": { slots: ["right-shoulder"], functions: ["ultrasound"] },
  "접촉 온도 프로브": { slots: ["left-shoulder"], functions: ["temperature"] },
  "전자석 포집 머리": { slots: ["neck"], functions: ["electromagnet"] },
  "자석 보행 네 발": { slots: ["left-hip", "right-hip"], functions: ["fourFootAdhesion"] },
  "흡착 보행 네 발": { slots: ["left-hip", "right-hip"], functions: ["fourFootAdhesion"] },
  "토양 습도 감지기": { slots: ["left-shoulder"], functions: ["moisture"] },
  "화분 무게 감지 받침대": { slots: ["back"], functions: ["moisture"] },
  "초음파 카메라 머리": { slots: ["neck"], functions: ["ultrasound", "camera"] },
  "다단 신축 구조 팔": { slots: ["right-shoulder"], functions: ["longArm"] },
};

// 쉼표로 구분된 원본의 요구 항목 단위로 셈. 4번의 다리·팔은 두 기능을 모두 요구하는 한 항목임.
const robotSetMissions = [
  { id: 1, name: "동굴에 고립된 강아지 구조", needs: [["lowBody"], ["light"], ["cradle"]] },
  { id: 2, name: "갯벌에 빠진 휴대폰 회수", needs: [["wideWheels"], ["metalDetection"], ["grip"]] },
  { id: 3, name: "무너진 건물 속 사람 구조", needs: [["hardHead"], ["cradle"], ["debrisArm"]] },
  { id: 4, name: "아이의 하원 동행", needs: [["humanoidArms", "humanoidLegs"], ["lidar"], ["gyro"], ["signalDetection"]] },
  { id: 5, name: "수영장에 빠진 반지 회수", needs: [["metalDetection"], ["grip"], ["waterproof"]] },
  { id: 6, name: "공부에 지친 학생과 교감", needs: [["speaker"], ["voice"]] },
  { id: 7, name: "뜨거워진 작업대 식히기", needs: [["temperature"], ["airflow"]] },
  { id: 8, name: "흩어진 금속 클립 모으기", needs: [["metalDetection"], ["electromagnet"]] },
  { id: 9, name: "카페 음료 배달하기", needs: [["gyro"], ["gps"]] },
  { id: 10, name: "축제장 낙엽 모으기", needs: [["airflow"]] },
  { id: 11, name: "철제 벽 꼭대기까지 올라가기", needs: [["fourFootAdhesion"]] },
  { id: 12, name: "화분 자동 급수", needs: [["moisture"]] },
  { id: 13, name: "높은 나무 위 고양이 구조", needs: [["longArm"], ["camera"]] },
  { id: 14, name: "어두운 주차장 빈자리 찾기", needs: [["ultrasound"], ["camera"], ["wheels"]] },
  { id: 15, name: "비 오는 날 우편물 배달", needs: [["rainCover"], ["gps"]] },
];

/** 선택한 기능 목록으로 미션의 요구 항목을 몇 개 충족하는지 셈. */
function countRobotSetNeeds(functions, mission) {
  return mission.needs.filter(group => group.every(id => functions.includes(id))).length;
}
