/* ═══════════════════════════════════════════════════════════
   Wedge Mechanism Simulator — script.js
   Three.js r128 | No build step required
═══════════════════════════════════════════════════════════ */

'use strict';

/* ── 1. DOM references ─────────────────────────────────── */
const viewerEl        = document.getElementById('viewer');

const forceSlider     = document.getElementById('force-slider');
const angleSlider     = document.getElementById('angle-slider');
const frictionSlider  = document.getElementById('friction-slider');

const forceDisplay    = document.getElementById('force-display');
const angleDisplay    = document.getElementById('angle-display');
const frictionDisplay = document.getElementById('friction-display');

const overlayForce    = document.getElementById('overlay-force');
const overlayAngle    = document.getElementById('overlay-angle');
const maValue         = document.getElementById('ma-value');

const metricMA        = document.getElementById('metric-ma');
const metricOutput    = document.getElementById('metric-output');
const metricEff       = document.getElementById('metric-eff');

/* ── 2. Simulation state ───────────────────────────────── */
const state = {
  force:    0,      // N  — input force P
  angle:    15,     // °  — wedge half-angle α
  friction: 0.10,   // μ  — friction coefficient
};

/* ── 3. Scene setup ────────────────────────────────────── */
const scene    = new THREE.Scene();
scene.background = null; // transparent so CSS gradient shows

const WIDTH  = viewerEl.clientWidth  || 800;
const HEIGHT = viewerEl.clientHeight || 500;

const camera = new THREE.PerspectiveCamera(45, WIDTH / HEIGHT, 0.1, 1000);
camera.position.set(6, 4, 8);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(WIDTH, HEIGHT);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
viewerEl.appendChild(renderer.domElement);

/* ── 4. Lighting ───────────────────────────────────────── */

// Ambient — soft fill
const ambient = new THREE.AmbientLight(0x0a1a2a, 1.5);
scene.add(ambient);

// Directional — main key light with shadows
const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(8, 12, 6);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far  = 50;
scene.add(dirLight);

// Cyan rim light
const rimLight = new THREE.PointLight(0x00e6ff, 1.2, 30);
rimLight.position.set(-6, 4, -4);
scene.add(rimLight);

// Warm fill from below
const fillLight = new THREE.PointLight(0x004466, 0.8, 20);
fillLight.position.set(0, -3, 4);
scene.add(fillLight);

/* ── 5. Grid / ground plane ────────────────────────────── */
const gridHelper = new THREE.GridHelper(20, 30, 0x003344, 0x002233);
gridHelper.position.y = -1.5;
scene.add(gridHelper);

const groundGeo = new THREE.PlaneGeometry(20, 20);
const groundMat = new THREE.MeshStandardMaterial({
  color: 0x020a14, roughness: 1, metalness: 0,
  transparent: true, opacity: 0.6,
});
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -1.5;
ground.receiveShadow = true;
scene.add(ground);

/* ── 6. Build wedge geometry ───────────────────────────── */

/**
 * Creates a wedge (triangular prism) mesh.
 * @param {number} halfAngleDeg  — wedge half-angle in degrees
 * @returns {THREE.Group}
 */
function buildWedge(halfAngleDeg) {
  const group = new THREE.Group();

  const angleRad = THREE.MathUtils.degToRad(halfAngleDeg);
  const length   = 4.0;    // Z depth of the wedge
  const height   = 1.5;    // max height at thick end
  const rise     = Math.tan(angleRad) * length; // height gained over length

  /* Triangular cross-section vertices (XY plane) */
  const shape = new THREE.Shape();
  shape.moveTo(0,    0);
  shape.lineTo(length, 0);
  shape.lineTo(length, rise);
  shape.closePath();

  const extrudeSettings = {
    steps:        1,
    depth:        height,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize:    0.06,
    bevelSegments: 2,
  };

  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);

  // Cyan metallic material for wedge
  const mat = new THREE.MeshStandardMaterial({
    color:     0x00b4cc,
    metalness: 0.7,
    roughness: 0.25,
    envMapIntensity: 1.0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow    = true;
  mesh.receiveShadow = true;

  // Center the wedge at origin
  geo.computeBoundingBox();
  const cx = (geo.boundingBox.max.x + geo.boundingBox.min.x) / 2;
  const cz = (geo.boundingBox.max.z + geo.boundingBox.min.z) / 2;
  mesh.position.set(-cx, -1.5, -cz);

  group.add(mesh);

  /* Wireframe overlay */
  const wireGeo = new THREE.WireframeGeometry(geo);
  const wireMat = new THREE.LineBasicMaterial({ color: 0x00e6ff, transparent: true, opacity: 0.15 });
  const wire    = new THREE.LineSegments(wireGeo, wireMat);
  wire.position.copy(mesh.position);
  group.add(wire);

  return group;
}

/**
 * Creates the block (load) that sits on top of the wedge.
 * @returns {THREE.Mesh}
 */
function buildBlock() {
  const geo = new THREE.BoxGeometry(1.8, 1.2, 2.8);
  const mat = new THREE.MeshStandardMaterial({
    color:     0x1a3a5a,
    metalness: 0.5,
    roughness: 0.4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow    = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Creates an arrow helper to visualise a force vector.
 * @param {THREE.Vector3} dir
 * @param {THREE.Vector3} origin
 * @param {number} length
 * @param {number} color
 */
function buildArrow(dir, origin, length, color) {
  dir = dir.normalize();
  return new THREE.ArrowHelper(dir, origin, length, color, 0.25, 0.15);
}

/* ── 7. Scene objects ──────────────────────────────────── */
let wedgeGroup = buildWedge(state.angle);
scene.add(wedgeGroup);

const block = buildBlock();
block.position.set(0, -0.2, 0);
scene.add(block);

// Input force arrow (horizontal, pointing right → into wedge)
const inputArrow = buildArrow(
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-3.5, -0.2, 0),
  2.0,
  0x00e6ff
);
scene.add(inputArrow);

// Output force arrow (vertical, pointing up → lifts block)
const outputArrow = buildArrow(
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0.6, 0),
  1.0,
  0xff9500
);
scene.add(outputArrow);

/* ── 8. Simple orbit / drag controls ──────────────────── */
let isDragging  = false;
let prevMouse   = { x: 0, y: 0 };
let orbitTheta  = 0.6;   // horizontal angle (rad)
let orbitPhi    = 0.5;   // vertical angle (rad)
const orbitR    = 10;    // camera distance

function updateCameraFromOrbit() {
  camera.position.x = orbitR * Math.sin(orbitPhi) * Math.sin(orbitTheta);
  camera.position.y = orbitR * Math.cos(orbitPhi);
  camera.position.z = orbitR * Math.sin(orbitPhi) * Math.cos(orbitTheta);
  camera.lookAt(0, 0, 0);
}
updateCameraFromOrbit();

renderer.domElement.addEventListener('mousedown', e => {
  isDragging = true;
  prevMouse  = { x: e.clientX, y: e.clientY };
});
window.addEventListener('mouseup', () => { isDragging = false; });
window.addEventListener('mousemove', e => {
  if (!isDragging) return;
  const dx = e.clientX - prevMouse.x;
  const dy = e.clientY - prevMouse.y;
  orbitTheta += dx * 0.006;
  orbitPhi    = Math.max(0.1, Math.min(Math.PI - 0.1, orbitPhi + dy * 0.006));
  prevMouse   = { x: e.clientX, y: e.clientY };
  updateCameraFromOrbit();
});

// Touch support
renderer.domElement.addEventListener('touchstart', e => {
  isDragging = true;
  prevMouse  = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
window.addEventListener('touchend', () => { isDragging = false; });
window.addEventListener('touchmove', e => {
  if (!isDragging) return;
  const dx = e.touches[0].clientX - prevMouse.x;
  const dy = e.touches[0].clientY - prevMouse.y;
  orbitTheta += dx * 0.006;
  orbitPhi    = Math.max(0.1, Math.min(Math.PI - 0.1, orbitPhi + dy * 0.006));
  prevMouse   = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  updateCameraFromOrbit();
}, { passive: true });

// Scroll to zoom
renderer.domElement.addEventListener('wheel', e => {
  // zoom handled by preventing page scroll on viewer
  e.preventDefault();
}, { passive: false });

/* ── 9. Wedge mechanics formulas ───────────────────────── */

/**
 * Mechanical Advantage of a wedge (ideal, no friction):
 *   MA_ideal = 1 / (2 * tan(α))
 * With friction (friction angle φ = arctan(μ)):
 *   MA_actual = cos(φ) / (2 * sin(α + φ))
 * Efficiency η = MA_actual / MA_ideal
 */
function computeMechanics(P, alphaDeg, mu) {
  const alpha  = THREE.MathUtils.degToRad(alphaDeg);
  const phi    = Math.atan(mu);                          // friction angle

  const MA_ideal  = 1 / (2 * Math.tan(alpha));
  const MA_actual = Math.cos(phi) / (2 * Math.sin(alpha + phi));
  const eta       = (MA_actual / MA_ideal) * 100;        // %
  const Q         = P * MA_actual;                       // output force N

  return {
    MA_actual: Math.max(0, MA_actual),
    Q:         Math.max(0, Q),
    eta:       Math.min(100, Math.max(0, eta)),
  };
}

/* ── 10. UI helpers ────────────────────────────────────── */

/** Update slider fill (CSS custom property --progress) */
function setSliderProgress(slider) {
  const pct = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;
  slider.style.setProperty('--progress', pct + '%');
}

/** Refresh all displayed metrics */
function refreshMetrics() {
  const { MA_actual, Q, eta } = computeMechanics(state.force, state.angle, state.friction);

  metricMA.textContent     = MA_actual.toFixed(2);
  metricOutput.textContent = Q.toFixed(1) + ' N';
  metricEff.textContent    = eta.toFixed(1) + ' %';

  maValue.textContent      = MA_actual.toFixed(2);
  overlayForce.textContent = `P = ${state.force} N`;
  overlayAngle.textContent = `α = ${state.angle}°`;
}

/* ── 11. Slider event handlers ─────────────────────────── */

// Target X position for wedge travel (driven by force slider)
let targetWedgeX  = 0;
// Target Y position for block lift (driven by force + angle)
let targetBlockY  = -0.2;

function onForceChange() {
  state.force       = parseFloat(forceSlider.value);
  forceDisplay.textContent = state.force + ' N';
  setSliderProgress(forceSlider);

  // Map force 0–100 N → wedge moves 0 → -3 units along X (pushes in)
  targetWedgeX = -(state.force / 100) * 3.0;

  // Block rises proportionally to wedge displacement × tan(α)
  const rise = Math.abs(targetWedgeX) * Math.tan(THREE.MathUtils.degToRad(state.angle));
  targetBlockY = -0.2 + rise;

  // Scale output arrow length
  const { Q } = computeMechanics(state.force, state.angle, state.friction);
  const arrowLen = 0.5 + (Q / 50) * 2.5;
  outputArrow.setLength(Math.min(arrowLen, 4.0), 0.25, 0.15);

  refreshMetrics();
}

function onAngleChange() {
  state.angle = parseInt(angleSlider.value, 10);
  angleDisplay.textContent = state.angle + '°';
  setSliderProgress(angleSlider);

  // Rebuild wedge geometry with new angle
  scene.remove(wedgeGroup);
  wedgeGroup = buildWedge(state.angle);
  scene.add(wedgeGroup);

  // Recalculate block height for current wedge position
  const rise   = Math.abs(targetWedgeX) * Math.tan(THREE.MathUtils.degToRad(state.angle));
  targetBlockY = -0.2 + rise;

  refreshMetrics();
}

function onFrictionChange() {
  state.friction = parseFloat(frictionSlider.value);
  frictionDisplay.textContent = state.friction.toFixed(2);
  setSliderProgress(frictionSlider);
  refreshMetrics();
}

forceSlider.addEventListener('input',    onForceChange);
angleSlider.addEventListener('input',    onAngleChange);
frictionSlider.addEventListener('input', onFrictionChange);

// Initialise slider progress fill on load
[forceSlider, angleSlider, frictionSlider].forEach(setSliderProgress);
refreshMetrics();

/* ── 12. Responsive resize ─────────────────────────────── */
window.addEventListener('resize', () => {
  const w = viewerEl.clientWidth;
  const h = viewerEl.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});

/* ── 13. Smooth animation loop ─────────────────────────── */
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const t   = clock.getElapsedTime();
  const dt  = clock.getDelta();           // ≈ time since last frame

  // ── Smooth lerp: wedge slides in / block rises ──
  const lerpFactor = 1 - Math.pow(0.05, 0.016 / 0.016); // ~smooth 60 fps
  wedgeGroup.position.x += (targetWedgeX - wedgeGroup.position.x) * 0.08;
  block.position.y       += (targetBlockY  - block.position.y)      * 0.08;

  // ── Gentle idle oscillation when force = 0 ──
  if (state.force === 0) {
    wedgeGroup.rotation.y = Math.sin(t * 0.4) * 0.06;
    block.rotation.y      = Math.sin(t * 0.4 + 0.5) * 0.04;
  } else {
    // Stop idle rotation when actively driving
    wedgeGroup.rotation.y += (0 - wedgeGroup.rotation.y) * 0.1;
    block.rotation.y       += (0 - block.rotation.y)      * 0.1;
  }

  // ── Rim light subtle pulse ──
  rimLight.intensity = 1.0 + 0.3 * Math.sin(t * 1.5);

  // ── Input arrow scales with force ──
  const arrowScale = 0.5 + (state.force / 100) * 1.5;
  inputArrow.setLength(arrowScale * 2.0, 0.25, 0.15);

  renderer.render(scene, camera);
}

animate();
