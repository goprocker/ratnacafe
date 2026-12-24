const canvas = document.querySelector("#scene");
const stage = document.querySelector("#hero-stage");

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);
const lowMemory = (navigator.deviceMemory || 8) <= 4;
const lowCpu = (navigator.hardwareConcurrency || 8) <= 4;
const compact = window.matchMedia("(max-width: 859px)").matches;

function webglAvailable() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

function qualityLevel() {
  if (reducedMotion || saveData) return "still";
  if (compact || lowMemory || lowCpu) return "low";
  return "high";
}

function markFallback() {
  document.body.classList.add("no-webgl");
  document.body.classList.remove("has-webgl");
}

if (!canvas || !stage || !webglAvailable()) {
  markFallback();
} else {
  startScene().catch((error) => {
    console.error(error);
    markFallback();
  });
}

async function startScene() {
  const THREE = await import("three");
  const quality = qualityLevel();
  const high = quality === "high";
  const still = quality === "still";

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: high,
    alpha: true,
    powerPreference: high ? "high-performance" : "low-power",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(compact ? 32 : 28, 1, 0.1, 30);

  const loader = new THREE.TextureLoader();
  const photo = await loader.loadAsync("assets/hero-sambar-idli.jpg");
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.anisotropy = high ? 8 : 2;
  photo.minFilter = THREE.LinearMipmapLinearFilter;

  const cardW = 2.4;
  const cardH = cardW * (720 / 1280);
  const cardD = 0.042;

  const edge = new THREE.MeshStandardMaterial({
    color: 0x241e1a,
    roughness: 0.46,
    metalness: 0.28,
  });
  const face = new THREE.MeshBasicMaterial({ map: photo });
  const card = new THREE.Mesh(
    new THREE.BoxGeometry(cardW, cardH, cardD),
    [edge, edge, edge, edge, face, edge]
  );

  const set = new THREE.Group();
  set.add(card);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW * 0.9, cardH * 0.38),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(THREE),
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.position.set(0.03, -cardH * 0.58, -0.05);
  set.add(shadow);
  scene.add(set);

  scene.add(new THREE.AmbientLight(0xffffff, 1));

  const pointer = { x: 0, y: 0 };
  const pointerTarget = { x: 0, y: 0 };
  let heroProgress = 0;
  let running = true;
  let visible = true;
  let fitDistance = 4;
  const baseRot = { x: 0.05, y: compact ? -0.15 : -0.22 };

  function resize() {
    const width = Math.max(stage.clientWidth, 1);
    const height = Math.max(stage.clientHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, high ? 1.75 : 1.2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const vFov = (camera.fov * Math.PI) / 180;
    const margin = compact ? 1.12 : 1.16;
    const fitH = (cardH * margin) / (2 * Math.tan(vFov / 2));
    const fitW = (cardW * margin) / (2 * Math.tan(vFov / 2) * camera.aspect);
    fitDistance = Math.max(fitH, fitW);
  }

  function readScroll() {
    const rect = stage.getBoundingClientRect();
    const travel = Math.max(rect.height, 1);
    heroProgress = Math.min(1, Math.max(0, -rect.top / travel));
  }

  function frame(time) {
    if (!running) return;
    if (!still) requestAnimationFrame(frame);
    if (!visible || document.hidden) return;

    const t = time * 0.001;
    pointer.x += (pointerTarget.x - pointer.x) * 0.06;
    pointer.y += (pointerTarget.y - pointer.y) * 0.06;

    if (!still) {
      set.rotation.y = baseRot.y + Math.sin(t * 0.2) * 0.03 + pointer.x * 0.07 + heroProgress * 0.16;
      set.rotation.x = baseRot.x + pointer.y * 0.045 - heroProgress * 0.05;
      set.position.y = Math.sin(t * 0.65) * 0.012 - heroProgress * 0.16;
      set.position.z = -heroProgress * 0.2;
    } else {
      set.rotation.x = baseRot.x;
      set.rotation.y = baseRot.y;
    }

    camera.position.x = 0.38 + pointer.x * 0.08 + heroProgress * 0.1;
    camera.position.y = 0.14 + pointer.y * 0.05 + heroProgress * 0.06;
    camera.position.z = fitDistance - heroProgress * 0.1;
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }

  function onPointer(event) {
    if (still) return;
    const rect = stage.getBoundingClientRect();
    pointerTarget.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerTarget.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
  }

  resize();
  readScroll();
  document.body.classList.add("has-webgl");
  document.body.classList.remove("no-webgl");

  const observer = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
    },
    { threshold: 0.02 }
  );
  observer.observe(stage);

  window.addEventListener("resize", resize);
  window.addEventListener("scroll", readScroll, { passive: true });
  stage.addEventListener("pointermove", onPointer);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    running = false;
    markFallback();
  });

  if (still) frame(0);
  else requestAnimationFrame(frame);
}

function makeShadowTexture(THREE) {
  const size = 256;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 8, 128, 128, 118);
  gradient.addColorStop(0, "rgba(32, 20, 12, 0.22)");
  gradient.addColorStop(0.5, "rgba(32, 20, 12, 0.08)");
  gradient.addColorStop(1, "rgba(32, 20, 12, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvasEl);
}
