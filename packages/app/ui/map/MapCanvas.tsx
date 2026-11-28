// アイソメトリックな3Dの街の地図（docs/design/app-screens.md 7章）。
// 平行投影のカメラで、斜め上（35.26°）から45°回した向きで見下ろす。カメラは回さない。
import type { MapView } from "@capital-inc/adapters";
import { Html, MapControls, OrthographicCamera } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Color, type Group, type InstancedMesh, Object3D } from "three";
import { buildScene, type SceneLandmark, type SceneLot, type SceneTile } from "./scene";
import { SCAFFOLD_COLOR } from "./palette";

const TILE_HEIGHT = 0.08;
/** 地図の上の札や名前を、画面の窓（z-index 10）より下に出す。 */
const HTML_Z: [number, number] = [5, 0];
const PEOPLE_COLORS = ["#e98a7a", "#7aa6e9", "#f0c35a", "#8fd18a", "#c69ae8"];

function Ground({ tiles }: { readonly tiles: readonly SceneTile[] }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh === null) return;
    const dummy = new Object3D();
    const color = new Color();
    tiles.forEach((t, i) => {
      dummy.position.set(t.x, -TILE_HEIGHT / 2, t.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(t.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
  }, [tiles]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, tiles.length]} receiveShadow>
      <boxGeometry args={[0.98, TILE_HEIGHT, 0.98]} />
      <meshStandardMaterial />
    </instancedMesh>
  );
}

/** 店の前で、ゆっくり揺れる小さな人（混み具合）。 */
function People({ count, seed }: { readonly count: number; readonly seed: number }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    group.current?.children.forEach((child, i) => {
      child.position.y = 0.06 + Math.abs(Math.sin(clock.elapsedTime * 2 + i + seed)) * 0.04;
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} position={[-0.3 + (i % 5) * 0.15, 0.06, 0.42]} castShadow>
          <capsuleGeometry args={[0.035, 0.06, 4, 8]} />
          <meshStandardMaterial color={PEOPLE_COLORS[i % PEOPLE_COLORS.length] ?? "#e98a7a"} />
        </mesh>
      ))}
    </group>
  );
}

function Building({
  lot,
  selected,
  onSelect,
}: {
  readonly lot: SceneLot;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}) {
  const [hover, setHover] = useState(false);
  const lift = selected || hover ? 0.06 : 0;
  const handlers = {
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onSelect(lot.id);
    },
    onPointerOver: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHover(true);
    },
    onPointerOut: () => {
      setHover(false);
    },
  };
  const showLabel = selected || hover;

  if (lot.kind === "listing") {
    // 空き物件：立て札
    return (
      <group position={[lot.x, lift, lot.z]} {...handlers}>
        <mesh position={[0, 0.15, 0]} castShadow>
          <boxGeometry args={[0.04, 0.3, 0.04]} />
          <meshStandardMaterial color="#8a6a4a" />
        </mesh>
        <mesh position={[0, 0.28, 0]} castShadow>
          <boxGeometry args={[0.34, 0.16, 0.03]} />
          <meshStandardMaterial color={selected ? "#fff7c2" : "#ffffff"} />
        </mesh>
        <mesh position={[0, 0.005, 0]}>
          <boxGeometry args={[0.9, 0.01, 0.9]} />
          <meshStandardMaterial
            color={hover || selected ? "#fff2a8" : "#e9e2d5"}
            transparent
            opacity={0.6}
          />
        </mesh>
        {lot.badge === null && !showLabel ? null : (
          <Html zIndexRange={HTML_Z} position={[0, 0.55, 0]} center>
            <div className={`map-badge ${lot.badge?.tone ?? ""}`}>
              {showLabel ? lot.label : lot.badge?.text}
            </div>
          </Html>
        )}
      </group>
    );
  }

  const h = lot.kind === "constructing" ? lot.height * 0.5 : lot.height;
  return (
    <group position={[lot.x, lift, lot.z]} {...handlers}>
      {/* 壁 */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[lot.width, h, lot.width]} />
        <meshStandardMaterial color={lot.kind === "constructing" ? "#f3efe6" : lot.wall} />
      </mesh>
      {/* 屋根（会社の色） */}
      {lot.kind === "constructing" ? null : (
        <mesh position={[0, h + 0.04, 0]} castShadow>
          <boxGeometry args={[lot.width + 0.06, 0.08, lot.width + 0.06]} />
          <meshStandardMaterial color={lot.roof} />
        </mesh>
      )}
      {/* 工事中：足場 */}
      {lot.kind !== "constructing"
        ? null
        : [-1, 1].flatMap((sx) =>
            [-1, 1].map((sz) => (
              <mesh
                key={`${String(sx)}${String(sz)}`}
                position={[(sx * lot.width) / 2, lot.height / 2, (sz * lot.width) / 2]}
              >
                <boxGeometry args={[0.03, lot.height, 0.03]} />
                <meshStandardMaterial color={SCAFFOLD_COLOR} />
              </mesh>
            )),
          )}
      {/* 外装の飾り */}
      {lot.awning ? (
        <mesh position={[0, h * 0.45, lot.width / 2 + 0.06]} rotation={[0.5, 0, 0]} castShadow>
          <boxGeometry args={[lot.width * 0.9, 0.02, 0.16]} />
          <meshStandardMaterial color={lot.roof} />
        </mesh>
      ) : null}
      {lot.sign ? (
        <mesh position={[0, h + 0.2, 0]} castShadow>
          <boxGeometry args={[lot.width * 0.6, 0.16, 0.04]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ) : null}
      {lot.rooftopGarden ? (
        <mesh position={[0, h + 0.14, 0]} castShadow>
          <sphereGeometry args={[0.14, 12, 8]} />
          <meshStandardMaterial color="#6fbf6a" />
        </mesh>
      ) : null}
      {/* 閉店：板を打ちつけた窓 */}
      {lot.kind === "closed" ? (
        <mesh position={[0, h * 0.5, lot.width / 2 + 0.005]}>
          <boxGeometry args={[lot.width * 0.6, 0.05, 0.01]} />
          <meshStandardMaterial color="#7a5b3d" />
        </mesh>
      ) : null}
      <People count={lot.people} seed={lot.x * 7 + lot.z} />
      {lot.badge === null && !showLabel ? null : (
        <Html zIndexRange={HTML_Z} position={[0, h + 0.45, 0]} center>
          <div className={showLabel ? "map-label" : `map-badge ${lot.badge?.tone ?? ""}`}>
            {showLabel ? lot.label : lot.badge?.text}
          </div>
        </Html>
      )}
    </group>
  );
}

function Station({ landmark }: { readonly landmark: SceneLandmark }) {
  return (
    <group position={[landmark.x, 0, landmark.z]}>
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[landmark.width * 0.9, 1, landmark.depth * 0.9]} />
        <meshStandardMaterial color="#f0ebe2" />
      </mesh>
      <mesh position={[0, 1.08, 0]} castShadow>
        <boxGeometry args={[landmark.width * 0.95, 0.16, landmark.depth * 0.95]} />
        <meshStandardMaterial color="#8fa9c9" />
      </mesh>
      {/* 時計 */}
      <mesh position={[0, 1.4, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.06, 24]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <Html zIndexRange={HTML_Z} position={[0, 1.8, 0]} center>
        <div className="map-label">{landmark.name}</div>
      </Html>
    </group>
  );
}

export function MapCanvas({
  view,
  selectedId,
  onSelect,
}: {
  readonly view: MapView;
  readonly selectedId: string | null;
  readonly onSelect: (propertyId: string | null) => void;
}) {
  const scene = useMemo(() => buildScene(view), [view]);
  const [cx, cz] = scene.center;
  return (
    <Canvas
      shadows
      onPointerMissed={() => {
        onSelect(null);
      }}
      style={{ background: "#eaf4fb" }}
    >
      <OrthographicCamera
        makeDefault
        position={[cx + 15, 15, cz + 15]}
        zoom={42}
        near={0.1}
        far={200}
      />
      <MapControls
        target={[cx, 0, cz]}
        enableRotate={false}
        screenSpacePanning
        minZoom={24}
        maxZoom={110}
      />
      <ambientLight intensity={0.75} />
      <directionalLight
        position={[cx - 6, 14, cz + 10]}
        intensity={1.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
      >
        <orthographicCamera attach="shadow-camera" args={[-16, 16, 16, -16, 0.1, 60]} />
      </directionalLight>
      <Ground tiles={scene.tiles} />
      {scene.landmarks.map((l) => (
        <Station key={l.id} landmark={l} />
      ))}
      {scene.lots.map((lot) => (
        <Building key={lot.id} lot={lot} selected={lot.id === selectedId} onSelect={onSelect} />
      ))}
    </Canvas>
  );
}
