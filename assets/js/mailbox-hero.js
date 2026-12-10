import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// Modern large post-mount mailbox, exterior inches.
// Overall 9.5 high × 9.5 wide × 20.75 deep, including a short front lip.
const W = 9.5;
const H = 9.5;
const D = 20.75;
const WALL = 0.1;
const LIP = 0.55;
const BODY_D = D - LIP;
const BACK_Z = -D / 2;
const FRONT_Z = BACK_Z + BODY_D;
const BODY_CZ = (BACK_Z + FRONT_Z) / 2;
const OPEN = (100 * Math.PI) / 180;
const PARCEL = { w: 8, h: 6, d: 12 };
const Z_IN = (BACK_Z + WALL + FRONT_Z) / 2;
const Z_OUT = FRONT_Z + 0.15;
const CYCLE = 9.2;

const stage = document.getElementById("mailbox-stage");
const canvas = document.getElementById("mailbox-canvas");
const hint = document.getElementById("mailbox-hint");

if (stage && canvas) {
  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const forceReduced = new URLSearchParams(location.search).get("reduced") === "1";
  let reduced = reducedQuery.matches || forceReduced;
  try {
    if (!webglAvailable()) throw new Error("no webgl");
    mount();
  } catch (error) {
    stage.classList.add("is-fallback");
  }

  function mount() {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "default"
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.6));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xefe6d8);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.08, 240);
    camera.position.set(24, 11, 30);

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 4.4, 1);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.55;
    controls.minDistance = 18;
    controls.maxDistance = 64;
    controls.minPolarAngle = 0.85;
    controls.maxPolarAngle = 1.55;
    controls.zoomSpeed = 0.65;
    controls.rotateSpeed = coarse ? 0.7 : 0.85;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xfff8ef, 0xc4b49a, 0.72));
    const sun = new THREE.DirectionalLight(0xfff6ea, 2.15);
    sun.position.set(-18, 28, 22);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xd5e2f2, 0.55);
    fill.position.set(16, 8, -12);
    scene.add(fill);

    const powder = new THREE.MeshStandardMaterial({
      color: 0x1a1a1a,
      metalness: 0.14,
      roughness: 0.8
    });
    const powderDoor = new THREE.MeshStandardMaterial({
      color: 0x141414,
      metalness: 0.12,
      roughness: 0.84
    });
    const hardware = new THREE.MeshStandardMaterial({
      color: 0x3a3a3a,
      metalness: 0.35,
      roughness: 0.55
    });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xd10f12,
      metalness: 0.04,
      roughness: 0.48
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTexture(),
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0
    });
    const cardMat = new THREE.MeshStandardMaterial({
      map: cardboardTexture(),
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0
    });
    const tapeMat = new THREE.MeshStandardMaterial({
      color: 0xc6a36a,
      roughness: 0.42,
      metalness: 0.02
    });

    const rig = new THREE.Group();
    scene.add(rig);

    const shellH = H - WALL * 2;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, WALL, BODY_D), powder);
    floor.position.set(0, WALL / 2, BODY_CZ);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W, WALL, BODY_D), powder);
    roof.position.set(0, H - WALL / 2, BODY_CZ);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W, WALL, LIP + 0.04), powder);
    lip.position.set(0, H - WALL / 2, FRONT_Z + LIP / 2 - 0.02);
    const sideGeo = new THREE.BoxGeometry(WALL, shellH, BODY_D);
    const leftWall = new THREE.Mesh(sideGeo, powder);
    leftWall.position.set(-W / 2 + WALL / 2, H / 2, BODY_CZ);
    const rightWall = new THREE.Mesh(sideGeo, powder);
    rightWall.position.set(W / 2 - WALL / 2, H / 2, BODY_CZ);
    const back = new THREE.Mesh(new THREE.BoxGeometry(W - WALL * 2, shellH, WALL), powder);
    back.position.set(0, H / 2, BACK_Z + WALL / 2);
    rig.add(floor, roof, lip, leftWall, rightWall, back);

    const doorH = H - WALL - 0.16;
    const doorPivot = new THREE.Group();
    doorPivot.position.set(0, 0.04, FRONT_Z);
    const door = new THREE.Mesh(new THREE.BoxGeometry(W - 0.28, doorH, 0.08), powderDoor);
    door.position.set(0, doorH / 2, 0.06);
    doorPivot.add(door);
    const handle = buildHandle(hardware);
    handle.position.set(0, doorH - 1.15, 0.16);
    doorPivot.add(handle);
    [-3.4, 3.4].forEach((x) => {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.7, 8), hardware);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(x, 0.08, 0.04);
      doorPivot.add(hinge);
    });
    rig.add(doorPivot);

    const emboss = new THREE.Mesh(
      new THREE.PlaneGeometry(11.2, 2.15),
      new THREE.MeshStandardMaterial({
        map: letteringTexture(),
        color: 0xffffff,
        roughness: 0.9,
        metalness: 0.05
      })
    );
    emboss.position.set(W / 2 + 0.012, H * 0.56, -0.4);
    emboss.rotation.y = Math.PI / 2;
    rig.add(emboss);

    const flag = buildFlag(flagMat, hardware);
    flag.position.set(W / 2 + 0.02, H * 0.62, 2.2);
    rig.add(flag);

    rig.add(dimensionLine(
      new THREE.Vector3(-W / 2, H + 1.35, FRONT_Z - 1.2),
      new THREE.Vector3(W / 2, H + 1.35, FRONT_Z - 1.2),
      "9.5\" W",
      new THREE.Vector3(0, 0.85, 0)
    ));
    rig.add(dimensionLine(
      new THREE.Vector3(W / 2 + 1.55, 0, FRONT_Z),
      new THREE.Vector3(W / 2 + 1.55, H, FRONT_Z),
      "9.5\" H",
      new THREE.Vector3(1.15, 0, 0)
    ));
    rig.add(dimensionLine(
      new THREE.Vector3(W / 2 + 2.3, 2.6, BACK_Z),
      new THREE.Vector3(W / 2 + 2.3, 2.6, BACK_Z + D),
      "20.75\" D",
      new THREE.Vector3(1.45, 0, 0)
    ));

    const post = new THREE.Mesh(new THREE.BoxGeometry(3.5, 15, 3.5), woodMat);
    post.position.set(0, -7.5, -1.2);
    rig.add(post);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 7.2), powder);
    plate.position.set(0, -0.08, -0.6);
    rig.add(plate);

    const parcel = new THREE.Group();
    const carton = new THREE.Mesh(new THREE.BoxGeometry(PARCEL.w, PARCEL.h, PARCEL.d), cardMat);
    parcel.add(carton);
    const girth = new THREE.Mesh(new THREE.BoxGeometry(PARCEL.w + 0.04, PARCEL.h + 0.04, 1.35), tapeMat);
    parcel.add(girth);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.045, PARCEL.d + 0.04), tapeMat);
    seam.position.y = PARCEL.h / 2 + 0.01;
    parcel.add(seam);
    parcel.position.y = WALL + PARCEL.h / 2 + 0.04;
    rig.add(parcel);

    const ground = contactBlob(34, 22);
    ground.position.set(0, -15.95, 1);
    scene.add(ground);

    const clock = new THREE.Clock();
    let idleTimer = 0;
    let interacting = false;
    controls.addEventListener("start", () => {
      interacting = true;
      controls.autoRotate = false;
      window.clearTimeout(idleTimer);
    });
    controls.addEventListener("end", () => {
      interacting = false;
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        if (!reduced && !interacting) controls.autoRotate = true;
      }, 2200);
    });
    controls.addEventListener("change", () => {
      if (reduced) renderer.render(scene, camera);
    });

    let inView = true;
    const viewObserver = new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
    }, { threshold: 0.05 });
    viewObserver.observe(stage);

    function resize() {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();

    function pose(doorAmount, z) {
      doorPivot.rotation.x = doorAmount * OPEN;
      parcel.position.z = z;
    }

    function frameFromClock(elapsed) {
      if (reduced) {
        pose(1, DEPTH / 2);
        return;
      }
      const state = sampleCycle((elapsed + 3.35) % CYCLE);
      pose(state.door, state.z);
    }

    function render() {
      controls.update();
      renderer.render(scene, camera);
    }

    function tick() {
      if (!stage.isConnected) return;
      requestAnimationFrame(tick);
      if (document.hidden || !inView) return;
      frameFromClock(clock.getElapsedTime());
      render();
    }

    function armAutoRotate() {
      window.clearTimeout(idleTimer);
      controls.autoRotate = false;
      if (reduced || interacting) return;
      idleTimer = window.setTimeout(() => {
        if (!reduced && !interacting) controls.autoRotate = true;
      }, 2600);
    }

    function applyMotionPreference() {
      reduced = reducedQuery.matches || forceReduced;
      controls.enableDamping = !reduced;
      if (hint) {
        hint.textContent = reduced ? "Drag to rotate. Animation is off." : "Drag to rotate";
      }
      if (reduced) {
        clock.stop();
        controls.autoRotate = false;
        frameFromClock(0);
        render();
      } else if (!clock.running) {
        clock.start();
      }
      armAutoRotate();
    }

    canvas.tabIndex = 0;
    controls.listenToKeyEvents(canvas);
    stage.classList.add("is-live");
    stage.dataset.mailboxReady = "true";
    applyMotionPreference();
    if (reduced) render();
    else tick();

    if (typeof reducedQuery.addEventListener === "function") {
      reducedQuery.addEventListener("change", applyMotionPreference);
    } else if (typeof reducedQuery.addListener === "function") {
      reducedQuery.addListener(applyMotionPreference);
    }

    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      stage.classList.remove("is-live");
      stage.classList.add("is-fallback");
    });
  }
}

function webglAvailable() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch (error) {
    return false;
  }
}

function sampleCycle(time) {
  const keys = [
    { t: 0, door: 0, z: Z_IN },
    { t: 0.7, door: 0, z: Z_IN },
    { t: 1.8, door: 1, z: Z_IN },
    { t: 3.3, door: 1, z: Z_OUT },
    { t: 5.2, door: 1, z: Z_OUT },
    { t: 6.3, door: 1, z: Z_IN },
    { t: 7.2, door: 1, z: Z_IN },
    { t: 8.3, door: 0, z: Z_IN },
    { t: CYCLE, door: 0, z: Z_IN }
  ];
  let index = 0;
  while (index < keys.length - 2 && time >= keys[index + 1].t) index += 1;
  const from = keys[index];
  const to = keys[index + 1];
  const span = Math.max(0.0001, to.t - from.t);
  const eased = smooth((time - from.t) / span);
  return {
    door: from.door + (to.door - from.door) * eased,
    z: from.z + (to.z - from.z) * eased
  };
}

function smooth(value) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function buildHandle(material) {
  const group = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 12), material);
  bar.rotation.z = Math.PI / 2;
  bar.position.z = 0.7;
  group.add(bar);
  [-1.7, 1.7].forEach((x) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.7, 10), material);
    stem.rotation.x = Math.PI / 2;
    stem.position.set(x, 0, 0.35);
    group.add(stem);
  });
  return group;
}

function buildFlag(flagMaterial, hardware) {
  const group = new THREE.Group();
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 10), hardware);
  axle.rotation.z = Math.PI / 2;
  group.add(axle);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 1.55), flagMaterial);
  flag.position.set(0.08, 1.25, 0);
  group.add(flag);
  return group;
}

function woodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#6d4934";
  ctx.fillRect(0, 0, 96, 384);
  for (let i = 0; i < 28; i += 1) {
    ctx.strokeStyle = i % 4 === 0 ? "rgba(90, 52, 32, 0.45)" : "rgba(42, 24, 14, 0.28)";
    ctx.lineWidth = i % 4 === 0 ? 2 : 1;
    ctx.beginPath();
    const x = (i * 7) % 96;
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 8, 90, x - 10, 200, x + 3, 384);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function cardboardTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#b6844e";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i += 1) {
    const shade = 150 + Math.floor(Math.random() * 50);
    ctx.fillStyle = `rgba(${shade}, ${shade - 40}, ${shade - 80}, 0.18)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 8);
  }
  ctx.strokeStyle = "rgba(90, 58, 30, 0.35)";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 240);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function letteringTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#6e6e6e";
  ctx.font = "600 150px Georgia, 'Times New Roman', serif";
  ctx.fillText("U.S. MAIL", 1024, 130);
  ctx.font = "600 46px 'Source Sans 3', 'Segoe UI', sans-serif";
  ctx.fillStyle = "#5a5a5a";
  ctx.fillText("APPROVED BY THE POSTMASTER GENERAL", 1024, 250);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function dimensionLine(from, to, text, labelOffset) {
  const group = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(to, from);
  const length = dir.length();
  const unit = dir.clone().normalize();
  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([from, to]),
    new THREE.LineBasicMaterial({ color: 0x1b3348 })
  ));
  const cone = new THREE.ConeGeometry(0.16, 0.42, 8);
  const mat = new THREE.MeshBasicMaterial({ color: 0x1b3348 });
  const start = new THREE.Mesh(cone, mat);
  const end = new THREE.Mesh(cone, mat);
  start.position.copy(from).add(unit.clone().multiplyScalar(0.21));
  end.position.copy(to).add(unit.clone().multiplyScalar(-0.21));
  start.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit.clone().negate());
  end.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit);
  group.add(start, end);
  const sprite = labelSprite(text, length > 14 ? 6.4 : 3.8);
  sprite.position.copy(from).add(to).multiplyScalar(0.5).add(labelOffset);
  group.add(sprite);
  return group;
}

function labelSprite(text, width) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(255, 252, 248, 0.95)";
  roundRect(ctx, 16, 28, 736, 136, 68);
  ctx.fill();
  ctx.fillStyle = "#1b3348";
  ctx.font = "700 78px 'Source Sans 3', 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 384, 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false
  }));
  sprite.scale.set(width, width * 0.25, 1);
  return sprite;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function contactBlob(width, depth) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  gradient.addColorStop(0, "rgba(60, 42, 28, 0.28)");
  gradient.addColorStop(1, "rgba(60, 42, 28, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
