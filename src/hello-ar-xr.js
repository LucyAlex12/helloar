import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let configured = false;
let xrRunning = false;
let selectedModelUrl = '/models/characters/Business_Female_02.glb';
let callbacks = { onStatus: () => {}, onPlaced: () => {} };
let sceneRef = null;
let placedRoot = null;
let previewRoot = null;
let reticle = null;
let loader = null;
let activeCanvas = null;

const status = (message) => callbacks.onStatus?.(message);

function disposeObject(root) {
  if (!root) return;
  root.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => {
        for (const value of Object.values(material)) {
          if (value && value.isTexture) value.dispose();
        }
        material.dispose();
      });
    }
  });
}

function loadCharacter(url) {
  if (!sceneRef || !loader) return;
  selectedModelUrl = url;
  if (placedRoot) {
    sceneRef.remove(placedRoot);
    disposeObject(placedRoot);
    placedRoot = null;
  }
  if (previewRoot) {
    sceneRef.remove(previewRoot);
    disposeObject(previewRoot);
    previewRoot = null;
  }

  status('Loading your character into the AR scene…');
  loader.load(url, (gltf) => {
    if (!sceneRef || selectedModelUrl !== url) {
      disposeObject(gltf.scene);
      return;
    }
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bounds.getSize(size);
    bounds.getCenter(center);
    const height = Math.max(size.y, 0.001);
    const scale = 1.55 / height;
    gltf.scene.scale.setScalar(scale);
    gltf.scene.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    gltf.scene.traverse((node) => {
      if (node.isMesh) {
        node.frustumCulled = true;
        node.castShadow = false;
        node.receiveShadow = false;
      }
    });

    previewRoot = new THREE.Group();
    previewRoot.add(gltf.scene);
    previewRoot.visible = false;
    sceneRef.add(previewRoot);
    status('Character ready. Point at the floor and tap to place them.');
  }, undefined, (error) => {
    console.error('Hello AR character load failed:', error);
    status('The character could not load in AR. Check your connection and try again.');
  });
}

function makeScenePipelineModule() {
  return {
    name: 'hello-ar-scene',
    onStart: ({ canvas }) => {
      activeCanvas = canvas;
      const { scene, camera, renderer } = XR8.Threejs.xrScene();
      sceneRef = scene;
      loader = new GLTFLoader();

      scene.background = null;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = false;

      scene.add(new THREE.HemisphereLight(0xffffff, 0x777766, 1.6));
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
      keyLight.position.set(2, 5, 3);
      scene.add(keyLight);

      const markerGeometry = new THREE.RingGeometry(0.09, 0.12, 32);
      const markerMaterial = new THREE.MeshBasicMaterial({
        color: 0xbfea7e, side: THREE.DoubleSide, transparent: true, opacity: 0.9,
      });
      reticle = new THREE.Mesh(markerGeometry, markerMaterial);
      reticle.rotation.x = -Math.PI / 2;
      reticle.visible = false;
      scene.add(reticle);

      XR8.XrController.updateCameraProjectionMatrix({
        origin: camera.position,
        facing: camera.quaternion,
      });

      loadCharacter(selectedModelUrl);
      status('Camera opened. Move your phone slowly over the floor, then tap where you want your character.');

      const placeFromTouch = (event) => {
        if (!event.changedTouches?.length || !XR8.XrController) return;
        const touch = event.changedTouches[0];
        const rect = canvas.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (touch.clientX - rect.left) / rect.width));
        const y = Math.min(1, Math.max(0, (touch.clientY - rect.top) / rect.height));
        const hits = XR8.XrController.hitTest(x, y, ['FEATURE_POINT']) || [];
        const hit = hits.find((item) => item.type === 'DETECTED_SURFACE' || item.type === 'ESTIMATED_SURFACE') || hits[0];

        if (!hit || !previewRoot) {
          status('No stable point found yet. Move the phone slowly across a textured floor or surface, then tap again.');
          return;
        }

        const p = hit.position;
        previewRoot.position.set(p.x, p.y, p.z);
        if (hit.rotation) {
          previewRoot.quaternion.set(hit.rotation.x, hit.rotation.y, hit.rotation.z, hit.rotation.w);
        }
        previewRoot.visible = true;
        if (placedRoot && placedRoot !== previewRoot) scene.remove(placedRoot);
        placedRoot = previewRoot;
        reticle.visible = false;
        status('Your character is placed! Say hello.');
        callbacks.onPlaced?.();
      };

      canvas.addEventListener('touchend', placeFromTouch, { passive: true });
      canvas.addEventListener('click', (event) => {
        if (event.pointerType === 'touch') return;
        const rect = canvas.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
        const hits = XR8.XrController.hitTest(x, y, ['FEATURE_POINT']) || [];
        const hit = hits.find((item) => item.type === 'DETECTED_SURFACE' || item.type === 'ESTIMATED_SURFACE') || hits[0];
        if (!hit || !previewRoot) {
          status('No stable point found yet. Move the phone slowly across a textured surface and tap again.');
          return;
        }
        previewRoot.position.set(hit.position.x, hit.position.y, hit.position.z);
        if (hit.rotation) previewRoot.quaternion.set(hit.rotation.x, hit.rotation.y, hit.rotation.z, hit.rotation.w);
        previewRoot.visible = true;
        placedRoot = previewRoot;
        reticle.visible = false;
        status('Your character is placed! Say hello.');
        callbacks.onPlaced?.();
      }, { passive: true });
    },
    onDetach: () => {
      sceneRef = null;
      loader = null;
      activeCanvas = null;
      placedRoot = null;
      previewRoot = null;
      reticle = null;
    },
  };
}

function onXrLoaded() {
  if (configured || !window.XR8) return;
  const modules = [
    XR8.GlTextureRenderer.pipelineModule(),
    XR8.Threejs.pipelineModule(),
    XR8.XrController.pipelineModule(),
  ];
  if (window.LandingPage?.pipelineModule) modules.push(window.LandingPage.pipelineModule());
  if (window.XRExtras?.FullWindowCanvas?.pipelineModule) modules.push(XRExtras.FullWindowCanvas.pipelineModule());
  if (window.XRExtras?.Loading?.pipelineModule) modules.push(XRExtras.Loading.pipelineModule());
  if (window.XRExtras?.RuntimeError?.pipelineModule) modules.push(XRExtras.RuntimeError.pipelineModule());
  modules.push(makeScenePipelineModule());
  XR8.addCameraPipelineModules(modules);
  configured = true;
}

export function configureHelloAR(options = {}) {
  callbacks = { ...callbacks, ...options };
  if (window.XR8) onXrLoaded();
  else window.addEventListener('xrloaded', onXrLoaded, { once: true });
}

export function setHelloARCharacter(url) {
  selectedModelUrl = url;
  if (sceneRef) loadCharacter(url);
}

export function startHelloAR(canvas) {
  if (!window.XR8) throw new Error('The 8th Wall engine is still loading. Wait a moment, then tap again.');
  onXrLoaded();
  if (xrRunning) return;
  if (!canvas) throw new Error('The AR camera canvas is not ready.');
  canvas.width = Math.max(1, Math.floor(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.5)));
  canvas.height = Math.max(1, Math.floor(window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.5)));
  try {
    XR8.run({ canvas, allowedDevices: XR8.XrConfig.device().ANY });
    xrRunning = true;
  } catch (error) {
    xrRunning = false;
    throw error;
  }
}

export function stopHelloAR() {
  if (!window.XR8 || !xrRunning) return;
  XR8.stop();
  xrRunning = false;
  status('AR camera closed. Your character is ready.');
}
