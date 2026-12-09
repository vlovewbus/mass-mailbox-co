import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// USPS-STD-7C large-capacity (LC) interior, in inches.
// The standard's expanded-capacity gauge is 16 long × 13 wide × 7 high,
// inserted with the 7-inch side vertical and the door able to close.
// This shell clears that gauge: 17.5 deep, 14 wide, 7.5 high at the walls.
const IN_D = 17.5;
const IN_W = 14;
const IN_H = 7.5;
const WALL = 0.32;
const FLOOR = 0.18;
const INNER_R = IN_W / 2;
const OUTER_R = INNER_R + WALL;
const SPRING = FLOOR + IN_H;
const DEPTH = IN_D;
const OPEN = (100 * Math.PI) / 180;
const PARCEL = { w: 9, h: 4, d: 12 };
const Z_IN = -0.6;
const Z_OUT = DEPTH / 2 + 1.05;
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
    renderer.toneMappingExposure = 1.08;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.6));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xefe6d8);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.08, 240);
    camera.position.set(40, 9.5, 32);

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 4.6, 7);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.55;
    controls.minDistance = 24;
    controls.maxDistance = 68;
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

    const metal = new THREE.MeshStandardMaterial({
      color: 0xd5dde3,
      metalness: 0.72,
      roughness: 0.38
    });
    const metalDark = new THREE.MeshStandardMaterial({
      color: 0xa8b1b8,
      metalness: 0.64,
      roughness: 0.46
    });
    const hardware = new THREE.MeshStandardMaterial({
      color: 0x2a3036,
      metalness: 0.45,
      roughness: 0.42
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

    const arch = new THREE.Mesh(archGeometry(), metal);
    arch.position.y = SPRING;
    rig.add(arch);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(OUTER_R * 2, FLOOR, DEPTH), metal);
    floor.position.y = FLOOR / 2;
    rig.add(floor);

    const wallGeo = new THREE.BoxGeometry(WALL, IN_H + 0.06, DEPTH);
    const leftWall = new THREE.Mesh(wallGeo, metal);
    leftWall.position.set(-(INNER_R + WALL / 2), FLOOR + IN_H / 2, 0);
    const rightWall = new THREE.Mesh(wallGeo, metal);
    rightWall.position.set(INNER_R + WALL / 2, FLOOR + IN_H / 2, 0);
    rig.add(leftWall, rightWall);

    const back = new THREE.Mesh(plateGeometry(0.16), metalDark);
    back.position.z = -DEPTH / 2 - 0.08;
    rig.add(back);

    const doorPivot = new THREE.Group();
    doorPivot.position.set(0, 0, DEPTH / 2);
    const door = new THREE.Mesh(plateGeometry(0.12), metal);
    doorPivot.add(door);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(12.2, 3.15),
      new THREE.MeshBasicMaterial({ map: letteringTexture(), transparent: true, depthWrite: false })
    );
    label.position.set(0, 6.15, 0.14);
    doorPivot.add(label);
    const sideLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 2.4),
      new THREE.MeshBasicMaterial({ map: letteringTexture(), transparent: true, depthWrite: false })
    );
    sideLabel.position.set(OUTER_R + 0.03, 4.15, -1.2);
    sideLabel.rotation.y = Math.PI / 2;
    rig.add(sideLabel);
    const handle = buildHandle(hardware);
    handle.position.set(0, 11.15, 0.12);
    doorPivot.add(handle);
    [-5.4, 5.4].forEach((x) => {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.15, 10), hardware);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(x, 0.02, 0.08);
      doorPivot.add(hinge);
    });
    rig.add(doorPivot);

    const flag = buildFlag(flagMat, hardware);
    flag.position.set(OUTER_R + 0.05, 8.4, -2.4);
    rig.add(flag);

    const post = new THREE.Mesh(new THREE.BoxGeometry(3.5, 16, 3.5), woodMat);
    post.position.set(0, -8, -1.1);
    rig.add(post);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.35, 8.5), woodMat);
    cap.position.set(0, -0.12, -0.4);
    rig.add(cap);

    const parcel = new THREE.Group();
    const carton = new THREE.Mesh(new THREE.BoxGeometry(PARCEL.w, PARCEL.h, PARCEL.d), cardMat);
    parcel.add(carton);
    const girth = new THREE.Mesh(new THREE.BoxGeometry(PARCEL.w + 0.04, PARCEL.h + 0.04, 1.45), tapeMat);
    parcel.add(girth);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, PARCEL.d + 0.04), tapeMat);
    seam.position.y = PARCEL.h / 2 + 0.01;
    parcel.add(seam);
    parcel.position.y = FLOOR + PARCEL.h / 2 + 0.03;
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

function archGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(OUTER_R, 0);
  shape.absarc(0, 0, OUTER_R, 0, Math.PI, false);
  shape.lineTo(-INNER_R, 0);
  shape.absarc(0, 0, INNER_R, Math.PI, 0, true);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: DEPTH,
    bevelEnabled: false,
    curveSegments: 28,
    steps: 1
  });
  geometry.translate(0, 0, -DEPTH / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function plateGeometry(thickness) {
  const shape = new THREE.Shape();
  shape.moveTo(-OUTER_R, 0);
  shape.lineTo(-OUTER_R, SPRING);
  shape.absarc(0, SPRING, OUTER_R, Math.PI, 0, true);
  shape.lineTo(OUTER_R, 0);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 28
  });
  geometry.computeVertexNormals();
  return geometry;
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
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5.1, 3.6), flagMaterial);
  flag.position.set(0.12, 2.7, 0);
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
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#1c2126";
  ctx.font = "700 210px Georgia, 'Times New Roman', serif";
  ctx.fillText("U.S. MAIL", 1024, 175);
  ctx.font = "700 62px 'Source Sans 3', 'Segoe UI', sans-serif";
  ctx.fillText("APPROVED BY THE POSTMASTER GENERAL", 1024, 360);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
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
