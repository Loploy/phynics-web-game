(() => {
  "use strict";

  /** 기존 도트 테스트의 WebGL 미리보기를 PhyNIcS의 조립 상태에 연결함. */
  function createRoverView(canvas, status, equipped) {
    const byId = new Map(parts.map(part => [part.id, part]));
    const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
    let yaw = 0;
    let pitch = roverMotion.frontPitch;
    let drag;
    let renderer;
    let poseStart;
    let skin = 0;
    let preview;
    let spread = 0;
    let spreadGoal = 0;
    let spreadFrame = 0;
    let geometry = { ranges: [], transparentRanges: [] };
    const joints = new Map();
    let driving = false;
    let driveTime = 0;
    let lastDriveFrame;
    let frame = 0;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let idleTimer;
    let idleEnabled = false;
    let motion;
    const fullTurn = 2 * Math.PI;

    /** 수동 회전을 마친 뒤 정면 복귀 타이머를 다시 시작함. */
    function resetIdleRotation() {
      clearTimeout(idleTimer);
      motion = undefined;
      if (!idleEnabled || !renderer || drag?.moved || document.hidden || reducedMotion.matches) return;
      idleTimer = setTimeout(() => {
        // 현재 각도를 정면에 가장 가까운 회전 방향으로 변환함.
        const startYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        motion = { startYaw, startPitch: pitch };
        scheduleDraw();
      }, roverMotion.idleDelayMs);
    }

    /** 한 프레임 안에서 정면 복귀, 정지, 자동 회전을 순서대로 계산함. */
    function updateMotion(time) {
      if (!motion) return;
      motion.startTime ??= time;
      const elapsed = time - motion.startTime;
      const rotateAfter = roverMotion.returnDurationMs + roverMotion.frontHoldMs;
      if (elapsed < roverMotion.returnDurationMs) {
        const remaining = 1 - elapsed / roverMotion.returnDurationMs;
        const eased = remaining ** 3;
        yaw = motion.startYaw * eased;
        pitch = roverMotion.frontPitch + (motion.startPitch - roverMotion.frontPitch) * eased;
      } else {
        pitch = roverMotion.frontPitch;
        yaw = Math.max(0, elapsed - rotateAfter) * roverMotion.speedRadPerSecond / 1000 % fullTurn;
      }
    }

    /** 로봇 자동 회전을 켜거나 현재 시점에서 멈춤. */
    function setIdleRotation(enabled) {
      idleEnabled = enabled;
      scheduleDraw();
      resetIdleRotation();
    }


    // 삼각형 메시의 깊이와 표면 무늬를 셰이더에서 처리함.
    function initGL() {
      if (!gl) throw new Error("WebGL을 사용할 수 없습니다.");
      const program = gl.createProgram();
      const sources = [
        [gl.VERTEX_SHADER, `
          attribute vec3 point;
          attribute vec3 color;
          attribute float limb;
          uniform vec2 angles;
          uniform vec2 partMotion;
          uniform float tipSide;
          uniform vec4 jaw;
          uniform vec3 mountAt;
          uniform vec3 pivot;
          uniform vec3 spinAxis;
          uniform vec3 shift;
          uniform vec2 rotation;
          uniform vec2 yawAngles;
          varying mediump vec3 surface;
          // Rodrigues rotation around the local axis.
          vec3 rotateAxis(vec3 v, vec3 axis, float a) {
            return v*cos(a) + cross(axis,v)*sin(a) + axis*dot(axis,v)*(1.0-cos(a));
          }
          uniform vec3 hip;
          uniform vec3 knee;
          vec3 hinge(vec3 p, vec3 pivot, float a) {
            vec3 d = p - pivot;
            return pivot + vec3(d.x, d.y*cos(a)-d.z*sin(a), d.y*sin(a)+d.z*cos(a));
          }
          uniform vec3 right;
          uniform vec3 up;
          uniform vec3 toward;
          uniform vec3 focus;
          uniform vec2 scale;
          varying vec3 paint;
          void main() {
            vec3 p = point;
            if (limb > 1.5) p = hinge(p, hip + knee, angles.y);
            if (limb > 0.5) p = hinge(p, hip, angles.x);
            surface = point - mountAt;
            p = hinge(p, mountAt + jaw.xyz, jaw.w);
            p = rotateAxis(p-mountAt-pivot,vec3(0.0,1.0,0.0),tipSide);
            p = rotateAxis(p,spinAxis,rotation.x) + pivot + shift;
            p = hinge(p,vec3(0.0),rotation.y);
            p.z *= partMotion.y;
            p = rotateAxis(p,vec3(0.0,1.0,0.0),partMotion.x);
            p = rotateAxis(p,vec3(0.0,0.0,1.0),yawAngles.x) + mountAt;
            p = rotateAxis(p,vec3(0.0,0.0,1.0),yawAngles.y) - focus;
            gl_Position = vec4(dot(p,right)*scale.x, dot(p,up)*scale.y, -dot(p,toward)/240.0, 1.0);
            paint = color;
          }`],
        [gl.FRAGMENT_SHADER, `
          precision mediump float;
          varying vec3 paint;
          varying mediump vec3 surface;
          uniform float motif;
          uniform float finishType;
          uniform float opacity;
          void main() {
            vec3 ink = paint;
            vec3 p = surface;
            vec2 uv = vec2(p.x + .57*p.y, p.z);
            if (finishType > .5) {
              if (motif == 1.0) {
                float scratch = abs(fract(uv.y*.43 + uv.x*.21)-.5);
                float gap = sin(uv.x*.79+floor(uv.y*.43+uv.x*.21)*2.4);
                if (scratch < .055 && gap > .27) ink = mix(ink,vec3(.80,.79,.71),.8);
              } else if (motif == 2.0 && mod(uv.y+2.0,13.0)<4.5) {
                ink = mix(vec3(.15,.16,.15),vec3(.98,.73,.18),step(.5,fract((uv.x+uv.y)*.16)));
              } else if (motif == 3.0) {
                float lane = abs(uv.x-2.5);
                if (lane<1.6 || (lane>2.4 && lane<3.1)) ink=vec3(.94,.95,.88);
                // Stencilled 07 badge on the front chest.
                vec2 badge=p.xz-vec2(-5.0,19.0);
                if (finishType==2.0 && p.y>7.0 && abs(badge.x)<3.2 && abs(badge.y)<2.0) {
                  ink=vec3(.94,.95,.88);
                  vec2 zero=abs(badge-vec2(-1.3,0.0));
                  bool rim=zero.x<.85 && zero.y<1.4 && (zero.x>.4 || zero.y>.9);
                  bool seven=(abs(badge.y-1.1)<.25 && abs(badge.x-1.2)<.95)
                    || (abs(badge.x-1.2-badge.y*.38)<.24 && abs(badge.y)<1.4);
                  if (rim || seven) ink=vec3(.12,.21,.39);
                }
              } else if (motif == 4.0) {
                float dust = sin(uv.x*1.7+uv.y*.8)*.5 + sin(uv.y*2.6)*.3;
                ink=mix(ink,vec3(.65,.48,.30),.55*(1.0-smoothstep(1.0,5.0,mod(uv.y+dust,14.0))));
              } else if (motif == 5.0 && uv.x>1.0 && mod(uv.y,14.0)<8.0) {
                ink=mix(ink,vec3(.29,.56,.53),.72);
                if(mod(uv.x+uv.y,9.0)<1.0) ink=vec3(.97,.75,.47);
              } else if (motif == 6.0 && finishType == 2.0) {
                float row=floor(uv.y/3.0);
                vec2 tile=vec2(fract(uv.x/4.0+row*.5)-.5,fract(uv.y/3.0));
                if (abs(tile.y-.3-abs(tile.x)*.9)<.10) ink*=.60;
              }
            }
            if (motif==6.0 && finishType==3.0 && p.y>9.0 && abs(p.x)<8.0 &&
                p.z<6.0 && p.z>3.1+abs(fract((p.x+1.6)/3.2)-.5)*5.8)
              ink=vec3(.98,.90,.68);
            gl_FragColor=vec4(ink,opacity);
          }`],
      ];
      for (const [type, source] of sources) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [name, count, offset] of [["point",3,0],["color",3,12],["limb",1,24]]) {
        const input = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(input);
        gl.vertexAttribPointer(input, count, gl.FLOAT, false, 28, offset);
      }
      return Object.fromEntries(["right","up","toward","focus","scale","angles","hip","knee","mountAt","pivot","spinAxis","shift","rotation","yawAngles","motif","finishType","partMotion","tipSide","opacity","jaw"].map(name => [name,gl.getUniformLocation(program,name)]));
    }

    /** 팔레트 선택을 전체 조립 메시로 반영함. */
    function setSkin(index) {
      skin = index;
      assemble();
    }

    // 제작소 미리보기 카메라. 시점 각도, 확대 배율, 바라보는 점을 바깥에서 바꿈
    const previewCamera = { yaw: -.26, pitch: roverMotion.frontPitch, zoom: 1, focus: [...assembly.focus] };

    /** 제작소 미리보기 카메라를 갱신함. 넘긴 항목만 바뀜. */
    function setPreviewCamera(next) {
      Object.assign(previewCamera, next, next.focus ? { focus: [...next.focus] } : {});
      scheduleDraw();
    }

    /** 제작소 미리보기 카메라의 현재 값을 복사해 반환함. */
    function getPreviewCamera() {
      return { ...previewCamera, focus: [...previewCamera.focus] };
    }

    /** 기존 WebGL 출력을 제작소의 2D 캔버스에 복사하도록 전환함. */
    function setPreview(target, equipment, previewSkin, scatter = true) {
      if (preview && preview.target !== target) resizeObserver.unobserve(preview.target);
      const context = target?.getContext("2d");
      // 같은 캔버스에서 장착만 바뀌면 흩어짐 상태를 이어 가야 몸통이 붙는 연출이 됨
      const fresh = !preview || preview.target !== target;
      preview = context ? { target, context, equipment, skin: previewSkin, scatter } : undefined;
      if (fresh) {
        // 캔버스가 바뀌면 진행 중이던 연출을 끊고 목표 상태로 바로 맞춤. 중간 상태로 멈추는 것을 막음
        cancelAnimationFrame(spreadFrame);
        cancelAnimationFrame(dropFrame);
        drops.clear();
        spread = spreadGoal = scatterTarget();
        // 제작소를 닫을 때는 equipment 없이 호출되므로 비어 있어도 안전하게 처리함
        previousParts = new Map(equipment ?? []);
        for (const slotId of previousParts.keys()) rollJitter(slotId);
      }
      if (preview) resizeObserver.observe(target);
      assemble();
      return Boolean(renderer && preview);
    }

    /** Blender 메시를 슬롯 기준으로 배치하고 면 방향에 따라 명암을 적용함. */
    function mountMesh(geometry, model, slotId, at, part, palette) {
      const { vertices, ranges, transparentRanges } = geometry;
      const mirror = slotId.startsWith("left-") ? -1 : 1;
      for (const piece of model.mesh) {
        const {points, faces, color: originalColor, group} = piece;
        const first = vertices.length/7;
        const material = humanoidPaint.indexOf(originalColor);
        let finish = [0,1,8].includes(material) ? 1 : 0;
        if (finish && part === "torso") finish = 2;
        if (material === 4 && part === "head") finish = 3;
        const centerZ = piece.center?.[2] ?? points.reduce((sum,p) => sum+p[2],0)/points.length;
        const passes = piece.opacity < 1 ? transparentRanges : ranges;
        passes.push({first,count:faces.length*3,slotId,at,part,group,finish,centerZ,opacity:piece.opacity ?? 1,jaw:piece.jaw,
          joint:piece.joint ?? [], name:piece.name ?? "", center:piece.center ?? [0,0,0]});
        const color = palette[humanoidPaint.indexOf(originalColor)] ?? originalColor;
        const limb = slotId === "right-hip" ? group : 0;
        for (const face of faces) {
          const [a,b,c] = face.map(index => points[index]);
          const u = b.map((value,i) => value-a[i]);
          const v = c.map((value,i) => value-a[i]);
          const nx = (u[1]*v[2]-u[2]*v[1]) * mirror;
          const ny = u[2]*v[0]-u[0]*v[2];
          const nz = u[0]*v[1]-u[1]*v[0];
          const length = Math.hypot(nx,ny,nz) || 1;
          const diffuse = Math.max(0, (-.37*nx+.48*ny+.79*nz)/length);
          const shade = (.77 + .26*diffuse)/255;
          const rgb = [(color>>16)*shade, ((color>>8)&255)*shade, (color&255)*shade];
          for (const [x,y,z] of [a,b,c]) vertices.push(at[0]+mirror*x, at[1]+y, at[2]+z, ...rgb, limb);
        }
      }
    }

    /** 버튼으로 한 번 재생한 뒤 기본 자세로 복귀함. */
    function playKneeCheck() {
      if (!renderer || equipped.get("right-hip") !== "leg") return;
      poseStart = performance.now();
      scheduleDraw();
    }

    /** 장착점과 스킨을 적용한 메시를 만듦. 캠프에서는 같은 조립에 반복 사용함. */
    // 몸통이 없을 때 부품이 놓이는 바닥 위치. 붙는 위치와 이 위치 사이를 spread(0~1)로 보간함.
    // [x, y, 바닥에서 돌린 각도(rad)]. 부품은 옆으로 눕혀 바닥에 던져 놓은 것처럼 놓음.
    // [x, y, 바닥에서 돌린 각도(rad), 옆으로 구르는 각도(rad)]
    const scatterSpots = {
      neck: [4, 24, .5, .5], "right-shoulder": [38, 8, -.7, -.35], "left-shoulder": [-36, 14, .9, .3],
      "right-hip": [22, -10, .35, .25], "left-hip": [-20, -18, -.5, -.3], back: [-34, -30, 1.1, .4], ornament: [34, -28, -.4, -.5]
    };
    // 바퀴·궤도처럼 원반 모양이라 서 있다가 옆으로 넘어지는 부품
    const fallingParts = ["wheel", "terrain", "quiet", "mono-wheel", "wide-track", "underwater", "propeller"];
    // 눕힌 부품이 닿는 바닥 높이(붙은 로봇의 발바닥 근처)
    const scatterFloor = -13;

    /** 몸통이 없는 작업대 미리보기면 1(흩어짐), 아니면 0(붙음). */
    function scatterTarget() {
      return preview?.scatter && preview.equipment.size && !preview.equipment.has("body") ? 1 : 0;
    }

    /** 흩어짐 값을 목표까지 부드럽게 바꾸며 매 프레임 메시를 다시 만듦. 몸통이 붙을 때와 빠질 때의 연출. */
    function startSpread(goal) {
      cancelAnimationFrame(spreadFrame);
      spreadGoal = goal;
      const from = spread;
      const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 520;
      const start = performance.now();
      /** 시간에 맞춰 spread를 보간함. */
      function step() {
        const t = duration ? Math.max(0, Math.min(1, (performance.now() - start) / duration)) : 1;
        // 끝에서는 오차 없이 목표값으로 확정함
        spread = t >= 1 ? goal : from + (goal - from) * (1 - (1 - t) ** 3);
        if (preview) uploadGeometry(buildGeometry(preview.equipment, preview.skin, spread, currentDrops()));
        scheduleDraw();
        if (t < 1) spreadFrame = requestAnimationFrame(step);
      }
      spread = from;
      step();
    }

    // 새로 끼운 부품 하나가 위에서 떨어져 제자리에 앉는 연출. 슬롯 ID → 시작 시각(ms)
    const drops = new Map();
    const dropHeight = 34;   // 떨어지기 시작하는 높이(모델 좌표 단위)
    const dropDuration = 520; // 떨어지는 시간(ms)
    let dropFrame = 0;
    let previousParts = new Map();
    // 슬롯마다 부품이 놓일 때 정해 두는 무작위 흔들림. 같은 부품이 머무는 동안은 값을 유지해 위치가 튀지 않음.
    // dx·dy는 좌우·앞뒤로 벗어나는 거리, turn은 바닥에서 돌아가는 각도(rad).
    const jitter = new Map();
    const jitterRange = { drift: 7, turn: .45 }; // 흔들림 크기. 키우면 더 제멋대로 놓임

    /** 슬롯의 무작위 흔들림 값을 새로 뽑음. */
    function rollJitter(slotId) {
      const spread = () => (Math.random() * 2 - 1);
      jitter.set(slotId, { dx: spread() * jitterRange.drift, dy: spread() * jitterRange.drift, turn: spread() * jitterRange.turn });
    }

    /** 이전 장착과 비교해 새로 끼워지거나 바뀐 슬롯에만 떨어지는 연출을 시작함. 제작소 메인 미리보기에서만 동작. */
    function detectNewParts() {
      if (!preview?.scatter) return;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      for (const [slotId, partId] of preview.equipment) {
        if (previousParts.get(slotId) !== partId) {
          rollJitter(slotId);
          if (!reduced) drops.set(slotId, performance.now());
        }
      }
      previousParts = new Map(preview.equipment);
      if (drops.size && !dropFrame) dropFrame = requestAnimationFrame(stepDrops);
    }

    /** 슬롯별 현재 떨어지는 높이(위로 얼마나 떠 있는지). 바닥에 닿으며 한 번 튕김. */
    function currentDrops() {
      const offsets = new Map();
      const now = performance.now();
      for (const [slotId, start] of drops) {
        const t = Math.min(1, (now - start) / dropDuration);
        if (t >= 1) { drops.delete(slotId); continue; }
        // easeOutBounce: 떨어져 닿은 뒤 작게 튕기며 안정됨
        const n = 7.5625, d = 2.75;
        let x = t, y;
        if (x < 1 / d) y = n * x * x;
        else if (x < 2 / d) { x -= 1.5 / d; y = n * x * x + .75; }
        else if (x < 2.5 / d) { x -= 2.25 / d; y = n * x * x + .9375; }
        else { x -= 2.625 / d; y = n * x * x + .984375; }
        // 위에서 비스듬히 내려오도록 처음에는 옆으로 벗어나 있다가 떨어지며 제자리로 모임
        const lift = dropHeight * (1 - y);
        const shake = jitter.get(slotId) ?? { dx: 0, dy: 0 };
        offsets.set(slotId, { lift, dx: shake.dx * (lift / dropHeight), dy: shake.dy * (lift / dropHeight) });
      }
      return offsets;
    }

    /** 떨어지는 연출이 끝날 때까지 매 프레임 메시를 다시 만듦. */
    function stepDrops() {
      dropFrame = 0;
      if (!preview) return;
      uploadGeometry(buildGeometry(preview.equipment, preview.skin, spread, currentDrops()));
      scheduleDraw();
      if (drops.size) dropFrame = requestAnimationFrame(stepDrops);
    }

    /**
     * 방금 만든 부품 메시를 눕혀 바닥 위치로 옮김. amount 0이면 붙은 자세, 1이면 바닥에 누운 자세.
     * 눕히는 각도와 위치를 같은 비율로 보간하므로 몸통이 붙을 때 일어서며 제자리로 돌아감.
     */
    /** 방금 만든 부품 메시를 위로 lift만큼 띄움. 떨어지는 연출용. */
    function liftPart(next, firstVertex, firstRange, { lift, dx, dy }) {
      const v = next.vertices;
      for (let i = firstVertex; i < v.length; i += 7) { v[i] += dx; v[i + 1] += dy; v[i + 2] += lift; }
      next.ranges.slice(firstRange[0]).concat(next.transparentRanges.slice(firstRange[1]))
        .forEach(range => { range.at = [range.at[0] + dx, range.at[1] + dy, range.at[2] + lift]; });
    }

    function scatterPart(next, firstVertex, firstRange, at, spot, amount, falling) {
      // 막대형은 뒤로 눕히고, 바퀴형은 바퀴 축이 위를 향하도록 옆으로 넘어뜨림
      const tilt = (falling ? 0 : -Math.PI / 2 + spot[3] * .5) * amount;
      const roll = (falling ? Math.PI / 2 - .12 * Math.sign(spot[0]) : spot[3]) * Math.sign(spot[0] || 1) * amount;
      const yaw = spot[2] * amount;
      const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const v = next.vertices;
      let minZ = Infinity;
      for (let i = firstVertex; i < v.length; i += 7) {
        const x = v[i] - at[0], y = v[i + 1] - at[1], z = v[i + 2] - at[2];
        const y2 = y * ct - z * st, z2 = y * st + z * ct;
        const x3 = x * cr + z2 * sr, z3 = -x * sr + z2 * cr;
        v[i] = x3 * cy - y2 * sy;
        v[i + 1] = x3 * sy + y2 * cy;
        v[i + 2] = z3;
        minZ = Math.min(minZ, z3);
      }
      const goal = [spot[0], spot[1], scatterFloor - minZ];
      const placed = at.map((value, index) => value + (goal[index] - value) * amount);
      for (let i = firstVertex; i < v.length; i += 7) {
        v[i] += placed[0]; v[i + 1] += placed[1]; v[i + 2] += placed[2];
      }
      next.ranges.slice(firstRange[0]).concat(next.transparentRanges.slice(firstRange[1])).forEach(range => { range.at = placed; });
    }

    function buildGeometry(equipment, skin, spreadAmount = 0, dropOffsets = new Map()) {
      const palette = skinPalettes[skin].colors;
      const next = { skin, ranges: [], transparentRanges: [], vertices: [] };
      for (const slot of assembly.slots) {
        const part = byId.get(equipment.get(slot.id));
        if (!part) continue;
        // 외발 포크가 골반 중앙 하나를 공유함.
        if (part.id === "mono-wheel" && slot.id === "left-hip") continue;
        const placement = { yaw: 0, at: slot.at, ...slot.mounts?.[part.id] };
        const heightOffset = assembly.bodySlotHeightOffset[equipment.get("body")]?.[slot.id] ?? 0;
        const [x, y, z] = placement.at;
        let at = [x, y, z + heightOffset];
        if (part.id === "mono-wheel") at = [0,0,3];
        if (slot.id === "back" || slot.id === "ornament") {
          at = accessoryMount(slot.id, part.id, equipment.get("body"));
        }
        const spot = scatterSpots[slot.id];
        const model = globalThis.partModels[part.id];
        const firstVertex = next.vertices.length;
        const firstRange = [next.ranges.length, next.transparentRanges.length];
        mountMesh(next, model, slot.id, at, part.id, palette);
        // 바닥에 놓인 위치와 각도에 슬롯별 무작위 흔들림을 더함
        const shake = jitter.get(slot.id) ?? { dx: 0, dy: 0, turn: 0 };
        const shakenSpot = spot && [spot[0] + shake.dx, spot[1] + shake.dy, spot[2] + shake.turn, spot[3]];
        if (spreadAmount && spot) scatterPart(next, firstVertex, firstRange, at, shakenSpot, spreadAmount, fallingParts.includes(part.id));
        const lift = dropOffsets.get(slot.id);
        if (lift) liftPart(next, firstVertex, firstRange, lift);
      }
      next.vertices = new Float32Array(next.vertices);
      return next;
    }

    /** 현재 조립 메시를 기존 WebGL 버퍼에 올림. */
    function uploadGeometry(next) {
      geometry = next;
      if (renderer) gl.bufferData(gl.ARRAY_BUFFER, next.vertices, gl.STATIC_DRAW);
    }

    /** 작업실 또는 미리보기의 장착 변경을 다음 프레임에 그리도록 예약함. */
    function assemble() {
      if (!preview) poseStart = undefined;
      detectNewParts();
      const goal = scatterTarget();
      // 이미 같은 목표로 진행 중이면 다시 시작하지 않음. 호출이 잦아도 연출이 끝까지 감
      if (goal !== spreadGoal) startSpread(goal);
      uploadGeometry(buildGeometry(preview?.equipment ?? equipped, preview?.skin ?? skin, spread, currentDrops()));
      scheduleDraw();
      return Boolean(renderer && equipped.get("right-hip") === "leg");
    }

    /** 현재 몸통 단면에서 장착 방향의 바깥 면을 찾음. 얇은 차체는 높이를 비례 조정함. */
    function accessoryMount(slotId, part, body) {
      const mesh = globalThis.partModels[body]?.mesh;
      if (!mesh?.length) return [0,-9,12];
      const top = ["beacon","crown","flag","bent-antenna"].includes(part);
      const front = ["fish-charm","name-tag"].includes(part);
      const axis = top ? 2 : 1;
      const vertical = top ? 1 : 2;
      const direction = top || front ? 1 : -1;
      const points = mesh.flatMap(piece => piece.points);
      const zs = points.map(p => p[2]);
      const low = Math.min(...zs), high = Math.max(...zs);
      const x = top ? 9 : front ? 5 : 0;
      const row = top ? -4 : low+(high-low)*(slotId==="back" ? .56 : .28);
      let edge = -Infinity;
      for (const piece of mesh) {
        for (const face of piece.faces) {
          const [a,b,c] = face.map(i => piece.points[i]);
          const dx=b[0]-a[0], dy=b[vertical]-a[vertical];
          const ex=c[0]-a[0], ey=c[vertical]-a[vertical];
          const det=dx*ey-dy*ex;
          if (Math.abs(det)<1e-6) continue;
          const px=x-a[0], py=row-a[vertical];
          const u=(px*ey-py*ex)/det, v=(dx*py-dy*px)/det;
          if (u<0 || v<0 || u+v>1) continue;
          edge=Math.max(edge,direction*(a[axis]+u*(b[axis]-a[axis])+v*(c[axis]-a[axis])));
        }
      }
      if (!Number.isFinite(edge)) edge=Math.max(...points.map(p=>direction*p[axis]));
      const surface=direction*(edge-.5);
      return top ? [x,row,surface] : [x,surface,row];
    }

    /** 궤도 둘레의 이동 거리를 접지판 중심과 접선 각도로 바꿈. */
    function trackPoint(distance) {
      const radius=6.2, arc=Math.PI*radius;
      const length=32+2*arc;
      const t=((distance%length)+length)%length;
      if (t<16) return [-8+t,-7-radius,0];
      if (t<16+arc) {
        const a=(t-16)/radius;
        return [8+radius*Math.sin(a),-7-radius*Math.cos(a),a];
      }
      if (t<32+arc) return [8-(t-16-arc),-7+radius,Math.PI];
      const a=Math.PI+(t-32-arc)/radius;
      return [-8+radius*Math.sin(a),-7-radius*Math.cos(a),a];
    }

    /** 부품의 고정 외장과 가동 조각에 각각 회전축과 변위를 지정함. */
    function drawPiece(range, joints, driveTime) {
      const {part, slotId, group, centerZ, at, center, name} = range;
      const shoulder=slotId.endsWith("-shoulder");
      const mirrored=slotId.startsWith("left") ? -1 : 1;
      let pivot=[0,0,0], shift=[0,0,0], axis=[1,0,0], spin=0, base=0, tipSide=0;
      // +Y forward: the lower tread travels toward -Y.
      const distance=-driveTime*12;
      if (part === "solar-pack" && range.joint.length) {
        pivot=range.joint;
        axis=[0,0,1];
        spin=-Math.sign(pivot[0])*(joints.get(slotId)?.fold ?? 0)*Math.PI/180;
      } else if (part === "drone-pack" && name.startsWith("Scout blade")) {
        pivot=range.joint;
        axis=[0,0,1];
        spin=driveTime*10*(pivot[0]>0 ? 1 : -1);
      } else if (part === "mono-wheel" && range.joint.length) {
        pivot=range.joint;
        spin=distance/10;
      } else if (["wheel","quiet","terrain"].includes(part)) {
        pivot=[0,0,part==="wheel" ? 0 : -5];
        spin=distance/(part==="quiet" ? 8 : 10);
      } else if (name.startsWith("Rotor") || name.startsWith("Impeller")) {
        const horizontal=part==="propeller";
        pivot=range.joint;
        axis=horizontal ? [0,0,1] : [0,1,0];
        spin=driveTime*10*(slotId.startsWith("left") ? -1 : 1);
      } else if (part==="wide-track" && name.startsWith("Roller")) {
        pivot=[0,center[1],center[2]];
        spin=distance/4.65;
      } else if (part==="wide-track" && name.startsWith("Track shoe")) {
        const index=Number(name.split(".")[1] ?? 0);
        const start=index*(32+2*Math.PI*6.2)/24;
        const [y,z,a]=trackPoint(start+distance);
        pivot=[0,center[1],center[2]];
        shift=[0,y-center[1],z-center[2]];
        spin=a-trackPoint(start)[2];
      } else if (byId.get(part)?.articulated || ["arm","robot-arm","claw","rescue-cradle","spider","leg"].includes(part)) {
        const angle=joints.get(slotId) ?? {};
        base=(angle.base ?? 0)*Math.PI/180;
        const hingeZ=part==="leg" ? -13 : part==="arm" ? -11.6 : -11;
        const distal=part==="leg" ? group===2 : part==="arm" ? centerZ<=hingeZ+.2 : range.joint.length>0;
        if (distal) {
          pivot=range.joint.length ? range.joint : [0,0,hingeZ];
          spin=(angle.tip ?? 0)*Math.PI/180;
          // 아래팔의 옆굽힘을 팔꿈치 중심과 어깨 회전 이전 좌표에 적용함.
          if (shoulder) tipSide=(angle.tipSide ?? 0)*Math.PI/180*mirrored;
        }
      } else if (range.joint.length && (part.endsWith("-tail") || part==="rex-head" || part==="brachio-head")) {
        pivot=range.joint;
        spin=(joints.get(slotId)?.tip ?? 0)*Math.PI/180;
      }
      gl.uniform3fv(renderer.mountAt,at);
      gl.uniform3fv(renderer.pivot,pivot);
      gl.uniform3fv(renderer.shift,shift);
      gl.uniform3fv(renderer.spinAxis,axis);
      gl.uniform2f(renderer.rotation,spin,base);
      gl.uniform1f(renderer.tipSide,tipSide);
      const jaw = range.jaw;
      if (jaw) gl.uniform4f(renderer.jaw,...jaw,-(joints.get(slotId)?.grip ?? 0)*Math.PI/180);
      else gl.uniform4f(renderer.jaw,0,0,0,0);
      gl.uniform1f(renderer.opacity,range.opacity);
      // 박수 팔은 양쪽 어깨를 반대로 기울이고, 스프링은 골반 축 아래에서 압축함.
      const cycle=(1-Math.cos(driveTime*5))*.5;
      const clap=part==="clap-arm" ? cycle*.78*mirrored : 0;
      // 앞을 향한 축을 중심으로 회전함. 좌우 부호를 맞추면 음수에서 두 팔이 바깥을 향함.
      const side=(joints.get(slotId)?.side ?? 0)*Math.PI/180*mirrored;
      gl.uniform2f(renderer.partMotion,clap+side,part==="spring-leg" ? 1-cycle*.18 : 1);
      // 목과 어깨를 수평 회전함. 어깨는 양수에서 앞으로 뻗은 두 손이 가까워짐.
      const localYaw = slotId === "neck" || shoulder ? joints.get(slotId)?.yaw ?? 0 : 0;
      const waistYaw = slotId.endsWith("-hip") ? 0 : joints.get("body")?.yaw ?? 0;
      gl.uniform2f(renderer.yawAngles,localYaw*Math.PI/180*(shoulder ? mirrored : 1),waistYaw*Math.PI/180);
      gl.uniform1f(renderer.finishType,range.finish);
      gl.drawArrays(gl.TRIANGLES,range.first,range.count);
    }

    /** 선택한 쪽의 관절 자세를 다음 프레임에 반영함. */
    function setJoint(slot,axis,value) {
      joints.set(slot,{...joints.get(slot),[axis]:value});
      scheduleDraw();
    }

    /** 구동부의 재생 시간을 정지 위치에서 이어 감. */
    function setDrive(value) {
      driving=value;
      lastDriveFrame=undefined;
      scheduleDraw();
    }

    // 화면 크기와 카메라 각도에 맞춰 직교 투영을 갱신함.
    function draw(time, snapshot) {
      frame = 0;
      if (!renderer) return;
      const output = preview?.target ?? canvas;
      const width = output.clientWidth;
      const height = output.clientHeight;
      if (!width || !height) return;
      // 고밀도 화면에서 외장 윤곽을 표현하며 픽셀 처리량을 제한함.
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const bufferWidth = Math.round(width * ratio);
      const bufferHeight = Math.round(height * ratio);
      if (canvas.width !== bufferWidth) canvas.width = bufferWidth;
      if (canvas.height !== bufferHeight) canvas.height = bufferHeight;
      if (!preview) updateMotion(time);
      const cameraView = preview && !snapshot ? previewCamera : undefined;
      const size = Math.min(width,height) * 2 / assembly.span * (cameraView?.zoom ?? 1);
      // 작업대에서 좌우 장착과 외장 깊이를 함께 볼 수 있게 시점을 살짝 틀어 둠.
      const viewYaw = snapshot?.yaw ?? cameraView?.yaw ?? yaw;
      const viewPitch = snapshot?.pitch ?? cameraView?.pitch ?? pitch;
      const [c,s,cp,sp] = [Math.cos(viewYaw),Math.sin(viewYaw),Math.cos(viewPitch),Math.sin(viewPitch)];
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(renderer.right,c,-s,0);
      gl.uniform3f(renderer.up,-s*sp,-c*sp,cp);
      gl.uniform3f(renderer.toward,s*cp,c*cp,sp);
      gl.uniform3fv(renderer.focus,snapshot?.focus ?? cameraView?.focus ?? assembly.focus);
      gl.uniform2f(renderer.scale,size/width,size/height);
      const pose = globalThis.humanoidPose;
      const elapsed = preview || poseStart === undefined ? 0 : time - poseStart;
      const progress = Math.min(1, Math.max(0, elapsed / pose.durationMs));
      const radians = (1 - Math.cos(progress * fullTurn)) * .5 * Math.PI / 180;
      gl.uniform2f(renderer.angles, pose.hipDegrees*radians, pose.kneeDegrees*radians);
      gl.uniform3fv(renderer.hip, pose.hip);
      gl.uniform3fv(renderer.knee, pose.knee);
      if (!preview) {
        if (driving && lastDriveFrame !== undefined) driveTime+=Math.min(100,time-lastDriveFrame)/1000;
        lastDriveFrame=time;
      }
      gl.uniform1f(renderer.motif, skinPalettes[snapshot?.geometry.skin ?? preview?.skin ?? skin].pattern ?? 0);
      const angles = snapshot?.joints ?? (preview ? stillJoints : joints);
      const spinTime = snapshot?.driveTime ?? (preview ? 0 : driveTime);
      const { ranges, transparentRanges } = geometry;
      for (const range of ranges) drawPiece(range, angles, spinTime);
      if (transparentRanges.length) {
        // 코어와 외장 깊이를 먼저 기록하고 투명 덮개 색을 마지막에 합성함.
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        for (const range of transparentRanges) drawPiece(range, angles, spinTime);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      if (preview) {
        // 합성 뒤 비워지는 WebGL 버퍼를 같은 프레임에서 복사함.
        if (output.width !== bufferWidth) output.width = bufferWidth;
        if (output.height !== bufferHeight) output.height = bufferHeight;
        preview.context.clearRect(0, 0, bufferWidth, bufferHeight);
        preview.context.drawImage(canvas, 0, 0);
      } else {
        if (progress === 1) poseStart = undefined;
        if (driving || motion || poseStart !== undefined) scheduleDraw();
      }
    }

    // 드래그와 크기 변경은 화면 갱신 한 번으로 묶음.
    function scheduleDraw() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    /** 캠프의 스프라이트용 자세를 현재 컨텍스트에 즉시 그림. */
    function drawSnapshot(snapshot) {
      if (frame) cancelAnimationFrame(frame);
      if (geometry !== snapshot.geometry) uploadGeometry(snapshot.geometry);
      draw(performance.now(), snapshot);
    }

    // 정면 위아래까지 확인할 수 있도록 피치를 제한함.
    function rotate(dx, dy) {
      // 시점의 좌우 각도를 반대로 움직여 화면 위 로봇이 손을 따라 돌게 함.
      yaw -= dx;
      pitch = Math.max(-1.45, Math.min(1.45, pitch + dy));
      scheduleDraw();
    }

    canvas.addEventListener("pointerdown", event => {
      if (drag || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    });
    canvas.addEventListener("pointermove", event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!dx && !dy) return;
      drag.moved = true;
      resetIdleRotation();
      rotate(dx * roverMotion.dragSensitivity, dy * roverMotion.dragSensitivity);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    canvas.addEventListener("lostpointercapture", () => {
      const moved = drag?.moved;
      drag = undefined;
      if (moved) resetIdleRotation();
    });
    canvas.addEventListener("keydown", event => {
      const delta = {ArrowLeft:[-0.12,0],ArrowRight:[0.12,0],ArrowUp:[0,0.12],ArrowDown:[0,-0.12]}[event.key];
      if (!delta) return;
      event.preventDefault();
      resetIdleRotation();
      rotate(...delta);
    });
    const stillJoints = new Map();
    const resizeObserver = new ResizeObserver(scheduleDraw);
    resizeObserver.observe(canvas);
    try {
      renderer = initGL();
    } catch (error) {
      console.error(error);
      canvas.hidden = true;
      status.hidden = false;
      status.textContent = "이 브라우저에서는 3D 로봇 미리보기를 열 수 없어요.";
    }
    document.addEventListener("visibilitychange", resetIdleRotation);
    reducedMotion.addEventListener("change", resetIdleRotation);
    /** 현재 미리보기 메시의 모델 좌표 범위. 로봇이 화면에 다 들어오도록 확대를 맞출 때 씀. */
    function getBounds() {
      const v = geometry?.vertices;
      if (!v?.length) return undefined;
      const b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
      for (let i = 0; i < v.length; i += 7) {
        b.minX = Math.min(b.minX, v[i]); b.maxX = Math.max(b.maxX, v[i]);
        b.minZ = Math.min(b.minZ, v[i + 2]); b.maxZ = Math.max(b.maxZ, v[i + 2]);
      }
      return b;
    }

    return { assemble, getBounds, setPreview, setPreviewCamera, getPreviewCamera, setIdleRotation, playKneeCheck, setSkin, setDrive, setJoint, buildGeometry, drawSnapshot,
      getJoint: (slot,axis) => joints.get(slot)?.[axis] ?? 0 };
  }

  window.YesRainRover = { createRoverView };
})();
