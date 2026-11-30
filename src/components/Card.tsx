import * as THREE from 'three';
import { useMemo, useRef, useState, useEffect } from 'react';
import { GLOBE_RADIUS, PodcastItem } from '../data';

interface CardProps {
  index: number;
  position: THREE.Vector3;
  width: number;
  height: number;
  item: PodcastItem;
  onSelect: (item: PodcastItem) => void;
  onHover?: (item: PodcastItem) => void;
  onHoverOut?: () => void;
}

const MAX_CONCURRENT_THUMBNAIL_LOADS = 24;
let activeLoads = 0;

interface QueuedLoadTask {
  run: () => void;
  cancelled: boolean;
}

const loadTaskQueue: QueuedLoadTask[] = [];

function pumpLoadQueue(): void {
  while (activeLoads < MAX_CONCURRENT_THUMBNAIL_LOADS && loadTaskQueue.length > 0) {
    const next = loadTaskQueue.shift();
    if (!next || next.cancelled) continue;
    next.run();
  }
}

function enqueueThumbnailLoad(
  fn: (signal: AbortSignal) => Promise<void>
): () => void {
  const controller = new AbortController();
  const task: QueuedLoadTask = {
    cancelled: false,
    run: () => {
      if (task.cancelled) {
        pumpLoadQueue();
        return;
      }
      activeLoads += 1;
      void fn(controller.signal).finally(() => {
        activeLoads = Math.max(0, activeLoads - 1);
        pumpLoadQueue();
      });
    },
  };
  loadTaskQueue.push(task);
  pumpLoadQueue();

  return () => {
    task.cancelled = true;
    controller.abort();
  };
}

function renderCardPlaceholderCanvas(
  title: string,
  index: number,
  isPending: boolean
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palettes = [
    ['#181A22', '#101218'],
    ['#161B24', '#0F131A'],
    ['#1B1822', '#121018'],
    ['#161E1E', '#0F1515'],
  ];
  const [topHex, botHex] = palettes[index % palettes.length];
  const grad = ctx.createLinearGradient(0, 0, 0, 360);
  grad.addColorStop(0, isPending ? '#14161E' : topHex);
  grad.addColorStop(1, isPending ? '#0E1016' : botHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 360);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 608, 328);

  if (!isPending && title) {
    ctx.fillStyle = '#F4F4F5';
    ctx.textAlign = 'center';
    ctx.font = '600 26px system-ui, -apple-system, sans-serif';

    const words = title.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > 520 && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);

    const startY = 180 - ((lines.length - 1) * 34) / 2;
    lines.slice(0, 4).forEach((line, idx) => {
      ctx.fillText(line, 320, startY + idx * 34);
    });
  }

  return canvas;
}

function loadTextureFromUrl(
  url: string,
  signal: AbortSignal
): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';

    const cleanup = () => {
      img.onload = null;
      img.onerror = null;
      signal.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      cleanup();
      img.src = '';
      resolve(null);
    };

    signal.addEventListener('abort', onAbort, { once: true });

    img.onload = () => {
      cleanup();
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      resolve(tex);
    };

    img.onerror = () => {
      cleanup();
      resolve(null);
    };

    img.src = url;
  });
}

export default function Card({
  index,
  position,
  width,
  height,
  item,
  onSelect,
  onHover,
  onHoverOut,
}: CardProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  const cardTint = useMemo(
    () => (hovered ? new THREE.Color(1.15, 1.15, 1.15) : new THREE.Color(1, 1, 1)),
    [hovered]
  );

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  useEffect(() => {
    let active = true;

    const initialCanvas = renderCardPlaceholderCanvas(item.title, index, true);
    const initialTex = new THREE.CanvasTexture(initialCanvas);
    initialTex.colorSpace = THREE.SRGBColorSpace;
    initialTex.minFilter = THREE.LinearMipmapLinearFilter;
    initialTex.generateMipmaps = true;
    setTexture(initialTex);

    const cancelLoad = enqueueThumbnailLoad(async (signal) => {
      const loadedTex = await loadTextureFromUrl(item.thumbnailUrl, signal);
      if (!active) {
        loadedTex?.dispose();
        return;
      }
      if (loadedTex) {
        setTexture(loadedTex);
      } else {
        const fallbackCanvas = renderCardPlaceholderCanvas(item.title, index, false);
        const fallbackTex = new THREE.CanvasTexture(fallbackCanvas);
        fallbackTex.colorSpace = THREE.SRGBColorSpace;
        fallbackTex.minFilter = THREE.LinearMipmapLinearFilter;
        fallbackTex.generateMipmaps = true;
        setTexture(fallbackTex);
      }
    });

    return () => {
      active = false;
      cancelLoad();
    };
  }, [item.thumbnailUrl, item.title, index]);

  useEffect(() => {
    if (hovered && onHover) {
      onHover(item);
    }
  }, [hovered, item, onHover]);

  const rotationQuaternion = useMemo(() => {
    const dummy = new THREE.Object3D();
    dummy.position.copy(position);
    dummy.lookAt(position.clone().multiplyScalar(2));
    return dummy.quaternion.clone();
  }, [position]);

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(width, height, 32, 18);
    const pos = geo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);

      const theta = x / GLOBE_RADIUS;
      const phi = y / GLOBE_RADIUS;

      const newX = GLOBE_RADIUS * Math.sin(theta) * Math.cos(phi);
      const newY = GLOBE_RADIUS * Math.sin(phi);
      const newZ = GLOBE_RADIUS * Math.cos(theta) * Math.cos(phi) - GLOBE_RADIUS;

      pos.setXYZ(i, newX, newY, newZ);
    }

    geo.computeVertexNormals();
    return geo;
  }, [width, height]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <mesh
      position={position}
      quaternion={rotationQuaternion}
      ref={meshRef}
      geometry={geometry}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(item);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
        if (onHover) {
          onHover(item);
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
        if (onHoverOut) {
          onHoverOut();
        }
      }}
    >
      {texture && (
        <meshBasicMaterial
          map={texture}
          color={cardTint}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      )}
    </mesh>
  );
}
