// Procedural low-poly artifacts: no external models needed, loads instantly, works offline.
// Each shape receives a shared material so "fading memory" can ghost the whole object.
import { useMemo } from "react";

const H = (props) => <group {...props} />;

function Helix({ mat }) {
  const pts = useMemo(() => {
    const a = [];
    for (let i = 0; i < 22; i++) {
      const t = i * 0.45, y = i * 0.055 - 0.6;
      a.push([Math.cos(t) * 0.28, y, Math.sin(t) * 0.28], [Math.cos(t + Math.PI) * 0.28, y, Math.sin(t + Math.PI) * 0.28]);
    }
    return a;
  }, []);
  return <H>{pts.map((p, i) => <mesh key={i} position={p} material={mat}><sphereGeometry args={[0.06, 8, 6]} /></mesh>)}</H>;
}

function Swarm({ mat }) {
  const pts = useMemo(() => Array.from({ length: 26 }, (_, i) => {
    const a = i * 2.39996, r = 0.15 + (i / 26) * 0.45;
    return [Math.cos(a) * r, Math.sin(i * 1.7) * 0.3, Math.sin(a) * r];
  }), []);
  return <H>{pts.map((p, i) => <mesh key={i} position={p} material={mat}><tetrahedronGeometry args={[0.07]} /></mesh>)}</H>;
}

function Grid({ mat }) {
  const cells = [];
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++)
    cells.push(<mesh key={`${x}${z}`} position={[x * 0.18, ((x * 7 + z * 3) % 4) * 0.05, z * 0.18]} material={mat}><boxGeometry args={[0.13, 0.12 + Math.abs(x * z) * 0.06, 0.13]} /></mesh>);
  return <H>{cells}</H>;
}

function Mirror({ mat }) {
  const hex = [[0, 0]];
  for (let i = 0; i < 6; i++) hex.push([Math.cos(i * Math.PI / 3) * 0.3, Math.sin(i * Math.PI / 3) * 0.3]);
  return <H rotation={[Math.PI / 2.4, 0, 0]}>{hex.map(([x, y], i) =>
    <mesh key={i} position={[x, 0, y]} rotation={[0, Math.PI / 6, 0]} material={mat}><cylinderGeometry args={[0.16, 0.16, 0.04, 6]} /></mesh>)}</H>;
}

function Shards({ mat }) {
  const s = [[0, 0, 0, 0.3], [0.3, 0.2, 0.1, 0.18], [-0.25, -0.15, 0.2, 0.2], [0.1, -0.3, -0.25, 0.15], [-0.2, 0.3, -0.2, 0.12]];
  return <H>{s.map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]} rotation={[i, i * 2, i * 3]} material={mat}><tetrahedronGeometry args={[r]} /></mesh>)}</H>;
}

export function Artifact({ shape, mat, accent }) {
  switch (shape) {
    case "phone":
      return <H><mesh material={mat}><boxGeometry args={[0.42, 0.82, 0.06]} /></mesh>
        <mesh position={[0, 0, 0.035]} material={accent}><planeGeometry args={[0.36, 0.7]} /></mesh></H>;
    case "atom":
      return <H><mesh material={accent}><sphereGeometry args={[0.14, 16, 12]} /></mesh>
        {[0, 1, 2].map((i) => <mesh key={i} rotation={[i * 1.05, i * 0.6, 0]} material={mat}><torusGeometry args={[0.45, 0.018, 6, 48]} /></mesh>)}</H>;
    case "helix": return <Helix mat={mat} />;
    case "comet":
      return <H><mesh material={mat}><dodecahedronGeometry args={[0.25]} /></mesh>
        <mesh position={[0.45, 0.1, 0]} rotation={[0, 0, Math.PI / 2.2]} material={accent}><coneGeometry args={[0.18, 0.7, 10, 1, true]} /></mesh></H>;
    case "globe":
      return <H><mesh material={accent}><sphereGeometry args={[0.38, 20, 14]} /></mesh>
        <mesh><sphereGeometry args={[0.42, 12, 8]} /><meshStandardMaterial wireframe color="#ffffff" transparent opacity={0.35} /></mesh></H>;
    case "ripple":
      return <H rotation={[-Math.PI / 2.4, 0, 0]}>{[0.15, 0.3, 0.45, 0.6].map((r) =>
        <mesh key={r} material={mat}><torusGeometry args={[r, 0.015, 6, 56]} /></mesh>)}<mesh material={accent}><sphereGeometry args={[0.07]} /></mesh></H>;
    case "ring":
      return <H><mesh material={accent}><torusGeometry args={[0.42, 0.09, 12, 48]} /></mesh>
        <mesh><sphereGeometry args={[0.3, 20, 16]} /><meshBasicMaterial color="#000" /></mesh></H>;
    case "capsule": return <H rotation={[0, 0, 0.5]}><mesh material={mat}><capsuleGeometry args={[0.16, 0.6, 6, 12]} /></mesh></H>;
    case "fold": return <mesh material={mat}><torusKnotGeometry args={[0.3, 0.08, 96, 10, 2, 5]} /></mesh>;
    case "mirror": return <Mirror mat={accent} />;
    case "sun": return <H><mesh material={accent}><icosahedronGeometry args={[0.34, 2]} /></mesh>
      <mesh material={mat}><torusGeometry args={[0.55, 0.012, 6, 64]} /></mesh></H>;
    case "swarm": return <Swarm mat={mat} />;
    case "grid": return <Grid mat={mat} />;
    case "crystal": return <mesh material={mat} scale={[1, 1.6, 1]}><octahedronGeometry args={[0.35]} /></mesh>;
    case "eye":
      return <H><mesh material={mat}><sphereGeometry args={[0.36, 24, 16]} /></mesh>
        <mesh position={[0, 0, 0.3]} material={accent}><torusGeometry args={[0.12, 0.04, 8, 32]} /></mesh></H>;
    case "shard": return <Shards mat={mat} />;
    case "book":
      return <H>{[0, 1, 2].map((i) => <mesh key={i} position={[0, i * 0.13 - 0.13, 0]} rotation={[0, i * 0.3, 0]} material={i === 1 ? accent : mat}><boxGeometry args={[0.6, 0.11, 0.42]} /></mesh>)}</H>;
    case "seed":
      return <H><mesh material={mat} scale={[1, 1.3, 1]}><sphereGeometry args={[0.22, 16, 12]} /></mesh>
        <mesh position={[0, 0.38, 0]} material={accent}><coneGeometry args={[0.05, 0.35, 6]} /></mesh></H>;
    case "hands":
      return <H><mesh position={[-0.15, 0, 0]} material={mat}><torusGeometry args={[0.28, 0.06, 10, 40]} /></mesh>
        <mesh position={[0.15, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={accent}><torusGeometry args={[0.28, 0.06, 10, 40]} /></mesh></H>;
    default: return <mesh material={mat}><icosahedronGeometry args={[0.35, 0]} /></mesh>;
  }
}
