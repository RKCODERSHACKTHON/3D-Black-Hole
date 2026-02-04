export default function Snake() {
    return (
      <mesh position={[0, 1.8, 0]}>
        <torusGeometry args={[0.6, 0.05, 16, 100]} />
        <meshStandardMaterial color="#6b4f3f" />
      </mesh>
    );
  }
  