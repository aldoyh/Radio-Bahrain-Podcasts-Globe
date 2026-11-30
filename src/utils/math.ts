import * as THREE from 'three';

export interface SphericalGridLayout {
  positions: THREE.Vector3[];
  cardWidth: number;
  cardHeight: number;
}

/**
 * Distributes cards in staggered latitude rings across a sphere so 16:9 thumbnails
 * sit with narrow, uniform gaps horizontally and vertically without overlapping.
 */
export function generateSphericalGrid(
  count: number,
  radius: number = 6.2,
  aspectRatio: number = 16 / 9
): SphericalGridLayout {
  if (count <= 0) {
    return { positions: [], cardWidth: 2, cardHeight: 2 / aspectRatio };
  }
  if (count === 1) {
    return {
      positions: [new THREE.Vector3(0, 0, radius)],
      cardWidth: 3.2,
      cardHeight: 3.2 / aspectRatio,
    };
  }

  const maxPhi = Math.PI * 0.43; // ~77 deg latitude
  const zoneArea = 4 * Math.PI * radius * radius * Math.sin(maxPhi);
  const targetCardArea = (zoneArea * 0.82) / count;
  let cardHeight = Math.sqrt(targetCardArea / aspectRatio);
  let cardWidth = cardHeight * aspectRatio;

  const buildRings = (w: number, h: number) => {
    const gapV = h * 0.075;
    const gapH = h * 0.075;
    const stepPhi = (h + gapV) / radius;
    const numHalf = Math.max(0, Math.floor((maxPhi - (h * 0.5) / radius) / stepPhi));
    const rings: Array<{ phi: number; nInRing: number }> = [];

    for (let k = -numHalf; k <= numHalf; k++) {
      const phi = k * stepPhi;
      // Use pole-facing edge circumference so corners never touch at higher latitudes
      const edgePhi = Math.min(Math.PI * 0.48, Math.abs(phi) + (h * 0.45) / radius);
      const edgeCirc = 2 * Math.PI * radius * Math.cos(edgePhi);
      const nInRing = Math.max(1, Math.floor(edgeCirc / (w + gapH)));
      rings.push({ phi, nInRing });
    }

    const capacity = rings.reduce((sum, r) => sum + r.nInRing, 0);
    return { rings, capacity };
  };

  for (let iter = 0; iter < 14; iter++) {
    const { capacity } = buildRings(cardWidth, cardHeight);
    if (capacity >= count && capacity <= count * 1.1) break;
    const ratio = Math.sqrt(capacity / count);
    cardHeight *= 0.5 + 0.5 * ratio;
    cardWidth = cardHeight * aspectRatio;
  }

  let { rings, capacity } = buildRings(cardWidth, cardHeight);
  while (capacity < count) {
    cardHeight *= 0.96;
    cardWidth = cardHeight * aspectRatio;
    ({ rings, capacity } = buildRings(cardWidth, cardHeight));
  }

  const allocated = rings.map((r) => Math.floor((r.nInRing / capacity) * count));
  let rem = count - allocated.reduce((a, b) => a + b, 0);

  const order = rings
    .map((r, i) => ({
      i,
      frac: (r.nInRing / capacity) * count - allocated[i],
    }))
    .sort((a, b) => b.frac - a.frac);

  for (const entry of order) {
    if (rem <= 0) break;
    if (allocated[entry.i] < rings[entry.i].nInRing) {
      allocated[entry.i] += 1;
      rem -= 1;
    }
  }

  const positions: THREE.Vector3[] = [];
  const ringEntries = rings
    .map((ring, rIdx) => ({ ring, rIdx, n: allocated[rIdx] }))
    .filter((entry) => entry.n > 0)
    .sort((a, b) => Math.abs(a.ring.phi) - Math.abs(b.ring.phi));

  ringEntries.forEach(({ ring, rIdx, n }) => {
    const stagger = (rIdx % 2) * (Math.PI / n);
    const y = radius * Math.sin(ring.phi);
    const r = radius * Math.cos(ring.phi);
    for (let j = 0; j < n; j++) {
      const theta = (j / n) * 2 * Math.PI + stagger;
      positions.push(new THREE.Vector3(r * Math.sin(theta), y, r * Math.cos(theta)));
    }
  });

  return { positions, cardWidth, cardHeight };
}
