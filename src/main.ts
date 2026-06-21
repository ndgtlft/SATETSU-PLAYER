import * as THREE from "three";
import "./style.css";

// Prototype question: does touch-held magnetism make dry iron sand feel tactile?

const canvas = document.querySelector<HTMLCanvasElement>("#scene");
const resetButton = document.querySelector<HTMLButtonElement>("#resetButton");

if (!canvas || !resetButton) {
  throw new Error("Missing required DOM nodes.");
}

const canvasElement = canvas;

type StartupLayout = {
  boardDepth: number;
  boardWidth: number;
  densityScale: number;
  gridCols: number;
  gridRows: number;
  needleCount: number;
};

const BASE_BOARD_WIDTH = 13.8;
const BASE_BOARD_DEPTH = 10.8;
const BASE_GRID_COLS = 120;
const BASE_GRID_ROWS = 88;
const BASE_NEEDLE_COUNT = 36000;
const BASE_VIEWPORT_AREA = 1440 * 900;
const SAND_AMOUNT_MULTIPLIER = 7.5;
const NEEDLE_THICKNESS_MULTIPLIER = 1.5;

function clampNumber(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function roundToMultiple(value: number, multiple: number) {
  return Math.round(value / multiple) * multiple;
}

function createStartupLayout(): StartupLayout {
  const viewportWidth = Math.max(320, document.documentElement.clientWidth || window.innerWidth);
  const viewportHeight = Math.max(480, window.innerHeight || document.documentElement.clientHeight);
  const aspect = viewportWidth / viewportHeight;
  const areaScale = Math.pow((viewportWidth * viewportHeight) / BASE_VIEWPORT_AREA, 0.85);
  const needleCount = roundToMultiple(
    clampNumber(BASE_NEEDLE_COUNT * areaScale * SAND_AMOUNT_MULTIPLIER, 18000 * SAND_AMOUNT_MULTIPLIER, 64000 * SAND_AMOUNT_MULTIPLIER),
    500,
  );
  const boardWidth = clampNumber(BASE_BOARD_WIDTH * Math.max(1, aspect / 1.55), BASE_BOARD_WIDTH, 19.5);
  const portraitDepthScale = aspect < 0.82 ? 1 + (0.82 - aspect) * 0.45 : 1;
  const boardDepth = clampNumber(BASE_BOARD_DEPTH * portraitDepthScale, BASE_BOARD_DEPTH, 13.6);
  const gridScale = Math.sqrt(needleCount / BASE_NEEDLE_COUNT);
  const densityScale = clampNumber(
    (needleCount / BASE_NEEDLE_COUNT) * ((BASE_BOARD_WIDTH * BASE_BOARD_DEPTH) / (boardWidth * boardDepth)),
    0.55,
    1.55,
  );

  return {
    boardDepth,
    boardWidth,
    densityScale,
    gridCols: Math.round(clampNumber(BASE_GRID_COLS * gridScale * (boardWidth / BASE_BOARD_WIDTH), 84, 304)),
    gridRows: Math.round(clampNumber(BASE_GRID_ROWS * gridScale * (boardDepth / BASE_BOARD_DEPTH), 64, 248)),
    needleCount,
  };
}

const startupLayout = createStartupLayout();
const BOARD_WIDTH = startupLayout.boardWidth;
const BOARD_DEPTH = startupLayout.boardDepth;
const NEEDLE_COUNT = startupLayout.needleCount;
const GRID_COLS = startupLayout.gridCols;
const GRID_ROWS = startupLayout.gridRows;
const CELL_WIDTH = BOARD_WIDTH / GRID_COLS;
const CELL_DEPTH = BOARD_DEPTH / GRID_ROWS;
const DUST_COUNT = Math.max(900, Math.round(NEEDLE_COUNT * 0.05));
const DENSITY_START_COUNT = 24 * startupLayout.densityScale;
const DENSITY_RANGE_COUNT = 72 * startupLayout.densityScale;
const MAGNET_CONTACT_RADIUS = 0.17;
const MAGNET_CONTACT_MIN_RADIUS = 0.01;
const ATTACHED_SAND_FIELD_SLOTS = 18;
const ATTACHED_SAND_ORIENT_RADIUS = 0.58;
const POINTER_ORIENT_RADIUS = 0.78;
const MAGNET_CONTACT_RADIUS_SQ = MAGNET_CONTACT_RADIUS * MAGNET_CONTACT_RADIUS;
const ATTACHED_SAND_ORIENT_RADIUS_SQ = ATTACHED_SAND_ORIENT_RADIUS * ATTACHED_SAND_ORIENT_RADIUS;
const POINTER_ORIENT_RADIUS_SQ = POINTER_ORIENT_RADIUS * POINTER_ORIENT_RADIUS;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

canvas.dataset.needleCount = String(NEEDLE_COUNT);
canvas.dataset.boardWidth = BOARD_WIDTH.toFixed(2);
canvas.dataset.boardDepth = BOARD_DEPTH.toFixed(2);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: "high-performance",
});
renderer.setClearColor(0xebedeb, 1);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xebedeb, 9.5, 18);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
const cameraTarget = new THREE.Vector3(0, 0.02, -0.08);

const ambient = new THREE.HemisphereLight(0xf7f4ea, 0x7b7a73, 2.15);
scene.add(ambient);

const keyLight = new THREE.DirectionalLight(0xfffbef, 3.1);
keyLight.position.set(-3.2, 6.8, 4.5);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xcdd8e4, 0.85);
fillLight.position.set(4, 3.6, -3.5);
scene.add(fillLight);

const boardTexture = new THREE.TextureLoader().load("/paper-base.png");
boardTexture.colorSpace = THREE.SRGBColorSpace;
boardTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

const boardGeometry = new THREE.PlaneGeometry(BOARD_WIDTH + 1.4, BOARD_DEPTH + 8.0, 1, 1);
const boardMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: boardTexture,
  roughness: 0.93,
  metalness: 0.02,
});
const board = new THREE.Mesh(boardGeometry, boardMaterial);
board.rotation.x = -Math.PI / 2;
board.position.y = -0.006;
scene.add(board);

const dustGeometry = new THREE.BufferGeometry();
const dustPositions = new Float32Array(DUST_COUNT * 3);
let seed = 7423981;

function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

for (let i = 0; i < dustPositions.length; i += 3) {
  dustPositions[i] = (random() - 0.5) * BOARD_WIDTH;
  dustPositions[i + 1] = 0.003;
  dustPositions[i + 2] = (random() - 0.5) * BOARD_DEPTH;
}

dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
const dustMaterial = new THREE.PointsMaterial({
  color: 0x1d1c19,
  size: 0.008,
  transparent: true,
  opacity: 0.18,
  depthWrite: false,
});
const dust = new THREE.Points(dustGeometry, dustMaterial);
scene.add(dust);

const needleGeometry = new THREE.ConeGeometry(0.5, 1, 5, 1);
needleGeometry.translate(0, 0, 0);
const needleMaterial = new THREE.MeshStandardMaterial({
  color: 0x151411,
  roughness: 0.88,
  metalness: 0.12,
  vertexColors: true,
});
const needles = new THREE.InstancedMesh(needleGeometry, needleMaterial, NEEDLE_COUNT);
needles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(needles);

const originX = new Float32Array(NEEDLE_COUNT);
const originZ = new Float32Array(NEEDLE_COUNT);
const positionX = new Float32Array(NEEDLE_COUNT);
const positionZ = new Float32Array(NEEDLE_COUNT);
const velocityX = new Float32Array(NEEDLE_COUNT);
const velocityZ = new Float32Array(NEEDLE_COUNT);
const baseLength = new Float32Array(NEEDLE_COUNT);
const baseThickness = new Float32Array(NEEDLE_COUNT);
const restYaw = new Float32Array(NEEDLE_COUNT);
const phase = new Float32Array(NEEDLE_COUNT);
const cellIndex = new Int32Array(NEEDLE_COUNT);
const gridCounts = new Uint16Array(GRID_COLS * GRID_ROWS);
const attachedToCursor = new Uint8Array(NEEDLE_COUNT);
const attachOffsetX = new Float32Array(NEEDLE_COUNT);
const attachOffsetZ = new Float32Array(NEEDLE_COUNT);
const attachedFieldX = new Float32Array(ATTACHED_SAND_FIELD_SLOTS);
const attachedFieldZ = new Float32Array(ATTACHED_SAND_FIELD_SLOTS);
let attachedFieldCount = 0;
let attachedSandCount = 0;
let attachedFieldPower = 0;

function densityMask(x: number, z: number) {
  const wave =
    0.56 +
    0.18 * Math.sin(x * 1.8 + z * 0.7) +
    0.13 * Math.sin(z * 2.7 - x * 0.45) +
    0.1 * Math.sin((x + z) * 3.6);
  const leftPatch = Math.exp(-((x + 3.0) ** 2 / 3.8 + (z - 0.8) ** 2 / 1.1)) * 0.45;
  const lowPatch = Math.exp(-((x - 2.1) ** 2 / 2.7 + (z + 1.35) ** 2 / 0.9)) * 0.38;
  const sparseCut = Math.exp(-(x ** 2 / 15 + (z - 2.1) ** 2 / 0.7)) * 0.26;
  return Math.max(0.12, Math.min(0.94, wave + leftPatch + lowPatch - sparseCut));
}

function createInitialLayer() {
  let made = 0;
  let attempts = 0;
  seed = 7423981;

  while (made < NEEDLE_COUNT && attempts < NEEDLE_COUNT * 80) {
    attempts += 1;
    const x = (random() - 0.5) * BOARD_WIDTH;
    const z = (random() - 0.5) * BOARD_DEPTH;
    if (random() > densityMask(x, z)) {
      continue;
    }

    originX[made] = x;
    originZ[made] = z;
    baseLength[made] = 0.032 + random() * 0.023;
    baseThickness[made] = 0.0038 + random() * 0.0024;
    restYaw[made] = random() * Math.PI * 2;
    phase[made] = random() * Math.PI * 2;
    made += 1;
  }

  for (; made < NEEDLE_COUNT; made += 1) {
    originX[made] = (random() - 0.5) * BOARD_WIDTH;
    originZ[made] = (random() - 0.5) * BOARD_DEPTH;
    baseLength[made] = 0.032 + random() * 0.023;
    baseThickness[made] = 0.0038 + random() * 0.0024;
    restYaw[made] = random() * Math.PI * 2;
    phase[made] = random() * Math.PI * 2;
  }
}

function resetSimulation() {
  positionX.set(originX);
  positionZ.set(originZ);
  velocityX.fill(0);
  velocityZ.fill(0);
  attachedToCursor.fill(0);
  attachOffsetX.fill(0);
  attachOffsetZ.fill(0);
  attachedFieldCount = 0;
  attachedSandCount = 0;
  attachedFieldPower = 0;
  updateSpatialGrid();
  updateNeedleMatrices(0, false);
}

function clampToBoard(value: number, size: number) {
  return Math.max(-size / 2, Math.min(size / 2, value));
}

function getCellIndex(x: number, z: number) {
  const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((x + BOARD_WIDTH / 2) / CELL_WIDTH)));
  const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((z + BOARD_DEPTH / 2) / CELL_DEPTH)));
  return row * GRID_COLS + col;
}

function updateSpatialGrid() {
  gridCounts.fill(0);

  for (let i = 0; i < NEEDLE_COUNT; i += 1) {
    const index = getCellIndex(positionX[i], positionZ[i]);
    cellIndex[i] = index;
    gridCounts[index] += 1;
  }
}

function neighborCount(index: number) {
  const col = index % GRID_COLS;
  const row = Math.floor(index / GRID_COLS);
  let total = 0;

  for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
    const y = row + rowOffset;
    if (y < 0 || y >= GRID_ROWS) {
      continue;
    }

    for (let colOffset = -1; colOffset <= 1; colOffset += 1) {
      const x = col + colOffset;
      if (x < 0 || x >= GRID_COLS) {
        continue;
      }

      total += gridCounts[y * GRID_COLS + x];
    }
  }

  return total;
}

function clearAttachedMagneticField() {
  attachedFieldCount = 0;
  attachedSandCount = 0;
  attachedFieldPower = 0;
}

function rebuildAttachedMagneticField() {
  attachedFieldCount = 0;
  attachedSandCount = 0;

  for (let i = 0; i < NEEDLE_COUNT; i += 1) {
    if (attachedToCursor[i] === 1) {
      attachedSandCount += 1;
    }
  }

  if (attachedSandCount === 0) {
    attachedFieldPower = 0;
    return;
  }

  const stride = Math.max(1, Math.floor(attachedSandCount / ATTACHED_SAND_FIELD_SLOTS));
  let seen = 0;

  for (let i = 0; i < NEEDLE_COUNT && attachedFieldCount < ATTACHED_SAND_FIELD_SLOTS; i += 1) {
    if (attachedToCursor[i] === 0) {
      continue;
    }

    if (seen % stride === 0) {
      attachedFieldX[attachedFieldCount] = positionX[i];
      attachedFieldZ[attachedFieldCount] = positionZ[i];
      attachedFieldCount += 1;
    }

    seen += 1;
  }

  attachedFieldPower = Math.min(1, Math.sqrt(attachedSandCount / (44 * startupLayout.densityScale)));
}

const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pointerNdc = new THREE.Vector2();
const pointerWorld = new THREE.Vector3();
let pointerActive = false;
let magnetPressed = false;
let magnetPointerId: number | null = null;
let renderDirty = false;

function updateMagnetFromClientPoint(x: number, y: number) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((x - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -(((y - rect.top) / rect.height) * 2 - 1);
  raycaster.setFromCamera(pointerNdc, camera);

  const hit = raycaster.ray.intersectPlane(groundPlane, pointerWorld);
  if (!hit) {
    pointerActive = false;
    return;
  }

  pointerWorld.x = clampToBoard(pointerWorld.x, BOARD_WIDTH + 0.8);
  pointerWorld.z = clampToBoard(pointerWorld.z, BOARD_DEPTH + 0.8);
  pointerActive =
    Math.abs(pointerWorld.x) <= BOARD_WIDTH / 2 + 0.5 &&
    Math.abs(pointerWorld.z) <= BOARD_DEPTH / 2 + 0.5;
}

function attachNeedleToMagnet(index: number, x: number, z: number) {
  const fromMagnetX = x - pointerWorld.x;
  const fromMagnetZ = z - pointerWorld.z;
  const fromMagnetDistance = Math.hypot(fromMagnetX, fromMagnetZ);
  const angle = fromMagnetDistance > 0.01 ? Math.atan2(fromMagnetZ, fromMagnetX) : phase[index] * 2.31;
  const seededRadius =
    MAGNET_CONTACT_MIN_RADIUS +
    (MAGNET_CONTACT_RADIUS - MAGNET_CONTACT_MIN_RADIUS) *
      Math.sqrt(0.5 + Math.sin(phase[index] * 9.73) * 0.5);
  const contactRadius = clampNumber(
    fromMagnetDistance * 0.34 + seededRadius * 0.66,
    MAGNET_CONTACT_MIN_RADIUS,
    MAGNET_CONTACT_RADIUS,
  );

  attachedToCursor[index] = 1;
  attachOffsetX[index] = Math.cos(angle) * contactRadius + Math.cos(phase[index]) * 0.012;
  attachOffsetZ[index] = Math.sin(angle) * contactRadius + Math.sin(phase[index] * 1.37) * 0.012;
  velocityX[index] = 0;
  velocityZ[index] = 0;
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || magnetPressed) {
    return;
  }

  event.preventDefault();
  magnetPointerId = event.pointerId;
  magnetPressed = true;
  canvas.setPointerCapture(event.pointerId);
  updateMagnetFromClientPoint(event.clientX, event.clientY);
  renderDirty = true;
});

canvas.addEventListener("pointermove", (event) => {
  if (!magnetPressed || event.pointerId !== magnetPointerId) {
    return;
  }

  event.preventDefault();
  updateMagnetFromClientPoint(event.clientX, event.clientY);
});

function endMagnetPress(event?: PointerEvent) {
  if (event && event.pointerId !== magnetPointerId) {
    return;
  }

  const pointerId = event?.pointerId ?? magnetPointerId;
  if (pointerId !== null && canvasElement.hasPointerCapture(pointerId)) {
    canvasElement.releasePointerCapture(pointerId);
  }

  magnetPressed = false;
  magnetPointerId = null;
  pointerActive = false;
  renderDirty = releaseCursorSand() || true;
}

canvas.addEventListener("pointerup", endMagnetPress);
canvas.addEventListener("pointercancel", endMagnetPress);
window.addEventListener("pointerleave", () => {
  if (magnetPressed) {
    endMagnetPress();
  }
});
window.addEventListener("blur", () => {
  endMagnetPress();
});

resetButton.addEventListener("click", resetSimulation);
window.addEventListener("keydown", (event) => {
  if (event.key.toLowerCase() === "r") {
    resetSimulation();
  }
});

const dummy = new THREE.Object3D();
const color = new THREE.Color();
const direction = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const renderClock = new THREE.Clock();

function releaseCursorSand() {
  let released = false;

  for (let i = 0; i < NEEDLE_COUNT; i += 1) {
    if (attachedToCursor[i] === 0) {
      continue;
    }

    attachedToCursor[i] = 0;
    attachOffsetX[i] = 0;
    attachOffsetZ[i] = 0;
    velocityX[i] = 0;
    velocityZ[i] = 0;
    released = true;
  }

  clearAttachedMagneticField();
  return released;
}

function simulate(dt: number) {
  updateSpatialGrid();
  const now = performance.now() * 0.001;
  const magnetEngaged = pointerActive && magnetPressed;

  if (!magnetEngaged) {
    velocityX.fill(0);
    velocityZ.fill(0);
    clearAttachedMagneticField();
    return false;
  }

  rebuildAttachedMagneticField();

  for (let i = 0; i < NEEDLE_COUNT; i += 1) {
    const x = positionX[i];
    const z = positionZ[i];

    if (attachedToCursor[i] === 1) {
      const tremble = 0.012 * Math.sin(now * 5.4 + phase[i]);
      const offsetDistanceSq = attachOffsetX[i] * attachOffsetX[i] + attachOffsetZ[i] * attachOffsetZ[i];

      if (offsetDistanceSq > MAGNET_CONTACT_RADIUS_SQ) {
        const offsetDistance = Math.sqrt(offsetDistanceSq);
        const trim = 1 - Math.min(1, 18 * dt);
        const targetScale = MAGNET_CONTACT_RADIUS / Math.max(offsetDistance, 0.001);
        attachOffsetX[i] = attachOffsetX[i] * (trim + targetScale * (1 - trim));
        attachOffsetZ[i] = attachOffsetZ[i] * (trim + targetScale * (1 - trim));
      }

      const targetX = pointerWorld.x + attachOffsetX[i] + Math.cos(phase[i]) * tremble;
      const targetZ = pointerWorld.z + attachOffsetZ[i] + Math.sin(phase[i] * 1.3) * tremble;
      const follow = Math.min(1, 76 * dt);

      positionX[i] = clampToBoard(x + (targetX - x) * follow, BOARD_WIDTH);
      positionZ[i] = clampToBoard(z + (targetZ - z) * follow, BOARD_DEPTH);
      velocityX[i] = 0;
      velocityZ[i] = 0;
      continue;
    }

    const toMagnetX = pointerWorld.x - x;
    const toMagnetZ = pointerWorld.z - z;
    const magnetDistanceSq = toMagnetX * toMagnetX + toMagnetZ * toMagnetZ;

    if (magnetDistanceSq < MAGNET_CONTACT_RADIUS_SQ) {
      attachNeedleToMagnet(i, x, z);
      continue;
    }

    velocityX[i] = 0;
    velocityZ[i] = 0;
  }

  return true;
}

function updateNeedleMatrices(time: number, magnetEngaged: boolean) {
  for (let i = 0; i < NEEDLE_COUNT; i += 1) {
    const x = positionX[i];
    const z = positionZ[i];
    const index = cellIndex[i];
    const localDensity = Math.min(1, Math.max(0, (neighborCount(index) - DENSITY_START_COUNT) / DENSITY_RANGE_COUNT));

    let magnet = 0;
    let stand = 0;
    let towardX = Math.cos(restYaw[i]);
    let towardZ = Math.sin(restYaw[i]);

    if (magnetEngaged && attachedToCursor[i] === 1) {
      magnet = 0.95;
      stand = 1.1;
      towardX = Math.cos(phase[i]);
      towardZ = Math.sin(phase[i]);
    } else if (magnetEngaged) {
      const toX = pointerWorld.x - x;
      const toZ = pointerWorld.z - z;
      const distanceSq = toX * toX + toZ * toZ;

      if (distanceSq < POINTER_ORIENT_RADIUS_SQ) {
        const distance = Math.sqrt(distanceSq);
        magnet = (1 - distance / POINTER_ORIENT_RADIUS) ** 2;
        stand = Math.exp(-(distance * distance) / 0.46);
        towardX = toX / Math.max(distance, 0.02);
        towardZ = toZ / Math.max(distance, 0.02);
      }

      if (attachedFieldCount > 0) {
        let nearestFieldIndex = -1;
        let nearestFieldDistanceSq = ATTACHED_SAND_ORIENT_RADIUS_SQ;

        for (let fieldIndex = 0; fieldIndex < attachedFieldCount; fieldIndex += 1) {
          const fieldToX = attachedFieldX[fieldIndex] - x;
          const fieldToZ = attachedFieldZ[fieldIndex] - z;
          const fieldDistanceSq = fieldToX * fieldToX + fieldToZ * fieldToZ;

          if (fieldDistanceSq < nearestFieldDistanceSq) {
            nearestFieldDistanceSq = fieldDistanceSq;
            nearestFieldIndex = fieldIndex;
          }
        }

        if (nearestFieldIndex >= 0) {
          const fieldDistance = Math.sqrt(nearestFieldDistanceSq);
          const chainMagnet =
            (1 - fieldDistance / ATTACHED_SAND_ORIENT_RADIUS) ** 2 *
            (0.3 + attachedFieldPower * 0.7);

          if (chainMagnet > magnet) {
            const fieldToX = attachedFieldX[nearestFieldIndex] - x;
            const fieldToZ = attachedFieldZ[nearestFieldIndex] - z;
            magnet = chainMagnet;
            stand = Math.max(stand, chainMagnet * 0.9);
            towardX = fieldToX / Math.max(fieldDistance, 0.02);
            towardZ = fieldToZ / Math.max(fieldDistance, 0.02);
          }
        }
      }
    }

    const restLift = 0.035 + localDensity * 0.14;
    const vertical = restLift + stand * 0.72 + magnet * 0.14;
    const horizontal = Math.max(0.12, 1.0 - stand * 0.72);
    const noiseYaw = restYaw[i] + Math.sin(time * 0.55 + phase[i]) * 0.12 * Math.min(1, magnet * 1.2);
    const randomX = Math.cos(noiseYaw);
    const randomZ = Math.sin(noiseYaw);
    const leanMix = Math.min(1, magnet * 1.55);

    direction
      .set(
        (towardX * leanMix + randomX * (1 - leanMix)) * horizontal,
        vertical,
        (towardZ * leanMix + randomZ * (1 - leanMix)) * horizontal,
      )
      .normalize();

    const length = baseLength[i] * (0.58 + localDensity * 0.72 + stand * 1.35 + magnet * 0.18);
    const thickness = baseThickness[i] * NEEDLE_THICKNESS_MULTIPLIER * (0.68 + localDensity * 0.24);
    const lift = 0.003 + localDensity * 0.009;

    quaternion.setFromUnitVectors(Y_AXIS, direction);
    dummy.position.set(
      x + direction.x * length * 0.5,
      lift + direction.y * length * 0.5,
      z + direction.z * length * 0.5,
    );
    dummy.quaternion.copy(quaternion);
    dummy.scale.set(thickness, length, thickness);
    dummy.updateMatrix();
    needles.setMatrixAt(i, dummy.matrix);
  }

  needles.instanceMatrix.needsUpdate = true;
}

function colorizeNeedles() {
  for (let i = 0; i < NEEDLE_COUNT; i += 1) {
    const tone = 0.045 + random() * 0.075;
    color.setRGB(tone, tone * 0.96, tone * 0.86);
    needles.setColorAt(i, color);
  }

  if (needles.instanceColor) {
    needles.instanceColor.needsUpdate = true;
  }
}

function resize() {
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const aspect = width / height;
  const portrait = aspect < 0.82;

  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = portrait ? 47 : 42;
  camera.position.set(0, portrait ? 7.6 : 6.6, portrait ? 4.55 : 4.6);
  camera.lookAt(cameraTarget);
  camera.updateProjectionMatrix();
}

window.addEventListener("resize", resize);

function animate() {
  const dt = Math.min(0.033, renderClock.getDelta());
  const time = renderClock.elapsedTime;
  const changed = simulate(dt);

  if (changed || renderDirty) {
    updateSpatialGrid();
    updateNeedleMatrices(time, changed && magnetPressed);
    renderDirty = false;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

createInitialLayer();
colorizeNeedles();
resetSimulation();
resize();
animate();
