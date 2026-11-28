"use client";

import { Grid, OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { IndexedMesh } from "@/lib/keycap/stl";

function KeycapMesh({
  mesh,
  color,
  wire,
}: {
  mesh: IndexedMesh;
  color: string;
  wire: boolean;
}) {
  const envMap = useStudioEnv();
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
        color={color}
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

export function Preview({
  mesh,
  color,
  wire,
  distance,
  lookY,
  nonce,
  view,
  companions,
}: {
  mesh: IndexedMesh | null;
  color: string;
  wire: boolean;
  distance: number;
  lookY: number;
  nonce: number;
  view: CameraView;
  companions?: Array<{ mesh: IndexedMesh; x: number }>;
}) {
  const gridCell = useMemo(() => cssVar("--stage-grid", "#2e2e2e"), []);
  const gridSection = useMemo(() => cssVar("--stage-grid-strong", "#4a4a4a"), []);

  return (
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
      {companions
        ? companions.map((item) => (
            <group key={item.x} position={[item.x, 0, 0]}>
              <KeycapMesh mesh={item.mesh} color={color} wire={wire} />
            </group>
          ))
        : mesh ? <KeycapMesh mesh={mesh} color={color} wire={wire} /> : null}
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} minPolarAngle={0.05} maxPolarAngle={Math.PI - 0.08} />
      <Frame distance={distance} lookY={lookY} nonce={nonce} view={view} />
    </Canvas>
  );
}
