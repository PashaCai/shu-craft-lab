import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

let shared;
export function getRenderer() {
  if (shared) return shared;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: false });
  if (!context) throw new Error('此浏览器无法使用 WebGL 2。');
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true, preserveDrawingBuffer: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Art direction: lacquer must keep deep, saturated pigment. ACES washed the
  // coats toward pastel under the bright room reflection; Neutral keeps hue.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  // r187 removed PCFSoftShadowMap and explicitly maps it to PCFShadowMap.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, .025);
  room.dispose();
  pmrem.dispose();
  shared = { renderer, canvas, environment };
  return shared;
}

// A view owns its scene and attachments, while the renderer and room reflection
// survive route changes. The same canvas can be mounted into a later view.
export class RenderView {
  constructor(host) {
    const { renderer, canvas, environment } = getRenderer();
    this.renderer = renderer;
    this.canvas = canvas;
    this.host = host;
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    host.append(canvas);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#F1ECE3');
    this.scene.environment = environment.texture;
    // Reflections stay crisp but no longer flood the diffuse colour.
    this.scene.environmentIntensity = .5;
    this.camera = new THREE.PerspectiveCamera(32, 1, .08, 1000);
    this.key = new THREE.DirectionalLight(0xfff4e6, 2.0);
    this.key.position.set(-26, 34, 23);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.radius = 6;
    this.key.shadow.bias = -.00016;
    this.key.shadow.normalBias = .016;
    this.fill = new THREE.DirectionalLight(0xdde6ff, .35);
    this.fill.position.set(15, 12, -12);
    this.scene.add(this.key, this.key.target, this.fill);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(380, 380), new THREE.ShadowMaterial({ opacity: .18 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.resize();
    this.observer = new ResizeObserver(() => {
      this.resize();
      this.onResize?.();
    });
    this.observer.observe(host);
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(width, height);
  }

  shadowBounds(radius, center = new THREE.Vector3()) {
    this.key.target.position.copy(center);
    this.key.position.copy(center).add(new THREE.Vector3(-26, 34, 23));
    Object.assign(this.key.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: .2, far: 120 });
    this.key.shadow.camera.updateProjectionMatrix();
  }

  enableDepth(focus) {
    this.disableDepth();
    this.composer = new EffectComposer(this.renderer);
    this.bokeh = new BokehPass(this.scene, this.camera, { focus, aperture: .0003, maxblur: .005 });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bokeh);
    this.composer.addPass(new OutputPass());
    this.frameTime = 0;
    this.frames = 0;
  }

  disableDepth() {
    if (!this.composer) return;
    this.composer.passes.forEach(pass => pass.dispose());
    this.composer.dispose();
    this.composer = this.bokeh = null;
  }

  render(dt) {
    if (this.composer && dt > 0) {
      this.frames++;
      this.frameTime += dt;
      if (this.frames >= 35) {
        if (this.frames / this.frameTime < 40) this.disableDepth();
        this.frames = this.frameTime = 0;
      }
    }
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  capture(width) {
    const out = document.createElement('canvas');
    out.width = width;
    out.height = Math.round(width * .75);
    const { camera, renderer } = this;
    const ratio = renderer.getPixelRatio(), previousAspect = camera.aspect;
    const color = this.scene.background.clone();
    try {
      this.scene.background.set('#17130F');
      camera.aspect = width / out.height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(1);
      renderer.setSize(width, out.height, false);
      this.composer?.setPixelRatio(1);
      this.composer?.setSize(width, out.height);
      // Copy in the same task as the draw: preserveDrawingBuffer stays false.
      this.render(0);
      out.getContext('2d').drawImage(this.canvas, 0, 0);
    } finally {
      this.scene.background.copy(color);
      camera.aspect = previousAspect;
      renderer.setPixelRatio(ratio);
      this.composer?.setPixelRatio(ratio);
      this.resize();
    }
    return out;
  }

  dispose() {
    this.observer.disconnect();
    this.disableDepth();
    this.key.dispose();
    this.fill.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.scene.clear();
    this.canvas.remove();
    this.renderer.renderLists.dispose();
  }
}
