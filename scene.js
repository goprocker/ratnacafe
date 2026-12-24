const canvas = document.querySelector("#scene");
const stage = document.querySelector("#hero-stage");

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);
const lowMemory = (navigator.deviceMemory || 8) <= 2;
const lowCpu = (navigator.hardwareConcurrency || 8) <= 2;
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
  const camera = new THREE.PerspectiveCamera(compact ? 34 : 32, 1, 0.1, 40);

  const loader = new THREE.TextureLoader();
  const [photo, depthTex] = await Promise.all([
    loader.loadAsync("assets/hero-sambar-idli.jpg"),
    loader.loadAsync("assets/hero-sambar-idli-depth.png"),
  ]);
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.anisotropy = high ? 8 : 2;
  photo.minFilter = THREE.LinearMipmapLinearFilter;
  depthTex.colorSpace = THREE.NoColorSpace;
  depthTex.minFilter = THREE.LinearFilter;
  depthTex.magFilter = THREE.LinearFilter;
  depthTex.generateMipmaps = false;
  depthTex.wrapS = THREE.ClampToEdgeWrapping;
  depthTex.wrapT = THREE.ClampToEdgeWrapping;

  const planeW = 2.56;
  const planeH = planeW * (720 / 1280);
  const segmentsX = high ? 240 : still ? 160 : 128;
  const segmentsY = Math.round(segmentsX * (720 / 1280));
  const geometry = new THREE.PlaneGeometry(planeW, planeH, segmentsX, segmentsY);
  displaceByDepth(geometry, depthTex.image, high ? 0.34 : still ? 0.26 : 0.28);

  const photoMesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ map: photo })
  );

  const set = new THREE.Group();
  set.add(photoMesh);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(planeW * 0.92, planeH * 0.28),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(THREE),
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.position.set(0.02, -planeH * 0.58, -0.12);
  set.add(shadow);
  scene.add(set);

  const steam = still ? null : makeSteam(THREE, high ? 9 : 6);
  if (steam) {
    steam.group.position.set(-0.12, 0.06, 0.5);
    set.add(steam.group);
  }

  const pointer = { x: 0, y: 0 };
  const pointerTarget = { x: 0, y: 0 };
  let heroProgress = 0;
  let running = true;
  let visible = true;
  let fitDistance = 3.4;

  function resize() {
    const width = Math.max(stage.clientWidth, 1);
    const height = Math.max(stage.clientHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, high ? 1.75 : 1.25);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const vFov = (camera.fov * Math.PI) / 180;
    const margin = compact ? 0.97 : 0.95;
    const fitH = (planeH * margin) / (2 * Math.tan(vFov / 2));
    const fitW = (planeW * margin) / (2 * Math.tan(vFov / 2) * camera.aspect);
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
    pointer.x += (pointerTarget.x - pointer.x) * 0.055;
    pointer.y += (pointerTarget.y - pointer.y) * 0.055;

    const driftX = still ? 0 : Math.sin(t * 0.18) * 0.07;
    const driftY = still ? 0 : Math.cos(t * 0.14) * 0.03;
    const restX = still ? 0.08 : 0.12;
    const restY = still ? 0.05 : 0.07;

    camera.position.x = restX + driftX + pointer.x * 0.38 + heroProgress * 0.2;
    camera.position.y = restY + driftY + pointer.y * 0.16 + heroProgress * 0.08;
    camera.position.z = fitDistance - heroProgress * 0.1;
    camera.lookAt(0.0, -0.01, 0.1);

    if (!still && steam) steam.update(t);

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

function displaceByDepth(geometry, image, strength) {
  const canvasEl = document.createElement("canvas");
  canvasEl.width = image.width;
  canvasEl.height = image.height;
  const ctx = canvasEl.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height).data;
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;

  for (let i = 0; i < position.count; i += 1) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const depth = sampleDepth(pixels, canvasEl.width, canvasEl.height, u, 1 - v);
    const edge = Math.min(u, 1 - u, v, 1 - v);
    const fade = Math.min(1, edge / 0.08);
    position.setZ(i, depth * strength * fade);
  }

  position.needsUpdate = true;
  geometry.computeVertexNormals();
}

function sampleDepth(pixels, width, height, u, v) {
  const x = Math.min(width - 1, Math.max(0, u * (width - 1)));
  const y = Math.min(height - 1, Math.max(0, v * (height - 1)));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const d00 = pixels[(y0 * width + x0) * 4] / 255;
  const d10 = pixels[(y0 * width + x1) * 4] / 255;
  const d01 = pixels[(y1 * width + x0) * 4] / 255;
  const d11 = pixels[(y1 * width + x1) * 4] / 255;
  const top = d00 + (d10 - d00) * tx;
  const bottom = d01 + (d11 - d01) * tx;
  return top + (bottom - top) * ty;
}

function makeSteam(THREE, count) {
  const group = new THREE.Group();
  const texture = makeSteamTexture(THREE);
  const wisps = [];
  for (let i = 0; i < count; i += 1) {
    const material = new THREE.SpriteMaterial({
      map: texture,
      color: 0xfff6ec,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(material);
    const seed = {
      x: (Math.random() - 0.5) * 0.42,
      z: Math.random() * 0.06,
      y: Math.random() * 0.28,
      speed: 0.035 + Math.random() * 0.03,
      drift: Math.random() * Math.PI * 2,
      width: 0.14 + Math.random() * 0.08,
      height: 0.26 + Math.random() * 0.12,
    };
    sprite.scale.set(seed.width, seed.height, 1);
    group.add(sprite);
    wisps.push({ sprite, seed });
  }
  return {
    group,
    update(time) {
      wisps.forEach(({ sprite, seed }) => {
        const cycle = (seed.y + time * seed.speed) % 0.42;
        const fade = Math.sin((cycle / 0.42) * Math.PI);
        sprite.position.set(
          seed.x + Math.sin(time * 0.55 + seed.drift) * 0.035,
          cycle,
          seed.z
        );
        sprite.material.opacity = 0.34 * fade;
      });
    },
  };
}

function makeSteamTexture(THREE) {
  const size = 64;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradient.addColorStop(0, "rgba(255, 248, 240, 0.7)");
  gradient.addColorStop(0.45, "rgba(255, 248, 240, 0.18)");
  gradient.addColorStop(1, "rgba(255, 248, 240, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.needsUpdate = true;
  return texture;
}

function makeShadowTexture(THREE) {
  const size = 256;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  gradient.addColorStop(0, "rgba(32, 20, 12, 0.2)");
  gradient.addColorStop(0.55, "rgba(32, 20, 12, 0.07)");
  gradient.addColorStop(1, "rgba(32, 20, 12, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvasEl);
}
