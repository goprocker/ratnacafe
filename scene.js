const canvas = document.querySelector("#scene");
const stage = document.querySelector("#hero-stage");
const hero = document.querySelector(".hero");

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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(compact ? 34 : 30, 1, 0.1, 40);
  camera.position.set(compact ? 3.2 : 2.95, compact ? 1.9 : 1.68, compact ? 4.15 : 3.85);

  const steel = new THREE.MeshMatcapMaterial({ matcap: makeSteelMatcap(THREE) });
  const idliMat = new THREE.MeshPhysicalMaterial({
    color: 0xeadcc8,
    roughness: 0.72,
    sheen: 0.55,
    sheenColor: new THREE.Color(0xfff6ea),
    bumpMap: makeBumpTexture(THREE),
    bumpScale: 0.025,
  });
  const sambarMat = new THREE.MeshPhysicalMaterial({
    color: 0x8f3c16,
    roughness: 0.14,
    metalness: 0.03,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
  });
  const coffeeMat = new THREE.MeshStandardMaterial({
    color: 0x6a3b22,
    roughness: 0.28,
  });

  const table = new THREE.Group();
  scene.add(table);

  const plate = new THREE.Mesh(makePlateGeometry(THREE, high ? 80 : 40), steel);
  table.add(plate);

  const sambar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.9, 0.055, high ? 64 : 32),
    sambarMat
  );
  sambar.position.y = 0.095;
  table.add(sambar);

  const idliA = makeIdli(THREE, idliMat, high);
  idliA.position.set(-0.22, 0.1, 0.04);
  table.add(idliA);

  const idliB = makeIdli(THREE, idliMat, high);
  idliB.position.set(0.24, 0.098, -0.05);
  table.add(idliB);

  addGarnish(THREE, table);

  const tumbler = new THREE.Group();
  tumbler.add(new THREE.Mesh(makeTumblerGeometry(THREE, high ? 56 : 28), steel));
  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.19, 0.02, 28),
    coffeeMat
  );
  coffee.position.y = 0.4;
  tumbler.add(coffee);
  tumbler.position.set(1.22, 0, 0.38);
  table.add(tumbler);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.7, 48),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(THREE),
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.18, -0.02, 0.08);
  scene.add(shadow);

  const steam = still ? null : makeSteam(THREE, high ? 48 : 18);
  if (steam) scene.add(steam.points);

  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8a7866, 0.85));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.1);
  key.position.set(2.4, 3.8, 2.2);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xd7e4d2, 0.45);
  fill.position.set(-2.2, 1.4, -1.2);
  scene.add(fill);

  const pointer = { x: 0, y: 0 };
  const pointerTarget = { x: 0, y: 0 };
  let heroProgress = 0;
  let running = true;
  let visible = true;

  function resize() {
    const width = Math.max(stage.clientWidth, 1);
    const height = Math.max(stage.clientHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, high ? 1.75 : 1.15);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function readScroll() {
    if (!hero) return;
    const rect = hero.getBoundingClientRect();
    const span = Math.max(rect.height * 0.85, 1);
    heroProgress = Math.min(1, Math.max(0, -rect.top / span));
  }

  function frame(time) {
    if (!running) return;
    if (!still) requestAnimationFrame(frame);
    if (!visible || document.hidden) return;

    const t = time * 0.001;
    pointer.x += (pointerTarget.x - pointer.x) * 0.06;
    pointer.y += (pointerTarget.y - pointer.y) * 0.06;

    if (!still) {
      table.rotation.y = t * 0.12 + heroProgress * 0.48;
      table.position.y = Math.sin(t * 0.7) * 0.02;
      if (steam) steam.update(t);
    } else {
      table.rotation.y = 0.4;
    }

    const baseX = compact ? 3.2 : 2.95;
    const baseY = compact ? 1.9 : 1.68;
    const baseZ = compact ? 4.15 : 3.85;
    camera.position.x = baseX - heroProgress * 0.42 + pointer.x * 0.18;
    camera.position.y = baseY + heroProgress * 0.38 + pointer.y * 0.1;
    camera.position.z = baseZ - heroProgress * 0.22;
    camera.lookAt(0.28, 0.14, 0.08);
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
    { threshold: 0.04 }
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

function makePlateGeometry(THREE, segments) {
  const points = [
    [0.0, 0.0],
    [0.9, 0.0],
    [1.02, 0.025],
    [1.1, 0.09],
    [1.13, 0.15],
    [1.07, 0.175],
    [0.98, 0.1],
    [0.0, 0.07],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(points, segments);
}

function makeTumblerGeometry(THREE, segments) {
  const points = [
    [0.0, 0.0],
    [0.2, 0.0],
    [0.215, 0.02],
    [0.23, 0.4],
    [0.245, 0.45],
    [0.225, 0.47],
    [0.205, 0.42],
    [0.19, 0.05],
    [0.0, 0.04],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(points, segments);
}

function makeIdli(THREE, material) {
  const points = [
    [0.0, 0.0],
    [0.2, 0.0],
    [0.29, 0.04],
    [0.32, 0.1],
    [0.28, 0.17],
    [0.16, 0.22],
    [0.0, 0.235],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.Mesh(new THREE.LatheGeometry(points, 40), material);
}

function addGarnish(THREE, table) {
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x1f5a30,
    roughness: 0.52,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i += 1) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), leafMat);
    leaf.scale.set(1.7, 0.16, 0.7);
    leaf.position.set(-0.04 + i * 0.12, 0.13, 0.28 - i * 0.05);
    leaf.rotation.set(0.35, i * 0.7, 0.2);
    table.add(leaf);
  }
}

function makeSteam(THREE, count) {
  const positions = new Float32Array(count * 3);
  const seeds = [];
  for (let i = 0; i < count; i += 1) {
    const seed = {
      x: 1.22 + (Math.random() - 0.5) * 0.14,
      z: 0.38 + (Math.random() - 0.5) * 0.14,
      y: 0.5 + Math.random() * 0.6,
      speed: 0.12 + Math.random() * 0.14,
    };
    seeds.push(seed);
    positions[i * 3] = seed.x;
    positions[i * 3 + 1] = seed.y;
    positions[i * 3 + 2] = seed.z;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xf7f1e7,
    size: 0.03,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  return {
    points,
    update(time) {
      const attr = geometry.getAttribute("position");
      for (let i = 0; i < count; i += 1) {
        const seed = seeds[i];
        const y = 0.5 + ((seed.y + time * seed.speed) % 0.72);
        attr.setXYZ(
          i,
          seed.x + Math.sin(time * 1.4 + i) * 0.025,
          y,
          seed.z + Math.cos(time * 1.1 + i) * 0.02
        );
      }
      attr.needsUpdate = true;
    },
  };
}

function makeSteelMatcap(THREE) {
  const size = 256;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const gradient = ctx.createRadialGradient(92, 78, 8, 128, 128, 150);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.16, "#f2eee6");
  gradient.addColorStop(0.38, "#b7b1a6");
  gradient.addColorStop(0.68, "#6d6860");
  gradient.addColorStop(1, "#2c2926");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i += 1) {
    const x = 40 + Math.random() * 90;
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.12})`;
    ctx.beginPath();
    ctx.moveTo(x, 20);
    ctx.lineTo(x + 18, 230);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeBumpTexture(THREE) {
  const size = 128;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = 160 + Math.random() * 80;
    image.data[i] = n;
    image.data[i + 1] = n;
    image.data[i + 2] = n;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

function makeShadowTexture(THREE) {
  const size = 256;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  gradient.addColorStop(0, "rgba(40, 24, 16, 0.28)");
  gradient.addColorStop(0.55, "rgba(40, 24, 16, 0.1)");
  gradient.addColorStop(1, "rgba(40, 24, 16, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvasEl);
}
