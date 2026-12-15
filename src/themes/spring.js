// 부품 얻기 화면에 용수철 뷰를 등록함.
(() => {
  "use strict";

  const views = new WeakMap();
  const svgNamespace = "http://www.w3.org/2000/svg";
  const gradeColors = {
    common: "#cfd6d0",
    fine: "#99d08e",
    rare: "#8cb8f5",
    legend: "#f2c96a",
  };
  // 코일 8바퀴. 대기(0칸)에서는 짧게 모여 있고 11칸에서 trayTravel만큼 늘어남.
  const gradeNames = { common: "일반", fine: "고급", rare: "희귀", legend: "전설" };
  const turnHeight = 5;
  const halfTurns = 4;
  const restLength = 2 * halfTurns * turnHeight;
  const centerX = 190;
  const anchorY = 30;
  const trayRest = anchorY + restLength;
  const trayTravel = 145;
  const ballColumns = [-39, -13, 13, 39];
  // 공마다 다른 방향으로 튀어 오르는 거리임.
  const flightOffsets = [-58, -100, 98, 53, -72, 74, -90, 60, -40, 90, -110];

  /** SVG 요소에 정적인 도형 속성을 설정하고 부모에 붙임. */
  function add(parent, tag, attrs = {}) {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    parent?.append(node);
    return node;
  }

  /** 코일 반쪽을 그림. 같은 감은 수를 유지해 당기면 간격이 벌어짐. */
  function coilPath() {
    let path = "M0 0";
    for (let turn = 0; turn < halfTurns; turn++) {
      const y = turn * turnHeight;
      path += ` C-22 ${y - 1} -22 ${y + 3} -2 ${y + 3} S22 ${y + 4} 0 ${y + turnHeight}`;
    }
    return path;
  }

  /** 유리 장치 틀, 눈금판, 코일, 받침판을 만듦. 용수철은 위 고정점과 받침판에 이어져 있음. */
  function createView() {
    const root = add(null, "svg", { class: "spring-root", viewBox: "0 0 320 312" });
    root.dataset.view = "spring";

    add(root, "rect", { class: "spring-case", x: 30, y: 8, width: 260, height: 242, rx: 22 });
    add(root, "rect", { class: "spring-ruler", x: 40, y: 20, width: 62, height: 218, rx: 12 });
    const label = add(root, "text", { class: "spring-ruler-title", x: 71, y: 40 });
    label.textContent = "칸";
    const ticks = add(root, "g");
    add(root, "path", { class: "spring-rail", d: "M112 26 V236 M268 26 V236" });
    add(root, "path", { class: "spring-needle", d: `M104 ${trayRest} l9 -5 v10 Z` });

    add(root, "rect", { class: "spring-bar", x: 104, y: 14, width: 172, height: 12, rx: 5 });
    add(root, "circle", { class: "spring-dot", cx: 116, cy: 20, r: 2.3 });
    add(root, "circle", { class: "spring-dot", cx: 264, cy: 20, r: 2.3 });
    add(root, "rect", { class: "spring-ground", x: 20, y: 250, width: 280, height: 12, rx: 6 });

    // 시안 하단의 등급 범례. 공은 색으로만 구분하고 이름은 범례에서 보여 줌.
    const legend = add(root, "g", { class: "spring-legend" });
    ["common", "fine", "rare", "legend"].forEach((grade, index) => {
      // 시안(Gemini v2)처럼 등급마다 카드 한 칸. 카드 4개가 장치 폭(30~290)을 채움
      const left = 30 + index * 66;
      add(legend, "rect", { class: "spring-legend-card", x: left, y: 268, width: 62, height: 44, rx: 10 });
      add(legend, "circle", { class: "spring-legend-dot", cx: left + 13, cy: 280, r: 4.5, fill: gradeColors[grade] });
      const name = add(legend, "text", { class: "spring-legend-label", x: left + 22, y: 284 });
      name.textContent = gradeNames[grade];
      // 등급 이름 바로 밑에 다음 탱탱볼의 등급 확률을 표시함. render에서 단계마다 갱신
      const chance = add(legend, "text", { class: "spring-legend-chance", x: left + 31, y: 304 });
      chance.dataset.grade = grade;
    });

    const anchor = add(root, "g", { transform: `translate(${centerX} ${anchorY})` });
    const stretch = add(anchor, "g", { class: "spring-stretch" });
    const upper = add(stretch, "g", { class: "spring-upper" });
    add(upper, "path", { class: "spring-coil", d: coilPath() });
    const mid = add(stretch, "g", { transform: `translate(0 ${halfTurns * turnHeight})` });
    const lower = add(mid, "g", { class: "spring-lower" });
    add(lower, "path", { class: "spring-coil", d: coilPath() });
    // 고정점과 받침판에 닿는 연결 마디
    add(anchor, "rect", { class: "spring-joint", x: -4, y: -6, width: 8, height: 9, rx: 3 });

    const dock = add(root, "g", { transform: `translate(${centerX} ${trayRest})` });
    const tray = add(dock, "g", { class: "spring-tray" });
    const basket = add(tray, "g", { class: "spring-basket" });
    add(basket, "rect", { class: "spring-joint", x: -4, y: -4, width: 8, height: 9, rx: 3 });
    const balls = add(basket, "g");
    add(basket, "rect", { class: "spring-tray-plate", x: -70, y: 0, width: 140, height: 14, rx: 7 });
    add(basket, "rect", { class: "spring-tray-top", x: -62, y: 2, width: 124, height: 2.5, rx: 1.2 });
    return { root, ticks, basket, balls };
  }

  /** 바닥 줄부터 등급 글자가 보이는 공을 쌓고, 새 공에는 낙하 모션을 붙임. */
  function updateBalls(balls, run, info) {
    for (let i = balls.childElementCount - 1; i >= run.balls.length; i--) {
      balls.lastElementChild.remove();
    }
    for (const [index, grade] of run.balls.entries()) {
      const x = ballColumns[index % ballColumns.length];
      const y = -13 - 25 * Math.floor(index / ballColumns.length);
      let position = balls.children[index];
      if (!position) {
        position = add(balls, "g", { transform: `translate(${x} ${y})` });
        const flight = add(position, "g", { class: "spring-ball-flight" });
        flight.style.setProperty("--spring-drift", `${flightOffsets[index] ?? x}px`);
        const arrives = info.event === "ball" && !info.ending && index === run.balls.length - 1;
        const ball = add(flight, "g", { class: arrives ? "spring-ball-new" : "spring-ball" });
        add(ball, "circle", { class: "spring-ball-shell", r: 12 });
        add(ball, "path", { class: "spring-ball-glint", d: "M-7 -6 Q-4 -10 1 -9" });
      }
      position.style.setProperty("--spring-ball-color", gradeColors[grade]);
    }
    if (info.ending || !info.event) {
      for (const ball of balls.querySelectorAll(".spring-ball-new")) ball.classList.remove("spring-ball-new");
    }
  }

  /** 기존 판을 재사용하고 단계에 맞춰 용수철 길이와 공 상태를 갱신함. */
  function render(stage, run, info) {
    let view = stage.firstElementChild?.dataset.view === "spring" && views.get(stage.firstElementChild);
    if (!view) {
      view = createView();
      views.set(view.root, view);
      stage.replaceChildren(view.root);
    }
    const { root, ticks, basket, balls } = view;
    const stretch = info.steps / info.maxSteps;
    const travel = stretch * trayTravel;
    // 코일 길이 배율. 받침판이 travel만큼 내려가므로 코일도 같은 길이만큼 늘어남.
    root.style.setProperty("--spring-stretch", travel / restLength);
    root.style.setProperty("--spring-travel", `${travel}px`);
    root.style.setProperty("--spring-tension", `${stretch ** 2 * 40}%`);
    root.style.setProperty("--spring-flight", `${54 + travel * .25}px`);
    root.dataset.ending = info.ending ?? "";

    if (ticks.childElementCount !== info.maxSteps + 1) {
      ticks.replaceChildren();
      for (let step = 0; step <= info.maxSteps; step++) {
        const y = trayRest + step * trayTravel / info.maxSteps;
        const long = step % 5 === 0;
        const tick = add(ticks, "g", { class: "spring-tick" });
        add(tick, "path", { d: `M${long ? 72 : 78} ${y} H${long ? 92 : 88}` });
        // 칸이 많으면 숫자가 겹치므로 5칸마다만 표시함
        if (info.maxSteps <= 12 || long) {
          const number = add(tick, "text", { x: 58, y: y + 3 });
          number.textContent = String(step);
        }
      }
    }
    for (let step = 0; step < ticks.childElementCount; step++) {
      ticks.children[step].classList.toggle("spring-tick-filled", step <= info.steps);
    }
    updateBalls(balls, run, info);

    // 다음 탱탱볼 등급 확률(성공했을 때 기준): 현재 단계 가중치를 합 100으로 환산. 끝 단계는 표시하지 않음
    const weights = info.balance.ballGradeWeights[info.steps];
    const total = weights?.reduce((sum, weight) => sum + weight, 0);
    for (const chance of root.querySelectorAll(".spring-legend-chance")) {
      const index = info.gradeIds.indexOf(chance.dataset.grade);
      chance.textContent = weights ? Math.round(weights[index] / total * 1000) / 10 + "%" : "";
    }

    // 연속으로 빈 결과가 나와도 바구니 떨림을 처음부터 재생함.
    if (root.dataset.event === "empty") {
      root.dataset.event = "";
      if (info.event === "empty") basket.getBoundingClientRect();
    }
    root.dataset.event = info.ending ? "" : info.event ?? "";
  }

  window.PhynicsThemeViews = window.PhynicsThemeViews || {};
  window.PhynicsThemeViews.spring = { render };
})();
