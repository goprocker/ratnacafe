const canvas = document.querySelector("#scene");
const stage = document.querySelector("#hero-stage");

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);
const lowMemory = (navigator.deviceMemory || 8) <= 2;
const lowCpu = (navigator.hardwareConcurrency || 8) <= 2;
const compact = window.matchMedia("(max-width: 859px)").matches;
const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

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
  const debugSide = new URLSearchParams(location.search).has("debug");

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: high ? "high-performance" : "low-power",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(compact ? 34 : 32, 1, 0.1, 40);

  const loader = new THREE.TextureLoader();
  const [plateMap, tumblerMap, depthTex] = await Promise.all([
    loader.loadAsync("assets/hero-plate.png"),
    loader.loadAsync("assets/hero-tumbler.png"),
    loader.loadAsync("assets/hero-sambar-idli-depth.png"),
  ]);

  [plateMap, tumblerMap].forEach((texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = high ? 8 : 2;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.premultiplyAlpha = false;
  });
  depthTex.colorSpace = THREE.NoColorSpace;
  depthTex.minFilter = THREE.LinearFilter;
  depthTex.magFilter = THREE.LinearFilter;
  depthTex.generateMipmaps = false;

  const planeW = 2.56;
  const planeH = planeW * (720 / 1280);
  const segmentsX = high ? 280 : still ? 160 : 140;
  const segmentsY = Math.round(segmentsX * (720 / 1280));
  const displacement = high ? 0.56 : still ? 0.4 : 0.46;

  const plateGeometry = new THREE.PlaneGeometry(planeW, planeH, segmentsX, segmentsY);
  const plateAlpha = readAlpha(plateMap.image);
  const rimDistance = distanceFromEdge(plateAlpha);
  displacePlate(plateGeometry, depthTex.image, plateAlpha, rimDistance, displacement);
  const plateStats = measureDepth(plateGeometry);
  console.info("[hero-debug]", {
    segmentsX,
    segmentsY,
    vertices: plateStats.vertices,
    zMin: plateStats.zMin,
    zMax: plateStats.zMax,
    displacement,
    layers: ["plate", "tumbler"],
  });

  const plate = new THREE.Mesh(
    plateGeometry,
    new THREE.MeshBasicMaterial({
      map: plateMap,
      transparent: true,
      depthWrite: false,
    })
  );
  plate.position.z = 0.26;
  plate.renderOrder = 2;

  const tumbler = new THREE.Mesh(
    new THREE.PlaneGeometry(planeW, planeH, 1, 1),
    new THREE.MeshBasicMaterial({
      map: tumblerMap,
      transparent: true,
      depthWrite: false,
    })
  );
  tumbler.position.z = 0.5;
  tumbler.renderOrder = 4;

  const plateShadow = makeContactShadow(THREE, 1.92, 0.58, 0.62);
  const plateShadowAt = pixelToPlane(572, 692, planeW, planeH);
  plateShadow.position.set(plateShadowAt.x, plateShadowAt.y, 0.08);
  plateShadow.renderOrder = 1;
  const tumblerShadow = makeContactShadow(THREE, 0.5, 0.2, 0.5);
  const tumblerShadowAt = pixelToPlane(1048, 308, planeW, planeH);
  tumblerShadow.position.set(tumblerShadowAt.x, tumblerShadowAt.y, 0.32);
  tumblerShadow.renderOrder = 3;

  const set = new THREE.Group();
  set.add(plateShadow, plate, tumblerShadow, tumbler);

  let plateWire = null;
  if (debugSide) {
    plateWire = new THREE.Mesh(
      plateGeometry,
      new THREE.MeshBasicMaterial({
        color: 0x1b1612,
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      })
    );
    plateWire.position.z = plate.position.z + 0.004;
    set.add(plateWire);
  }

  const steam = still ? null : makeSteam(THREE, high ? 18 : 12);
  if (steam) {
    const steamAt = pixelToPlane(548, 470, planeW, planeH);
    steam.group.position.set(steamAt.x, steamAt.y, 0.64);
    steam.group.renderOrder = 5;
    set.add(steam.group);
  }
  scene.add(set);

  const pointer = { x: 0, y: 0 };
  const pointerTarget = { x: 0, y: 0 };
  let heroProgress = 0;
  let running = true;
  let visible = true;
  let fitDistance = 3.4;
  const yawLimit = THREE.MathUtils.degToRad(compact ? 12 : 15);
  const pitchLimit = THREE.MathUtils.degToRad(compact ? 5.5 : 7);

  function layoutLayers() {
    const distance = Math.max(fitDistance, 0.8);
    const plateScale = (distance - plate.position.z) / distance;
    const tumblerScale = (distance - tumbler.position.z) / distance;
    plate.scale.setScalar(plateScale);
    tumbler.scale.setScalar(tumblerScale);
    plateShadow.scale.setScalar((distance - plateShadow.position.z) / distance);
    tumblerShadow.scale.setScalar((distance - tumblerShadow.position.z) / distance);
    if (plateWire) plateWire.scale.setScalar(plateScale);
    if (steam) steam.group.scale.setScalar((distance - 0.62) / distance);
  }

  function resize() {
    const width = Math.max(stage.clientWidth, 1);
    const height = Math.max(stage.clientHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, high ? 1.75 : 1.25);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const vFov = (camera.fov * Math.PI) / 180;
    const fill = compact ? 0.93 : 0.9;
    const contentW = ((1188 - 96) / 1280) * planeW;
    const contentH = ((708 - 12) / 720) * planeH;
    const fitH = contentH / (2 * Math.tan(vFov / 2) * fill);
    const fitW = contentW / (2 * Math.tan(vFov / 2) * camera.aspect * fill);
    fitDistance = Math.max(fitH, fitW);
    layoutLayers();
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

    const driftYaw = still ? 0 : Math.sin(t * 0.22) * THREE.MathUtils.degToRad(3.2);
    const driftPitch = still ? 0 : Math.cos(t * 0.17) * THREE.MathUtils.degToRad(1.6);
    const yaw = still
      ? THREE.MathUtils.degToRad(3)
      : pointer.x * yawLimit + driftYaw + heroProgress * THREE.MathUtils.degToRad(4);
    const pitch = still
      ? THREE.MathUtils.degToRad(1.5)
      : pointer.y * pitchLimit + driftPitch + heroProgress * THREE.MathUtils.degToRad(2);

    if (debugSide) {
      camera.position.set(3.4, 0.45, 0.7);
      camera.lookAt(0.0, 0.0, 0.24);
    } else {
      const radius = fitDistance - heroProgress * 0.06;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * radius,
        Math.sin(pitch) * radius,
        Math.cos(yaw) * Math.cos(pitch) * radius
      );
      camera.lookAt(0.0, -0.01, 0.16);
    }

    if (!still && steam) steam.update(t);
    renderer.render(scene, camera);
  }

  function onPointer(event) {
    if (still) return;
    const rect = stage.getBoundingClientRect();
    pointerTarget.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerTarget.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
  }

  function onTilt(event) {
    if (still || event.gamma == null || event.beta == null) return;
    pointerTarget.x = Math.max(-1, Math.min(1, event.gamma / 22));
    pointerTarget.y = Math.max(-1, Math.min(1, (event.beta - 48) / 28));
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
  stage.addEventListener("pointerdown", onPointer);
  if (coarsePointer) window.addEventListener("deviceorientation", onTilt);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    running = false;
    markFallback();
  });

  if (still) frame(0);
  else requestAnimationFrame(frame);
}

function pixelToPlane(px, py, planeW, planeH) {
  return {
    x: (px / 1280 - 0.5) * planeW,
    y: (0.5 - py / 720) * planeH,
  };
}

function readAlpha(image) {
  const canvasEl = document.createElement("canvas");
  canvasEl.width = image.width;
  canvasEl.height = image.height;
  const ctx = canvasEl.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  return {
    width: canvasEl.width,
    height: canvasEl.height,
    pixels: ctx.getImageData(0, 0, canvasEl.width, canvasEl.height).data,
  };
}

function displacePlate(geometry, depthImage, alphaImage, rimDistance, strength) {
  const depth = blurDepth(readAlpha(depthImage), 2);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const feather = Math.max(148, Math.round(alphaImage.width * 0.12));

  for (let i = 0; i < position.count; i += 1) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const sample = sampleDepth(depth.pixels, depth.width, depth.height, u, 1 - v);
    const alpha = sampleAlpha(alphaImage, u, 1 - v);
    const edge = sampleDistance(rimDistance, u, 1 - v);
    // Keep a wide band inside the steel rim flat. Raised sambar and idli
    // vertices otherwise slide past the rim silhouette when the camera yaws.
    const hold = smoothstep(0.2, 0.85, alpha) * smoothstep(96, feather, edge);
    position.setZ(i, sample * strength * hold);
  }

  position.needsUpdate = true;
  geometry.computeVertexNormals();
}

function distanceFromEdge(alphaImage) {
  const { pixels, width, height } = alphaImage;
  const dist = new Float32Array(width * height);
  const inf = 1e6;
  for (let i = 0, p = 3; i < dist.length; i += 1, p += 4) {
    dist[i] = pixels[p] > 140 ? inf : 0;
  }

  const step = (x, y, ox, oy, cost) => {
    const nx = x + ox;
    const ny = y + oy;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) return cost;
    return dist[ny * width + nx] + cost;
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (dist[i] === 0) continue;
      dist[i] = Math.min(
        dist[i],
        step(x, y, -1, 0, 1),
        step(x, y, 0, -1, 1),
        step(x, y, -1, -1, 1.414),
        step(x, y, 1, -1, 1.414)
      );
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const i = y * width + x;
      if (dist[i] === 0) continue;
      dist[i] = Math.min(
        dist[i],
        step(x, y, 1, 0, 1),
        step(x, y, 0, 1, 1),
        step(x, y, 1, 1, 1.414),
        step(x, y, -1, 1, 1.414)
      );
    }
  }
  return { dist, width, height };
}

function sampleDistance(field, u, v) {
  const x = Math.min(field.width - 1, Math.max(0, Math.round(u * (field.width - 1))));
  const y = Math.min(field.height - 1, Math.max(0, Math.round(v * (field.height - 1))));
  return field.dist[y * field.width + x];
}

function blurDepth(depth, radius) {
  const { pixels, width, height } = depth;
  const source = new Float32Array(width * height);
  for (let i = 0, p = 0; i < source.length; i += 1, p += 4) source[i] = pixels[p];
  const blurred = new Float32Array(source.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let count = 0;
      for (let oy = -radius; oy <= radius; oy += 1) {
        const yy = y + oy;
        if (yy < 0 || yy >= height) continue;
        for (let ox = -radius; ox <= radius; ox += 1) {
          const xx = x + ox;
          if (xx < 0 || xx >= width) continue;
          sum += source[yy * width + xx];
          count += 1;
        }
      }
      blurred[y * width + x] = sum / count;
    }
  }
  const out = new Uint8ClampedArray(pixels.length);
  for (let i = 0, p = 0; i < blurred.length; i += 1, p += 4) {
    const value = blurred[i];
    out[p] = value;
    out[p + 1] = value;
    out[p + 2] = value;
    out[p + 3] = 255;
  }
  return { width, height, pixels: out };
}

function measureDepth(geometry) {
  const position = geometry.attributes.position;
  let zMin = Infinity;
  let zMax = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    const z = position.getZ(i);
    if (z < zMin) zMin = z;
    if (z > zMax) zMax = z;
  }
  return { vertices: position.count, zMin, zMax };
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

function sampleAlpha(alphaImage, u, v) {
  const { pixels, width, height } = alphaImage;
  const x = Math.min(width - 1, Math.max(0, Math.round(u * (width - 1))));
  const y = Math.min(height - 1, Math.max(0, Math.round(v * (height - 1))));
  return pixels[(y * width + x) * 4 + 3] / 255;
}

function smoothstep(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function makeSteam(THREE, count) {
  const group = new THREE.Group();
  const texture = makeSteamTexture(THREE);
  const wisps = [];
  for (let i = 0; i < count; i += 1) {
    const material = new THREE.SpriteMaterial({
      map: texture,
      color: 0xfff8f1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(material);
    const seed = {
      x: (Math.random() - 0.5) * 0.7,
      z: Math.random() * 0.04,
      y: Math.random() * 0.5,
      speed: 0.024 + Math.random() * 0.018,
      drift: Math.random() * Math.PI * 2,
      width: 0.14 + Math.random() * 0.1,
      height: 0.46 + Math.random() * 0.22,
    };
    sprite.scale.set(seed.width, seed.height, 1);
    group.add(sprite);
    wisps.push({ sprite, seed });
  }
  return {
    group,
    update(time) {
      wisps.forEach(({ sprite, seed }) => {
        const cycle = (seed.y + time * seed.speed) % 0.62;
        const fade = Math.sin((cycle / 0.62) * Math.PI);
        sprite.position.set(
          seed.x + Math.sin(time * 0.42 + seed.drift) * 0.045,
          cycle,
          seed.z
        );
        sprite.material.opacity = 0.78 * fade;
      });
    },
  };
}

function makeContactShadow(THREE, width, height, opacity) {
  const size = 256;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  gradient.addColorStop(0, "rgba(36, 24, 14, 0.78)");
  gradient.addColorStop(0.34, "rgba(36, 24, 14, 0.34)");
  gradient.addColorStop(0.68, "rgba(36, 24, 14, 0.1)");
  gradient.addColorStop(1, "rgba(36, 24, 14, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.needsUpdate = true;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
}

function makeSteamTexture(THREE) {
  const size = 128;
  const canvasEl = document.createElement("canvas");
  canvasEl.width = size;
  canvasEl.height = size;
  const ctx = canvasEl.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 78, 4, 64, 64, 58);
  gradient.addColorStop(0, "rgba(255, 252, 248, 0.95)");
  gradient.addColorStop(0.34, "rgba(255, 248, 240, 0.42)");
  gradient.addColorStop(1, "rgba(255, 248, 240, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.needsUpdate = true;
  return texture;
}
