/**
 * 용수철 디자인 후보 비교용 하네스
 * 실제 게임(src/acquire.js)과 같은 규칙·확률·호출 방식으로 후보의 spring.js/spring.css를 불러 그림.
 * 주소: index.html?c=<후보 폴더 이름>  (후보 폴더에 spring.js, spring.css가 있어야 함)
 * 후보 목록은 candidates에 폴더 이름을 추가함.
 */
(() => {
  "use strict";

  const candidates = ["current", "claude", "codex", "grok", "gemini"];
  const params = new URLSearchParams(location.search);
  const selected = candidates.includes(params.get("c")) ? params.get("c") : "current";

  const nav = document.querySelector("#candidates");
  for (const name of candidates) {
    const link = document.createElement("a");
    link.href = "?c=" + name;
    link.textContent = name;
    if (name === selected) link.setAttribute("aria-current", "page");
    nav.append(link);
  }

  // 후보 폴더의 파일을 불러옴. current는 지금 게임에 쓰는 파일
  const base = selected === "current" ? "../../src/themes/" : selected + "/";
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = base + "spring.css";
  document.head.append(style);
  const script = document.createElement("script");
  script.src = base + "spring.js";
  script.onload = start;
  document.body.append(script);

  function start() {
    const rules = window.PhynicsAcquire;
    const grades = window.PhynicsGrades;
    const balance = acquireBalance;
    const stage = document.querySelector("#stage");
    const info = document.querySelector("#info");
    const pull = document.querySelector("#pull");
    const collect = document.querySelector("#collect");
    const again = document.querySelector("#again");
    const view = window.PhynicsThemeViews.spring;
    let run = rules.startRun("spring", Math.random);
    let busy = false;

    /** 게임의 draw()와 같은 형식의 context로 후보 뷰를 그림 */
    function draw(target, extra = {}) {
      view.render(stage, target, {
        event: null, grade: undefined, ending: null, balance: balance.spring,
        gradeIds: grades.gradeIds, gradeLabels: grades.gradeLabels, slotLabels: grades.slotLabels,
        maxSteps: balance.spring.breakPercent.length, steps: rules.stepsDone(target), ...extra,
      });
    }

    function refresh() {
      const outcome = rules.nextOutcome(run, balance);
      info.textContent = outcome
        ? "다음 당기기 성공 " + outcome.success + "% · 유지 " + outcome.keep + "% · 파괴 " + outcome.destroy + "%"
        : "더 이상 당길 수 없어요";
      pull.disabled = busy || !rules.canStep(run, balance);
      collect.disabled = busy || !rules.canCollect(run);
    }

    /** 끝 연출(놓기·파괴)을 보여 준 뒤 새 판을 시작함. 게임의 endingMs와 같은 1100ms */
    function ending(last, kind) {
      busy = true;
      draw(last, { ending: kind });
      refresh();
      setTimeout(() => {
        run = rules.startRun("spring", Math.random);
        busy = false;
        draw(run);
        refresh();
      }, 1100);
    }

    pull.addEventListener("click", () => {
      const result = rules.step(run, Math.random, balance, grades.gradeIds);
      if (result.event === "broken") return ending(run, "broken");
      run = result.run;
      draw(run, { event: result.event, grade: result.grade });
      refresh();
    });
    collect.addEventListener("click", () => ending(run, "collected"));
    again.addEventListener("click", () => {
      run = rules.startRun("spring", Math.random);
      busy = false;
      draw(run);
      refresh();
    });
    // 무대를 눌러도 당겨짐(게임과 같음)
    stage.addEventListener("click", () => { if (!pull.disabled) pull.click(); });

    draw(run);
    refresh();
  }
})();
