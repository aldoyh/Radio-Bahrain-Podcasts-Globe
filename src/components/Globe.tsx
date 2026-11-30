import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { generateSphericalGrid } from '../utils/math';
import { CARD_ASPECT_RATIO, GLOBE_RADIUS, PodcastItem } from '../data';
import Card from './Card';

export interface PressedArrowKeys {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

interface GlobeProps {
  items: PodcastItem[];
  rotationState: React.MutableRefObject<{ x: number; y: number }>;
  velocityState: React.MutableRefObject<{ x: number; y: number }>;
  isDragging: React.MutableRefObject<boolean>;
  pressedKeys: React.MutableRefObject<PressedArrowKeys>;
  dragDistance: React.MutableRefObject<number>;
  lastInteraction: React.MutableRefObject<number>;
  onSelect: (item: PodcastItem) => void;
  onHover?: (item: PodcastItem) => void;
  onHoverOut?: () => void;
}

const KEY_ROTATION_ACCEL = 0.0032;

export default function Globe({
  items,
  rotationState,
  velocityState,
  isDragging,
  pressedKeys,
  dragDistance,
  lastInteraction,
  onSelect,
  onHover,
  onHoverOut,
}: GlobeProps) {
  const groupRef = useRef<THREE.Group>(null);

  const { cardData, cardWidth, cardHeight } = useMemo(() => {
    const layout = generateSphericalGrid(items.length, GLOBE_RADIUS, CARD_ASPECT_RATIO);
    return {
      cardWidth: layout.cardWidth,
      cardHeight: layout.cardHeight,
      cardData: items.map((item, i) => ({
        item,
        position: layout.positions[i],
      })),
    };
  }, [items]);

  useFrame((_state, delta) => {
    if (!groupRef.current) return;

    const dtScale = Math.min(delta * 60, 2);
    const keys = pressedKeys.current;
    const isKeySteering = keys.up || keys.down || keys.left || keys.right;

    if (isKeySteering) {
      if (keys.up) velocityState.current.x += KEY_ROTATION_ACCEL * dtScale;
      if (keys.down) velocityState.current.x -= KEY_ROTATION_ACCEL * dtScale;
      if (keys.left) velocityState.current.y += KEY_ROTATION_ACCEL * dtScale;
      if (keys.right) velocityState.current.y -= KEY_ROTATION_ACCEL * dtScale;
      lastInteraction.current = Date.now();
    }

    rotationState.current.x += velocityState.current.x;
    rotationState.current.y += velocityState.current.y;

    rotationState.current.x = Math.max(
      -Math.PI / 2.5,
      Math.min(Math.PI / 2.5, rotationState.current.x)
    );

    if (!isDragging.current) {
      velocityState.current.x *= 0.92;
      velocityState.current.y *= 0.92;

      if (!isKeySteering && Date.now() - lastInteraction.current > 2000) {
        velocityState.current.y += 0.00015;
      }
    } else {
      velocityState.current.x *= 0.3;
      velocityState.current.y *= 0.3;
    }

    groupRef.current.rotation.x = rotationState.current.x;
    groupRef.current.rotation.y = rotationState.current.y;
  });

  return (
    <group ref={groupRef}>
      {cardData.map((data, i) => (
        <Card
          key={`${data.item.type}-${data.item.id || i}-${i}`}
          index={i}
          position={data.position}
          width={cardWidth}
          height={cardHeight}
          item={data.item}
          onSelect={(selected) => {
            if (!isDragging.current && dragDistance.current < 10) {
              onSelect(selected);
            }
          }}
          onHover={onHover}
          onHoverOut={onHoverOut}
        />
      ))}
    </group>
  );
}
