const robotSetSkinFamilies = {
  rescue: "구조", detection: "탐지", airflow: "송풍", delivery: "배달", companion: "동행",
  dialogue: "대화", survey: "정찰", climbing: "등반", watering: "급수", fun: "재미용",
};

// 일반 스킨 10~31번은 src/catalog.js의 skinPalettes에 들어 있음. 전시 페이지는 그대로 사용함.


// 카드의 시작 색 견본 번호임. 대응 항목이 없는 카드는 기본 스킨 0번으로 시작함.
const sampleSkinFor = new Map([
  ["cave-rescue", 10],
  ["rubble-rescue", 11],
  ["tidal-recovery", 12],
  ["mudflat-search", 13],
  ["pool-diver", 14],
  ["clip-cart", 15],
  ["school-post", 16],
  ["walking-post", 17],
  ["study-cat", 18],
  ["quiet-guide", 19],
  ["bench-fan", 20],
  ["fan-glider", 21],
  ["magnet-climber", 22],
  ["suction-rescue", 23],
  ["flower-tender", 24],
  ["pot-tender", 25],
  ["treetop-survey", 26],
  ["rex-snack", 27],
  ["tin-applause", 28],
  ["vending-sold-out", 29],
  ["brachio-king", 30],
  ["capsule-spring", 31],
]);
