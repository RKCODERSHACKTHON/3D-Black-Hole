import React, { useRef, useMemo, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Stars, Trail } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import * as THREE from 'three';

// --- GLSL NOISE CHUNK (Unchanged) ---
const noiseChunk = `
  vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
  vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
  float snoise(vec3 v){ 
    const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
    const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy) );
    vec3 x0 = v - i + dot(i, C.xxx) ;
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min( g.xyz, l.zxy );
    vec3 i2 = max( g.xyz, l.zxy );
    vec3 x1 = x0 - i1 + 1.0 * C.xxx;
    vec3 x2 = x0 - i2 + 2.0 * C.xxx;
    vec3 x3 = x0 - -1.0 + 3.0 * C.xxx;
    i = mod(i, 289.0 ); 
    vec4 p = permute( permute( permute( 
              i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0 )) 
            + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));
    float n_ = 1.0/7.0; 
    vec3  ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z *ns.z); 
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_ ); 
    vec4 x = x_ *ns.x + ns.yyyy;
    vec4 y = y_ *ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4( x.xy, y.xy );
    vec4 b1 = vec4( x.zw, y.zw );
    vec4 s0 = floor(b0)*2.0 + 1.0;
    vec4 s1 = floor(b1)*2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;
    vec3 p0 = vec3(a0.xy,h.x);
    vec3 p1 = vec3(a0.zw,h.y);
    vec3 p2 = vec3(a1.xy,h.z);
    vec3 p3 = vec3(a1.zw,h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3) ) );
  }
`;

// --- SHADERS (Unchanged from previous version) ---

const DiskVertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DiskFragmentShader = `
uniform float uTime;
uniform float uGlobalOpacity; 
varying vec2 vUv;
${noiseChunk}

void main() {
  vec2 centeredUv = vUv - 0.5;
  float dist = length(centeredUv);
  float angle = atan(centeredUv.y, centeredUv.x);

  float innerRadius = 0.11; 
  float outerRadius = 0.45;
  
  float alphaMask = smoothstep(innerRadius - 0.01, innerRadius + 0.02, dist);
  alphaMask *= smoothstep(outerRadius, outerRadius - 0.15, dist);
  alphaMask *= uGlobalOpacity;

  if (alphaMask < 0.001) discard;

  // --- FIX 1: SLOWER SPEED ---
  // Reduced speed multiplier to prevent jittery rotation
  float speed = 8.0 / (dist * 10.0); 
  float rotOffset = uTime * speed * 0.5;
  
  // --- FIX 2: THICKER NOISE ---
  // Changed 'dist * 30.0' to 'dist * 15.0' (Thicker rings)
  // Changed 'uTime * 2.0' to 'uTime * 0.5' (Slower flow)
  vec3 noiseCoord = vec3(angle * 4.0 + rotOffset, dist * 15.0 - uTime * 0.5, uTime * 0.2);
  
  float n1 = snoise(noiseCoord);
  float n2 = snoise(noiseCoord * 2.0 + vec3(5.2));
  float gasTexture = n1 * 0.6 + n2 * 0.4; 
  
  // Soften the contrast slightly
  gasTexture = pow(gasTexture * 0.5 + 0.5, 1.5); 

  float innerZone = 1.0 - smoothstep(innerRadius, innerRadius + 0.08, dist);
  float midZone = smoothstep(innerRadius, innerRadius + 0.1, dist) * (1.0 - smoothstep(outerRadius - 0.15, outerRadius, dist));
  float outerZone = smoothstep(outerRadius - 0.2, outerRadius, dist);

  vec3 colorHot = vec3(0.7, 0.9, 1.5) * 2.0;
  vec3 colorMid = vec3(1.5, 0.6, 0.1) * 2.0;
  vec3 colorCold = vec3(0.5, 0.05, 0.02);

  vec3 finalColor = vec3(0.0);
  finalColor += colorHot * innerZone;
  finalColor += colorMid * midZone;
  finalColor += colorCold * outerZone;

  float textureStrength = 0.2 + (dist - innerRadius) * 3.0; 
  finalColor *= (0.5 + gasTexture * textureStrength);

  float photonRing = smoothstep(innerRadius + 0.005, innerRadius, dist) * smoothstep(innerRadius - 0.005, innerRadius, dist);
  finalColor += vec3(2.0, 2.2, 3.0) * photonRing * 15.0 * 0.1;

  gl_FragColor = vec4(finalColor, alphaMask);
}
`;

const JetVertexShader = `
varying vec2 vUv;
varying float vElevation;
uniform float uTime;
uniform float uBurst;

void main() {
  vUv = uv;
  vec3 pos = position;
  float width = smoothstep(0.0, 0.2, pos.y);
  pos.x *= (0.5 + width * 0.5); 
  pos.z *= (0.5 + width * 0.5);
  pos.x *= (1.0 + uBurst * 0.5);
  pos.z *= (1.0 + uBurst * 0.5);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const JetFragmentShader = `
uniform float uTime;
uniform float uBurst;
uniform float uGlobalOpacity; 
varying vec2 vUv;
${noiseChunk}

void main() {
  float y = vUv.y;
  float x = vUv.x;
  
  // --- FIX 3: SLOWER JETS ---
  // Changed flow speed from 4.0 to 1.5
  float flow = uTime * 1.5;
  
  // Reduced density from 5.0/3.0 to 3.0/2.0
  vec3 noiseUV = vec3(x * 3.0, y * 2.0 - flow, uTime * 0.5);
  float n = snoise(noiseUV);
  
  float core = 1.0 - abs(x - 0.5) * 2.0;
  core = pow(core, 6.0); 
  
  float topFade = 1.0 - smoothstep(0.7, 1.0, y);
  float bottomFade = smoothstep(0.0, 0.1, y);

  float shootLimit = 0.3 + uBurst * 0.7; 
  float lengthMask = smoothstep(shootLimit, shootLimit - 0.2, y);

  vec3 baseColor = vec3(0.5, 0.7, 1.0);
  vec3 burstColor = vec3(1.0, 0.9, 1.0);

  vec3 finalColor = mix(baseColor, burstColor, uBurst);
  finalColor *= (2.0 + uBurst * 10.0);
  
  float alpha = core * n * topFade * bottomFade * lengthMask;
  alpha += core * 0.1 * bottomFade * (1.0 - y); 

  alpha *= uGlobalOpacity;

  gl_FragColor = vec4(finalColor, alpha);
}
`;

// --- UPDATED INTRO COMPONENTS ---

function IntroRays({ active, totalDuration }) {
  const rayLeft = useRef();
  const rayRight = useRef();
  const startTime = useRef(0);

  // Configuration for extended animation
  const startX = 35; // Start further out
  
  useFrame((state) => {
    if (!active || !rayLeft.current || !rayRight.current) return;
    
    if (startTime.current === 0) startTime.current = state.clock.elapsedTime;
    const t = state.clock.elapsedTime - startTime.current;
    const progress = Math.min(t / totalDuration, 1.0);

    // Combining approach and spiral into one smooth motion
    // Radius decreases over time
    // Use pow(progress, 0.5) for fast start, slow end approach
    const currentRadius = THREE.MathUtils.lerp(startX, 0.2, Math.pow(progress, 0.7)); 
    
    // Angle increases exponentially to simulate conservation of angular momentum (spinning faster as it gets closer)
    const currentAngle = Math.pow(progress, 2.0) * Math.PI * 8.0; // Do 4 full rotations

    // Left Ray (starts at -x, so add PI to angle)
    rayLeft.current.position.x = Math.cos(currentAngle + Math.PI) * currentRadius;
    rayLeft.current.position.z = Math.sin(currentAngle + Math.PI) * currentRadius;

    // Right Ray (starts at +x)
    rayRight.current.position.x = Math.cos(currentAngle) * currentRadius;
    rayRight.current.position.z = Math.sin(currentAngle) * currentRadius;

    // Shrink at the very end
    if (progress > 0.95) {
        const scale = THREE.MathUtils.lerp(1, 0, (progress - 0.95) * 20);
        rayLeft.current.scale.setScalar(scale);
        rayRight.current.scale.setScalar(scale);
    }
  });

  if (!active) return null;

  // "Jet-like" Trail settings: longer length, tighter attenuation for a core look
  const trailSettings = {
      width: 2.5,
      length: 12, // Longer trail
      attenuation: (t) => t * t * t // sharper falloff looks more like a jet core
  }

  // Brighter head materials
  const headMaterialLeft = new THREE.MeshBasicMaterial({ color: [20, 5, 1], toneMapped: false });
  const headMaterialRight = new THREE.MeshBasicMaterial({ color: [1, 5, 20], toneMapped: false });

  return (
    <>
        {/* LEFT RAY */}
        <Trail {...trailSettings} color={new THREE.Color(4, 0.8, 0.2)}>
            <mesh ref={rayLeft} position={[-startX, 0, 0]}>
                {/* Elongated sphere to look like a jet head */}
                <sphereGeometry args={[0.3, 16, 16]} />
                <primitive object={headMaterialLeft} attach="material" />
            </mesh>
        </Trail>

        {/* RIGHT RAY */}
        <Trail {...trailSettings} color={new THREE.Color(0.2, 0.8, 4)}>
            <mesh ref={rayRight} position={[startX, 0, 0]}>
                 <sphereGeometry args={[0.3, 16, 16]} />
                 <primitive object={headMaterialRight} attach="material" />
            </mesh>
        </Trail>
    </>
  );
}

// A bright flash that happens exactly when the rays collide
function IgnitionFlash({ trigger }) {
    const flashRef = useRef();
    const [active, setActive] = useState(false);

    useEffect(() => {
        if(trigger) {
            setActive(true);
            // Deactivate quickly
            setTimeout(() => setActive(false), 500);
        }
    }, [trigger])

    useFrame((state, delta) => {
        if(active && flashRef.current) {
            // Quickly expand and fade
            flashRef.current.scale.lerp(new THREE.Vector3(12,12,12), delta * 10);
            flashRef.current.material.opacity = THREE.MathUtils.lerp(flashRef.current.material.opacity, 0, delta * 8);
        }
    })

    if(!active) return null;

    return (
        <mesh ref={flashRef} scale={[0.1,0.1,0.1]}>
            <sphereGeometry args={[1, 32, 32]}/>
            {/* Super bright white, transparent */}
            <meshBasicMaterial color={[10,10,10]} toneMapped={false} transparent opacity={1} depthWrite={false} />
        </mesh>
    )
}

// --- SCENE COMPONENTS (Unchanged) ---

function BlackHoleCore() {
  return (
    <mesh renderOrder={2}>
      <sphereGeometry args={[1.3, 64, 64]} /> 
      <meshBasicMaterial color={[0,0,0]} toneMapped={false} />
    </mesh>
  );
}

function AccretionDisk({ opacity }) {
  const meshRef = useRef();
  
  const uniforms = useMemo(() => ({
      uTime: { value: 0 },
      uGlobalOpacity: { value: 0 },
  }), []);

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.material.uniforms.uTime.value = state.clock.getElapsedTime();
      // Smoothly interpolate opacity
      meshRef.current.material.uniforms.uGlobalOpacity.value = THREE.MathUtils.lerp(
        meshRef.current.material.uniforms.uGlobalOpacity.value,
        opacity,
        0.05
      );
    }
  });

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[15, 15, 64, 64]} /> 
      <shaderMaterial
        vertexShader={DiskVertexShader}
        fragmentShader={DiskFragmentShader}
        uniforms={uniforms}
        transparent={true}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function Jets({ opacity }) {
  const topJet = useRef();
  const bottomJet = useRef();
  
  const stateRef = useRef({
    timeSinceLastBurst: 0,
    isBursting: false,
    burstValue: 0,
    nextInterval: Math.random() * 3 + 2,
  });

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uBurst: { value: 0 },
    uGlobalOpacity: { value: 0 },
  }), []);

  useFrame((state, delta) => {
    const time = state.clock.getElapsedTime();
    const s = stateRef.current;

    // Update Time & Opacity
    if(topJet.current) {
        topJet.current.material.uniforms.uTime.value = time;
        topJet.current.material.uniforms.uGlobalOpacity.value = THREE.MathUtils.lerp(
            topJet.current.material.uniforms.uGlobalOpacity.value, opacity, 0.05
        );
    }
    if(bottomJet.current) {
        bottomJet.current.material.uniforms.uTime.value = time;
        bottomJet.current.material.uniforms.uGlobalOpacity.value = THREE.MathUtils.lerp(
            bottomJet.current.material.uniforms.uGlobalOpacity.value, opacity, 0.05
        );
    }

    // Handle Burst Logic
    s.timeSinceLastBurst += delta;

    if (!s.isBursting && s.timeSinceLastBurst > s.nextInterval) {
      s.isBursting = true;
      s.timeSinceLastBurst = 0;
      s.nextInterval = Math.random() * 4 + 2; 
    }

    if (s.isBursting) {
        s.burstValue += delta * 2.0; 
        if (s.burstValue >= 1.5) { 
            s.isBursting = false; 
        }
    } else {
        s.burstValue = THREE.MathUtils.lerp(s.burstValue, 0, delta * 2.0);
    }
    
    const finalBurst = Math.min(Math.max(s.burstValue, 0), 1);
    
    if(topJet.current) topJet.current.material.uniforms.uBurst.value = finalBurst;
    if(bottomJet.current) bottomJet.current.material.uniforms.uBurst.value = finalBurst;
  });

  const jetGeo = new THREE.CylinderGeometry(0.04, 0.4, 12, 32, 16, true);

  return (
    <group>
      <mesh ref={topJet} geometry={jetGeo} position={[0, 6, 0]}>
        <shaderMaterial
          vertexShader={JetVertexShader}
          fragmentShader={JetFragmentShader}
          uniforms={uniforms}
          transparent={true}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={bottomJet} geometry={jetGeo} position={[0, -6, 0]} rotation={[Math.PI, 0, 0]}>
        <shaderMaterial
          vertexShader={JetVertexShader}
          fragmentShader={JetFragmentShader}
          uniforms={uniforms}
          transparent={true}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function Scene() {
  const [introFinished, setIntroFinished] = useState(false);
  const [introActive, setIntroActive] = useState(true);
  const [triggerFlash, setTriggerFlash] = useState(false);

  // Total duration of the incoming ray animation
  const INTRO_DURATION = 7.0; // Increased from ~4s to 7s for longer rotation

  // Intro Timeline Manager
  useFrame((state) => {
    const t = state.clock.elapsedTime;

    if (t > INTRO_DURATION && !introFinished) {
        setIntroFinished(true);
        setTriggerFlash(true); // Trigger the white flash
        // Allow trails to dissipate before removing component
        setTimeout(() => setIntroActive(false), 1500); 
    }
  });

  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 2, 18]} fov={45} onUpdate={c => c.lookAt(0,0,0)} />
      {/* Enabled panning so you can move around */}
      <OrbitControls autoRotate autoRotateSpeed={0.2} enablePan={true} maxDistance={30} minDistance={5} />
      
      <color attach="background" args={['#000000']} />
      <Stars radius={100} depth={50} count={7000} factor={4} saturation={0} fade speed={1} />

      <group rotation={[Math.PI / 6, 0, Math.PI / 8]}>
         {/* Intro Rays with longer duration */}
         <IntroRays active={introActive} totalDuration={INTRO_DURATION} />
         
         {/* The flash that happens upon collision */}
         <IgnitionFlash trigger={triggerFlash} />
         
         <BlackHoleCore />
         {/* Pass 1.0 opacity when intro is done, 0.0 otherwise */}
         <AccretionDisk opacity={introFinished ? 1.0 : 0.0} />
         <Jets opacity={introFinished ? 1.0 : 0.0} />
      </group>

      <EffectComposer multisampling={4} disableNormalPass>
        {/* Increased bloom intensity slightly for better flash */}
        <Bloom luminanceThreshold={1.0} intensity={2.5} mipmapBlur radius={0.6} />
        <Noise opacity={0.05} />
        <Vignette eskil={false} offset={0.1} darkness={1.1} />
      </EffectComposer>
    </>
  );
}

export default function App() {
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#000' }}>
      <Canvas gl={{ antialias: false, powerPreference: "high-performance" }} dpr={[1, 2]}>
        <Scene />
      </Canvas>
    </div>
  );
}