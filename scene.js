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
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.environment = makeStudioEnv(THREE, renderer);

  const camera = new THREE.PerspectiveCamera(compact ? 32 : 28, 1, 0.1, 40);
  camera.position.set(compact ? 1.85 : 1.7, compact ? 1.15 : 1.02, compact ? 2.55 : 2.35);

  const steel = new THREE.MeshPhysicalMaterial({
    color: 0xb7b2a8,
    metalness: 1,
    roughness: 0.18,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.05,
    roughnessMap: makeSteelTexture(THREE),
  });
  const coffeeMat = new THREE.MeshPhysicalMaterial({
    color: 0x5a311c,
    roughness: 0.22,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });
  const foamMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9a27a,
    roughness: 0.48,
    sheen: 0.4,
    sheenColor: new THREE.Color(0xf0d2b0),
  });

  const set = new THREE.Group();
  scene.add(set);

  const davara = new THREE.Mesh(makeDavaraGeometry(THREE, high ? 72 : 36), steel);
  davara.castShadow = high;
  davara.receiveShadow = high;
  set.add(davara);

  const davaraCoffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.02, 40),
    coffeeMat
  );
  davaraCoffee.position.y = 0.055;
  set.add(davaraCoffee);

  const tumbler = new THREE.Group();
  const cup = new THREE.Mesh(makeTumblerGeometry(THREE, high ? 64 : 32), steel);
  cup.castShadow = high;
  cup.receiveShadow = high;
  tumbler.add(cup);

  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.195, 0.195, 0.02, 32),
    coffeeMat
  );
  coffee.position.y = 0.4;
  tumbler.add(coffee);

  const foam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.188, 0.188, 0.012, 32),
    foamMat
  );
  foam.position.y = 0.414;
  tumbler.add(foam);

  tumbler.position.set(0.62, 0, 0.08);
  set.add(tumbler);
  set.position.set(-0.22, 0, 0);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 48),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(THREE),
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.05, -0.01, 0.04);
  scene.add(shadow);

  if (high) {
    const catcher = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.ShadowMaterial({ opacity: 0.14 })
    );
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = -0.018;
    catcher.receiveShadow = true;
    scene.add(catcher);
  }

  const steam = still ? null : makeSteam(THREE, high ? 56 : 22);
  if (steam) scene.add(steam.points);

  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x6f6256, 0.7));

  const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
  key.position.set(2.2, 3.8, 2.4);
  key.castShadow = high;
  if (high) {
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    key.shadow.camera.left = -2.5;
    key.shadow.camera.right = 2.5;
    key.shadow.camera.top = 2.5;
    key.shadow.camera.bottom = -2.5;
  }
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xd5e4d4, 0.55);
  fill.position.set(-2.4, 1.5, -1.4);
  scene.add(fill);

  const rimLight = new THREE.PointLight(0xffd2ae, 0.7, 8);
  rimLight.position.set(-1.2, 1.1, 1.6);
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
      set.rotation.y = t * 0.16 + heroProgress * 0.45;
      set.position.y = Math.sin(t * 0.8) * 0.018;
      if (steam) steam.update(t);
    } else {
      set.rotation.y = 0.42;
    }

    const baseX = compact ? 1.85 : 1.7;
    const baseY = compact ? 1.15 : 1.02;
    const baseZ = compact ? 2.55 : 2.35;
    camera.position.x = baseX - heroProgress * 0.28 + pointer.x * 0.16;
    camera.position.y = baseY + heroProgress * 0.28 + pointer.y * 0.1;
    camera.position.z = baseZ - heroProgress * 0.18;
    camera.lookAt(0.08, 0.22, 0.02);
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

function makeDavaraGeometry(THREE, segments) {
  const points = [
    [0.0, 0.0],
    [0.3, 0.0],
    [0.38, 0.02],
    [0.46, 0.08],
    [0.5, 0.13],
    [0.46, 0.145],
    [0.38, 0.08],
    [0.0, 0.05],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(points, segments);
}

function makeTumblerGeometry(THREE, segments) {
  const points = [
    [0.0, 0.0],
    [0.2, 0.0],
    [0.215, 0.02],
    [0.228, 0.4],
    [0.242, 0.46],
    [0.222, 0.48],
    [0.202, 0.43],
    [0.188, 0.05],
    [0.0, 0.04],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(points, segments);
}

function makeSteam(THREE, count) {
  const positions = new Float32Array(count * 3);
  const seeds = [];
  for (let i = 0; i < count; i += 1) {
    const seed = {
      x: 0.4 + (Math.random() - 0.5) * 0.16,
      z: 0.08 + (Math.random() - 0.5) * 0.16,
      y: 0.5 + Math.random() * 0.55,
      speed: 0.14 + Math.random() * 0.16,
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
    size: 0.028,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  return {
    points,
    update(time) {
      const attr = geometry.getAttribute("position");
      for (let i = 0; i < count; i += 1) {
        const seed = seeds[i];
        const y = 0.5 + ((seed.y + time * seed.speed) % 0.7);
        attr.setXYZ(
          i,
          seed.x + Math.sin(time * 1.5 + i) * 0.025,
          y,
          seed.z + Math.cos(time * 1.2 + i) * 0.02
        );
      }
      attr.needsUpdate = true;
    },
  };
}

function makeStudioEnv(THREE, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xb9b0a4);

  const room = new THREE.Mesh(
    new THREE.BoxGeometry(10, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xcfc6ba, side: THREE.BackSide })
  );
  envScene.add(room);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ color: 0x2c2621 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.4;
  envScene.add(floor);

  const warm = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 4.5),
    new THREE.MeshBasicMaterial({ color: 0xffe4c8 })
  );
  warm.position.set(3.1, 2.2, 2.2);
  warm.lookAt(0, 0, 0);
  envScene.add(warm);

  const cool = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 3.5),
    new THREE.MeshBasicMaterial({ color: 0xd5e2d4 })
  );
  cool.position.set(-3.2, 1.4, -2);
  cool.lookAt(0, 0, 0);
  envScene.add(cool);

  const texture = pmrem.fromScene(envScene, 0.03).texture;
  pmrem.dispose();
  return texture;
}

function makeSteelTexture(THREE) {
  const size = 256;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  ctx.fillStyle = "#8d8982";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1100; i += 1) {
    const y = Math.random() * size;
    ctx.strokeStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.07})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (Math.random() - 0.5) * 6);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 3);
  return texture;
}

function makeShadowTexture(THREE) {
  const size = 256;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  gradient.addColorStop(0, "rgba(40, 24, 16, 0.3)");
  gradient.addColorStop(0.55, "rgba(40, 24, 16, 0.1)");
  gradient.addColorStop(1, "rgba(40, 24, 16, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvasEl);
}
