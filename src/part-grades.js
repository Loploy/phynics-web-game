/**
 * 부품 등급 설정
 * 등급 이름, 부품별 등급 배정, 등급 무작위 가중치를 한 곳에서 관리함
 * 브라우저에서는 PhynicsGrades, Node.js에서는 module.exports로 사용
 *
 * 부품 등급 배정은 docs/features/balance.md의 "현재 부품 70종 임시 배정" 표와 같음
 * 목록·등급이 확정되면 이 파일만 수정함. 등급은 획득 희소성이며 성능과 무관함
 * 사용처: acquire-rules.js(뽑기), acquire.js(등급 표시), test/part-grades.test.cjs
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PhynicsGrades = api;
})(globalThis, function () {
  "use strict";

  // 등급 ID 목록. 낮은 등급 → 높은 등급 순서이며, 배터리 등급이 오르는 방향도 이 순서를 따름.
  // 순서를 바꾸거나 등급을 추가하면 balance-config.js의 4칸짜리 가중치 표도 함께 맞춰야 함.
  const gradeIds = ["common", "fine", "rare", "legend"];
  const gradeLabels = { common: "일반", fine: "고급", rare: "희귀", legend: "전설" };

  // 부위 이름. 키는 catalog.js 부품의 fits 값과 같고, 화면의 분류 이름으로 표시됨.
  const slotIds = ["body", "neck", "shoulder", "hip", "back", "ornament"];
  const slotLabels = { body: "몸통", neck: "머리", shoulder: "팔·장비", hip: "이동장치", back: "보조장비", ornament: "장식" };

  // 상자에서 등급을 뽑을 때의 가중치(합 100 기준 확률).
  // 일반 60 / 고급 25 / 희귀 12 / 전설 3 → 전설은 약 3%. 숫자를 바꾸면 희귀한 부품이 나오는 빈도가 달라짐.
  const gradeDrawWeights = { common: 60, fine: 25, rare: 12, legend: 3 };

  // 부품 ID를 등급별로 나열함. 등급은 얻기 어려운 정도일 뿐 성능과 무관함.
  // 부품을 다른 등급으로 옮기려면 ID를 그 줄로 옮김. 모든 부품이 정확히 한 번씩만 나와야 함(테스트가 검사함).
  // 새 부품을 catalog.js에 추가하면 여기에도 반드시 등급을 배정해야 함.
  const gradeParts = {
    // 일반 16종
    common: [
      "torso", "head", "arm", "leg", "wheel",
      "robot-arm", "low-body", "rescue-cradle", "thermal", "tin-body",
      "sign-head", "carrier-pack", "bent-antenna", "flag", "stub-tail",
      "name-tag",
    ],
    // 고급 28종
    fine: [
      "scout-head", "wide-track", "heavy", "sealed", "claw",
      "sensor", "terrain", "quiet", "airflow", "camera-light",
      "fluid-pump", "survey-body", "loader-body", "searchlight-head", "cyclops-head",
      "traffic-head", "soft-grip", "suction-arm", "rex-arm", "brachio-arm",
      "spring-leg", "mono-wheel", "chute-pack", "rear-camera", "speaker-pack",
      "crown", "beacon", "brachio-tail",
    ],
    // 희귀 22종
    rare: [
      "guide-head", "drone", "companion", "lidar", "conversation",
      "underwater", "magnet-drive", "capsule-body", "vending-body", "rex-body",
      "brachio-body", "crt-head", "mole-head", "brachio-head", "loader-arm",
      "clap-arm", "rex-leg", "brachio-leg", "drone-pack", "solar-pack",
      "fish-charm", "rex-tail",
    ],
    // 전설 4종
    legend: [
      "spider", "propeller", "rex-head", "crane-arm",
    ],
  };

  /** 부품 ID에서 등급 ID를 찾기 위한 표 */
  const partGrades = {};
  for (const [grade, ids] of Object.entries(gradeParts)) {
    for (const id of ids) partGrades[id] = grade;
  }

  return { gradeIds, gradeLabels, slotIds, slotLabels, gradeDrawWeights, gradeParts, partGrades };
});
