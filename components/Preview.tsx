"use client";

import { Grid, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Copy, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { IndexedMesh } from "@/lib/keycap/stl";

function KeycapMesh({
  mesh,
  color,
  wire,
  dim,
}: {
  mesh: IndexedMesh;
  color: string;
  wire: boolean;
  dim: boolean;
}) {
  const envMap = useStudioEnv();
  const shown = useMemo(() => {
    if (!dim) return color;
    const mixed = new THREE.Color(color);
    mixed.lerp(new THREE.Color("#141414"), 0.55);
    return `#${mixed.getHexString()}`;
  }, [color, dim]);
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const stride = mesh.numProp;
    const count = mesh.vertProperties.length / stride;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = mesh.vertProperties[i * stride];
      positions[i * 3 + 1] = mesh.vertProperties[i * stride + 1];
      positions[i * 3 + 2] = mesh.vertProperties[i * stride + 2];
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1));
    // Average normals only across gentle bends. The flange ledge, top rim,
    // and corners stay faceted instead of being smeared into the flat faces.
    const creased = toCreasedNormals(geo, (48 * Math.PI) / 180);
    geo.dispose();
    return creased;
  }, [mesh]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]}>
      <meshPhysicalMaterial
        color={shown}
        roughness={wire ? 1 : 0.48}
        metalness={0}
        clearcoat={wire ? 0 : 0.18}
        clearcoatRoughness={0.4}
        envMap={envMap}
        envMapIntensity={wire ? 0 : 0.55}
        wireframe={wire}
      />
    </mesh>
  );
}

function cssVar(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function SelectionFrame({ width, depth }: { width: number; depth: number }) {
  const geometry = useMemo(
    () => new THREE.BoxGeometry(width + 1.4, 0.3, depth + 1.4),
    [width, depth],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments position={[0, 0.2, 0]}>
      <edgesGeometry args={[geometry]} />
      <lineBasicMaterial color="#4c8bf5" />
    </lineSegments>
  );
}

const overlayButton =
  "pointer-events-auto grid size-9 touch-manipulation place-items-center rounded-md border border-border bg-elevated text-foreground shadow-md hover:bg-hover disabled:opacity-40";

type OverlayAnchor = "above" | "right";

function placeOverlay(
  node: HTMLDivElement,
  x: number,
  y: number,
  viewWidth: number,
  viewHeight: number,
  visible: boolean,
  anchor: OverlayAnchor,
) {
  const boxW = node.offsetWidth || 36;
  const boxH = node.offsetHeight || 36;
  const margin = 8;
  const header = 48;
  const footer = 52;
  const gap = anchor === "above" ? 10 : 40;
  const left = anchor === "above" ? x - boxW / 2 : x + gap;
  const top = anchor === "above" ? y - gap - boxH : y - boxH / 2;
  const clampedLeft = Math.min(viewWidth - boxW - margin, Math.max(margin, left));
  const clampedTop = Math.min(viewHeight - boxH - footer, Math.max(header, top));
  node.style.transform = `translate(${clampedLeft}px, ${clampedTop}px)`;
  node.style.visibility = visible ? "visible" : "hidden";
}

function Track({
  local,
  node,
  anchor,
}: {
  local: [number, number, number];
  node: HTMLDivElement;
  anchor: OverlayAnchor;
}) {
  const group = useRef<THREE.Group>(null);
  const { camera, size } = useThree();
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const object = group.current;
    if (!object || size.width < 1) return;
    object.getWorldPosition(point);
    point.project(camera);
    const x = (point.x * 0.5 + 0.5) * size.width;
    const y = (-point.y * 0.5 + 0.5) * size.height;
    placeOverlay(node, x, y, size.width, size.height, point.z <= 1, anchor);
  });
  return <group ref={group} position={local} />;
}

function useStudioEnv() {
  const gl = useThree((state) => state.gl);
  const texture = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return env;
  }, [gl]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export type CameraView = "iso" | "top" | "side" | "bottom";

function Frame({
  distance,
  lookY,
  nonce,
  view,
}: {
  distance: number;
  lookY: number;
  nonce: number;
  view: CameraView;
}) {
  const get = useThree((state) => state.get);
  const controlsReady = useThree((state) => Boolean(state.controls));

  useEffect(() => {
    if (!controlsReady) return;
    const camera = get().camera;
    const controls = get().controls as {
      target: THREE.Vector3;
      update: () => void;
    } | null;
    const target = new THREE.Vector3(0, lookY, 0);
    camera.up.set(0, 1, 0);
    if (view === "top") {
      camera.up.set(0, 0, -1);
      camera.position.set(0, lookY + distance, 0.02);
    } else if (view === "side") {
      camera.position.set(distance, lookY, 0);
    } else if (view === "bottom") {
      target.set(0, 1.2, 0);
      camera.position.set(0, -distance * 0.55, distance * 0.34);
    } else {
      camera.position.set(distance * 0.9, distance * 0.36, distance * 0.62);
    }
    camera.lookAt(target);
    if (controls?.target) {
      controls.target.copy(target);
      controls.update();
    }
  }, [distance, lookY, nonce, view, controlsReady, get]);

  return null;
}

function KeycapItem({
  item,
  index,
  color,
  wire,
  width,
  depth,
  height,
  last,
  crowd,
  controlsNode,
  addNode,
  onSelect,
}: {
  item: { id?: string; mesh: IndexedMesh; x: number; y: number; selected: boolean };
  index: number;
  color: string;
  wire: boolean;
  width: number;
  depth: number;
  height: number;
  last: boolean;
  crowd: boolean;
  controlsNode: HTMLDivElement | null;
  addNode: HTMLDivElement | null;
  onSelect: (index: number) => void;
}) {
  const down = useRef<{ x: number; y: number } | null>(null);
  return (
    <group
      position={[item.x, 0, -item.y]}
      onPointerDown={(event) => {
        down.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={(event) => {
        if (!down.current) return;
        const dx = event.clientX - down.current.x;
        const dy = event.clientY - down.current.y;
        down.current = null;
        if (dx * dx + dy * dy <= 64) onSelect(index);
      }}
    >
      <KeycapMesh mesh={item.mesh} color={color} wire={wire} dim={crowd && !item.selected} />
      {crowd && item.selected ? <SelectionFrame width={width} depth={depth} /> : null}
      {item.selected && controlsNode ? (
        <Track local={[0, height + 2, -(depth / 2 + 3)]} node={controlsNode} anchor="above" />
      ) : null}
      {last && addNode ? (
        <Track local={[width / 2 + 4, height * 0.4, 0]} node={addNode} anchor="right" />
      ) : null}
    </group>
  );
}

export function Preview({
  items,
  color,
  wire,
  distance,
  lookY,
  nonce,
  view,
  width,
  depth,
  height,
  onSelect,
  onAdd,
  onDuplicate,
  onRemove,
  canRemove,
}: {
  items: Array<{ id?: string; mesh: IndexedMesh; x: number; y: number; selected: boolean }>;
  color: string;
  wire: boolean;
  distance: number;
  lookY: number;
  nonce: number;
  view: CameraView;
  width: number;
  depth: number;
  height: number;
  onSelect: (index: number) => void;
  onAdd: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const gridCell = useMemo(() => cssVar("--stage-grid", "#2e2e2e"), []);
  const gridSection = useMemo(() => cssVar("--stage-grid-strong", "#4a4a4a"), []);
  const [controlsNode, setControlsNode] = useState<HTMLDivElement | null>(null);
  const [addNode, setAddNode] = useState<HTMLDivElement | null>(null);

  return (
    <div className="absolute inset-0">
    <Canvas
      camera={{ position: [28, 20, 34], fov: 32, near: 0.1, far: 2000 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
    >
      <hemisphereLight args={["#f2f4f8", "#1a1a1a", 0.42]} />
      <directionalLight position={[12, 18, 8]} intensity={1.65} color="#ffffff" />
      <directionalLight position={[-14, 8, -6]} intensity={0.5} color="#d5deee" />
      <directionalLight position={[0, 6, -16]} intensity={0.28} color="#e4e4e4" />
      <directionalLight position={[0, -8, 4]} intensity={0.25} color="#c5cedb" />
      <Grid
        args={[240, 240]}
        position={[0, -0.12, 0]}
        cellSize={4.7625}
        cellThickness={0.5}
        cellColor={gridCell}
        sectionSize={19.05}
        sectionThickness={1.1}
        sectionColor={gridSection}
        fadeDistance={160}
        fadeStrength={1.4}
        infiniteGrid
      />
      {items.map((item, index) => (
        <KeycapItem
          key={item.id ?? index}
          item={item}
          index={index}
          color={color}
          wire={wire}
          width={width}
          depth={depth}
          height={height}
          last={index === items.length - 1}
          crowd={items.length > 1}
          controlsNode={item.selected ? controlsNode : null}
          addNode={index === items.length - 1 ? addNode : null}
          onSelect={onSelect}
        />
      ))}
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} minPolarAngle={0.05} maxPolarAngle={Math.PI - 0.08} />
      <Frame distance={distance} lookY={lookY} nonce={nonce} view={view} />
    </Canvas>
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div ref={setControlsNode} className="absolute left-0 top-0 flex gap-1" style={{ visibility: "hidden" }}>
        <Tooltip>
          <TooltipTrigger>
            <button type="button" className={overlayButton} aria-label="複製" onClick={onDuplicate}>
              <Copy className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>複製</TooltipContent>
        </Tooltip>
        {canRemove ? (
          <Tooltip>
            <TooltipTrigger>
              <button type="button" className={overlayButton} aria-label="削除" onClick={onRemove}>
                <Trash2 className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>削除</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      <div ref={setAddNode} className="absolute left-0 top-0" style={{ visibility: "hidden" }}>
        <Tooltip>
          <TooltipTrigger>
            <button type="button" className={overlayButton} aria-label="追加" onClick={onAdd}>
              <Plus className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>追加</TooltipContent>
        </Tooltip>
      </div>
    </div>
    </div>
  );
}
