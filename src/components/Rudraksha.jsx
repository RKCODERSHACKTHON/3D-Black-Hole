export default function Rudraksha() {
    return (
      <group position={[0, 1.3, 0]}>
        {[...Array(18)].map((_, i) => (
          <mesh key={i} position={[
            Math.sin(i) * 0.4,
            -i * 0.02,
            Math.cos(i) * 0.4
          ]}>
            <sphereGeometry args={[0.05, 16, 16]} />
            <meshStandardMaterial color="#5a2d0c" />
          </mesh>
        ))}
      </group>
    );
  }
  