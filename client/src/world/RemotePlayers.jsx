// Other players: smoothly interpolated toward the latest network transform.
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Text } from "@react-three/drei";
import { useStore } from "../state/store.js";
import { remoteTransforms } from "../state/input.js";
import { FONT_BODY } from "./Museum.jsx";
import { Body, animateBody } from "./Body.jsx";

export default function RemotePlayers() {
  const players = useStore((s) => s.players);
  const myId = useStore((s) => s.myId);
  return Object.entries(players)
    .filter(([id]) => id !== myId)
    .map(([id, p]) => <Avatar key={id} id={id} name={p.name} color={p.color} />);
}

function Avatar({ id, name, color }) {
  const g = useRef(), body = useRef(), walk = useRef(0);
  useFrame((_, dt) => {
    const t = remoteTransforms.get(id);
    if (!g.current) return;
    g.current.visible = !!t;
    if (!t) return;
    const [x, z, yaw] = t;
    const k = Math.min(1, dt * 10);
    const speed = Math.hypot(x - g.current.position.x, z - g.current.position.z) / Math.max(dt, 1e-3) * k;
    walk.current += dt * Math.min(speed, 8) * 1.6;
    if (body.current) animateBody(body.current, { t: performance.now() / 1000, phase: walk.current, move: Math.min(1, speed / 4), run: speed > 5.5, air: false, vy: 0, recoil: 0, land: 0, reduced: false });
    g.current.position.x += (x - g.current.position.x) * k;
    g.current.position.z += (z - g.current.position.z) * k;
    let dy = yaw - g.current.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy)); // shortest turn
    g.current.rotation.y += dy * k;
  });
  return (
    <group ref={g} visible={false}>
      <Body ref={body} color={color} />
      <Billboard position={[0, 2.2, 0]}>
        <Text font={FONT_BODY} fontSize={0.2} color="#fff" outlineWidth={0.02} outlineColor="#000" anchorX="center">{name}</Text>
      </Billboard>
    </group>
  );
}
