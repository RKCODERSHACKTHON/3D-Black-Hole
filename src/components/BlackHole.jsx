import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

export default function BlackHole({ position }) {
  const diskRef = useRef();

  useFrame((_, delta) => {
    diskRef.current.rotation.z += delta * 0.5;
  });

  return (
    <group position={position}>
      {/* Event Horizon */}
      <mesh>
        <sphereGeometry args={[0.25, 64, 64]} />
        <meshStandardMaterial color="black" />
      </mesh>

      {/* Accretion Disk */}
      <mesh ref={diskRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.45, 0.08, 32, 100]} />
        <meshStandardMaterial
          color="#ff9f43"
          emissive="#ff6f00"
          emissiveIntensity={1.5}
        />
      </mesh>
    </group>
  );
}
