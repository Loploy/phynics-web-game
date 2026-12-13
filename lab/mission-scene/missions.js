"use strict";

// 좌표 원점은 배경 왼쪽 위임. 로봇은 발밑, 구조 대상은 중심 좌표를 사용함.
const missionScenes = {
  apartment: {
    title: "아파트 4층 아기 구조",
    brief: "엘리베이터가 멈췄어요. 계단을 올라 아기를 1층으로 데려오세요.",
    backdrop: "apartment.png", size: [360, 350], roverWidth: 77,
    subject: { image: "infant.png", label: "포대기에 싸인 아기", width: 20, handOffset: [16, -29] },
    equipment: {
      label: "구조용 운반 받침대", onLabel: "받침대 있음", offLabel: "받침대 없음",
      slot: "right-shoulder", part: "rescue-cradle",
    },
    marks: { ground: [86, 310], second: [252, 250], third: [86, 190], fourth: [252, 130],
      window: [275, 115], slip: [172, 159], dropped: [151, 300] },
    initial: { rover: "ground", subject: "window", caption: "로봇이 1층 계단 앞에서 기다리고 있어요." },
    // 각 단계의 경로는 직전 위치에서 이어짐. hand는 이동 중에도 로봇 기준점을 따라감.
    steps: [
      { label: "계단 오르기", caption: "로봇이 4층으로 올라가요.", ms: 3300,
        motion: "walk", rover: ["second", "third", "fourth"] },
      { label: "구조 시도", caption: "창가의 아기에게 팔을 뻗어요.", ms: 1150,
        motion: "grab", subject: ["hand"] },
    ],
    endings: [
      { when: { slot: "right-shoulder", part: "rescue-cradle" }, steps: [
        { label: "안전 운반", caption: "받침대에 아기를 안고 계단을 내려가요.", ms: 3600,
          motion: "walk", rover: ["third", "second", "ground"] },
      ], result: { label: "구조 성공", caption: "아기와 로봇이 함께 1층에 도착했어요." } },
      { steps: [
        { label: "계단 내려가기", caption: "받침대 없이 아기를 안고 출발해요.", ms: 650,
          motion: "walk", rover: ["slip"] },
        { label: "운반 실패", caption: "아기가 팔에서 미끄러져 아래로 떨어져요.", ms: 950,
          subject: ["dropped"], easing: "fall", spin: 160 },
        { label: "빈손 복귀", caption: "로봇이 빈손으로 남은 계단을 내려가요.", ms: 2800,
          motion: "walk", rover: ["third", "second", "ground"] },
      ], result: { label: "구조 실패", caption: "로봇만 빈손으로 1층에 돌아왔어요." } },
    ],
  },
};
