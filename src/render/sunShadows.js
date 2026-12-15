import * as THREE from '../vendor/three.module.js';

// Static relief, buildings and instanced groves share one light-space depth
// capture. Travellers receive this light but never leave a stale moving shadow.
export const SUN_LAYER = 2;

export class SunShadows {
  constructor(U, size) {
    this.U = U;
    this.size = size;
    this.camera = new THREE.OrthographicCamera();
    this.camera.layers.set(SUN_LAYER);
    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.center = new THREE.Vector3();
    this.sun = new THREE.Vector3();
    this.last = -Infinity;
    this.updates = 0;
  }
  invalidate() { this.span = 0; }
  update(renderer, scene, rig, time, revision) {
    const U = this.U, sun = U.uSunDir.value, d = rig.dist, x = rig.target.x, z = rig.target.y;
    const opacity = (1 - THREE.MathUtils.smoothstep(d, 265, 525)) * THREE.MathUtils.smoothstep(sun.y, .06, .25);
    U.uShadeStrength.value = opacity * (.88 - U.uWet.value * .44);
    if (opacity <= 0) return;
    const span = Math.max(54, d * 2.65);
    const shift = Math.hypot(this.center.x - x, this.center.z - z);
    const relocate = !this.span || shift > this.span * .12 || Math.abs(span / this.span - 1) > .22;
    if (!relocate && (time - this.last < .12 || (this.revision === revision && this.sun.distanceToSquared(sun) < .00014))) return;

    if (!this.target) {
      const depthTexture = new THREE.DepthTexture(this.size, this.size, THREE.UnsignedIntType);
      depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
      this.target = new THREE.WebGLRenderTarget(this.size, this.size, {
        depthTexture, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      });
      U.uShadeDepth.value = depthTexture;
    }
    this.span = span;
    this.center.set(x, rig.targetY, z);
    this.sun.copy(sun);
    const cam = this.camera, half = span * .5;
    cam.left = cam.bottom = -half; cam.top = cam.right = half;
    cam.near = .1; cam.far = span * 2 + 240;
    cam.position.copy(this.center).addScaledVector(sun, span + 120);
    cam.lookAt(this.center);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    U.uShadeMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    U.uShadeStep.value.set(1 / this.size, span / this.size, 1 / (cam.far - cam.near));
    const before = renderer.getRenderTarget(), material = scene.overrideMaterial;
    try {
      scene.overrideMaterial = this.depth;
      renderer.setRenderTarget(this.target);
      renderer.render(scene, cam);
      this.revision = revision;
      this.last = time;
      this.updates++;
    } finally {
      renderer.setRenderTarget(before);
      scene.overrideMaterial = material;
    }
  }
  dispose() {
    this.target?.dispose();
    this.depth.dispose();
    this.U.uShadeStrength.value = 0;
    this.U.uShadeDepth.value = null;
  }
}
