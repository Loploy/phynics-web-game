// 부품 얻기 화면에 배터리 뷰를 등록함.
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

  /** 정적인 SVG 도형을 만들고 부모에 붙임. */
  function add(parent, tag, attrs = {}) {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    parent?.append(node);
    return node;
  }

  /** 뚜껑, 잠금쇠가 있는 상자 아이콘을 그림. */
  function addCrate(parent) {
    add(parent, "rect", { class: "battery-crate-shell", x: -17, y: -12, width: 34, height: 24, rx: 4 });
    add(parent, "path", { class: "battery-crate-seam", d: "M-16 -2 H16" });
    add(parent, "rect", { class: "battery-crate-latch", x: -3, y: -5, width: 6, height: 8, rx: 1 });
  }

  /** 전기 또는 폭발 효과에 쓰는 방사형 스파크를 만듦. */
  function addSparks(parent, x, y, angles) {
    const origin = add(parent, "g", { transform: `translate(${x} ${y})` });
    for (const [index, angle] of angles.entries()) {
      const direction = add(origin, "g", { transform: `rotate(${angle})` });
      const ray = add(direction, "path", { class: "battery-ray", d: "M0 -19 L5 -30 L1 -28 L5 -39" });
      // 스파크를 번갈아 짧게 늦춰 한 번에 같은 모양으로 번쩍이지 않게 함.
      ray.style.setProperty("--battery-ray-delay", `${index % 3 * 19}ms`);
    }
  }

  /** 배터리와 등급 표찰, 종료에 필요한 빛과 연기를 배치함. */
  function createView() {
    const root = add(null, "svg", { class: "battery-root", viewBox: "0 0 320 260" });
    root.dataset.view = "battery";
    add(root, "ellipse", { class: "battery-shadow", cx: 156, cy: 212, rx: 118, ry: 9 });

    const badge = add(root, "g", { class: "battery-badge" });
    add(badge, "rect", { x: 105, y: 15, width: 110, height: 40, rx: 12 });
    const label = add(badge, "text", { x: 160, y: 42 });

    const casing = add(root, "g", { class: "battery-casing" });
    add(casing, "rect", { class: "battery-terminal", x: 267, y: 107, width: 22, height: 47, rx: 6 });
    add(casing, "rect", { class: "battery-body", x: 33, y: 76, width: 239, height: 111, rx: 17 });
    add(casing, "path", { class: "battery-seam", d: "M48 127 H256 M54 106 h12 M238 106 h12 M244 100 v12" });
    const crate = add(casing, "g", { transform: "translate(153 104)" });
    addCrate(crate);
    const cells = add(casing, "g");
    add(casing, "path", { class: "battery-crack", d: "M177 77 l-9 34 12 13 -29 14 11 17 -16 32 M180 124 l17 8 17 -6" });
    add(casing, "rect", { class: "battery-flash", x: 34, y: 77, width: 237, height: 109, rx: 17 });

    add(root, "path", { class: "battery-heat", d: "M64 68 q-8 -7 0 -14 t0 -14 M250 68 q-8 -7 0 -14 t0 -14" });
    const sparks = add(root, "g", { class: "battery-sparks" });
    addSparks(sparks, 55, 83, [-54, -20, 14]);
    addSparks(sparks, 271, 112, [14, 47, 83, 129]);
    const blast = add(root, "g", { class: "battery-blast" });
    addSparks(blast, 154, 130, [-157, -113, -77, -42, -19, 22, 62, 100, 142]);

    const terminal = add(root, "g", { transform: "translate(283 130)" });
    add(terminal, "path", { class: "battery-beam", d: "M0 0 L-112 -88 -75 -91 -39 -61 Z" });
    add(terminal, "circle", { class: "battery-burst", r: 17 });
    const prize = add(terminal, "g", { class: "battery-prize" });
    addCrate(prize);

    const smoke = add(root, "g", { class: "battery-smoke" });
    for (const [x, y, radius, drift] of [[146, 123, 19, -39], [164, 124, 24, -4], [186, 131, 15, 38]]) {
      const puff = add(smoke, "circle", { class: "battery-puff", cx: x, cy: y, r: radius });
      puff.style.setProperty("--battery-smoke-drift", `${drift}px`);
    }
    return { root, label, cells, casing };
  }

  /** 채운 칸과 열기, 등급 색을 갱신하고 같은 이벤트도 다시 재생함. */
  function render(stage, run, info) {
    let view = stage.firstElementChild?.dataset.view === "battery" && views.get(stage.firstElementChild);
    if (!view) {
      view = createView();
      views.set(view.root, view);
      stage.replaceChildren(view.root);
    }
    const { root, label, cells, casing } = view;
    const heat = info.steps / info.maxSteps;
    root.style.setProperty("--battery-grade", gradeColors[run.grade]);
    root.style.setProperty("--battery-heat", `${heat ** 2 * 100}%`);
    root.dataset.hot = String(heat >= .8);
    root.dataset.ending = info.ending ?? "";
    label.textContent = info.gradeLabels[run.grade];

    if (cells.childElementCount !== info.maxSteps) {
      cells.replaceChildren();
      // 칸 사이에 6 SVG 단위(칸이 많으면 2 단위) 간격을 두고 충전 창의 폭을 등분함.
      const cellGap = info.maxSteps > 12 ? 2 : 6;
      const cellWidth = (203 - (info.maxSteps - 1) * cellGap) / info.maxSteps;
      for (let step = 0; step < info.maxSteps; step++) {
        add(cells, "rect", {
          class: "battery-cell", x: 51 + step * (cellWidth + cellGap), y: 139,
          width: cellWidth, height: 31, rx: 5,
        });
      }
    }
    for (let step = 0; step < info.maxSteps; step++) {
      cells.children[step].classList.toggle("battery-cell-filled", step < info.steps);
    }

    if (info.event && root.dataset.event === info.event) {
      root.dataset.event = "";
      casing.getBoundingClientRect();
    }
    root.dataset.event = info.ending ? "" : info.event ?? "";
  }

  window.PhynicsThemeViews = window.PhynicsThemeViews || {};
  window.PhynicsThemeViews.battery = { render };
})();
