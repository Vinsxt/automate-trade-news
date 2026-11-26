import {
  BufferGeometry, Color, DirectionalLight, Group, HemisphereLight, Line, LineBasicMaterial,
  Mesh, MeshBasicMaterial, MeshPhongMaterial, PerspectiveCamera, QuadraticBezierCurve3,
  Scene, SphereGeometry, SRGBColorSpace,
  TextureLoader, TubeGeometry, Vector3, WebGLRenderer,
} from "three";

const radians = Math.PI / 180;

function geographicPoint(latitude: number, longitude: number) {
  const lat = latitude * radians;
  const lon = longitude * radians;
  return new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
}

const jakarta = geographicPoint(-6.10, 106.88);
const destinations = [
  { port: geographicPoint(35.44, 139.68), lift: 2.02, bend: -.31, duration: 5600, phase: .23 }, // Yokohama, Japan
  { port: geographicPoint(-32.05, 115.74), lift: 1.7, bend: .26, duration: 4700, phase: .62 }, // Fremantle, Australia
  { port: geographicPoint(13.09, 80.29), lift: 1.86, bend: .28, duration: 5100, phase: .44 }, // Chennai, India
];
const routeSteps = 96;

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
  const camera = new PerspectiveCamera(34, 1, 0.1, 12);
  camera.position.z = 5.15;

  const axis = new Group();
  axis.rotation.x = 8 * radians;
  const earth = new Group();
  const facingIndonesia = (270 - 114) * radians;
  earth.rotation.y = facingIndonesia;
  axis.add(earth);
  scene.add(axis);

  const geometry = new SphereGeometry(1, 56, 40);
  const material = new MeshPhongMaterial({ map: texture, shininess: 12, specular: new Color("#2d5f94") });
  earth.add(new Mesh(geometry, material));

  const markerGeometry = new SphereGeometry(.022, 12, 8);
  const markerMaterial = new MeshBasicMaterial({ color: "#79ffc6" });
  const marker = new Mesh(markerGeometry, markerMaterial);
  marker.position.copy(jakarta).multiplyScalar(1.012);
  earth.add(marker);

  const routeMaterial = new MeshBasicMaterial({ color: "#77dbea", opacity: .78, transparent: true, depthWrite: false });
  const shadowMaterial = new LineBasicMaterial({ color: "#061c2b", opacity: .66, transparent: true, depthWrite: false });
  const trailMaterial = new LineBasicMaterial({ color: "#9effd5", transparent: true, opacity: .95, depthWrite: false });
  const lightMaterial = new MeshBasicMaterial({ color: "#e9fff8" });
  const routes = destinations.map(({ port, lift, bend, duration, phase }) => {
    const sideways = new Vector3().crossVectors(jakarta, port).normalize();
    const control = jakarta.clone().add(port).setLength(lift).addScaledVector(sideways, bend);
    const curve = new QuadraticBezierCurve3(
      marker.position, control, port.clone().multiplyScalar(1.012),
    );
    const points = curve.getSpacedPoints(routeSteps);
    const path = new Mesh(new TubeGeometry(curve, routeSteps, .004, 5, false), routeMaterial);
    const shadowPoints = points.map(point => point.clone().setLength(1.004));
    const shadow = new Line(new BufferGeometry().setFromPoints(shadowPoints), shadowMaterial);
    const trail = new Line(new BufferGeometry().setFromPoints(points), trailMaterial);
    shadow.renderOrder = 1;
    path.renderOrder = 2;
    trail.renderOrder = 3;
    const arrival = new Mesh(markerGeometry, markerMaterial);
    arrival.position.copy(points[routeSteps]);
    arrival.scale.setScalar(.55);
    const ship = new Mesh(markerGeometry, lightMaterial);
    ship.scale.setScalar(.66);
    earth.add(shadow, path, trail, arrival, ship);
    return { points, path, shadow, trail, ship, duration, phase };
  });

  scene.add(new HemisphereLight("#f5fbff", "#82a5cd", 1.6));
  const sunlight = new DirectionalLight("#ffffff", 1.1);
  sunlight.position.set(-3, 3, 5);
  scene.add(sunlight);

  let running = false;
  let lastFrame: number | undefined;
  let width = 1;
  let height = 1;
  let passage = 0;
  let elapsed = 0;

  const render = () => {
    const eased = passage * passage * (3 - 2 * passage);
    axis.position.set(0, eased * .16, 0);
    axis.scale.setScalar(1.4 - eased * .12);
    earth.rotation.y = facingIndonesia + Math.sin(elapsed / 6300) * .22;

    for (const { points, trail, ship, duration, phase } of routes) {
      const progress = ((elapsed / duration + phase) % 1) * 1.18;
      ship.visible = trail.visible = progress <= 1;
      if (!ship.visible) continue;
      const position = progress * routeSteps;
      const step = Math.floor(position);
      ship.position.copy(points[step]).lerp(points[Math.min(step + 1, routeSteps)], position - step);
      const tail = Math.max(0, step - 14);
      trail.geometry.setDrawRange(tail, step - tail + 1);
    }
    renderer.render(scene, camera);
  };

  const updateScroll = (weight: number) => {
    const requestedDistance = Math.max(0, window.scrollY);
    const requestedPassage = Math.min(1, requestedDistance / height);
    passage += (requestedPassage - passage) * weight;
  };

  const resize = () => {
    if (!host.clientWidth || !host.clientHeight) return;
    width = host.clientWidth;
    height = host.clientHeight;
    camera.aspect = width / height;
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
    onContextLost();
  };
  renderer.domElement.className = "block size-full";
  renderer.domElement.addEventListener("webglcontextlost", contextLost);
  host.append(renderer.domElement);
  observer.observe(host);
  width = Math.max(host.clientWidth, 1);
  height = Math.max(host.clientHeight, 1);
  updateScroll(1);
  resize();

  return {
    setRunning(active: boolean) {
      if (running === active) return;
      running = active;
      lastFrame = undefined;
      renderer.setAnimationLoop(active ? time => {
        const delta = lastFrame === undefined ? 0 : Math.min(time - lastFrame, 60);
        elapsed += delta;
        lastFrame = time;
        updateScroll(1 - Math.exp(-delta / 190));
        render();
      } : null);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      renderer.domElement.remove();
      geometry.dispose();
      material.dispose();
      markerGeometry.dispose();
      markerMaterial.dispose();
      for (const { path, shadow, trail } of routes) {
        path.geometry.dispose();
        shadow.geometry.dispose();
        trail.geometry.dispose();
      }
      routeMaterial.dispose();
      shadowMaterial.dispose();
      trailMaterial.dispose();
      lightMaterial.dispose();
      texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
