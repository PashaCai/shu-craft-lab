import * as THREE from 'three';

// All four atlases share the working surface's UV space and channel packing.
export function applyFinishedMaps(material, atlas, { wrap = false, bumpScale = .03 } = {}) {
  function map(bytes, color = false) {
    const texture = new THREE.DataTexture(bytes, atlas.width, atlas.height);
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    if (wrap) texture.wrapS = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  }
  return applyLacquerMaps(material, {
    color: map(atlas.color, true), orm: map(atlas.orm), extra: map(atlas.extra), height: map(atlas.heightMap), bumpScale
  });
}

export function applyLacquerMaps(material, { color, orm, extra, height = null, bumpScale = .03 }) {
  material.color.set(0xffffff);
  Object.assign(material, {
    map: color, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 1,
    roughnessMap: orm, metalnessMap: orm, clearcoatMap: orm, clearcoatRoughnessMap: extra,
    iridescence: 1, iridescenceMap: extra, iridescenceIOR: 1.3,
    iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520,
    bumpMap: height, bumpScale
  });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\nmaterial.iridescenceThickness = mix(180.0, 520.0, texture2D(iridescenceMap, vIridescenceMapUv).b);');
  };
  material.needsUpdate = true;
  return material;
}
