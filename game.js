import * as THREE from "three";

const $ = (id) => document.getElementById(id);

const BLOCK = Object.freeze({
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  WOOD: 4,
  LEAVES: 5,
  SAND: 6
});

const BLOCK_INFO = {
  1: { name: "Grass", color: "#5d9d43", palette: ["#4f9140", "#5fa549", "#6caf50", "#47843a"] },
  2: { name: "Dirt", color: "#95613b", palette: ["#80502f", "#95613b", "#a66f45", "#895736"] },
  3: { name: "Stone", color: "#858d91", palette: ["#747d82", "#8b9498", "#9aa1a3", "#687176"] },
  4: { name: "Wood", color: "#a87543", palette: ["#80502e", "#a87543", "#bd8a54", "#946038"] },
  5: { name: "Leaves", color: "#438b43", palette: ["#34763b", "#438b43", "#559b4b", "#2e6836"] },
  6: { name: "Sand", color: "#d5c18a", palette: ["#c7b47d", "#d5c18a", "#e0cf9c", "#bba873"] }
};

const HOTBAR_BLOCKS = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.WOOD, BLOCK.LEAVES, BLOCK.SAND];
const STORAGE_KEY = "minebuild-world-v1";
const WORLD_RADIUS = 24;
const PLAYER_HEIGHT = 1.8;
const PLAYER_RADIUS = 0.29;
const EYE_HEIGHT = 1.62;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8bc5e9);
scene.fog = new THREE.Fog(0x8bc5e9, 38, 77);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.1, 150);
camera.rotation.order = "YXZ";

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
$("world").appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe8f6ff, 0x66704d, 1.65));
const sun = new THREE.DirectionalLight(0xfff2d9, 2.0);
sun.position.set(-35, 65, 28);
scene.add(sun);

const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
const blockMaterials = {};
const world = new Map();
const terrainHeights = new Map();
let worldSeed = 0;
let removedBlocks = new Set();
let placedBlocks = new Map();
let selectedSlot = 0;
let targetBlock = null;
let isLocked = false;
let hasStarted = false;
let toastTimer = 0;
let uiTimer = 0;
const keys = new Set();

const player = {
  x: 0,
  y: 8,
  z: 0,
  velocityY: 0,
  onGround: false,
  yaw: 0,
  pitch: 0
};

let instanceMeshes = [];
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.015, 1.015, 1.015)),
  new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: true })
);
highlight.visible = false;
scene.add(highlight);

function readSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || !Number.isFinite(value.seed)) return null;
    return value;
  } catch (error) {
    console.warn("MineBuild could not read its local save.", error);
    return null;
  }
}

function makeSeed() {
  return Math.floor(Math.random() * 900000000) + 100000000;
}

function key3(x, y, z) {
  return x + "," + y + "," + z;
}

function key2(x, z) {
  return x + "," + z;
}

function hash01(x, z, seed) {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 0.017) * 43758.5453123;
  return n - Math.floor(n);
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function valueNoise(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = smooth(x - x0);
  const tz = smooth(z - z0);
  const a = hash01(x0, z0, seed);
  const b = hash01(x0 + 1, z0, seed);
  const c = hash01(x0, z0 + 1, seed);
  const d = hash01(x0 + 1, z0 + 1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
}

function terrainHeight(x, z, seed) {
  const broad = valueNoise(x * 0.045, z * 0.045, seed);
  const detail = valueNoise(x * 0.12, z * 0.12, seed + 391);
  return Math.max(4, Math.min(13, Math.floor(5 + broad * 5.5 + detail * 2.2)));
}

function makePixelTexture(type, face) {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  const info = BLOCK_INFO[type];
  const palette = info.palette;

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      let colors = palette;
      if (type === BLOCK.GRASS && face === "side" && y < 3) {
        colors = ["#4b913e", "#5da84a", "#6cb451", "#438239"];
      }
      if (type === BLOCK.WOOD && face === "top") {
        const dx = x - 7.5;
        const dy = y - 7.5;
        const ring = Math.floor(Math.sqrt(dx * dx + dy * dy)) % 3;
        colors = ring === 0 ? ["#d0a16a", "#bd8a54"] : (ring === 1 ? ["#936039", "#a87543"] : ["#80502e", "#946038"]);
      }
      const pick = Math.floor(hash01(x + type * 9, y + (face === "top" ? 51 : 13), type * 71) * colors.length);
      ctx.fillStyle = colors[pick];
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createBlockMaterials() {
  for (const rawType of Object.keys(BLOCK_INFO)) {
    const type = Number(rawType);
    const sideTexture = makePixelTexture(type, "side");
    const topTexture = makePixelTexture(type, "top");
    const bottomTexture = type === BLOCK.GRASS ? makePixelTexture(BLOCK.DIRT, "side") : topTexture;
    const side = new THREE.MeshLambertMaterial({ map: sideTexture });
    const top = new THREE.MeshLambertMaterial({ map: topTexture });
    const bottom = new THREE.MeshLambertMaterial({ map: bottomTexture });
    if (type === BLOCK.GRASS) blockMaterials[type] = [side, side, top, bottom, side, side];
    else if (type === BLOCK.WOOD) blockMaterials[type] = [side, side, top, top, side, side];
    else blockMaterials[type] = [side, side, side, side, side, side];
  }
}

function generateWorld(seed, saveData) {
  world.clear();
  terrainHeights.clear();
  removedBlocks = new Set();
  placedBlocks = new Map();

  for (let x = -WORLD_RADIUS; x < WORLD_RADIUS; x++) {
    for (let z = -WORLD_RADIUS; z < WORLD_RADIUS; z++) {
      const height = terrainHeight(x, z, seed);
      terrainHeights.set(key2(x, z), height);
      const topType = height <= 5 ? BLOCK.SAND : BLOCK.GRASS;
      const soilType = height <= 5 ? BLOCK.SAND : BLOCK.DIRT;

      for (let y = 0; y <= height; y++) {
        let type = BLOCK.STONE;
        if (y === height) type = topType;
        else if (y >= height - 3) type = soilType;
        world.set(key3(x, y, z), type);
      }
    }
  }

  // Scatter trees deterministically so the same seed always recreates the same world.
  for (let x = -WORLD_RADIUS + 2; x < WORLD_RADIUS - 2; x++) {
    for (let z = -WORLD_RADIUS + 2; z < WORLD_RADIUS - 2; z++) {
      if (Math.hypot(x, z) < 7) continue;
      if (hash01(x + 130, z - 47, seed + 601) < 0.982) continue;
      const ground = terrainHeights.get(key2(x, z));
      if (ground === undefined || ground <= 5) continue;

      const trunkHeight = 3 + Math.floor(hash01(x, z, seed + 947) * 2);
      for (let dy = 1; dy <= trunkHeight; dy++) {
        world.set(key3(x, ground + dy, z), BLOCK.WOOD);
      }

      for (let layer = 0; layer < 4; layer++) {
        const radius = layer === 0 ? 2 : (layer === 3 ? 0 : 1);
        const y = ground + trunkHeight - 1 + layer;
        for (let dx = -radius; dx <= radius; dx++) {
          for (let dz = -radius; dz <= radius; dz++) {
            if (Math.abs(dx) + Math.abs(dz) > radius + 1) continue;
            const k = key3(x + dx, y, z + dz);
            if (!world.has(k)) world.set(k, BLOCK.LEAVES);
          }
        }
      }
    }
  }

  if (saveData && Array.isArray(saveData.removed)) {
    for (const k of saveData.removed) {
      if (typeof k === "string") {
        world.delete(k);
        removedBlocks.add(k);
      }
    }
  }

  if (saveData && Array.isArray(saveData.placed)) {
    for (const item of saveData.placed) {
      if (!Array.isArray(item) || item.length !== 4) continue;
      const x = Number(item[0]);
      const y = Number(item[1]);
      const z = Number(item[2]);
      const type = Number(item[3]);
      if (![x, y, z, type].every(Number.isFinite) || !BLOCK_INFO[type]) continue;
      const k = key3(x, y, z);
      world.set(k, type);
      placedBlocks.set(k, type);
      removedBlocks.delete(k);
    }
  }

  rebuildWorldMeshes();
  respawnPlayer();
  $("seed-text").textContent = "WORLD SEED  " + seed;
  $("save-status").textContent = "WORLD SAVED";
}

function rebuildWorldMeshes() {
  for (const mesh of instanceMeshes) scene.remove(mesh);
  instanceMeshes = [];

  const groups = new Map();
  for (const [cellKey, type] of world) {
    if (!groups.has(type)) groups.set(type, []);
    const coords = cellKey.split(",");
    groups.get(type).push([Number(coords[0]), Number(coords[1]), Number(coords[2])]);
  }

  const matrix = new THREE.Matrix4();
  for (const [type, cells] of groups) {
    if (!cells.length) continue;
    const mesh = new THREE.InstancedMesh(blockGeometry, blockMaterials[type], cells.length);
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      matrix.makeTranslation(cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
    instanceMeshes.push(mesh);
  }
}

function saveWorld() {
  const placed = [];
  for (const [cellKey, type] of placedBlocks) {
    const coords = cellKey.split(",").map(Number);
    placed.push([coords[0], coords[1], coords[2], type]);
  }

  const data = {
    version: 1,
    seed: worldSeed,
    removed: Array.from(removedBlocks),
    placed: placed
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    $("save-status").textContent = "WORLD SAVED";
  } catch (error) {
    $("save-status").textContent = "SAVE UNAVAILABLE";
    console.warn("MineBuild could not save this world in local storage.", error);
  }
}

function respawnPlayer() {
  const ground = terrainHeights.get(key2(0, 0)) || 7;
  player.x = 0;
  player.z = 0;
  player.y = ground + 1;
  player.velocityY = 0;
  player.onGround = false;
  player.yaw = 0;
  player.pitch = 0;
  updateCamera();
}

function isSolid(x, y, z) {
  return world.has(key3(x, y, z));
}

function collidesAt(x, y, z) {
  const minX = Math.floor(x - PLAYER_RADIUS);
  const maxX = Math.floor(x + PLAYER_RADIUS);
  const minY = Math.floor(y);
  const maxY = Math.floor(y + PLAYER_HEIGHT - 0.001);
  const minZ = Math.floor(z - PLAYER_RADIUS);
  const maxZ = Math.floor(z + PLAYER_RADIUS);

  for (let bx = minX; bx <= maxX; bx++) {
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        if (isSolid(bx, by, bz)) return true;
      }
    }
  }
  return false;
}

function updateCamera() {
  camera.position.set(player.x, player.y + EYE_HEIGHT, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0, "YXZ");
}

function updatePlayer(delta) {
  const forwardInput = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
  const sideInput = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
  const inputLength = Math.hypot(forwardInput, sideInput);
  if (inputLength > 0) {
    const forwardX = -Math.sin(player.yaw);
    const forwardZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw);
    const rightZ = -Math.sin(player.yaw);
    const speed = (keys.has("ShiftLeft") || keys.has("ShiftRight")) ? 7.1 : 4.7;
    const dx = ((forwardX * forwardInput) + (rightX * sideInput)) / inputLength * speed * delta;
    const dz = ((forwardZ * forwardInput) + (rightZ * sideInput)) / inputLength * speed * delta;
    const nextX = THREE.MathUtils.clamp(player.x + dx, -WORLD_RADIUS + 0.6, WORLD_RADIUS - 0.6);
    const nextZ = THREE.MathUtils.clamp(player.z + dz, -WORLD_RADIUS + 0.6, WORLD_RADIUS - 0.6);

    if (!collidesAt(nextX, player.y, player.z)) player.x = nextX;
    if (!collidesAt(player.x, player.y, nextZ)) player.z = nextZ;
  }

  player.velocityY -= 22 * delta;
  const nextY = player.y + player.velocityY * delta;
  if (collidesAt(player.x, nextY, player.z)) {
    if (player.velocityY < 0) player.onGround = true;
    player.velocityY = 0;
  } else {
    player.y = nextY;
    player.onGround = false;
  }

  if (player.y < -12) {
    respawnPlayer();
    showToast("Returned to spawn");
  }

  updateCamera();
}

function raycastBlocks(maxDistance) {
  const origin = camera.position;
  const direction = camera.getWorldDirection(new THREE.Vector3()).normalize();

  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = Math.sign(direction.x);
  const stepY = Math.sign(direction.y);
  const stepZ = Math.sign(direction.z);

  const deltaX = stepX === 0 ? Infinity : Math.abs(1 / direction.x);
  const deltaY = stepY === 0 ? Infinity : Math.abs(1 / direction.y);
  const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / direction.z);

  let maxX = stepX > 0 ? (x + 1 - origin.x) * deltaX : (stepX < 0 ? (origin.x - x) * deltaX : Infinity);
  let maxY = stepY > 0 ? (y + 1 - origin.y) * deltaY : (stepY < 0 ? (origin.y - y) * deltaY : Infinity);
  let maxZ = stepZ > 0 ? (z + 1 - origin.z) * deltaZ : (stepZ < 0 ? (origin.z - z) * deltaZ : Infinity);

  let distance = 0;
  let previous = null;

  if (world.has(key3(x, y, z))) {
    return { hit: { x: x, y: y, z: z }, previous: null };
  }

  for (let count = 0; count < 80; count++) {
    previous = { x: x, y: y, z: z };
    if (maxX < maxY && maxX < maxZ) {
      x += stepX;
      distance = maxX;
      maxX += deltaX;
    } else if (maxY < maxZ) {
      y += stepY;
      distance = maxY;
      maxY += deltaY;
    } else {
      z += stepZ;
      distance = maxZ;
      maxZ += deltaZ;
    }

    if (distance > maxDistance) break;
    if (world.has(key3(x, y, z))) {
      return { hit: { x: x, y: y, z: z }, previous: previous };
    }
  }
  return null;
}

function updateTarget() {
  if (!isLocked) {
    targetBlock = null;
    highlight.visible = false;
    $("target-label").textContent = "CREATIVE MODE";
    return;
  }

  targetBlock = raycastBlocks(6);
  if (targetBlock) {
    const hit = targetBlock.hit;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    highlight.visible = true;
    const type = world.get(key3(hit.x, hit.y, hit.z));
    $("target-label").textContent = BLOCK_INFO[type] ? BLOCK_INFO[type].name.toUpperCase() : "BLOCK";
  } else {
    highlight.visible = false;
    $("target-label").textContent = "CREATIVE MODE";
  }
}

function mineBlock() {
  if (!targetBlock) return;
  const hit = targetBlock.hit;
  const cellKey = key3(hit.x, hit.y, hit.z);
  if (!world.has(cellKey)) return;

  world.delete(cellKey);
  if (placedBlocks.has(cellKey)) placedBlocks.delete(cellKey);
  else removedBlocks.add(cellKey);

  rebuildWorldMeshes();
  saveWorld();
  showToast("Mined " + BLOCK_INFO[worldTypeForKey(cellKey)].name);
}

function worldTypeForKey(cellKey) {
  // The last mined type is captured before the world map is changed.
  return lastMinedType || BLOCK.STONE;
}
let lastMinedType = BLOCK.STONE;

function mineTarget() {
  if (!targetBlock) return;
  const cellKey = key3(targetBlock.hit.x, targetBlock.hit.y, targetBlock.hit.z);
  const type = world.get(cellKey);
  if (!type) return;
  lastMinedType = type;
  mineBlock();
}

function playerIntersectsBlock(x, y, z) {
  const overlapsX = player.x + PLAYER_RADIUS > x && player.x - PLAYER_RADIUS < x + 1;
  const overlapsY = player.y + PLAYER_HEIGHT > y && player.y < y + 1;
  const overlapsZ = player.z + PLAYER_RADIUS > z && player.z - PLAYER_RADIUS < z + 1;
  return overlapsX && overlapsY && overlapsZ;
}

function placeBlock() {
  if (!targetBlock || !targetBlock.previous) return;
  const cell = targetBlock.previous;
  const cellKey = key3(cell.x, cell.y, cell.z);
  if (world.has(cellKey)) return;
  if (cell.y < 0 || cell.y > 40) return;
  if (cell.x < -WORLD_RADIUS || cell.x >= WORLD_RADIUS || cell.z < -WORLD_RADIUS || cell.z >= WORLD_RADIUS) return;
  if (playerIntersectsBlock(cell.x, cell.y, cell.z)) {
    showToast("Cannot place a block inside yourself");
    return;
  }

  const type = HOTBAR_BLOCKS[selectedSlot];
  world.set(cellKey, type);
  placedBlocks.set(cellKey, type);
  removedBlocks.delete(cellKey);
  rebuildWorldMeshes();
  saveWorld();
  showToast("Placed " + BLOCK_INFO[type].name);
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 1150);
}

function selectSlot(index) {
  selectedSlot = (index + HOTBAR_BLOCKS.length) % HOTBAR_BLOCKS.length;
  const slots = $("hotbar").querySelectorAll(".hotbar-slot");
  slots.forEach((slot, slotIndex) => {
    slot.classList.toggle("selected", slotIndex === selectedSlot);
    slot.setAttribute("aria-pressed", slotIndex === selectedSlot ? "true" : "false");
  });
}

function buildHotbar() {
  const hotbar = $("hotbar");
  hotbar.innerHTML = "";
  HOTBAR_BLOCKS.forEach((type, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hotbar-slot";
    button.title = (index + 1) + " — " + BLOCK_INFO[type].name;
    button.setAttribute("aria-label", "Select " + BLOCK_INFO[type].name);
    button.innerHTML =
      '<span class="slot-number">' + (index + 1) + '</span>' +
      '<span class="block-swatch" style="background:' + BLOCK_INFO[type].color + '"></span>' +
      '<span class="slot-name">' + BLOCK_INFO[type].name.toUpperCase() + '</span>';
    button.addEventListener("click", () => selectSlot(index));
    hotbar.appendChild(button);
  });
  selectSlot(0);
}

function showScreen(heading, description, buttonLabel, note) {
  $("start-screen").classList.add("visible");
  $("start-screen").querySelector("h1").innerHTML = heading;
  $("start-screen").querySelector(".screen-description").textContent = description;
  $("start-button").innerHTML = buttonLabel + ' <span>→</span>';
  $("screen-note").textContent = note;
}

function hideScreen() {
  $("start-screen").classList.remove("visible");
}

function requestPlay() {
  hasStarted = true;
  if (renderer.domElement.requestPointerLock) {
    renderer.domElement.requestPointerLock();
  } else {
    hideScreen();
    showToast("Pointer lock is not available in this browser");
  }
}

function createNewWorld() {
  const confirmed = window.confirm("Generate a new world? Your current local world save will be replaced.");
  if (!confirmed) return;

  worldSeed = makeSeed();
  removedBlocks = new Set();
  placedBlocks = new Map();
  generateWorld(worldSeed, null);
  saveWorld();
  showToast("A new world has been generated");
  hasStarted = true;
  if (renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
}

function updatePositionLabel() {
  $("position-text").textContent =
    "X " + Math.floor(player.x) +
    "  ·  Y " + Math.floor(player.y) +
    "  ·  Z " + Math.floor(player.z);
}

createBlockMaterials();
const loadedSave = readSave();
worldSeed = loadedSave && Number.isFinite(loadedSave.seed) ? loadedSave.seed : makeSeed();
generateWorld(worldSeed, loadedSave);
buildHotbar();

$("start-button").addEventListener("click", requestPlay);
$("new-world-button").addEventListener("click", createNewWorld);

document.addEventListener("pointerlockchange", () => {
  isLocked = document.pointerLockElement === renderer.domElement;
  if (isLocked) {
    hideScreen();
    keys.clear();
  } else if (hasStarted) {
    keys.clear();
    showScreen("GAME <span>PAUSED</span>", "Your world is saved automatically. Jump back in whenever you're ready.", "RESUME GAME", "Press ESC to release the mouse. Your block edits are saved in this browser.");
  }
});

document.addEventListener("pointerlockerror", () => {
  showToast("Mouse capture was blocked. Try clicking Start again.");
});

document.addEventListener("mousemove", (event) => {
  if (!isLocked) return;
  const sensitivity = 0.00225;
  player.yaw -= event.movementX * sensitivity;
  player.pitch -= event.movementY * sensitivity;
  player.pitch = THREE.MathUtils.clamp(player.pitch, -1.52, 1.52);
});

document.addEventListener("keydown", (event) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
  if (event.code.startsWith("Digit")) {
    const digit = Number(event.code.slice(5));
    if (digit >= 1 && digit <= HOTBAR_BLOCKS.length) selectSlot(digit - 1);
  }
  if (event.code === "KeyR" && isLocked) {
    respawnPlayer();
    showToast("Returned to spawn");
  }
  if (event.code === "Space" && isLocked && player.onGround && !event.repeat) {
    player.velocityY = 8.4;
    player.onGround = false;
  }
  if (event.code === "KeyP" && isLocked) {
    saveWorld();
    showToast("World saved");
  }
  keys.add(event.code);
});

document.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());

renderer.domElement.addEventListener("mousedown", (event) => {
  if (!isLocked) {
    if (hasStarted && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
    return;
  }
  if (event.button === 0) mineTarget();
  if (event.button === 2) placeBlock();
});

renderer.domElement.addEventListener("contextmenu", (event) => event.preventDefault());

window.addEventListener("wheel", (event) => {
  if (!isLocked) return;
  selectSlot(selectedSlot + (event.deltaY > 0 ? 1 : -1));
}, { passive: true });

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener("beforeunload", saveWorld);

let previousTime = performance.now();
renderer.setAnimationLoop((time) => {
  const delta = Math.min((time - previousTime) / 1000, 0.05);
  previousTime = time;

  if (isLocked) updatePlayer(delta);
  updateCamera();
  updateTarget();

  uiTimer += delta;
  if (uiTimer >= 0.15) {
    updatePositionLabel();
    uiTimer = 0;
  }

  renderer.render(scene, camera);
});
