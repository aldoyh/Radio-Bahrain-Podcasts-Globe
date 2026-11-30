import { Suspense, useRef, useEffect, useState, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GLOBE_RADIUS, PodcastItem } from '../data';
import Globe, { PressedArrowKeys } from './Globe';

const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
const DEFAULT_CAMERA_Z = isMobile ? 28.8 : 19.8;

function CameraController({ targetZ }: { targetZ: React.MutableRefObject<number> }) {
  useFrame((state) => {
    state.camera.position.z = THREE.MathUtils.lerp(
      state.camera.position.z,
      targetZ.current,
      0.05
    );
  });
  return null;
}

function BloomComposer() {
  const { gl, scene, camera, size } = useThree();

  const { composer, bloomPass } = useMemo(() => {
    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, size.width),
      Math.max(1, size.height),
      { type: THREE.HalfFloatType }
    );
    const comp = new EffectComposer(gl, renderTarget);
    const renderPass = new RenderPass(scene, camera);
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
      0.16, // strength - gentle, subtle halo (50% reduced)
      0.5,  // radius - soft spread
      0.72  // threshold - catch highlights without blowing out artwork
    );
    const outputPass = new OutputPass();

    comp.addPass(renderPass);
    comp.addPass(bloom);
    comp.addPass(outputPass);

    return { composer: comp, bloomPass: bloom };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);

  useEffect(() => {
    const width = Math.max(1, size.width);
    const height = Math.max(1, size.height);
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(width, height);
    bloomPass.resolution.set(width, height);
  }, [composer, bloomPass, gl, size.width, size.height]);

  useEffect(() => {
    return () => {
      composer.dispose();
    };
  }, [composer]);

  useFrame(() => {
    composer.render();
  }, 1);

  return null;
}

export default function GalleryGlobe({
  items,
  isInteractive = true,
  onSelect,
}: {
  items: PodcastItem[];
  isInteractive?: boolean;
  onSelect: (item: PodcastItem) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  const targetZ = useRef(DEFAULT_CAMERA_Z);
  const rotationState = useRef({ x: 0, y: 0 });
  const velocityState = useRef({ x: 0, y: 0.002 });
  const isDragging = useRef(false);
  const pressedKeys = useRef<PressedArrowKeys>({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const dragDistance = useRef(0);
  const lastMouse = useRef({ x: 0, y: 0 });
  const lastInteractionTime = useRef(Date.now() - 3000);
  const pointerPos = useRef({ x: 0, y: 0 });

  const [isMouseDown, setIsMouseDown] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<PodcastItem | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const clearKeys = () => {
      pressedKeys.current.up = false;
      pressedKeys.current.down = false;
      pressedKeys.current.left = false;
      pressedKeys.current.right = false;
    };

    if (!isInteractive) {
      clearKeys();
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      let handled = true;
      switch (e.key) {
        case 'ArrowUp':
          pressedKeys.current.up = true;
          break;
        case 'ArrowDown':
          pressedKeys.current.down = true;
          break;
        case 'ArrowLeft':
          pressedKeys.current.left = true;
          break;
        case 'ArrowRight':
          pressedKeys.current.right = true;
          break;
        default:
          handled = false;
      }

      if (handled) {
        e.preventDefault();
        lastInteractionTime.current = Date.now();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowUp':
          pressedKeys.current.up = false;
          break;
        case 'ArrowDown':
          pressedKeys.current.down = false;
          break;
        case 'ArrowLeft':
          pressedKeys.current.left = false;
          break;
        case 'ArrowRight':
          pressedKeys.current.right = false;
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearKeys);

    return () => {
      clearKeys();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearKeys);
    };
  }, [isInteractive]);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      lastInteractionTime.current = Date.now();

      const delta = e.deltaY;
      targetZ.current += delta * 0.015;
      targetZ.current = Math.max(
        -GLOBE_RADIUS * 0.8,
        Math.min(isMobile ? 35 : 28, targetZ.current)
      );
    };

    const container = containerRef.current;
    if (container) {
      container.addEventListener('wheel', handleWheel, { passive: false });
    }
    return () => {
      if (container) {
        container.removeEventListener('wheel', handleWheel);
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    isDragging.current = true;
    dragDistance.current = 0;
    setIsMouseDown(true);
    lastMouse.current = { x: e.clientX, y: e.clientY };
    lastInteractionTime.current = Date.now();
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    pointerPos.current = { x: e.clientX, y: e.clientY };
    if (tooltipRef.current) {
      tooltipRef.current.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
    }

    if (!isDragging.current) return;

    const deltaX = e.clientX - lastMouse.current.x;
    const deltaY = e.clientY - lastMouse.current.y;
    dragDistance.current += Math.hypot(deltaX, deltaY);
    lastMouse.current = { x: e.clientX, y: e.clientY };

    velocityState.current.y += deltaX * 0.005;
    velocityState.current.x += deltaY * 0.005;

    lastInteractionTime.current = Date.now();
  };

  const handlePointerUp = () => {
    isDragging.current = false;
    setIsMouseDown(false);
    lastInteractionTime.current = Date.now();
  };

  return (
    <div
      ref={containerRef}
      className={`w-full h-full relative touch-none bg-[#07080d] ${isMouseDown ? 'cursor-grabbing' : 'cursor-grab'}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 0, DEFAULT_CAMERA_Z], fov: 45, near: 0.1 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener(
            'webglcontextlost',
            (event) => {
              event.preventDefault();
            },
            false
          );
        }}
      >
        <color attach="background" args={['#07080d']} />
        <CameraController targetZ={targetZ} />
        <Suspense fallback={null}>
          <Globe
            items={items}
            rotationState={rotationState}
            velocityState={velocityState}
            isDragging={isDragging}
            pressedKeys={pressedKeys}
            dragDistance={dragDistance}
            lastInteraction={lastInteractionTime}
            onSelect={onSelect}
            onHover={(item) => setHoveredItem(item)}
            onHoverOut={() => setHoveredItem(null)}
          />
        </Suspense>
        <BloomComposer />
      </Canvas>

      {hoveredItem && !isMouseDown && (
        <div
          ref={tooltipRef}
          dir="auto"
          className="pointer-events-none fixed top-0 left-0 z-50 bg-zinc-900/95 text-white border border-zinc-700/80 px-4 py-2 font-sans text-sm font-medium whitespace-nowrap shadow-2xl max-w-xs truncate"
          style={{
            willChange: 'transform',
            transform: `translate(${pointerPos.current.x + 16}px, ${pointerPos.current.y + 16}px)`,
          }}
        >
          {hoveredItem.title}
        </div>
      )}
    </div>
  );
}
