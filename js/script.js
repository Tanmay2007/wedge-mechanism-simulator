/* ═══════════════════════════════════════════════════════
   WedgeSim v1.0 — Three.js Simulation Engine
   Three.js r128 + OrbitControls (CDN)
═══════════════════════════════════════════════════════ */
'use strict';

/* ── DOM refs ────────────────────────────────────────── */
const viewerEl  = document.getElementById('viewer');
const slForce   = document.getElementById('sl-force');
const slAngle   = document.getElementById('sl-angle');
const slMu      = document.getElementById('sl-mu');
const dispForce = document.getElementById('disp-force');
const dispAngle = document.getElementById('disp-angle');
const dispMu    = document.getElementById('disp-mu');
const btnReset  = document.getElementById('btn-reset');

/* metrics strip */
const mP    = document.getElementById('m-P');
const mA    = document.getElementById('m-alpha');
const mMA   = document.getElementById('m-MA');
const mQ    = document.getElementById('m-Q');
const mEff  = document.getElementById('m-eff');

/* ── Helpers ────────────────────────────────────────── */
const isMobile = () => window.innerWidth <= 768;

/* ── Simulation state ────────────────────────────────── */
const S = { force: 0, angle: 15, mu: 0.10 };

/* ── Wedge constants ─────────────────────────────────── */
const WEDGE_L   = 6.0;   // length along X
const WEDGE_D   = 3.5;   // depth along Z
const PLATFORM_TOP = 0.18;
const BLOCK_H   = 1.0;
const MAX_PUSH  = 2.4;   // max wedge travel (X)

/* ── Scene ───────────────────────────────────────────── */
const scene = new THREE.Scene();
scene.fog   = new THREE.FogExp2(0x020b18, 0.04);

const W = viewerEl.clientWidth  || 900;
const H = viewerEl.clientHeight || 500;

const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 200);

/* Set camera position based on screen size */
function setCameraForViewport() {
  if (isMobile()) {
    camera.position.set(4, 4, 8);   // closer, higher for portrait
  } else {
    camera.position.set(7, 5, 10);  // standard desktop view
  }
  camera.lookAt(0, 1, 0);
}
setCameraForViewport();

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
viewerEl.appendChild(renderer.domElement);

/* ── OrbitControls ───────────────────────────────────── */
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping    = true;
controls.dampingFactor    = 0.08;
controls.minDistance      = isMobile() ? 5 : 4;
controls.maxDistance      = isMobile() ? 18 : 25;
controls.maxPolarAngle    = Math.PI * 0.52;
controls.target.set(0, 1, 0);
/* Reduce zoom speed on touch to prevent accidental zoom */
controls.zoomSpeed        = isMobile() ? 0.5 : 1.0;
controls.rotateSpeed      = isMobile() ? 0.6 : 1.0;
controls.update();

/* ── Lighting ────────────────────────────────────────── */
scene.add(new THREE.AmbientLight(0x102030, 2.0));

const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(8, 14, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far  = 60;
sun.shadow.camera.left = sun.shadow.camera.bottom = -12;
sun.shadow.camera.right = sun.shadow.camera.top   =  12;
scene.add(sun);

const rimLight = new THREE.PointLight(0x00e6ff, 2.0, 20);
rimLight.position.set(-5, 6, -3);
scene.add(rimLight);

const underGlow = new THREE.PointLight(0x003a55, 1.5, 10);
underGlow.position.set(0, -0.5, 0);
scene.add(underGlow);

/* ── Ground grid ─────────────────────────────────────── */
const gridHelper = new THREE.GridHelper(24, 32, 0x003344, 0x001f2e);
gridHelper.position.y = -0.01;
scene.add(gridHelper);

/* ── Materials ───────────────────────────────────────── */
const matPlatform = new THREE.MeshStandardMaterial({
  color: 0x0d2035, metalness: 0.5, roughness: 0.6
});
const matWedge = new THREE.MeshStandardMaterial({
  color: 0x00b4cc, metalness: 0.75, roughness: 0.22
});
const matWedgeEdge = new THREE.MeshStandardMaterial({
  color: 0x00e6ff, metalness: 0.9, roughness: 0.1, emissive: 0x003344
});
const matBlock = new THREE.MeshStandardMaterial({
  color: 0x1a3a5a, metalness: 0.45, roughness: 0.5
});

/* ── Base Platform ───────────────────────────────────── */
const platGeo  = new THREE.BoxGeometry(10, 0.35, 5);
const platform = new THREE.Mesh(platGeo, matPlatform);
platform.position.set(0, -PLATFORM_TOP, 0);
platform.receiveShadow = true;
platform.castShadow    = true;
scene.add(platform);

/* ── Build Wedge (triangular prism) ─────────────────── */
function buildWedgeGroup(angleDeg) {
  const group    = new THREE.Group();
  const angleRad = THREE.MathUtils.degToRad(angleDeg);
  const h        = WEDGE_L * Math.tan(angleRad);   // height at thick end

  /* Cross-section: thick end on LEFT (-X), thin tip on RIGHT (+X) */
  const shape = new THREE.Shape();
  shape.moveTo(-WEDGE_L / 2, 0);        // thick-bottom-left
  shape.lineTo( WEDGE_L / 2, 0);        // thin-bottom-right
  shape.lineTo(-WEDGE_L / 2, h);        // thick-top-left
  shape.closePath();

  /* Main body */
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: WEDGE_D, bevelEnabled: true,
    bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2
  });
  geo.translate(0, 0, -WEDGE_D / 2);   // centre along Z
  const body = new THREE.Mesh(geo, matWedge);
  body.castShadow = body.receiveShadow = true;
  group.add(body);

  /* Thin highlight edge along the inclined face */
  const edgePoints = [
    new THREE.Vector3(-WEDGE_L / 2, h, -WEDGE_D / 2),
    new THREE.Vector3( WEDGE_L / 2, 0, -WEDGE_D / 2),
    new THREE.Vector3( WEDGE_L / 2, 0,  WEDGE_D / 2),
    new THREE.Vector3(-WEDGE_L / 2, h,  WEDGE_D / 2),
    new THREE.Vector3(-WEDGE_L / 2, h, -WEDGE_D / 2),
  ];
  const edgeGeo  = new THREE.BufferGeometry().setFromPoints(edgePoints);
  const edgeLine = new THREE.Line(
    edgeGeo,
    new THREE.LineBasicMaterial({ color: 0x00e6ff, opacity: 0.6, transparent: true })
  );
  group.add(edgeLine);

  return group;
}

/* ── Block (load) ────────────────────────────────────── */
const blockGeo  = new THREE.BoxGeometry(1.6, BLOCK_H, 2.8);
const block     = new THREE.Mesh(blockGeo, matBlock);
block.castShadow = block.receiveShadow = true;
scene.add(block);

/* Block edge highlight lines */
const blockEdges = new THREE.LineSegments(
  new THREE.EdgesGeometry(blockGeo),
  new THREE.LineBasicMaterial({ color: 0x00e6ff, opacity: 0.35, transparent: true })
);
block.add(blockEdges);

/* ── Force arrows ────────────────────────────────────── */
const arrowInput = new THREE.ArrowHelper(
  new THREE.Vector3(1, 0, 0),   // direction → +X
  new THREE.Vector3(-6, 0.5, 0),
  2.0, 0x00e6ff, 0.3, 0.18
);
scene.add(arrowInput);

const arrowOutput = new THREE.ArrowHelper(
  new THREE.Vector3(0, 1, 0),   // direction → +Y
  new THREE.Vector3(0, 0, 0),
  1.0, 0xff9500, 0.3, 0.18
);
scene.add(arrowOutput);

/* ── Initial wedge build ─────────────────────────────── */
let wedgeGroup = buildWedgeGroup(S.angle);
scene.add(wedgeGroup);

/* ── Compute block Y from wedge push ─────────────────── */
function blockYFromPush(push, angleDeg) {
  const angleRad = THREE.MathUtils.degToRad(angleDeg);
  const surfaceH = Math.tan(angleRad) * (WEDGE_L / 2 + push);
  return PLATFORM_TOP + surfaceH + BLOCK_H / 2;
}

/* Initialise block Y */
let targetPush   = 0;
let targetBlockY = blockYFromPush(0, S.angle);
block.position.set(0, targetBlockY, 0);
wedgeGroup.position.set(0, PLATFORM_TOP, 0);

/* ── Physics formulas ────────────────────────────────── */
function computeMechanics(P, alphaDeg, mu) {
  const alpha   = THREE.MathUtils.degToRad(alphaDeg);
  const MA      = 1 / Math.tan(alpha);            // ideal MA
  const phi     = Math.atan(mu);                   // friction angle
  const MA_real = Math.cos(phi) / (2 * Math.sin(alpha + phi));
  const Q       = P * MA_real;
  const eff     = (MA_real / MA) * 100;
  return {
    MA:  Math.max(0, MA_real),
    Q:   Math.max(0, Q),
    eff: Math.min(100, Math.max(0, eff))
  };
}

/* ── Slider fill helper ──────────────────────────────── */
function updateSliderFill(sl) {
  const pct = ((sl.value - sl.min) / (sl.max - sl.min)) * 100;
  sl.style.setProperty('--p', pct + '%');
}

/* ── Refresh UI ──────────────────────────────────────── */
function refreshUI() {
  const { MA, Q, eff } = computeMechanics(S.force, S.angle, S.mu);
  dispForce.textContent = S.force + ' N';
  dispAngle.textContent = S.angle + '°';
  dispMu.textContent    = S.mu.toFixed(2);
  mP.textContent   = S.force + ' N';
  mA.textContent   = S.angle + '°';
  mMA.textContent  = MA.toFixed(2);
  mQ.textContent   = Q.toFixed(1) + ' N';
  mEff.textContent = eff.toFixed(1) + ' %';
}

/* ── Rebuild wedge when angle changes ────────────────── */
function rebuildWedge() {
  scene.remove(wedgeGroup);
  wedgeGroup = buildWedgeGroup(S.angle);
  wedgeGroup.position.set(targetPush, PLATFORM_TOP, 0);
  scene.add(wedgeGroup);
  targetBlockY = blockYFromPush(targetPush, S.angle);
}

/* ── Slider events ───────────────────────────────────── */
slForce.addEventListener('input', () => {
  S.force = parseInt(slForce.value, 10);
  updateSliderFill(slForce);
  targetPush   = (S.force / 100) * MAX_PUSH;
  targetBlockY = blockYFromPush(targetPush, S.angle);
  refreshUI();
});

slAngle.addEventListener('input', () => {
  S.angle = parseInt(slAngle.value, 10);
  updateSliderFill(slAngle);
  rebuildWedge();
  refreshUI();
});

slMu.addEventListener('input', () => {
  S.mu = parseFloat(slMu.value);
  updateSliderFill(slMu);
  refreshUI();
});

btnReset.addEventListener('click', () => {
  S.force = 0; S.angle = 15; S.mu = 0.10;
  slForce.value = 0; slAngle.value = 15; slMu.value = 0.10;
  [slForce, slAngle, slMu].forEach(updateSliderFill);
  targetPush   = 0;
  targetBlockY = blockYFromPush(0, 15);
  rebuildWedge();
  refreshUI();
});

/* Initialise fills & metrics */
[slForce, slAngle, slMu].forEach(updateSliderFill);
refreshUI();

/* ── Responsive resize ───────────────────────────────── */
let _prevMobile = isMobile();

window.addEventListener('resize', () => {
  /* Use rAF to wait for CSS layout to finish repainting */
  requestAnimationFrame(() => {
    const w = viewerEl.clientWidth;
    const h = viewerEl.clientHeight;
    if (!w || !h) return;

    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);

    /* If breakpoint crossed, reset camera and controls */
    const nowMobile = isMobile();
    if (nowMobile !== _prevMobile) {
      _prevMobile = nowMobile;
      setCameraForViewport();
      controls.minDistance  = nowMobile ? 5 : 4;
      controls.maxDistance  = nowMobile ? 18 : 25;
      controls.zoomSpeed    = nowMobile ? 0.5 : 1.0;
      controls.rotateSpeed  = nowMobile ? 0.6 : 1.0;
      controls.target.set(0, 1, 0);
      controls.update();
    }
  });
});

/* ── Animation loop ──────────────────────────────────── */
const clock = new THREE.Clock();
const LERP  = 0.09;  // smoothing factor

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  /* Smooth wedge slide (X) */
  wedgeGroup.position.x += (targetPush - wedgeGroup.position.x) * LERP;

  /* Smooth block rise (Y) */
  block.position.y += (targetBlockY - block.position.y) * LERP;

  /* Align arrow origins */
  arrowInput.position.set(wedgeGroup.position.x - 5.2, PLATFORM_TOP + 0.3, 0);
  const inputLen = 0.6 + (S.force / 100) * 2.2;
  arrowInput.setLength(inputLen, 0.3, 0.18);

  arrowOutput.position.set(0, block.position.y - BLOCK_H / 2, 0);
  const { Q } = computeMechanics(S.force, S.angle, S.mu);
  const outLen = 0.4 + Math.min(Q / 40, 1) * 2.5;
  arrowOutput.setLength(outLen, 0.3, 0.18);

  /* Idle slow rotation when no force applied */
  if (S.force === 0) {
    wedgeGroup.rotation.y = Math.sin(t * 0.35) * 0.05;
  } else {
    wedgeGroup.rotation.y *= 0.92;
  }

  /* Rim light pulse */
  rimLight.intensity = 1.8 + 0.5 * Math.sin(t * 1.8);

  controls.update();
  renderer.render(scene, camera);
}

animate();
