// 부품 얻기 화면에 풍선 뷰를 등록함.
(() => {
  "use strict";

  const views = new WeakMap();
  const svgNamespace = "http://www.w3.org/2000/svg";
  const centerX = 160;
  const centerY = 96;
  const crateY = 213;
  const nozzleY = 72;
  // 최소 상태에서 한 변을 약 2/3로 표시하고 최대 상태에서 약 1.2배로 표시함.
  const minScale = .64;
  const maxScale = 1.23;

  /** 정적인 SVG 속성을 설정하고 부모에 붙임. */
  function add(parent, tag, attrs = {}) {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    parent?.append(node);
    return node;
  }

  /** 풍선 본체와 매듭, 터질 때 나갈 조각을 같은 중심점에 배치함. */
  function createView() {
    const root = add(null, "svg", { class: "balloon-root", viewBox: "0 0 320 260" });
    root.dataset.view = "balloon";

    const anchor = add(root, "g", { transform: `translate(${centerX} ${centerY})` });
    const size = add(anchor, "g", { class: "balloon-size" });
    const skin = add(size, "g", { class: "balloon-skin" });
    add(skin, "path", {
      class: "balloon-shell",
      d: "M0 -65 C44 -65 67 -36 62 -1 C57 30 29 48 10 62 Q0 71 -10 62 C-29 48 -57 30 -62 -1 C-67 -36 -44 -65 0 -65 Z",
    });
    add(skin, "path", { class: "balloon-glint", d: "M-45 -25 Q-39 -47 -16 -51" });
    add(skin, "path", { class: "balloon-nozzle", d: "M-4 65 H4 L11 78 Q0 82 -11 78 Z M-11 78 Q0 76 11 78" });
    add(skin, "path", {
      class: "balloon-knot",
      d: "M-7 70 Q0 73 7 70 M0 71 C-26 69 -18 55 0 71 C18 55 26 69 0 71 L-9 88 M0 71 L8 85",
    });

    const pop = add(size, "g", { class: "balloon-pop" });
    add(pop, "circle", { class: "balloon-ring", r: 36 });
    // 길이와 방향을 달리해 터진 조각이 원 테두리 하나처럼 움직이지 않게 함.
    const angles = [-158, -117, -75, -34, 13, 65, 112, 153];
    for (const [index, angle] of angles.entries()) {
      const direction = add(pop, "g", { transform: `rotate(${angle})` });
      const fragment = add(direction, "path", {
        class: "balloon-fragment",
        d: index % 2 ? "M-8 -26 Q-1 -32 6 -27 L2 -16 Z" : "M-6 -25 L5 -33 L9 -24 L0 -15 Z",
      });
      fragment.style.setProperty("--balloon-fragment-distance", `${38 + index % 3 * 12}px`);
    }

    const slot = add(root, "text", { class: "balloon-slot", x: centerX, y: centerY + 5 });
    const crates = add(root, "g", { class: "balloon-crates" });
    const count = add(root, "text", { class: "balloon-count", x: centerX, y: 247 });
    return { root, skin, slot, crates, count };
  }

  /** 얻을 상자를 가운데로 모아 놓고 각 상자의 낙하 시작점을 설정함. */
  function updateCrates(crates, size) {
    while (crates.childElementCount > size) crates.lastElementChild.remove();
    while (crates.childElementCount < size) {
      const position = add(crates, "g");
      const crate = add(position, "g", { class: "balloon-crate" });
      add(crate, "path", { class: "balloon-crate-shell", d: "M-12 -6 L-9 -11 H9 L12 -6 V10 H-12 Z" });
      add(crate, "path", { class: "balloon-crate-seam", d: "M-12 -6 H12 M0 -5 v6" });
    }
    // 6개까지 32 SVG 단위 간격을 두고, 더 많으면 같은 영역에 맞춰 간격을 줄임.
    const spacing = Math.min(32, 180 / Math.max(1, size - 1));
    for (let index = 0; index < size; index++) {
      const offset = (index - (size - 1) / 2) * spacing;
      const position = crates.children[index];
      position.setAttribute("transform", `translate(${centerX + offset} ${crateY})`);
      position.style.setProperty("--balloon-crate-pull", `${-offset * .81}px`);
      position.style.setProperty("--balloon-crate-delay", `${Math.min(index, 5) * 26}ms`);
    }
  }

  /** 크기와 표면색, 부위와 상자 수를 맞추고 단계별 연출을 적용함. */
  function render(stage, run, info) {
    let view = stage.firstElementChild?.dataset.view === "balloon" && views.get(stage.firstElementChild);
    if (!view) {
      view = createView();
      views.set(view.root, view);
      stage.replaceChildren(view.root);
    }
    const { root, skin, slot, crates, count } = view;
    const fullness = run.size / info.maxSteps;
    const scale = minScale + (maxScale - minScale) * fullness;
    root.style.setProperty("--balloon-scale", scale);
    root.style.setProperty("--balloon-pale", `${fullness * 100}%`);
    root.style.setProperty("--balloon-drop-start", `${centerY + nozzleY * scale - crateY}px`);
    root.dataset.tight = String(fullness >= .8);
    root.dataset.ending = info.ending ?? "";
    slot.textContent = info.slotLabels[run.slot];
    count.textContent = `상자 ${run.crates ?? 0}개`;
    updateCrates(crates, run.crates ?? 0);

    if (root.dataset.event === "grow" && info.event === "grow") {
      root.dataset.event = "";
      skin.getBoundingClientRect();
    }
    root.dataset.event = info.ending ? "" : info.event ?? "";
  }

  window.PhynicsThemeViews = window.PhynicsThemeViews || {};
  window.PhynicsThemeViews.balloon = { render };
})();
