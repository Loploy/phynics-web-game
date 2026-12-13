/**
 * 마스코트 보기 화면
 *
 * 시작 메뉴의 `마스코트 보기`에서 진입함. 4종을 골라 3D로 자유롭게 돌려 보고 동작(애니메이션 클립)을 재생함.
 * assets/mascots/<id>/<id>.glb를 직접 읽음. 외부 라이브러리 없이 GLB 해석·스키닝·WebGL 그리기를 이 파일에서 함.
 * WebGL을 못 쓰면 idle.png를 대신 보여 줌.
 * 캐릭터 설정 글은 yesrain-festival/docs/design/mascot.md 기준이며, 게임 화면에는 아직 연결되지 않음.
 */
(() => {
  "use strict";

  const base = "assets/mascots/";
  // 동작 이름의 화면 표시와 순서. 목록에 없는 클립은 영어 이름 그대로 뒤에 붙음.
  const clipLabels = {
    idle: "가만히", run: "달리기", wave: "인사", cheer: "환호", oops: "아쉬움", surprise: "놀람", think: "생각",
    guide: "안내", spin: "로딩", alert: "알림", hint: "힌트", build: "조립", open: "상자 열기",
    taunt: "도발", victory: "승리",
  };
  // 계속 반복하는 동작. 나머지는 한 번 재생하고 idle로 돌아감.
  const loopClips = new Set(["idle", "run", "spin"]);

  const characters = [
    { id: "core", name: "CORE", tagline: "세계관 안내자 · 시스템의 중심",
      personality: "차분하고 친절한 리더 타입",
      role: "메인 마스코트. 첫 접속 때 게임 방법, 부품 수집, 코인 교환을 안내함",
      where: "메인 로고, 로딩 화면, 도움말 팝업" },
    { id: "pulse", name: "PULSE", tagline: "신호 연결 · 미션 네비게이터",
      personality: "호기심 많고 반응이 빠른 조력자",
      role: "미션 목표를 알려 주고 막힐 때 힌트와 피드백을 줌",
      where: "퀘스트 창, 진행 바, 알림" },
    { id: "nutty", name: "NUTTY", tagline: "부품 수집 · 로봇 조립 마스터",
      personality: "손재주 좋고 엉뚱하면서 열정적인 메이커",
      role: "로봇 조립을 맡고, 새 부품을 얻거나 조립을 마치면 나와 성취감을 높여 줌",
      where: "조립실, 도감, 코인 교환소" },
    { id: "spani", name: "SPANI", tagline: "챌린지 · 보너스 미션 메이커",
      personality: "승부욕 강하고 장난기 넘치는 도전자",
      role: "돌발 퀘스트와 미니게임, 타임어택, 랭킹 경쟁을 이끎",
      where: "보너스 미션, 리더보드, 미니게임" },
  ];

  const menu = document.querySelector("#start");
  const openButton = document.querySelector("#mascot-open");
  const screen = document.querySelector("#mascots");
  const title = document.querySelector("#mascots-title");
  const backButton = document.querySelector("#mascots-back");
  const picker = document.querySelector("#mascots-picker");
  const canvas = document.querySelector("#mascots-canvas");
  const fallback = document.querySelector("#mascots-image");
  const status = document.querySelector("#mascots-status");
  const clipBox = document.querySelector("#mascots-clips");
  const jointToggle = document.querySelector("#mascots-joints-toggle");
  const jointPanel = document.querySelector("#mascots-joints");
  const jointHold = document.querySelector("#mascots-joints-hold");
  const jointReset = document.querySelector("#mascots-joints-reset");
  const jointList = document.querySelector("#mascots-joints-list");
  const fields = {
    name: document.querySelector("#mascots-name"),
    tagline: document.querySelector("#mascots-tagline"),
    personality: document.querySelector("#mascots-personality"),
    role: document.querySelector("#mascots-role"),
    where: document.querySelector("#mascots-where"),
  };
  if (!screen || !openButton) return;

  // ---- 작은 행렬·사원수 도구(열 우선 4x4) ----

  /** 이동·회전(사원수)·크기로 4x4 행렬을 만듦 */
  function composeTRS(t, q, s) {
    const [x, y, z, w] = q;
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    return new Float32Array([
      (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
      (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
      (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
      t[0], t[1], t[2], 1,
    ]);
  }

  /** 4x4 행렬 곱 a * b */
  function mul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  /** 4x4 역행렬. 역행렬이 없으면 단위행렬 */
  function invert(m) {
    const inv = new Float32Array(16);
    inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
    inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
    inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
    inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
    inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
    inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
    inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
    inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
    inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
    inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
    inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
    inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
    inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
    inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
    inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
    inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
    const det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
    if (!det) return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    for (let i = 0; i < 16; i++) inv[i] /= det;
    return inv;
  }

  /** 두 사원수의 구면 보간 */
  function slerp(a, b, t) {
    let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    const sign = dot < 0 ? -1 : 1;
    dot *= sign;
    let k0 = 1 - t, k1 = t;
    if (dot < 0.9995) {
      const angle = Math.acos(dot);
      const sin = Math.sin(angle);
      k0 = Math.sin((1 - t) * angle) / sin;
      k1 = Math.sin(t * angle) / sin;
    }
    const out = [0, 1, 2, 3].map(i => k0 * a[i] + k1 * b[i] * sign);
    const length = Math.hypot(...out) || 1;
    return out.map(v => v / length);
  }

  // ---- GLB 읽기 ----

  const componentArrays = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const typeSizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

  /** 접근자(accessor)의 값을 새 타입 배열로 복사해 읽음. 띄엄띄엄 저장된(byteStride) 경우도 처리 */
  function readAccessor(gltf, bin, index) {
    const accessor = gltf.accessors[index];
    const view = gltf.bufferViews[accessor.bufferView];
    const ArrayType = componentArrays[accessor.componentType];
    const size = typeSizes[accessor.type];
    const itemBytes = size * ArrayType.BYTES_PER_ELEMENT;
    const stride = view.byteStride || itemBytes;
    const start = bin.byteOffset + (view.byteOffset || 0) + (accessor.byteOffset || 0);
    const out = new ArrayType(accessor.count * size);
    const bytes = new Uint8Array(bin.buffer, start);
    const copy = new Uint8Array(out.buffer);
    for (let i = 0; i < accessor.count; i++) copy.set(bytes.subarray(i * stride, i * stride + itemBytes), i * itemBytes);
    return out;
  }

  /** 정규화 정수(가중치 등)를 0~1 실수로 바꿈 */
  function toFloat(array, componentType) {
    if (array instanceof Float32Array) return array;
    const max = componentType === 5121 ? 255 : componentType === 5123 ? 65535 : 1;
    return Float32Array.from(array, v => v / max);
  }

  /** GLB 바이트를 해석해 그리기·애니메이션에 쓸 모델 정보로 바꿈 */
  function parseGlb(buffer, clipNames) {
    const view = new DataView(buffer);
    if (view.getUint32(0, true) !== 0x46546c67) throw new Error("GLB가 아님");
    const jsonLength = view.getUint32(12, true);
    const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
    const binStart = 20 + jsonLength + 8;
    const bin = new Uint8Array(buffer, binStart, view.getUint32(20 + jsonLength, true));

    const nodes = gltf.nodes.map((node, index) => ({
      index, name: node.name, children: node.children || [], parent: -1, mesh: node.mesh, skin: node.skin,
      t: node.translation || [0, 0, 0], q: node.rotation || [0, 0, 0, 1], s: node.scale || [1, 1, 1],
    }));
    nodes.forEach(node => node.children.forEach(child => { nodes[child].parent = node.index; }));

    const primitives = [];
    const meshNode = nodes.find(node => node.mesh !== undefined);
    const skin = meshNode.skin !== undefined ? gltf.skins[meshNode.skin] : null;
    for (const primitive of gltf.meshes[meshNode.mesh].primitives) {
      const attributes = primitive.attributes;
      const material = gltf.materials[primitive.material]?.pbrMetallicRoughness;
      const joints = attributes.JOINTS_0 !== undefined ? readAccessor(gltf, bin, attributes.JOINTS_0) : null;
      const weights = attributes.WEIGHTS_0 !== undefined
        ? toFloat(readAccessor(gltf, bin, attributes.WEIGHTS_0), gltf.accessors[attributes.WEIGHTS_0].componentType) : null;
      const indices = readAccessor(gltf, bin, primitive.indices);
      primitives.push({
        bindPositions: readAccessor(gltf, bin, attributes.POSITION),
        bindNormals: readAccessor(gltf, bin, attributes.NORMAL),
        joints, weights,
        indices: indices instanceof Uint16Array ? indices : Uint16Array.from(indices),
        color: material?.baseColorFactor || [0.8, 0.8, 0.8, 1],
      });
    }

    const inverseBind = skin ? readAccessor(gltf, bin, skin.inverseBindMatrices) : null;
    const clips = (gltf.animations || []).filter(animation => !clipNames || clipNames.has(animation.name)).map(animation => {
      const channels = animation.channels.map(channel => {
        const sampler = animation.samplers[channel.sampler];
        const size = channel.target.path === "rotation" ? 4 : 3;
        return {
          node: channel.target.node, path: channel.target.path, size,
          times: readAccessor(gltf, bin, sampler.input), values: readAccessor(gltf, bin, sampler.output),
          step: sampler.interpolation === "STEP",
        };
      });
      const duration = Math.max(...channels.map(channel => channel.times[channel.times.length - 1]), 0.001);
      return { name: animation.name, channels, duration };
    });
    const bounds = gltf.accessors[gltf.meshes[meshNode.mesh].primitives[0].attributes.POSITION];
    return { nodes, meshNode, skin, inverseBind, primitives, clips, bounds: { min: bounds.min, max: bounds.max } };
  }

  /** 클립의 time 순간 값을 노드 변환(t, q, s)에 적용함. 클립에 없는 노드는 기본 자세 */
  function poseAt(model, clip, time) {
    const pose = model.nodes.map(node => ({ t: node.t, q: node.q, s: node.s }));
    if (!clip) return pose;
    for (const channel of clip.channels) {
      const { times, values, size } = channel;
      let hi = times.findIndex(value => value >= time);
      if (hi < 0) hi = times.length - 1;
      const lo = Math.max(0, hi - 1);
      const span = times[hi] - times[lo];
      const ratio = channel.step || span <= 0 ? 0 : Math.min(1, Math.max(0, (time - times[lo]) / span));
      const a = Array.from(values.subarray(lo * size, lo * size + size));
      const b = Array.from(values.subarray(hi * size, hi * size + size));
      const value = channel.path === "rotation" ? slerp(a, b, ratio) : a.map((v, i) => v + (b[i] - v) * ratio);
      pose[channel.node][channel.path === "translation" ? "t" : channel.path === "rotation" ? "q" : "s"] = value;
    }
    return pose;
  }

  /** 포즈에서 노드 월드 행렬을 구함. 부모 행렬을 먼저 계산하는 재귀 */
  function worldMatrices(model, pose) {
    const world = new Array(model.nodes.length);
    const compute = index => {
      if (world[index]) return world[index];
      const node = model.nodes[index];
      const local = composeTRS(pose[index].t, pose[index].q, pose[index].s);
      world[index] = node.parent < 0 ? local : mul(compute(node.parent), local);
      return world[index];
    };
    model.nodes.forEach((_, index) => compute(index));
    return world;
  }

  /** 포즈에 맞춰 정점을 CPU에서 스키닝해 primitive.positions/normals에 채움. 메시 노드의 월드 행렬을 돌려줌 */
  function skinModel(model, pose) {
    const world = worldMatrices(model, pose);
    const meshWorld = world[model.meshNode.index];
    const toMesh = invert(meshWorld);
    let matrices = null;
    if (model.skin) {
      matrices = model.skin.joints.map((jointNode, i) => {
        const bind = model.inverseBind.subarray(i * 16, i * 16 + 16);
        return mul(mul(toMesh, world[jointNode]), bind);
      });
    }
    for (const primitive of model.primitives) {
      const count = primitive.bindPositions.length / 3;
      if (!primitive.positions) {
        primitive.positions = new Float32Array(primitive.bindPositions.length);
        primitive.normals = new Float32Array(primitive.bindNormals.length);
      }
      for (let v = 0; v < count; v++) {
        const px = primitive.bindPositions[v * 3], py = primitive.bindPositions[v * 3 + 1], pz = primitive.bindPositions[v * 3 + 2];
        const nx = primitive.bindNormals[v * 3], ny = primitive.bindNormals[v * 3 + 1], nz = primitive.bindNormals[v * 3 + 2];
        let ox = 0, oy = 0, oz = 0, onx = 0, ony = 0, onz = 0;
        if (matrices && primitive.joints) {
          for (let k = 0; k < 4; k++) {
            const weight = primitive.weights[v * 4 + k];
            if (!weight) continue;
            const m = matrices[primitive.joints[v * 4 + k]];
            ox += weight * (m[0] * px + m[4] * py + m[8] * pz + m[12]);
            oy += weight * (m[1] * px + m[5] * py + m[9] * pz + m[13]);
            oz += weight * (m[2] * px + m[6] * py + m[10] * pz + m[14]);
            onx += weight * (m[0] * nx + m[4] * ny + m[8] * nz);
            ony += weight * (m[1] * nx + m[5] * ny + m[9] * nz);
            onz += weight * (m[2] * nx + m[6] * ny + m[10] * nz);
          }
        } else {
          ox = px; oy = py; oz = pz; onx = nx; ony = ny; onz = nz;
        }
        const length = Math.hypot(onx, ony, onz) || 1;
        primitive.positions[v * 3] = ox;
        primitive.positions[v * 3 + 1] = oy;
        primitive.positions[v * 3 + 2] = oz;
        primitive.normals[v * 3] = onx / length;
        primitive.normals[v * 3 + 1] = ony / length;
        primitive.normals[v * 3 + 2] = onz / length;
      }
    }
    return meshWorld;
  }

  // ---- WebGL 그리기 ----

  const vertexShader = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    uniform mat4 uModel;
    uniform mat4 uView;
    uniform mat4 uProjection;
    varying vec3 vNormal;
    void main() {
      vec4 world = uModel * vec4(aPosition, 1.0);
      vNormal = mat3(uView) * mat3(uModel) * aNormal;
      gl_Position = uProjection * uView * world;
    }`;
  // 부드러운 하이라이트와 반구 환경광. 기본색은 선형 값이라 마지막에 sRGB로 바꿈.
  const fragmentShader = `
    precision mediump float;
    uniform vec3 uColor;
    varying vec3 vNormal;
    void main() {
      vec3 n = normalize(vNormal);
      if (!gl_FrontFacing) n = -n;
      vec3 key = normalize(vec3(-0.45, 0.7, 0.75));
      float diffuse = max(dot(n, key), 0.0);
      float hemi = 0.5 + 0.5 * n.y;
      float rim = pow(1.0 - max(n.z, 0.0), 3.0) * 0.18;
      float spec = pow(max(dot(n, normalize(key + vec3(0.0, 0.0, 1.0))), 0.0), 40.0) * 0.18;
      vec3 light = uColor * (0.38 + 0.25 * hemi + 0.62 * diffuse) + vec3(rim + spec);
      gl_FragColor = vec4(pow(light, vec3(1.0 / 2.2)), 1.0);
    }`;

  let gl = null;
  let program = null;
  let locations = null;
  let glFailed = false;
  const modelCache = new Map();
  let current = characters[0];
  let model = null;
  let clipName = "idle";
  let clipTime = 0;
  let lastFrame = 0;
  let frameId = 0;
  let drawables = [];
  let loadToken = 0;
  // 카메라: 회전(yaw, pitch)과 거리 배율(zoom). 캐릭터를 바꾸면 처음 값으로 돌아감.
  const camera = { yaw: 0.5, pitch: 0.12, zoom: 1 };
  let centerY = 1;
  let fitRadius = 3;

  /** 셰이더를 컴파일함 */
  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  /** 캔버스마다 독립된 WebGL 컨텍스트와 셰이더를 준비함 */
  function createGl(target) {
    const gl = target.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error("WebGL 없음");
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexShader));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentShader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const locations = {
      position: gl.getAttribLocation(program, "aPosition"), normal: gl.getAttribLocation(program, "aNormal"),
      model: gl.getUniformLocation(program, "uModel"), view: gl.getUniformLocation(program, "uView"),
      projection: gl.getUniformLocation(program, "uProjection"), color: gl.getUniformLocation(program, "uColor"),
    };
    gl.enable(gl.DEPTH_TEST);
    return { gl, program, locations };
  }

  /** WebGL을 준비함. 실패하면 false */
  function initGl() {
    if (gl) return true;
    if (glFailed) return false;
    try {
      ({ gl, program, locations } = createGl(canvas));
      return true;
    } catch (error) {
      glFailed = true;
      gl = null;
      return false;
    }
  }

  /** 모델의 primitive마다 GPU 버퍼를 만듦. 이전 캐릭터의 버퍼는 먼저 지움 */
  function buildDrawables(parsed, context, previous) {
    for (const old of previous) {
      context.deleteBuffer(old.position);
      context.deleteBuffer(old.normal);
      context.deleteBuffer(old.index);
    }
    return parsed.primitives.map(primitive => {
      const position = context.createBuffer();
      const normal = context.createBuffer();
      const index = context.createBuffer();
      context.bindBuffer(context.ELEMENT_ARRAY_BUFFER, index);
      context.bufferData(context.ELEMENT_ARRAY_BUFFER, primitive.indices, context.STATIC_DRAW);
      return { primitive, position, normal, index, count: primitive.indices.length };
    });
  }

  /** 전달받은 포즈로 정점을 갱신해 해당 캔버스의 GPU 버퍼에 올림 */
  function uploadPose(context, parsed, buffers, pose) {
    parsed.meshWorld = skinModel(parsed, pose);
    for (const drawable of buffers) {
      context.bindBuffer(context.ARRAY_BUFFER, drawable.position);
      context.bufferData(context.ARRAY_BUFFER, drawable.primitive.positions, context.DYNAMIC_DRAW);
      context.bindBuffer(context.ARRAY_BUFFER, drawable.normal);
      context.bufferData(context.ARRAY_BUFFER, drawable.primitive.normals, context.DYNAMIC_DRAW);
    }
  }

  // 사용자가 슬라이더로 정한 관절 회전(도). 노드 번호 → [x, y, z]. 클립 자세 위에 더해 적용함
  const manualJoints = new Map();

  /** 오일러 각(도, X→Y→Z 순)을 사원수 [x, y, z, w]로 바꿈 */
  function eulerToQuat(x, y, z) {
    const r = Math.PI / 360;
    const [sx, cx, sy, cy, sz, cz] = [Math.sin(x * r), Math.cos(x * r), Math.sin(y * r), Math.cos(y * r), Math.sin(z * r), Math.cos(z * r)];
    return [
      sx * cy * cz + cx * sy * sz,
      cx * sy * cz - sx * cy * sz,
      cx * cy * sz + sx * sy * cz,
      cx * cy * cz - sx * sy * sz,
    ];
  }

  /** 두 사원수의 곱 a·b(b를 먼저 적용하는 로컬 회전 합성) */
  function mulQuat(a, b) {
    return [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ];
  }

  /** 마스코트 보기의 현재 클립을 샘플링하고 사용자가 정한 관절 회전을 더함 */
  function updatePose() {
    const clip = model.clips.find(item => item.name === clipName);
    const pose = poseAt(model, clip, clipTime);
    for (const [index, [x, y, z]] of manualJoints) {
      if (x || y || z) pose[index] = { ...pose[index], q: mulQuat(pose[index].q, eulerToQuat(x, y, z)) };
    }
    uploadPose(gl, model, drawables, pose);
  }

  /** 투영 행렬 */
  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  }

  /** 대상(0, centerY, 0)을 yaw/pitch/거리로 바라보는 뷰 행렬 */
  function viewMatrix(distance, camera, centerY) {
    const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw), cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
    const eye = [distance * sy * cp, centerY + distance * sp, distance * cy * cp];
    const zAxis = [eye[0], eye[1] - centerY, eye[2]].map(v => v / distance);
    const xAxis = [zAxis[2], 0, -zAxis[0]];
    const xLength = Math.hypot(...xAxis) || 1;
    xAxis.forEach((v, i) => { xAxis[i] = v / xLength; });
    const yAxis = [zAxis[1] * xAxis[2] - zAxis[2] * xAxis[1], zAxis[2] * xAxis[0] - zAxis[0] * xAxis[2], zAxis[0] * xAxis[1] - zAxis[1] * xAxis[0]];
    const dot = axis => -(axis[0] * eye[0] + axis[1] * eye[1] + axis[2] * eye[2]);
    return new Float32Array([xAxis[0], yAxis[0], zAxis[0], 0, xAxis[1], yAxis[1], zAxis[1], 0, xAxis[2], yAxis[2], zAxis[2], 0, dot(xAxis), dot(yAxis), dot(zAxis), 1]);
  }

  /** 캔버스 크기를 화면 크기와 화면 배율에 맞춤 */
  function resizeCanvas(canvas) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  /** 로딩의 CSS 픽셀 좌표와 배율로 평행 투영함. 깊이는 기존 카메라의 0.1~100 범위를 사용함 */
  function stageProjection({ width, height, x, y, scale }) {
    const near = 0.1, far = 100;
    return new Float32Array([
      2 * scale / width, 0, 0, 0,
      0, 2 * scale / height, 0, 0,
      0, 0, -2 / (far - near), 0,
      2 * x / width - 1, 1 - 2 * y / height, -(far + near) / (far - near), 1,
    ]);
  }

  /** 단일 모델 또는 공용 캔버스의 한 모델을 그림. 공용 캔버스에서는 앞 모델이 뒤 모델 위에 오도록 깊이만 초기화함 */
  function draw(canvas, { gl, program, locations }, model, drawables, { camera, centerY, fitRadius }, placement) {
    if (!placement || placement.first) {
      resizeCanvas(canvas);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    } else {
      gl.clear(gl.DEPTH_BUFFER_BIT);
    }
    if (!model) return;
    gl.useProgram(program);
    const distance = fitRadius * camera.zoom;
    const projection = placement ? stageProjection(placement) : perspective(0.6, canvas.width / canvas.height, 0.1, 100);
    gl.uniformMatrix4fv(locations.projection, false, projection);
    gl.uniformMatrix4fv(locations.view, false, viewMatrix(distance, camera, centerY));
    gl.uniformMatrix4fv(locations.model, false, model.meshWorld);
    for (const drawable of drawables) {
      gl.bindBuffer(gl.ARRAY_BUFFER, drawable.position);
      gl.enableVertexAttribArray(locations.position);
      gl.vertexAttribPointer(locations.position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, drawable.normal);
      gl.enableVertexAttribArray(locations.normal);
      gl.vertexAttribPointer(locations.normal, 3, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(locations.color, drawable.primitive.color.slice(0, 3));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, drawable.index);
      gl.drawElements(gl.TRIANGLES, drawable.count, gl.UNSIGNED_SHORT, 0);
    }
  }

  /** 애니메이션 시간을 진행시키고 그림. 화면이 보이는 동안만 반복함 */
  function tick(now) {
    frameId = window.requestAnimationFrame(tick);
    const delta = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (!model) return;
    const clip = model.clips.find(item => item.name === clipName);
    // 관절 조절 중 "동작 멈추기"가 켜져 있으면 시간을 멈춰 자세를 고정함
    const held = !jointPanel.hidden && jointHold.checked;
    if (clip && !held) {
      clipTime += delta;
      if (clipTime >= clip.duration) {
        // 한 번짜리 동작이 끝나면 가만히로 돌아감
        if (loopClips.has(clipName)) clipTime %= clip.duration;
        else setClip("idle");
      }
    }
    updatePose();
    draw(canvas, { gl, program, locations }, model, drawables, { camera, centerY, fitRadius });
  }

  /** 그리기 반복을 시작함. 이미 돌고 있으면 그대로 둠 */
  function startLoop() {
    if (!frameId && gl) {
      lastFrame = performance.now();
      frameId = window.requestAnimationFrame(tick);
    }
  }

  /** 그리기 반복을 멈춤 */
  function stopLoop() {
    window.cancelAnimationFrame(frameId);
    frameId = 0;
  }

  // ---- 화면 구성 ----

  /** 관절 조절 슬라이더를 모델의 뼈대 목록으로 만듦. 사용자 회전값은 캐릭터를 바꾸면 초기화함 */
  function buildJointPanel() {
    manualJoints.clear();
    jointList.replaceChildren();
    for (const jointNode of model.skin?.joints ?? []) {
      const node = model.nodes[jointNode];
      const group = document.createElement("div");
      const name = document.createElement("strong");
      group.className = "mascots-joint";
      name.textContent = node.name;
      group.append(name);
      ["X", "Y", "Z"].forEach((axisName, axis) => {
        const label = document.createElement("label");
        const slider = document.createElement("input");
        const value = document.createElement("output");
        slider.type = "range";
        slider.min = "-90";
        slider.max = "90";
        slider.value = "0";
        slider.setAttribute("aria-label", node.name + " " + axisName + "축 회전");
        value.textContent = axisName + " 0°";
        slider.addEventListener("input", () => {
          const angles = manualJoints.get(jointNode) ?? [0, 0, 0];
          angles[axis] = Number(slider.value);
          manualJoints.set(jointNode, angles);
          value.textContent = axisName + " " + slider.value + "°";
        });
        label.append(slider, value);
        group.append(label);
      });
      jointList.append(group);
    }
  }

  /** 모든 관절 회전을 0도로 되돌림 */
  function resetJoints() {
    manualJoints.clear();
    for (const slider of jointList.querySelectorAll("input[type=range]")) {
      slider.value = "0";
      slider.nextElementSibling.textContent = slider.nextElementSibling.textContent.replace(/-?\d+°/, "0°");
    }
  }

  /** 동작 버튼의 눌림 상태를 맞춤 */
  function renderClipButtons() {
    for (const button of clipBox.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.clip === clipName));
    }
  }

  /** 동작을 바꾸고 처음부터 재생함 */
  function setClip(name) {
    clipName = name;
    clipTime = 0;
    renderClipButtons();
  }

  /** 모델의 클립 목록으로 동작 버튼을 만듦. 정해 둔 순서가 먼저임 */
  function buildClipButtons() {
    clipBox.replaceChildren();
    const order = Object.keys(clipLabels);
    const rank = name => (order.indexOf(name) < 0 ? 99 : order.indexOf(name));
    const names = model.clips.map(clip => clip.name).sort((a, b) => rank(a) - rank(b));
    for (const name of names) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "close";
      button.dataset.clip = name;
      button.textContent = clipLabels[name] || name;
      button.addEventListener("click", () => setClip(name));
      clipBox.append(button);
    }
    renderClipButtons();
  }

  /** 모델 크기에 맞춰 카메라 중심과 거리를 구함 */
  function getCameraFit({ min, max }) {
    const radius = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2;
    // 동작 중 점프·팔 벌림 여유로 1.35배. 세로 시야각 0.6rad의 절반(0.3)으로 거리를 구함.
    return { centerY: (min[1] + max[1]) / 2, fitRadius: (radius * 1.35) / Math.tan(0.3) };
  }

  /** 마스코트 보기 카메라를 처음 상태로 맞춤 */
  function fitCamera() {
    ({ centerY, fitRadius } = getCameraFit(model.bounds));
    camera.yaw = 0.5;
    camera.pitch = 0.12;
    camera.zoom = 1;
  }

  /** 선택한 캐릭터의 GLB를 불러와 화면에 반영함 */
  async function loadCharacter(character) {
    const token = ++loadToken;
    status.textContent = "불러오는 중…";
    try {
      if (!modelCache.has(character.id)) {
        const response = await fetch(base + character.id + "/" + character.id + ".glb");
        if (!response.ok) throw new Error("HTTP " + response.status);
        modelCache.set(character.id, parseGlb(await response.arrayBuffer()));
      }
      if (token !== loadToken) return;
      model = modelCache.get(character.id);
      drawables = buildDrawables(model, gl, drawables);
      clipName = "idle";
      clipTime = 0;
      fitCamera();
      buildClipButtons();
      buildJointPanel();
      status.textContent = "";
      startLoop();
    } catch (error) {
      if (token !== loadToken) return;
      showFallback("3D 모델을 불러오지 못해 사진으로 보여 줘요.");
    }
  }

  /** WebGL이나 모델 불러오기가 안 될 때 정지 이미지로 대신함 */
  function showFallback(message) {
    model = null;
    stopLoop();
    canvas.hidden = true;
    fallback.hidden = false;
    fallback.src = base + current.id + "/idle.png";
    fallback.alt = current.name;
    clipBox.replaceChildren();
    status.textContent = message;
  }

  /** 선택한 캐릭터의 설명을 반영하고 모델을 불러옴 */
  function renderCharacter() {
    for (const input of picker.querySelectorAll("input")) input.checked = input.value === current.id;
    fields.name.textContent = current.name;
    fields.tagline.textContent = current.tagline;
    fields.personality.textContent = current.personality;
    fields.role.textContent = current.role;
    fields.where.textContent = current.where;
    if (!initGl()) {
      showFallback("이 기기에서는 3D를 쓸 수 없어 사진으로 보여 줘요.");
      return;
    }
    canvas.hidden = false;
    fallback.hidden = true;
    loadCharacter(current);
  }

  /** 캐릭터 선택 칩을 만듦 */
  function buildPicker() {
    for (const character of characters) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const text = document.createElement("span");
      input.type = "radio";
      input.name = "mascot";
      input.value = character.id;
      text.textContent = character.name;
      input.addEventListener("change", () => {
        current = character;
        renderCharacter();
      });
      label.append(input, text);
      picker.append(label);
    }
  }

  // ---- 조작: 드래그 회전, 휠·핀치 확대, 방향키 ----

  const pointers = new Map();
  let pinchStart = 1;
  let zoomStart = 1;
  const zoomMin = 0.45;
  const zoomMax = 1.6;
  const pitchMin = -0.6;
  const pitchMax = 1.1;

  canvas.addEventListener("pointerdown", event => {
    // 캡처를 못 잡아도 드래그 자체는 동작해야 하므로 실패는 무시함
    try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* 무시 */ }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      zoomStart = camera.zoom;
    }
  });
  canvas.addEventListener("pointermove", event => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    if (pointers.size === 1) {
      camera.yaw -= (event.clientX - last.x) * 0.01;
      // 위아래는 너무 눕거나 뒤집히지 않게 제한함
      camera.pitch = Math.max(pitchMin, Math.min(pitchMax, camera.pitch + (event.clientY - last.y) * 0.01));
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      camera.zoom = Math.max(zoomMin, Math.min(zoomMax, zoomStart * pinchStart / (Math.hypot(a.x - b.x, a.y - b.y) || 1)));
    }
  });
  for (const type of ["pointerup", "pointercancel"]) {
    canvas.addEventListener(type, event => pointers.delete(event.pointerId));
  }
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    camera.zoom = Math.max(zoomMin, Math.min(zoomMax, camera.zoom * Math.exp(event.deltaY * 0.001)));
  }, { passive: false });
  canvas.addEventListener("keydown", event => {
    const step = 0.12;
    if (event.key === "ArrowLeft") camera.yaw += step;
    else if (event.key === "ArrowRight") camera.yaw -= step;
    else if (event.key === "ArrowUp") camera.pitch = Math.min(pitchMax, camera.pitch + step);
    else if (event.key === "ArrowDown") camera.pitch = Math.max(pitchMin, camera.pitch - step);
    else if (event.key === "+" || event.key === "=") camera.zoom = Math.max(zoomMin, camera.zoom * 0.9);
    else if (event.key === "-") camera.zoom = Math.min(zoomMax, camera.zoom * 1.1);
    else return;
    event.preventDefault();
  });

  /** 시작 메뉴에서 마스코트 화면을 엶 */
  function enter() {
    menu.hidden = true;
    screen.hidden = false;
    renderCharacter();
    title.focus();
  }

  /** 마스코트 화면을 닫고 시작 메뉴로 돌아감. 그리기도 멈춤 */
  function leave() {
    stopLoop();
    screen.hidden = true;
    menu.hidden = false;
    openButton.focus();
  }

  // 별도 캔버스에서 모델과 포즈를 그릴 수 있도록 공용 엔진을 노출함.
  window.PhynicsMascotEngine = {
    parseGlb, poseAt, slerp, createGl, buildDrawables, uploadPose, draw, getCameraFit,
  };

  buildPicker();
  openButton.addEventListener("click", enter);
  backButton.addEventListener("click", leave);
  jointToggle.addEventListener("click", () => {
    jointPanel.hidden = !jointPanel.hidden;
    jointToggle.setAttribute("aria-expanded", String(!jointPanel.hidden));
  });
  jointReset.addEventListener("click", resetJoints);
  // 앱을 다른 탭으로 보낼 때는 멈추고 돌아오면 다시 그림
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopLoop();
    else if (!screen.hidden) startLoop();
  });
})();
