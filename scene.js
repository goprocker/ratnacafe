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
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(compact ? 36 : 30, 1, 0.1, 40);
  camera.position.set(compact ? 3.35 : 3.05, compact ? 2.15 : 1.85, compact ? 4.35 : 3.95);

  const bump = makeBumpTexture(THREE);
  scene.environment = makeStudioEnv(THREE, renderer);

  const steel = new THREE.MeshPhysicalMaterial({
    color: 0xaea89e,
    metalness: 1,
    roughness: 0.2,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
    envMapIntensity: 0.7,
  });
  const steelDark = new THREE.MeshPhysicalMaterial({
    color: 0x8f8a82,
    metalness: 1,
    roughness: 0.28,
    envMapIntensity: 0.65,
  });
  const idliMat = new THREE.MeshPhysicalMaterial({
    color: 0xe7d8c2,
    roughness: 0.8,
    sheen: 0.35,
    sheenColor: new THREE.Color(0xfff4e6),
    bumpMap: bump,
    bumpScale: 0.03,
  });
  const sambarMat = new THREE.MeshPhysicalMaterial({
    color: 0x7a2f12,
    roughness: 0.18,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const coffeeMat = new THREE.MeshPhysicalMaterial({
    color: 0x6a3a22,
    roughness: 0.26,
    clearcoat: 0.5,
  });

  const table = new THREE.Group();
  scene.add(table);

  const plate = new THREE.Mesh(makePlateGeometry(THREE, high ? 80 : 40), steel);
  plate.castShadow = high;
  plate.receiveShadow = high;
  table.add(plate);

  const sambar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.9, 0.05, high ? 64 : 32),
    sambarMat
  );
  sambar.position.y = 0.088;
  sambar.receiveShadow = high;
  table.add(sambar);

  const idliA = makeIdli(THREE, idliMat, high);
  idliA.position.set(-0.22, 0.12, 0.05);
  table.add(idliA);

  const idliB = makeIdli(THREE, idliMat, high);
  idliB.position.set(0.25, 0.115, -0.05);
  idliB.rotation.y = 0.45;
  table.add(idliB);

  addGarnish(THREE, table, high);

  const tumbler = new THREE.Group();
  const cup = new THREE.Mesh(makeTumblerGeometry(THREE, high ? 56 : 28), steel);
  cup.castShadow = high;
  cup.receiveShadow = high;
  tumbler.add(cup);

  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.198, 0.198, 0.018, 32),
    coffeeMat
  );
  coffee.position.y = 0.405;
  tumbler.add(coffee);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.226, 0.011, 10, 40), steelDark);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.458;
  tumbler.add(rim);

  tumbler.position.set(1.2, 0, 0.4);
  table.add(tumbler);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.55, 48),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(THREE),
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.15, -0.02, 0.08);
  scene.add(shadow);

  if (high) {
    const catcher = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.ShadowMaterial({ opacity: 0.12 })
    );
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = -0.028;
    catcher.receiveShadow = true;
    scene.add(catcher);
  }

  const steam = still ? null : makeSteam(THREE, high ? 64 : 24);
  if (steam) scene.add(steam.points);

  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8d7b68, 0.55));

  const key = new THREE.DirectionalLight(0xfff1dc, 2.45);
  key.position.set(2.6, 4.4, 2.1);
  key.castShadow = high;
  if (high) {
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -3.2;
    key.shadow.camera.right = 3.2;
    key.shadow.camera.top = 3.2;
    key.shadow.camera.bottom = -3.2;
  }
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xd7e4d2, 0.5);
  fill.position.set(-2.6, 1.8, -1.1);
  scene.add(fill);

  const rimLight = new THREE.PointLight(0xffc9a0, 0.6, 9);
  rimLight.position.set(-1.5, 1.3, 1.9);
  scene.add(rimLight);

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
      table.rotation.y = t * 0.11 + heroProgress * 0.5;
      table.position.y = Math.sin(t * 0.7) * 0.022;
      if (steam) steam.update(t);
    } else {
      table.rotation.y = 0.38;
    }

    const baseX = compact ? 3.35 : 3.05;
    const baseY = compact ? 2.15 : 1.85;
    const baseZ = compact ? 4.35 : 3.95;
    camera.position.x = baseX - heroProgress * 0.55 + pointer.x * 0.22;
    camera.position.y = baseY + heroProgress * 0.42 + pointer.y * 0.12;
    camera.position.z = baseZ - heroProgress * 0.28;
    camera.lookAt(0.28, 0.12, 0.08);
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

function makeIdli(THREE, material, high) {
  const points = [
    [0.0, 0.0],
    [0.2, 0.0],
    [0.29, 0.035],
    [0.31, 0.08],
    [0.27, 0.13],
    [0.16, 0.165],
    [0.0, 0.175],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geometry = new THREE.LatheGeometry(points, high ? 48 : 28);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = high;
  mesh.receiveShadow = high;
  return mesh;
}

function makeLeafGeometry(THREE, segments) {
  const geometry = new THREE.PlaneGeometry(2.8, 1.95, segments, segments);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const wave = Math.sin(x * 1.55) * 0.05 + Math.cos(y * 2.05) * 0.028;
    const tip = Math.max(0, x - 0.95) * 0.09;
    pos.setZ(i, wave - tip);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function addGarnish(THREE, table, high) {
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x1d572e,
    roughness: 0.52,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 4; i += 1) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), leafMat);
    leaf.scale.set(1.7, 0.16, 0.72);
    leaf.position.set(-0.08 + i * 0.13, 0.125, 0.3 - i * 0.06);
    leaf.rotation.set(0.35, i * 0.65, 0.25);
    leaf.castShadow = high;
    table.add(leaf);
  }

  const bitMat = new THREE.MeshStandardMaterial({
    color: 0xc45a28,
    roughness: 0.45,
  });
  for (let i = 0; i < 5; i += 1) {
    const bit = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), bitMat);
    bit.scale.set(1.3, 0.45, 0.8);
    bit.position.set(-0.45 + i * 0.18, 0.12, -0.28 + (i % 2) * 0.16);
    table.add(bit);
  }
}

function makeSteam(THREE, count) {
  const positions = new Float32Array(count * 3);
  const seeds = [];
  for (let i = 0; i < count; i += 1) {
    const seed = {
      x: 1.2 + (Math.random() - 0.5) * 0.16,
      z: 0.4 + (Math.random() - 0.5) * 0.16,
      y: 0.48 + Math.random() * 0.7,
      speed: 0.12 + Math.random() * 0.16,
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
    size: 0.032,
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
        const y = 0.5 + ((seed.y + time * seed.speed) % 0.8);
        attr.setXYZ(
          i,
          seed.x + Math.sin(time * 1.4 + i) * 0.03,
          y,
          seed.z + Math.cos(time * 1.1 + i) * 0.025
        );
      }
      attr.needsUpdate = true;
    },
  };
}

function makeStudioEnv(THREE, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xcfc6b8);

  const room = new THREE.Mesh(
    new THREE.BoxGeometry(10, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xd8d0c4, side: THREE.BackSide })
  );
  envScene.add(room);

  const dark = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshBasicMaterial({ color: 0x3a332c })
  );
  dark.position.set(0, -3.2, 0);
  dark.rotation.x = Math.PI / 2;
  envScene.add(dark);

  const warm = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe0c2 })
  );
  warm.position.set(3.2, 2.4, 2.4);
  warm.lookAt(0, 0, 0);
  envScene.add(warm);

  const cool = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial({ color: 0xd9e6d8 })
  );
  cool.position.set(-3.4, 1.6, -2.2);
  cool.lookAt(0, 0, 0);
  envScene.add(cool);

  const texture = pmrem.fromScene(envScene, 0.03).texture;
  pmrem.dispose();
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

function makeBumpTexture(THREE) {
  const size = 128;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const n = 150 + Math.random() * 90;
      image.data[i] = n;
      image.data[i + 1] = n;
      image.data[i + 2] = n;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}
