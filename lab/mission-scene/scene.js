(() => {
  "use strict";

  const requested = new URLSearchParams(location.search).get("mission");
  const mission = Object.hasOwn(missionScenes, requested) ? missionScenes[requested] : Object.values(missionScenes)[0];
  const stage = document.querySelector("#stage");
  const rover = document.querySelector("#rover");
  const subject = document.querySelector("#subject");
  const play = document.querySelector("#play");
  const choices = document.querySelector("fieldset");
  const phase = document.querySelector("#phase");
  const caption = document.querySelector("#caption");
  const clock = document.querySelector("#clock");
  const progress = document.querySelector("#progress");
  const [width, height] = mission.size;
  const baseParts = new Map(assembly.slots.filter(slot => slot.initial).map(slot => [slot.id, slot.initial]));
  const equipped = new Map(baseParts);
  const view = YesRainRover.createRoverView(rover, document.querySelector("#render-error"), equipped);
  const motion = PhynicsRobotMotion.createMotionPlayer(view, equipped);
  let frame;

  document.querySelector("#title").textContent = mission.title;
  document.querySelector("#brief").textContent = mission.brief;
  document.querySelector("#backdrop").src = mission.backdrop;
  document.querySelector("#equipment-label").textContent = mission.equipment.label;
  document.querySelector("#with-label").textContent = mission.equipment.onLabel;
  document.querySelector("#without-label").textContent = mission.equipment.offLabel;
  stage.style.aspectRatio = width + "/" + height;
  subject.src = mission.subject.image;
  subject.alt = mission.subject.label;
  subject.style.width = (100 * mission.subject.width / width) + "%";
  rover.style.width = (100 * mission.roverWidth / width) + "%";

  /** 장착 슬롯 조건을 만족하는 첫 결말로 재생 순서를 확정함. */
  function buildRun() {
    const ending = mission.endings.find(({ when }) => !when || equipped.get(when.slot) === when.part);
    const steps = [...mission.steps, ...ending.steps];
    return { steps, result: ending.result, duration: steps.reduce((sum, step) => sum + step.ms, 0) };
  }

  /** 손 기준점은 현재 로봇의 발밑 좌표를 기준으로 이동함. */
  function point(mark, robotPoint) {
    if (mark === "hand") return mission.subject.handOffset.map((offset, i) => robotPoint[i] + offset);
    return mission.marks[mark];
  }

  /** 시간 비율을 경유점 구간에 균등하게 배분해 두 좌표 사이를 보간함. */
  function follow(marks, t, robotPoint) {
    if (marks.length === 1) return point(marks[0], robotPoint);
    const position = t * (marks.length - 1);
    const index = Math.min(Math.floor(position), marks.length - 2);
    const a = point(marks[index], robotPoint);
    const b = point(marks[index + 1], robotPoint);
    return a.map((value, axis) => value + (b[axis] - value) * (position - index));
  }

  /** 원본 배경 좌표를 화면 크기에 맞게 배치함. */
  function place(actor, [x, y]) {
    actor.style.left = (100 * x / width) + "%";
    actor.style.top = (100 * y / height) + "%";
  }

  /** 건너뛴 프레임도 이전 단계의 도착점에서 이어지도록 절대 경과 시간으로 계산함. */
  function sample(steps, elapsed) {
    let { rover: robotMark, subject: subjectMark } = mission.initial;
    let tilt = 0;
    for (const step of steps) {
      const t = Math.min(1, elapsed / step.ms);
      const robotPoint = follow([robotMark, ...(step.rover ?? [])], t);
      const subjectT = step.easing === "fall" ? t * t : t;
      const subjectPoint = follow([subjectMark, ...(step.subject ?? [])], subjectT, robotPoint);
      if (elapsed < step.ms) {
        return { step, robotPoint, subjectPoint, tilt: tilt + (step.spin ?? 0) * t };
      }
      robotMark = step.rover?.at(-1) ?? robotMark;
      subjectMark = step.subject?.at(-1) ?? subjectMark;
      tilt += step.spin ?? 0;
      elapsed -= step.ms;
    }
    const robotPoint = point(robotMark);
    return { robotPoint, subjectPoint: point(subjectMark, robotPoint), tilt };
  }

  /** 배경 위에 로봇과 대상의 현재 위치 및 회전을 적용함. */
  function draw(state) {
    place(rover, state.robotPoint);
    place(subject, state.subjectPoint);
    subject.style.setProperty("--tilt", state.tilt + "deg");
  }

  /** 장비를 바꾸면 이전 재생을 취소하고 새 조립 상태로 출발 지점에 복귀함. */
  function prepare() {
    cancelAnimationFrame(frame);
    motion.stop();
    const { slot, part } = mission.equipment;
    const selected = choices.querySelector(":checked").value === "on" ? part : baseParts.get(slot);
    if (selected) equipped.set(slot, selected);
    else equipped.delete(slot);
    view.assemble();
    draw(sample([], 0));
    phase.textContent = "출동 대기";
    caption.textContent = mission.initial.caption;
    clock.textContent = "00:00";
    progress.style.transform = "scaleX(0)";
    play.lastElementChild.textContent = "장면 재생";
    play.disabled = rover.hidden;
  }

  /** 재생 중 다시 누르면 같은 장비로 처음부터 시작함. */
  function start() {
    cancelAnimationFrame(frame);
    const run = buildRun();
    const startTime = performance.now();
    let current;
    play.lastElementChild.textContent = "처음부터 재생";

    /** 단계가 변할 때만 관절 동작과 안내 문구를 교체함. */
    function tick(now) {
      const elapsed = Math.max(0, Math.min(now - startTime, run.duration));
      const state = sample(run.steps, elapsed);
      draw(state);
      const next = state.step ?? run.result;
      if (current !== next) {
        if (!current || current.motion !== next.motion) motion.play(next.motion);
        phase.textContent = next.label;
        caption.textContent = next.caption;
        current = next;
      }
      const seconds = Math.floor(elapsed / 1000);
      clock.textContent = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
      progress.style.transform = "scaleX(" + elapsed / run.duration + ")";
      if (state.step) frame = requestAnimationFrame(tick);
      else play.lastElementChild.textContent = "다시 재생";
    }
    tick(startTime);
  }

  /** 공용 휴머노이드에 없는 장비 메시만 선택한 미션의 부품 ID로 불러옴. */
  function loadEquipment() {
    const { part } = mission.equipment;
    if (globalThis.partModels[part]) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "../../assets/models/" + encodeURIComponent(part) + "/mesh.js";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  loadEquipment().then(() => {
    prepare();
    choices.disabled = rover.hidden;
    choices.addEventListener("change", prepare);
    play.addEventListener("click", start);
  }).catch(() => {
    const error = document.querySelector("#render-error");
    error.textContent = "구조 장비 모델을 불러오지 못했어요. 페이지를 새로고침해 주세요.";
    error.hidden = false;
  });
})();
