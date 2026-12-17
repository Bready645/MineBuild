import * as THREE from "three";

const $ = (id) => document.getElementById(id);

const BLOCK = Object.freeze({
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  WOOD: 4,
  LEAVES: 5,
  SAND: 6,
  COBBLESTONE: 7,
  PLANKS: 8,
  BRICKS: 9,
  COAL_ORE: 10,
  IRON_ORE: 11,
  BEDROCK: 12
});

const BLOCK_INFO = {
  1: { name: "Grass Block", color: "#65a849", palette: ["#4e913e", "#5fa448", "#70b452", "#47853a"] },
  2: { name: "Dirt", color: "#94603d", palette: ["#794b30", "#95613e", "#a36d47", "#885535"] },
  3: { name: "Stone", color: "#858b8c", palette: ["#71797c", "#8a9293", "#979c9d", "#697174"] },
  4: { name: "Wood Log", color: "#a87543", palette: ["#80502e", "#a87543", "#bd8a54", "#946038"] },
  5: { name: "Leaves", color: "#4a9145", palette: ["#34763b", "#438b43", "#559b4b", "#2e6836"] },
  6: { name: "Sand", color: "#d8c48c", palette: ["#c7b47d", "#d5c18a", "#e0cf9c", "#bba873"] },
  7: { name: "Cobblestone", color: "#858b8d", palette: ["#747b7d", "#8c9293", "#a0a3a1", "#686f71"] },
  8: { name: "Wood Planks", color: "#b48655", palette: ["#98663e", "#b48655", "#c39865", "#865632"] },
  9: { name: "Bricks", color: "#a95f49", palette: ["#914b3b", "#ad624e", "#bd715a", "#7c4034"] },
  10: { name: "Coal Ore", color: "#62696b", palette: ["#4f5659", "#62696b", "#777e80"] },
  11: { name: "Iron Ore", color: "#88847c", palette: ["#77736d", "#918b80", "#a59b8c"] },
  12: { name: "Bedrock", color: "#454748", palette: ["#292c2e", "#414446", "#55595a", "#202325"] }
};

const HOTBAR_BLOCKS = [
  BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.COBBLESTONE, BLOCK.WOOD,
  BLOCK.PLANKS, BLOCK.LEAVES, BLOCK.SAND, BLOCK.BRICKS
];
const STORAGE_KEY = "minebuild-world-v1";
const WORLD_RADIUS = 32;
const PLAYER_HEIGHT = 1.8;
const PLAYER_RADIUS = 0.29;
const EYE_HEIGHT = 1.62;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x83bee8);
scene.fog = new THREE.Fog(0x83bee8, 62, 105);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.1, 150);
camera.rotation.order = "YXZ";

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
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
let firstPersonRig = null;
let heldBlockMesh = null;
let heldBobTime = 0;
let returningToMain = false;
let menuReturnPage = "main";
let rebindingAction = null;
let playerFlying = false;
let sessionWorldStarted = false;
const DEFAULT_CONTROLS = {
  forward:"KeyW", back:"KeyS", left:"KeyA", right:"KeyD",
  jump:"Space", sprint:"ShiftLeft", descend:"ControlLeft",
  fly:"KeyF", inventory:"KeyE", save:"KeyP", respawn:"KeyR"
};
let controls = loadControls();
let gameSettings = loadSettings();
let profileStats = loadProfileStats();
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.015, 1.015, 1.015)),
  new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: true })
);
highlight.visible = false;
scene.add(highlight);

function loadControls() {
  try {
    const saved = JSON.parse(localStorage.getItem("minebuild-controls-v1") || "null");
    return saved && typeof saved === "object" ? { ...DEFAULT_CONTROLS, ...saved } : { ...DEFAULT_CONTROLS };
  } catch { return { ...DEFAULT_CONTROLS }; }
}
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("minebuild-settings-v1") || "null");
    return { fov:76, sensitivity:100, distance:105, volume:70, ...(saved || {}) };
  } catch { return { fov:76, sensitivity:100, distance:105, volume:70 }; }
}
function loadProfileStats() {
  try {
    return { mined:0, placed:0, worlds:1, ...(JSON.parse(localStorage.getItem("minebuild-profile-v1") || "null") || {}) };
  } catch { return { mined:0, placed:0, worlds:1 }; }
}
function saveProfileStats() {
  try { localStorage.setItem("minebuild-profile-v1", JSON.stringify(profileStats)); } catch {}
}
function keyLabel(code) {
  const labels = { Space:"SPACE", ShiftLeft:"SHIFT", ShiftRight:"SHIFT", ControlLeft:"CTRL", ControlRight:"CTRL", AltLeft:"ALT", Tab:"TAB" };
  if (labels[code]) return labels[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return code.replace("Arrow", "↑");
}
function persistControls() {
  localStorage.setItem("minebuild-controls-v1", JSON.stringify(controls));
  renderControlButtons();
}
function renderControlButtons() {
  document.querySelectorAll("[data-bind]").forEach(button => {
    const action = button.dataset.bind;
    const key = button.querySelector("kbd");
    if (key) key.textContent = rebindingAction === action ? "PRESS KEY…" : keyLabel(controls[action]);
    button.classList.toggle("listening", rebindingAction === action);
  });
}
function renderProfileStats() {
  const set = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  set("stat-mined", profileStats.mined + " blocks mined");
  set("stat-placed", profileStats.placed + " blocks placed");
  set("stat-worlds", profileStats.worlds + (profileStats.worlds === 1 ? " world created" : " worlds created"));
  set("stat-architect", profileStats.placed >= 100 ? "Unlocked!" : Math.max(0, 100 - profileStats.placed) + " blocks to go");
}
function persistSettings() {
  localStorage.setItem("minebuild-settings-v1", JSON.stringify(gameSettings));
  camera.fov = Number(gameSettings.fov);
  camera.updateProjectionMatrix();
  scene.fog.far = Number(gameSettings.distance);
  $("fov-value").textContent = gameSettings.fov + "°";
  $("sensitivity-value").textContent = gameSettings.sensitivity + "%";
  $("distance-value").textContent = gameSettings.distance;
  $("volume-value").textContent = gameSettings.volume + "%";
  $("setting-fov").value = gameSettings.fov;
  $("setting-sensitivity").value = gameSettings.sensitivity;
  $("setting-distance").value = gameSettings.distance;
  $("setting-volume").value = gameSettings.volume;
}
function showMenuPage(page) {
  const screen = $("start-screen");
  const currentPage = screen.dataset.page || "main";
  if (page === "settings" || page === "controls") {
    if (currentPage !== "settings" && currentPage !== "controls") menuReturnPage = currentPage;
  } else if (page === "main") {
    menuReturnPage = "main";
  } else {
    menuReturnPage = page;
  }
  screen.classList.add("visible");
  screen.dataset.page = page;
  document.querySelectorAll(".menu-page").forEach(panel => panel.classList.toggle("visible", panel.id === "page-" + page));
  document.querySelectorAll("[data-open-page]").forEach(button => button.classList.toggle("active", button.dataset.openPage === page));
  renderControlButtons();
  renderProfileStats();
  persistSettings();
  const seed = $("menu-seed");
  if (seed) seed.textContent = "World seed " + worldSeed;
  const rightSeed = $("right-seed");
  if (rightSeed) rightSeed.textContent = "SEED " + worldSeed;
}
function hideScreen() {
  $("start-screen").classList.remove("visible");
  $("start-screen").dataset.page = "";
  rebindingAction = null;
  renderControlButtons();
}
function startGame() {
  hasStarted = true;
  sessionWorldStarted = true;
  if (renderer.domElement.requestPointerLock) {
    renderer.domElement.requestPointerLock();
  } else {
    showToast("Pointer lock is unavailable in this browser. Try another browser.");
  }
}
function returnToMainMenu() {
  saveWorld();
  hasStarted = false;
  returningToMain = true;
  if (document.pointerLockElement) document.exitPointerLock();
  else {
    returningToMain = false;
    showMenuPage("main");
  }
}
function createNewWorld() {
  const confirmed = window.confirm("Create a new world? This replaces the current local world save.");
  if (!confirmed) return;
  worldSeed = makeSeed();
  removedBlocks = new Set();
  placedBlocks = new Map();
  profileStats.worlds += 1;
  saveProfileStats();
  generateWorld(worldSeed, null);
  saveWorld();
  showToast("New world created");
  startGame();
}
function handleBindClick(event) {
  const button = event.target.closest("[data-bind]");
  if (!button) return;
  rebindingAction = button.dataset.bind;
  $("bind-status").textContent = "Press a key for " + button.querySelector("span").textContent + ". Escape cancels.";
  renderControlButtons();
}
function applyRebind(event) {
  if (!rebindingAction) return false;
  if (event.code === "Escape") {
    rebindingAction = null;
    $("bind-status").textContent = "Key change cancelled.";
  } else if (event.code === "Tab" || event.code === "Backspace") {
    $("bind-status").textContent = "That key cannot be used here. Choose another.";
    return true;
  } else {
    controls[rebindingAction] = event.code;
    rebindingAction = null;
    persistControls();
    $("bind-status").textContent = "Control saved in this browser.";
  }
  renderControlButtons();
  return true;
}
function actionDown(action) {
  return keys.has(controls[action]);
}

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
  // MineBuild uses its own small, original pixel-art tiles rather than copied game assets.
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d", { alpha: true });
  const palette = BLOCK_INFO[type].palette;

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const noise = hash01(x + type * 17, y + 31, type * 113);
      const pick = Math.min(palette.length - 1, Math.floor(noise * palette.length));
      let color = palette[pick];
      let alpha = 1;

      if (type === BLOCK.GRASS) {
        if (face === "top") {
          color = ["#559944", "#62a94b", "#6db552", "#4b8d3e"][Math.floor(noise * 4)];
        } else if (face === "bottom") {
          color = BLOCK_INFO[BLOCK.DIRT].palette[pick % 4];
        } else if (y < 3 || (y === 3 && noise > 0.43)) {
          color = ["#559a43", "#65ad4c", "#47863b", "#73b657"][Math.floor(noise * 4)];
        } else {
          color = BLOCK_INFO[BLOCK.DIRT].palette[pick % 4];
        }
      } else if (type === BLOCK.DIRT) {
        color = palette[Math.floor(noise * palette.length)];
        if (noise > 0.91) color = "#70472f";
      } else if (type === BLOCK.STONE || type === BLOCK.COAL_ORE || type === BLOCK.IRON_ORE) {
        color = BLOCK_INFO[BLOCK.STONE].palette[pick % 4];
        if (type !== BLOCK.STONE) {
          const patch = hash01(Math.floor(x / 2) + type * 7, Math.floor(y / 2) + 19, type * 211);
          if (patch > (type === BLOCK.COAL_ORE ? 0.79 : 0.83)) {
            color = type === BLOCK.COAL_ORE
              ? ["#25292b", "#363b3d", "#45494a"][Math.floor(noise * 3)]
              : ["#b17b55", "#c18c62", "#8f654e"][Math.floor(noise * 3)];
          }
        }
      } else if (type === BLOCK.COBBLESTONE) {
        const seam = (x % 6 === 0) || (y % 6 === 0);
        color = seam ? "#555d60" : palette[Math.floor(noise * palette.length)];
        if (!seam && noise > 0.94) color = "#656d70";
      } else if (type === BLOCK.WOOD) {
        if (face === "top" || face === "bottom") {
          const dx = Math.abs(x - 7.5);
          const dy = Math.abs(y - 7.5);
          const ring = Math.floor(Math.max(dx, dy));
          color = ring % 3 === 0 ? "#80502e" : (ring % 3 === 1 ? "#bd8a54" : "#a87543");
          if (dx < 1.5 && dy < 1.5) color = "#d0a16a";
        } else {
          const stripe = x % 5;
          color = stripe === 0 ? "#704629" : (stripe === 1 ? "#bb8953" : palette[Math.floor(noise * palette.length)]);
        }
      } else if (type === BLOCK.PLANKS) {
        const seam = y % 4 === 0;
        const joint = ((Math.floor(y / 4) % 2 === 0 ? x : x + 4) % 8) === 0;
        color = seam || joint ? "#795032" : palette[Math.floor(noise * palette.length)];
        if (!seam && !joint && noise > 0.92) color = "#d1a36c";
      } else if (type === BLOCK.LEAVES) {
        if (noise < 0.13) alpha = 0;
        color = palette[Math.floor(noise * palette.length)];
        if (noise > 0.88) color = "#2c6a35";
      } else if (type === BLOCK.SAND) {
        color = palette[Math.floor(noise * palette.length)];
        if (noise > 0.96) color = "#aa976b";
      } else if (type === BLOCK.BRICKS) {
        const row = Math.floor(y / 4);
        const mortar = y % 4 === 0 || ((x + (row % 2) * 4) % 8 === 0);
        color = mortar ? "#6e5145" : palette[Math.floor(noise * palette.length)];
      } else if (type === BLOCK.BEDROCK) {
        color = palette[Math.floor(noise * palette.length)];
        if (noise > 0.8) color = "#1e2224";
      }

      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  return texture;
}

function createBlockMaterials() {
  for (const rawType of Object.keys(BLOCK_INFO)) {
    const type = Number(rawType);
    const sideTexture = makePixelTexture(type, "side");
    const topTexture = makePixelTexture(type, "top");
    const bottomTexture = type === BLOCK.GRASS
      ? makePixelTexture(BLOCK.DIRT, "side")
      : (type === BLOCK.WOOD ? makePixelTexture(type, "bottom") : topTexture);

    const side = new THREE.MeshLambertMaterial({
      map: sideTexture,
      alphaTest: type === BLOCK.LEAVES ? 0.35 : 0
    });
    const top = new THREE.MeshLambertMaterial({
      map: topTexture,
      alphaTest: type === BLOCK.LEAVES ? 0.35 : 0
    });
    const bottom = new THREE.MeshLambertMaterial({
      map: bottomTexture,
      alphaTest: type === BLOCK.LEAVES ? 0.35 : 0
    });

    if (type === BLOCK.GRASS) blockMaterials[type] = [side, side, top, bottom, side, side];
    else if (type === BLOCK.WOOD) blockMaterials[type] = [side, side, top, bottom, side, side];
    else blockMaterials[type] = [side, side, top, bottom, side, side];
  }
}

function buildFirstPersonRig() {
  scene.add(camera);
  firstPersonRig = new THREE.Group();
  firstPersonRig.visible = false;
  camera.add(firstPersonRig);

  const sleeve = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.29, 0.23),
    new THREE.MeshLambertMaterial({ color: 0x72543b })
  );
  sleeve.position.set(0.43, -0.58, -0.57);
  firstPersonRig.add(sleeve);

  const hand = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.19, 0.19),
    new THREE.MeshLambertMaterial({ color: 0xc58d68 })
  );
  hand.position.set(0.36, -0.39, -0.69);
  firstPersonRig.add(hand);

  heldBlockMesh = new THREE.Mesh(blockGeometry, blockMaterials[HOTBAR_BLOCKS[selectedSlot]]);
  heldBlockMesh.scale.setScalar(0.23);
  heldBlockMesh.position.set(0.27, -0.25, -0.77);
  firstPersonRig.add(heldBlockMesh);
}

function buildVoxelClouds() {
  const cloudMaterial = new THREE.MeshLambertMaterial({ color: 0xf4f8f5 });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const cloudGroups = [
    { x: -30, z: -22, y: 27, cells: [[0,0],[1,0],[2,0],[3,0],[1,1],[2,1],[3,1],[4,1]] },
    { x: 12, z: -35, y: 29, cells: [[0,0],[1,0],[2,0],[3,0],[2,1],[3,1],[4,1]] },
    { x: 32, z: 4, y: 28, cells: [[0,0],[1,0],[2,0],[3,0],[1,1],[2,1],[3,1]] },
    { x: -18, z: 35, y: 30, cells: [[0,0],[1,0],[2,0],[3,0],[4,0],[2,1],[3,1]] },
    { x: 3, z: 27, y: 26, cells: [[0,0],[1,0],[2,0],[3,0],[1,1],[2,1]] }
  ];
  const matrix = new THREE.Matrix4();
  for (const cloud of cloudGroups) {
    const mesh = new THREE.InstancedMesh(cube, cloudMaterial, cloud.cells.length);
    cloud.cells.forEach((cell, index) => {
      matrix.makeTranslation(cloud.x + cell[0] * 1.8, cloud.y + (cell[1] ? 0.55 : 0), cloud.z);
      mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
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
        if (y === 0) type = BLOCK.BEDROCK;
        else if (y === height) type = topType;
        else if (y >= height - 3) type = soilType;
        else {
          const oreRoll = hash01(x + y * 37, z - y * 19, seed + 1703);
          if (y < height - 3 && oreRoll > 0.993) type = BLOCK.IRON_ORE;
          else if (y < height - 3 && oreRoll > 0.974) type = BLOCK.COAL_ORE;
        }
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
  if (!isLocked && !hasStarted) {
    camera.position.set(22, 20, 27);
    camera.lookAt(0, 6, 0);
    return;
  }
  camera.position.set(player.x, player.y + EYE_HEIGHT, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0, "YXZ");
}

function updatePlayer(delta) {
  const forwardInput = (actionDown("forward") ? 1 : 0) - (actionDown("back") ? 1 : 0);
  const sideInput = (actionDown("right") ? 1 : 0) - (actionDown("left") ? 1 : 0);
  const inputLength = Math.hypot(forwardInput, sideInput);
  if (inputLength > 0) {
    const forwardX = -Math.sin(player.yaw);
    const forwardZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw);
    const rightZ = -Math.sin(player.yaw);
    const speed = actionDown("sprint") || keys.has("ShiftRight") ? 7.1 : 4.7;
    const dx = ((forwardX * forwardInput) + (rightX * sideInput)) / inputLength * speed * delta;
    const dz = ((forwardZ * forwardInput) + (rightZ * sideInput)) / inputLength * speed * delta;
    const nextX = THREE.MathUtils.clamp(player.x + dx, -WORLD_RADIUS + 0.6, WORLD_RADIUS - 0.6);
    const nextZ = THREE.MathUtils.clamp(player.z + dz, -WORLD_RADIUS + 0.6, WORLD_RADIUS - 0.6);

    if (!collidesAt(nextX, player.y, player.z)) player.x = nextX;
    if (!collidesAt(player.x, player.y, nextZ)) player.z = nextZ;
  }

  if (playerFlying) {
    const vertical = (actionDown("jump") ? 1 : 0) - (actionDown("descend") ? 1 : 0);
    player.y += vertical * 7.5 * delta;
    player.velocityY = 0;
    player.onGround = false;
  } else {
    player.velocityY -= 22 * delta;
    const nextY = player.y + player.velocityY * delta;
    if (collidesAt(player.x, nextY, player.z)) {
      if (player.velocityY < 0) player.onGround = true;
      player.velocityY = 0;
    } else {
      player.y = nextY;
      player.onGround = false;
    }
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
  const minedType = world.get(cellKey);
  if (!minedType || minedType === BLOCK.BEDROCK) return;

  world.delete(cellKey);
  if (placedBlocks.has(cellKey)) placedBlocks.delete(cellKey);
  else removedBlocks.add(cellKey);

  rebuildWorldMeshes();
  profileStats.mined += 1;
  saveProfileStats();
  saveWorld();
  showToast("Mined " + BLOCK_INFO[minedType].name);
}

function mineTarget() {
  if (!targetBlock) return;
  const cellKey = key3(targetBlock.hit.x, targetBlock.hit.y, targetBlock.hit.z);
  const type = world.get(cellKey);
  if (!type) return;
  if (type === BLOCK.BEDROCK) {
    showToast("Bedrock is unbreakable");
    return;
  }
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
  profileStats.placed += 1;
  saveProfileStats();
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

function updateHeldBlock() {
  if (heldBlockMesh) heldBlockMesh.material = blockMaterials[HOTBAR_BLOCKS[selectedSlot]];
}

function selectSlot(index) {
  selectedSlot = (index + HOTBAR_BLOCKS.length) % HOTBAR_BLOCKS.length;
  const slots = $("hotbar").querySelectorAll(".hotbar-slot");
  slots.forEach((slot, slotIndex) => {
    slot.classList.toggle("selected", slotIndex === selectedSlot);
    slot.setAttribute("aria-pressed", slotIndex === selectedSlot ? "true" : "false");
  });
  updateHeldBlock();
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
      '<span class="block-swatch" style="background-color:' + BLOCK_INFO[type].color + '"></span>' +
      '<span class="slot-count">∞</span>' +
      '<span class="slot-name">' + BLOCK_INFO[type].name.toUpperCase() + '</span>';
    button.addEventListener("click", () => selectSlot(index));
    hotbar.appendChild(button);
  });
  selectSlot(0);
}


function updatePositionLabel() {
  $("position-text").textContent =
    "X " + Math.floor(player.x) +
    "  ·  Y " + Math.floor(player.y) +
    "  ·  Z " + Math.floor(player.z);
}

createBlockMaterials();
buildFirstPersonRig();
buildVoxelClouds();
const loadedSave = readSave();
worldSeed = loadedSave && Number.isFinite(loadedSave.seed) ? loadedSave.seed : makeSeed();
generateWorld(worldSeed, loadedSave);
buildHotbar();

showMenuPage("main");
persistSettings();
renderControlButtons();
renderProfileStats();

document.querySelectorAll("[data-open-page]").forEach(button => {
  button.addEventListener("click", () => showMenuPage(button.dataset.openPage));
});
document.querySelectorAll("[data-main-menu]").forEach(button => {
  button.addEventListener("click", () => showMenuPage("main"));
});
document.querySelectorAll("[data-back-menu]").forEach(button => {
  button.addEventListener("click", () => showMenuPage(menuReturnPage));
});
document.querySelectorAll("[data-quit-game]").forEach(button => {
  button.addEventListener("click", () => showToast("MineBuild is running in your browser. Close this tab to exit."));
});
document.querySelectorAll("[data-start-world], [data-resume]").forEach(button => {
  button.addEventListener("click", startGame);
});
document.querySelectorAll("[data-new-world]").forEach(button => {
  button.addEventListener("click", createNewWorld);
});
document.querySelectorAll("[data-save-world]").forEach(button => {
  button.addEventListener("click", () => { saveWorld(); showToast("World saved"); });
});
document.querySelectorAll("[data-return-main]").forEach(button => {
  button.addEventListener("click", returnToMainMenu);
});
document.querySelectorAll("[data-bind]").forEach(button => button.addEventListener("click", handleBindClick));
$("reset-controls").addEventListener("click", () => {
  controls = { ...DEFAULT_CONTROLS };
  persistControls();
  $("bind-status").textContent = "Default controls restored.";
});
for (const [id, setting] of [
  ["setting-fov","fov"], ["setting-sensitivity","sensitivity"],
  ["setting-distance","distance"], ["setting-volume","volume"]
]) {
  $(id).addEventListener("input", event => {
    gameSettings[setting] = Number(event.target.value);
    persistSettings();
  });
}

document.addEventListener("pointerlockchange", () => {
  isLocked = document.pointerLockElement === renderer.domElement;
  if (isLocked) {
    hideScreen();
    if (firstPersonRig) firstPersonRig.visible = true;
    keys.clear();
  } else {
    if (firstPersonRig) firstPersonRig.visible = false;
    keys.clear();
    if (returningToMain) {
      returningToMain = false;
      showMenuPage("main");
    } else if (hasStarted) {
      saveWorld();
      showMenuPage("pause");
    }
  }
});

document.addEventListener("pointerlockerror", () => {
  showToast("Mouse capture was blocked. Try clicking Start again.");
});

document.addEventListener("mousemove", (event) => {
  if (!isLocked) return;
  const sensitivity = 0.00225 * (Number(gameSettings.sensitivity) / 100);
  player.yaw -= event.movementX * sensitivity;
  player.pitch -= event.movementY * sensitivity;
  player.pitch = THREE.MathUtils.clamp(player.pitch, -1.52, 1.52);
});

document.addEventListener("keydown", (event) => {
  if (rebindingAction) {
    if (applyRebind(event)) event.preventDefault();
    return;
  }
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();

  if (!isLocked) {
    if (event.code === "Escape" && $("start-screen").dataset.page !== "main") showMenuPage(menuReturnPage);
    return;
  }

  if (event.code.startsWith("Digit")) {
    const digit = Number(event.code.slice(5));
    if (digit >= 1 && digit <= HOTBAR_BLOCKS.length) selectSlot(digit - 1);
  }
  if (event.code === controls.respawn && !event.repeat) {
    respawnPlayer();
    showToast("Returned to spawn");
  }
  if (event.code === controls.jump && !event.repeat) {
    if (playerFlying) {
      keys.add(event.code);
    } else if (player.onGround) {
      player.velocityY = 8.4;
      player.onGround = false;
    }
  }
  if (event.code === controls.fly && !event.repeat) {
    playerFlying = !playerFlying;
    player.velocityY = 0;
    showToast(playerFlying ? "Creative flight enabled" : "Creative flight disabled");
  }
  if (event.code === controls.save && !event.repeat) {
    saveWorld();
    showToast("World saved");
  }
  if (event.code === controls.inventory && !event.repeat) {
    showToast("Creative inventory is coming in a future update");
  }
  keys.add(event.code);
});

document.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());

renderer.domElement.addEventListener("mousedown", (event) => {
  if (!isLocked) return;
  if (event.button === 0) mineTarget();
  if (event.button === 2) placeBlock();
  if (event.button === 1 && targetBlock) {
    const type = world.get(key3(targetBlock.hit.x, targetBlock.hit.y, targetBlock.hit.z));
    const slot = HOTBAR_BLOCKS.indexOf(type);
    if (slot >= 0) selectSlot(slot);
    else showToast(BLOCK_INFO[type]?.name || "Block selected");
  }
});

renderer.domElement.addEventListener("contextmenu", (event) => event.preventDefault());

window.addEventListener("wheel", (event) => {
  if (!isLocked) return;
  selectSlot(selectedSlot + (event.deltaY > 0 ? 1 : -1));
}, { passive: true });

document.addEventListener("contextmenu", event => {
  if (isLocked) event.preventDefault();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    keys.clear();
    if (isLocked) saveWorld();
  }
});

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

  if (isLocked) {
    updatePlayer(delta);
    heldBobTime += delta * (keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD") ? 10 : 2);
    if (firstPersonRig) {
      firstPersonRig.position.y = Math.sin(heldBobTime) * 0.012;
      firstPersonRig.rotation.z = Math.sin(heldBobTime * 0.5) * 0.012;
    }
  }
  updateCamera();
  updateTarget();

  uiTimer += delta;
  if (uiTimer >= 0.15) {
    updatePositionLabel();
    uiTimer = 0;
  }

  renderer.render(scene, camera);
});
