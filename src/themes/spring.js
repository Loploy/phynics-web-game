// 부품 얻기 화면에 용수철 뷰를 등록함.
(() => {
  "use strict";

  const views = new WeakMap();
  const svgNamespace = "http://www.w3.org/2000/svg";
  const gradeColors = {
    common: "var(--grade-common)",
    fine: "var(--grade-fine)",
    rare: "var(--grade-rare)",
    legend: "var(--grade-legend)",
  };
  // 코일 8바퀴를 72 SVG 단위에 배치하고 최대 단계에서 길이를 두 배로 늘림.
  const turnHeight = 9;
  const halfTurns = 4;
  const restLength = 2 * halfTurns * turnHeight;
  const ballColumns = [0, -32, 32];
  // 놀이판 중심에서부터 공마다 다른 방향으로 튀어 오르는 거리임.
  const flightOffsets = [-58, -100, 98, 53, -72, 74];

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
      path += ` C-35 ${y - 1} -34 ${y + 5} -5 ${y + 5} S35 ${y + 9} 0 ${y + 9}`;
    }
    return path;
  }

  /** 고정대, 코일, 바구니와 늘어난 길이를 보여 주는 눈금을 만듦. */
  function createView() {
    const root = add(null, "svg", { class: "spring-root", viewBox: "0 0 320 260" });
    root.dataset.view = "spring";

    add(root, "path", { class: "spring-rail", d: "M244 105 V177" });
    const ticks = add(root, "g");
    add(root, "path", { class: "spring-needle", d: "M234 105 l-7 -4 v8 Z" });

    add(root, "path", { class: "spring-bracket", d: "M112 17 H208 V25 H175 L169 33 H151 L145 25 H112 Z" });
    add(root, "path", { class: "spring-bolts", d: "M121 21 h7 m64 0 h7" });
    const anchor = add(root, "g", { transform: "translate(160 33)" });
    const stretch = add(anchor, "g", { class: "spring-stretch" });
    const upper = add(stretch, "g", { class: "spring-upper" });
    add(upper, "path", { class: "spring-coil", d: coilPath() });
    const mid = add(stretch, "g", { transform: `translate(0 ${halfTurns * turnHeight})` });
    const lower = add(mid, "g", { class: "spring-lower" });
    add(lower, "path", { class: "spring-coil", d: coilPath() });

    const dock = add(root, "g", { transform: `translate(160 ${33 + restLength})` });
    const tray = add(dock, "g", { class: "spring-tray" });
    const basket = add(tray, "g", { class: "spring-basket" });
    add(basket, "path", { class: "spring-hanger", d: "M-54 23 L-6 6 Q0 4 0 0 Q0 4 6 6 L54 23" });
    add(basket, "path", { class: "spring-tray-back", d: "M-58 21 H58 L49 40 H-49 Z" });
    const balls = add(basket, "g");
    add(basket, "path", { class: "spring-tray-rim", d: "M-58 32 H58 L49 43 H-49 Z" });
    add(basket, "path", { class: "spring-bolts", d: "M-44 37 h7 m74 0 h7" });
    return { root, ticks, basket, balls };
  }

  /** 바닥 줄부터 등급 글자가 보이는 공을 쌓고, 새 공에는 낙하 모션을 붙임. */
  function updateBalls(balls, run, info) {
    for (let i = balls.childElementCount - 1; i >= run.balls.length; i--) {
      balls.lastElementChild.remove();
    }
    for (const [index, grade] of run.balls.entries()) {
      const x = ballColumns[index % ballColumns.length];
      const y = 18 - 29 * Math.floor(index / ballColumns.length);
      let position = balls.children[index];
      if (!position) {
        position = add(balls, "g", { transform: `translate(${x} ${y})` });
        const flight = add(position, "g", { class: "spring-ball-flight" });
        flight.style.setProperty("--spring-drift", `${flightOffsets[index] ?? x}px`);
        const arrives = info.event === "ball" && !info.ending && index === run.balls.length - 1;
        const ball = add(flight, "g", { class: arrives ? "spring-ball-new" : "spring-ball" });
        add(ball, "circle", { class: "spring-ball-shell", r: 14 });
        add(ball, "path", { class: "spring-ball-glint", d: "M-9 -8 Q-5 -12 1 -11" });
        add(ball, "text", { class: "spring-ball-label", y: 4 });
      }
      position.style.setProperty("--spring-ball-color", gradeColors[grade]);
      position.querySelector("text").textContent = info.gradeLabels[grade];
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
    const travel = stretch * restLength;
    root.style.setProperty("--spring-stretch", stretch);
    root.style.setProperty("--spring-travel", `${travel}px`);
    root.style.setProperty("--spring-tension", `${stretch ** 2 * 100}%`);
    root.style.setProperty("--spring-flight", `${54 + travel * .25}px`);
    root.dataset.ending = info.ending ?? "";

    if (ticks.childElementCount !== info.maxSteps + 1) {
      ticks.replaceChildren();
      for (let step = 0; step <= info.maxSteps; step++) {
        add(ticks, "circle", { class: "spring-tick", cx: 244, cy: 105 + step * restLength / info.maxSteps, r: 2.6 });
      }
    }
    for (let step = 0; step < ticks.childElementCount; step++) {
      ticks.children[step].classList.toggle("spring-tick-filled", step <= info.steps);
    }
    updateBalls(balls, run, info);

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
