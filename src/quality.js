// Low / High quality presets. Shadows go first on Low (bloom will be second, in step 5).
import * as THREE from 'three';

export const PRESETS = Object.freeze({
  low: { shadows: false, maxPixelRatio: 1, shadowMapSize: 0, anisotropy: 1 },
  high: { shadows: true, maxPixelRatio: 2, shadowMapSize: 2048, anisotropy: 8 },
});

/** @param resolution  0.5..1, extra render-scale on top of the preset (Settings > Graphics) */
export function applyQuality(name, { renderer, scene, shadowLights, resolution = 1 }) {
  const p = PRESETS[name] || PRESETS.high;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxPixelRatio) * resolution);
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const shadowsChanged = renderer.shadowMap.enabled !== p.shadows;
  renderer.shadowMap.enabled = p.shadows;
  // r187 removed PCFSoftShadowMap; PCFShadowMap with light.shadow.radius gives the soft edge.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  for (const light of shadowLights) {
    light.castShadow = p.shadows;
    if (p.shadows && light.shadow.mapSize.x !== p.shadowMapSize) {
      light.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
  }

  const maxAniso = Math.min(p.anisotropy, renderer.capabilities.getMaxAnisotropy());
  scene.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (m.map && m.map.anisotropy !== maxAniso) {
        m.map.anisotropy = maxAniso;
        m.map.needsUpdate = true;
      }
      // shader programs differ with and without shadows, so materials must recompile
      if (shadowsChanged) m.needsUpdate = true;
    }
  });
  return p;
}
