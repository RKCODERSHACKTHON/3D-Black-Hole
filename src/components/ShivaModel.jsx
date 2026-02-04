import { useGLTF } from "@react-three/drei";
import BlackHole from "./BlackHole";
import Snake from "./Snake";
import Rudraksha from "./Rudraksha";

export default function ShivaModel() {
  const { scene } = useGLTF("/models/shiva.glb");

  return (
    <group scale={1.5} position={[0, -1.2, 0]}>
      <primitive object={scene} />

      {/* Black hole at chest */}
      <BlackHole position={[0, 1.4, 0.4]} />

      <Snake />
      <Rudraksha />
    </group>
  );
}
