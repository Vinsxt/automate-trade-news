import {
  AdditiveBlending, BackSide, BufferGeometry, Color, DirectionalLight, Group, HemisphereLight,
  Line, LineBasicMaterial, LineDashedMaterial, Mesh, MeshBasicMaterial, MeshPhongMaterial,
  OrthographicCamera, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace,
  TextureLoader, Vector3, WebGLRenderer,
} from "three";

const radians = Math.PI / 180;

function geographicPoint(latitude: number, longitude: number) {
  const lat = latitude * radians;
  const lon = longitude * radians;
  return new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
}

const jakarta = geographicPoint(-6.10, 106.88);
const destinations = [
  { port: geographicPoint(35.44, 139.68), lift: .14, duration: 6200, phase: .46 }, // Yokohama
  { port: geographicPoint(31.23, 121.49), lift: .10, duration: 5500, phase: .83 }, // Shanghai
  { port: geographicPoint(25.02, 55.06), lift: .19, duration: 7800, phase: .59 }, // Jebel Ali
  { port: geographicPoint(-33.91, 18.44), lift: .25, duration: 9500, phase: .35 }, // Cape Town
  { port: geographicPoint(-37.84, 144.91), lift: .16, duration: 6900, phase: .71 }, // Melbourne
  { port: geographicPoint(-36.84, 174.78), lift: .22, duration: 8400, phase: .24 }, // Auckland
  { port: geographicPoint(33.74, -118.26), lift: .26, duration: 11400, phase: .11 }, // Los Angeles
];
const routeSteps = 96;
const introDuration = 4600;

export async function mountGlobe(host: HTMLElement, onContextLost: () => void) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) throw new Error("WebGL2 is unavailable");
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const texture = await new TextureLoader().loadAsync("/trade/globe-ocean-map.webp").catch(error => {
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  });
  texture.colorSpace = SRGBColorSpace;

  const scene = new Scene();
  // A 1.34-unit half-frame leaves room for the highest arc at any rotation.
  const frame = 1.34;
  const camera = new OrthographicCamera(-frame, frame, frame, -frame, .1, 12);
  camera.position.z = 5;

  const axis = new Group();
  axis.rotation.x = 8 * radians;
  const earth = new Group();
  const facingIndonesia = (270 - 114) * radians;
  earth.rotation.y = facingIndonesia;
  axis.add(earth);
  scene.add(axis);

  const geometry = new SphereGeometry(1, 56, 40);
  const material = new MeshPhongMaterial({ map: texture, color: "#8fa9cc", shininess: 16, specular: new Color("#307bc4") });
  earth.add(new Mesh(geometry, material));

  const atmosphere = new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      varying vec3 viewNormal;
      void main() {
        viewNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 viewNormal;
      void main() {
        float angle = abs(normalize(viewNormal).z);
        float glow = smoothstep(0.0, 0.30, angle);
        gl_FragColor = vec4(0.12, 0.52, 1.0, glow * 0.55);
      }
    `,
  });
  const halo = new Mesh(geometry, atmosphere);
  halo.scale.setScalar(1.055);
  axis.add(halo);

  const markerGeometry = new SphereGeometry(.019, 12, 8);
  const markerMaterial = new MeshBasicMaterial({ color: "#8afbd5" });
  const marker = new Mesh(markerGeometry, markerMaterial);
  marker.position.copy(jakarta).multiplyScalar(1.012);
  earth.add(marker);

  const routeMaterial = new LineDashedMaterial({
    color: "#8ed8ff", dashSize: .021, gapSize: .013, opacity: .66, transparent: true, depthWrite: false,
  });
  const trailMaterial = new LineBasicMaterial({ color: "#b2efff", transparent: true, opacity: .95, depthWrite: false });
  const lightMaterial = new MeshBasicMaterial({ color: "#edfcff", transparent: true, depthWrite: false });
  const routes = destinations.map(({ port, lift, duration, phase }) => {
    const angle = jakarta.angleTo(port);
    const normal = new Vector3().crossVectors(jakarta, port).normalize();
    const points = Array.from({ length: routeSteps + 1 }, (_, step) => {
      const progress = step / routeSteps;
      const height = 1.012 + Math.sin(Math.PI * progress) * lift;
      return jakarta.clone().applyAxisAngle(normal, angle * progress).multiplyScalar(height);
    });
    const routeGeometry = new BufferGeometry().setFromPoints(points);
    const path = new Line(routeGeometry, routeMaterial).computeLineDistances();
    const trail = new Line(routeGeometry.clone(), trailMaterial);
    path.renderOrder = 1;
    trail.renderOrder = 2;
    const arrival = new Mesh(markerGeometry, markerMaterial);
    arrival.position.copy(points[routeSteps]);
    arrival.scale.setScalar(.55);
    const ship = new Mesh(markerGeometry, lightMaterial);
    ship.scale.setScalar(.66);
    earth.add(path, trail, arrival, ship);
    return { points, path, trail, ship, duration, phase };
  });

  scene.add(new HemisphereLight("#f5fbff", "#82a5cd", 1.6));
  const sunlight = new DirectionalLight("#ffffff", 1.1);
  sunlight.position.set(-3, 3, 5);
  scene.add(sunlight);

  let running = false;
  let contextAvailable = true;
  let lastFrame: number | undefined;
  let width = 1;
  let height = 1;
  let passage = 0;
  let elapsed = 0;

  const render = () => {
    const eased = passage * passage * (3 - 2 * passage);
    axis.rotation.x = (8 + eased * 10) * radians;
    axis.scale.setScalar(1 - eased * .08);
    earth.rotation.y = facingIndonesia + eased * .38 + Math.sin(elapsed / 6300) * .24;

    const pulseOpacity = Math.min(1, (introDuration - elapsed) / 450);
    lightMaterial.opacity = pulseOpacity;
    trailMaterial.opacity = pulseOpacity * .95;
    for (const { points, trail, ship, duration, phase } of routes) {
      const progress = ((elapsed / duration + phase) % 1) * 1.18;
      ship.visible = trail.visible = pulseOpacity > 0 && progress <= 1;
      if (!ship.visible) continue;
      const position = progress * routeSteps;
      const step = Math.floor(position);
      ship.position.copy(points[step]).lerp(points[Math.min(step + 1, routeSteps)], position - step);
      const tail = Math.max(0, step - 9);
      trail.geometry.setDrawRange(tail, step - tail + 1);
    }
    renderer.render(scene, camera);
  };

  const resize = () => {
    if (!contextAvailable || !host.clientWidth || !host.clientHeight) return;
    width = host.clientWidth;
    height = host.clientHeight;
    const aspect = width / height;
    camera.right = frame * Math.max(aspect, 1);
    camera.top = frame * Math.max(1 / aspect, 1);
    camera.left = -camera.right;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    render();
  };
  const observer = new ResizeObserver(resize);
  const contextLost = (event: Event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    running = false;
    contextAvailable = false;
    onContextLost();
  };
  renderer.domElement.className = "block size-full";
  renderer.domElement.addEventListener("webglcontextlost", contextLost);
  host.append(renderer.domElement);
  observer.observe(host);
  width = Math.max(host.clientWidth, 1);
  height = Math.max(host.clientHeight, 1);
  resize();

  return {
    setScrollProgress(progress: number) {
      passage = progress;
      if (!running && contextAvailable) render();
    },
    setRunning(active: boolean) {
      active = active && elapsed < introDuration && contextAvailable;
      if (running === active) return;
      running = active;
      lastFrame = undefined;
      renderer.setAnimationLoop(active ? time => {
        const delta = lastFrame === undefined ? 0 : time - lastFrame;
        elapsed = Math.min(elapsed + delta, introDuration);
        lastFrame = time;
        render();
        if (elapsed === introDuration) {
          renderer.setAnimationLoop(null);
          running = false;
        }
      } : null);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      renderer.domElement.remove();
      geometry.dispose();
      material.dispose();
      atmosphere.dispose();
      markerGeometry.dispose();
      markerMaterial.dispose();
      for (const { path, trail } of routes) {
        path.geometry.dispose();
        trail.geometry.dispose();
      }
      routeMaterial.dispose();
      trailMaterial.dispose();
      lightMaterial.dispose();
      texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
