import * as THREE from 'three';

let reflectionMap: THREE.DataTexture | undefined;

/** A small studio reflection shared by all Neon Venom materials and aircraft. */
export function neonVenomReflection(): THREE.DataTexture {
  if (reflectionMap) return reflectionMap;

  const width = 128;
  const height = 64;
  const pixels = new Uint16Array(width * height * 4);
  // Azimuth, elevation, width, and height of the ceiling strips and side fill.
  const lights = [
    { azimuth: -0.95, elevation: 0.62, width: 0.59, height: 0.06, rgb: [3.8, 3.6, 4.0] },
    { azimuth: 1.15, elevation: 0.76, width: 0.51, height: 0.07, rgb: [2.6, 2.8, 3.4] },
    { azimuth: 2.5, elevation: 0.26, width: 0.10, height: 0.35, rgb: [2.5, 2.0, 1.65] },
    { azimuth: -2.45, elevation: 0.29, width: 0.18, height: 0.29, rgb: [0.8, 1.05, 1.55] },
  ];
  for (let y = 0; y < height; y++) {
    const elevation = ((y + 0.5) / height - 0.5) * Math.PI;
    const ceiling = 0.05 * Math.max(0, Math.sin(elevation));
    for (let x = 0; x < width; x++) {
      const azimuth = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
      let red = 0.032 + ceiling;
      let green = 0.04 + ceiling;
      let blue = 0.068 + ceiling;
      for (const light of lights) {
        const angle = Math.abs(azimuth - light.azimuth);
        const dx = Math.min(angle, 2 * Math.PI - angle) / light.width;
        const dy = (elevation - light.elevation) / light.height;
        const weight = Math.exp(-0.5 * (dx * dx + dy * dy));
        red += light.rgb[0] * weight;
        green += light.rgb[1] * weight;
        blue += light.rgb[2] * weight;
      }
      const offset = (y * width + x) * 4;
      pixels[offset] = THREE.DataUtils.toHalfFloat(red);
      pixels[offset + 1] = THREE.DataUtils.toHalfFloat(green);
      pixels[offset + 2] = THREE.DataUtils.toHalfFloat(blue);
      pixels[offset + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  reflectionMap = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  reflectionMap.mapping = THREE.EquirectangularReflectionMapping;
  reflectionMap.colorSpace = THREE.LinearSRGBColorSpace;
  reflectionMap.minFilter = THREE.LinearFilter;
  reflectionMap.magFilter = THREE.LinearFilter;
  reflectionMap.name = 'Neon Venom studio reflection';
  reflectionMap.needsUpdate = true;
  return reflectionMap;
}
