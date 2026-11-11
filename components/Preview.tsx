"use client";

import { Grid, OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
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
    geo.computeVertexNormals();
    return geo;
  }, [mesh]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]}>
      <meshPhysicalMaterial
        color={color}
        roughness={wire ? 0.85 : 0.42}
        metalness={0.02}
        clearcoat={wire ? 0 : 0.28}
        clearcoatRoughness={0.4}
        wireframe={wire}
      />
    </mesh>
  );
}

function Frame({
  distance,
  lookY,
  nonce,
}: {
  distance: number;
  lookY: number;
  nonce: number;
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
    camera.position.set(distance * 0.58, distance * 0.78, distance * 0.7);
    camera.lookAt(0, lookY, 0);
    if (controls?.target) {
      controls.target.set(0, lookY, 0);
      controls.update();
    }
  }, [distance, lookY, nonce, controlsReady, get]);

  return null;
}

export function Preview({
  mesh,
  color,
  wire,
  distance,
  lookY,
  nonce,
}: {
  mesh: IndexedMesh | null;
  color: string;
  wire: boolean;
  distance: number;
  lookY: number;
  nonce: number;
}) {
  return (
    <Canvas
      camera={{ position: [28, 20, 34], fov: 32, near: 0.1, far: 2000 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
    >
      <hemisphereLight args={["#fff6ec", "#241c16", 0.72]} />
      <directionalLight position={[8, 16, 10]} intensity={2.4} color="#fff4ea" />
      <directionalLight position={[-10, 8, -6]} intensity={0.7} color="#d5e2ff" />
      <directionalLight position={[2, 6, -12]} intensity={0.45} color="#ffc2a4" />
      <Grid
        args={[240, 240]}
        position={[0, -0.12, 0]}
        cellSize={4.7625}
        cellThickness={0.5}
        cellColor="#3a322a"
        sectionSize={19.05}
        sectionThickness={1.1}
        sectionColor="#7a5c48"
        fadeDistance={160}
        fadeStrength={1.4}
        infiniteGrid
      />
      {mesh ? <KeycapMesh mesh={mesh} color={color} wire={wire} /> : null}
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} minPolarAngle={0.05} maxPolarAngle={Math.PI - 0.08} />
      <Frame distance={distance} lookY={lookY} nonce={nonce} />
    </Canvas>
  );
}
