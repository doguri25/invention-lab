import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import { C, Label } from './parts'

// 단위: 1 = 10 cm. 상자 윗면 y = 0 (상자는 아래로 그림)
const BOX_L = 4.4, BOX_W = 2.8, BOX_H = 2.2
export const START = 1.7 // 장치 처음 위치(x)
const WHEEL_R = 0.25, REEL_R0 = 0.15
const TAPE_W = 0.48
// 쐐기: 끝(날)이 미는 쪽(-x)을 보고 상자에 누워 있다. wedge = 날 끝의 위치
const WEDGE_L = 0.34, WEDGE_H = 0.16 // 길이 34 mm, 높이 16 mm(약 25°)
// 벗김 롤러: 쐐기 날보다 앞, 붙어 있는 테이프 바로 위. 테이프가 롤러 앞을 돌아 뒤로 넘어간다
const ROLLER_R = 0.07
// 벨트 풀리: 바퀴 쪽이 감개 쪽의 2배 → 바퀴 한 바퀴에 감개 두 바퀴
const PUL_WHEEL = 0.16, PUL_REEL = 0.08, PUL_Z = 0.295
const P = { wedge: [-1.0, 0], roller: [-1.14, 0.13], reel: [0.05, 0.86], wheel: [0.85, WHEEL_R] }

// 점들을 따라가는 띠(테이프). 옆에서 봐도 보이게 두께를 조금 준다
function stripGeo(points, width = TAPE_W, thick = 0.01) {
  const pos = [], idx = []
  const n = points.length
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)]
    let tx = b[0] - a[0], ty = b[1] - a[1]
    const l = Math.hypot(tx, ty) || 1
    tx /= l; ty /= l
    const nx = (-ty * thick) / 2, ny = (tx * thick) / 2
    pos.push(p[0] + nx, p[1] + ny, -width / 2, p[0] + nx, p[1] + ny, width / 2, p[0] - nx, p[1] - ny, width / 2, p[0] - nx, p[1] - ny, -width / 2)
    if (i < n - 1) {
      const o = i * 4
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; idx.push(o + k, o + k2, o + 4 + k, o + k2, o + 4 + k2, o + 4 + k) }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

function arc(cx, cy, r, a0, a1, n = 12) {
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] })
}

// 점 p에서 원(c, r)에 그은 접선이 닿는 각도. cw: 그 원을 시계 방향으로 감아 돌 때
function tanFromPoint(p, c, r, cw) {
  const dx = p[0] - c[0], dy = p[1] - c[1]
  const phi = Math.atan2(dy, dx), al = Math.acos(Math.min(1, r / Math.hypot(dx, dy)))
  for (const a of [phi + al, phi - al]) {
    const nx = Math.cos(a), ny = Math.sin(a)
    const tg = cw ? [ny, -nx] : [-ny, nx]
    if ((c[0] + r * nx - p[0]) * tg[0] + (c[1] + r * ny - p[1]) * tg[1] > 0) return a
  }
  return phi
}

// 원 A를 시계 방향으로 돌다가 원 B(반시계 방향)로 건너가는 접선. A에서 떠나는 각도(B에 닿는 각도는 + 180°)
function crossTangent(A, rA, B, rB) {
  const dx = B[0] - A[0], dy = B[1] - A[1]
  const th = Math.atan2(dy, dx), al = Math.acos(Math.min(1, (rA + rB) / Math.hypot(dx, dy)))
  for (const a of [th + al, th - al]) if (dx * Math.sin(a) - dy * Math.cos(a) > 0) return a
  return th
}

// 두 풀리에 걸린 고무줄 벨트(겹치지 않게 건 모양)의 길
function beltPoints(A, rA, B, rB) {
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy)
  const th = Math.atan2(dy, dx), al = Math.acos((rA - rB) / L)
  const at = (c, r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]
  const line = (p, q, n = 6) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / (n + 1); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] })
  return [
    ...line(at(A, rA, th + al), at(B, rB, th + al)),
    ...arc(B[0], B[1], rB, th + al, th - al, 14),
    ...line(at(B, rB, th - al), at(A, rA, th - al)),
    ...arc(A[0], A[1], rA, th - al, th + al - Math.PI * 2, 20),
  ]
}

// 테이프 길: 쐐기 날이 들어 올린 곳 → 롤러 앞을 돌아 뒤로 꺾임 → 감개 아래쪽에 닿아 감김
function tapePath(x, reelP, reelR, slack = 0) {
  const p0 = [x + P.wedge[0], 0.012]
  const rc = [x + P.roller[0], P.roller[1]], rr = ROLLER_R + 0.005
  const ec = [x + reelP[0], reelP[1]], er = reelR + 0.005
  const a1 = tanFromPoint(p0, rc, rr, true)
  let a2 = crossTangent(rc, rr, ec, er)
  while (a2 > a1) a2 -= Math.PI * 2
  const pts = [p0, ...arc(rc[0], rc[1], rr, a1, a2, 14)]
  const from = pts[pts.length - 1], b0 = a2 + Math.PI
  const to = [ec[0] + er * Math.cos(b0), ec[1] + er * Math.sin(b0)]
  const sag = slack > 0 ? Math.min(0.2, slack * 0.2) : 0
  for (let i = 1; i < 10; i++) { const t = i / 10; pts.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t)]) }
  arc(ec[0], ec[1], er, b0, b0 + 1.9, 12).forEach((q) => pts.push(q))
  return pts
}
const pathLen = (pts) => pts.reduce((sum, q, i) => (i ? sum + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0)
// 길 위에서 처음부터 잰 길이 s0~s1 구간만 잘라 낸다
function cut(pts, s0, s1) {
  const out = []
  let acc = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const lo = Math.max(s0, acc), hi = Math.min(s1, acc + l)
    if (l > 0 && hi > lo) {
      const at = (v) => { const t = (v - acc) / l; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }
      if (!out.length) out.push(at(lo))
      out.push(at(hi))
    }
    acc += l
  }
  return out.length > 1 ? out : null
}

// 처음 걸기: 테이프 끝을 감개까지 잇는 네 가지 방법
// hand 손으로 떼어 걸기 / leader 이음 띠 / tail 앞 상자 테이프 꼬리 / near 감개를 롤러 가까이
const REEL_NEAR = [-0.6, 0.5]
const JOIN = 0.25 // 이음 띠에 겹쳐 붙이는 길이(2.5 cm)
const reelPos = (start) => (start === 'near' ? REEL_NEAR : P.reel)
const woundBefore = (start) => (start === 'tail' ? 3 : 0) // 꼬리 잇기는 앞 상자 테이프가 이미 감겨 있다
const reelRadius = (start, wound) => REEL_R0 + Math.min(0.06, (wound + woundBefore(start)) * 0.012)
// 밀기 전에 손으로 떼어야 하는 테이프 길이(단위 10 cm)
export function handPeel(start = 'hand') {
  if (start === 'leader' || start === 'tail') return 0.05 + JOIN
  const r = reelRadius(start, 0) + 0.005
  return pathLen(tapePath(0, reelPos(start), r)) - 1.9 * r + JOIN
}

export function TapeWinderModel({ d = 0, wound = 0, slack = 0, tear = false, labels = false, onPart, highlight, see = true, start = 'hand' }) {
  const x = START - d
  const wheelA = d / WHEEL_R
  const reelP = reelPos(start)
  const reelR = reelRadius(start, wound)
  const lead = start === 'leader' || start === 'tail'
  const reelA = wheelA * 2 * (wound > 0 ? Math.min(1, wound / Math.max(0.001, d * 1.0)) : 0)
  const hit = (id) => (e) => { if (onPart) { e.stopPropagation(); onPart(id) } }
  const em = (id) => (highlight === id ? '#ffb300' : '#000000')

  const peel = x + P.wedge[0]
  const path = useMemo(() => tapePath(x, reelP, reelR, slack), [x, reelP, reelR, slack])
  // 이음 띠를 쓸 때: 쐐기 쪽은 테이프, 겹쳐 붙인 자리, 감개 쪽은 이음 띠. 밀수록 이음 자리가 감개로 올라간다
  const total = useMemo(() => pathLen(path), [path])
  const joinAt = lead ? Math.min(total, 0.05 + wound) : total
  const geo = useMemo(() => { const c = cut(path, 0, joinAt); return c && stripGeo(c) }, [path, joinAt])
  const joinGeo = useMemo(() => { const c = lead && cut(path, joinAt, joinAt + JOIN); return c ? stripGeo(c, TAPE_W, 0.022) : null }, [path, joinAt, lead])
  const leadGeo = useMemo(() => { const c = lead && cut(path, joinAt + JOIN, total); return c ? stripGeo(c, TAPE_W, 0.012) : null }, [path, joinAt, lead, total])
  const leadMid = useMemo(() => { const c = lead && cut(path, joinAt + JOIN, total); return c ? c[Math.min(c.length - 1, 4)] : null }, [path, joinAt, lead, total])
  const leadColor = start === 'tail' ? '#e0a94a' : '#8ab4f8'
  const left = useMemo(() => stripGeo([[-BOX_L / 2, 0.006], [peel, 0.006]], TAPE_W, 0.006), [peel])

  const wedgeGeo = useMemo(() => {
    // 옆에서 본 모양: 날 끝(0, 0) → 뒤 아래 → 뒤 위. 테이프 너비만큼 두껍게
    const s = new THREE.Shape()
    s.moveTo(0, 0); s.lineTo(WEDGE_L, 0); s.lineTo(WEDGE_L, WEDGE_H); s.lineTo(0.05, 0.012); s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.54, bevelEnabled: false })
    g.translate(0, 0, -0.27)
    return g
  }, [])
  const beltGeo = useMemo(() => {
    const pts = beltPoints(P.wheel, PUL_WHEEL, reelP, PUL_REEL).map(([a, b]) => new THREE.Vector3(a, b, PUL_Z))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 180, 0.017, 6, true)
  }, [reelP])

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -BOX_H, 0]} receiveShadow>
        <circleGeometry args={[4.5, 48]} />
        <meshStandardMaterial color="#eef1f6" />
      </mesh>
      {/* 상자 */}
      <mesh position={[0, -BOX_H / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[BOX_L, BOX_H, BOX_W]} />
        <meshStandardMaterial color={C.card} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[BOX_L, 0.02]} />
        <meshBasicMaterial color="#a8865a" />
      </mesh>
      {/* 아직 붙어 있는 테이프 */}
      <mesh geometry={left}><meshStandardMaterial color={C.amber} transparent opacity={0.85} side={THREE.DoubleSide} roughness={0.3} /></mesh>
      {tear && Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[peel + WEDGE_L + 0.08 + i * 0.12, 0.02 + (i % 3) * 0.03, (i % 2 ? 0.15 : -0.15)]} rotation={[i, i * 2, 0]}>
          <boxGeometry args={[0.08, 0.005, 0.06]} />
          <meshStandardMaterial color="#c9a46c" />
        </mesh>
      ))}
      {/* 벗겨진 테이프 */}
      {geo && <mesh geometry={geo}><meshStandardMaterial color={C.amber} transparent opacity={0.92} side={THREE.DoubleSide} roughness={0.3} /></mesh>}
      {/* 이음 띠(또는 앞 상자 테이프 꼬리)와 겹쳐 붙인 자리 */}
      {leadGeo && <mesh geometry={leadGeo}><meshStandardMaterial color={leadColor} side={THREE.DoubleSide} roughness={0.35} /></mesh>}
      {joinGeo && <mesh geometry={joinGeo}><meshStandardMaterial color="#c98a1e" side={THREE.DoubleSide} roughness={0.4} /></mesh>}
      <Label visible={labels && !!leadMid} position={leadMid ? [leadMid[0] - 0.05, leadMid[1] + 0.3, 0.5] : [0, 0, 0]}>{start === 'tail' ? '앞 상자 테이프 꼬리' : '이음 띠'}</Label>

      {/* 장치 */}
      <group position={[x, 0, 0]}>
        {/* 옆판 */}
        {[0.36, -0.36].map((z) => (
          <RoundedBox key={z} args={[2.4, 1.25, 0.04]} radius={0.12} position={[-0.135, 0.66, z]} castShadow>
            <meshPhysicalMaterial color={z > 0 ? '#e8f0fe' : '#ffffff'} transparent opacity={z > 0 && see ? 0.28 : 0.96} roughness={0.2} clearcoat={0.6} depthWrite={!(z > 0 && see)} />
          </RoundedBox>
        ))}
        {/* 쐐기: 날 끝이 미는 쪽을 보고 테이프 밑으로 파고든다 */}
        <group position={[P.wedge[0], 0.004, 0]} onClick={hit('wedge')}>
          <mesh geometry={wedgeGeo} castShadow>
            <meshStandardMaterial color={C.orange} roughness={0.55} emissive={em('wedge')} emissiveIntensity={0.6} />
          </mesh>
          {/* 바꿔 끼우는 쐐기를 옆판에 붙잡는 가로대 */}
          <mesh position={[WEDGE_L - 0.08, 0.065, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.8, 12]} />
            <meshStandardMaterial color={C.steel} metalness={0.3} roughness={0.4} />
          </mesh>
        </group>
        {/* 벗김 롤러 */}
        <group position={[P.roller[0], P.roller[1], 0]} onClick={hit('roller')}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[ROLLER_R, ROLLER_R, 0.56, 24]} />
            <meshStandardMaterial color="#5f6368" metalness={0.3} roughness={0.4} emissive={em('roller')} emissiveIntensity={0.6} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.8, 12]} />
            <meshStandardMaterial color={C.steel} metalness={0.3} roughness={0.4} />
          </mesh>
        </group>
        {/* 바퀴와 바퀴 쪽 풀리 */}
        <group position={[P.wheel[0], P.wheel[1], 0]} rotation={[0, 0, wheelA]} onClick={hit('wheel')}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[WHEEL_R, WHEEL_R, 0.5, 32]} />
            <meshStandardMaterial color="#3c4043" roughness={0.9} emissive={em('wheel')} emissiveIntensity={0.6} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, PUL_Z]}>
            <cylinderGeometry args={[PUL_WHEEL - 0.012, PUL_WHEEL - 0.012, 0.06, 32]} />
            <meshStandardMaterial color="#80868b" roughness={0.6} emissive={em('wheel')} emissiveIntensity={0.6} />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} rotation={[0, 0, (i * Math.PI) / 3]} position={[0, 0, PUL_Z + 0.032]}>
              <boxGeometry args={[PUL_WHEEL * 1.6, 0.035, 0.006]} />
              <meshStandardMaterial color="#dadce0" />
            </mesh>
          ))}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.8, 12]} />
            <meshStandardMaterial color={C.steel} metalness={0.3} roughness={0.4} />
          </mesh>
        </group>
        {/* 감개: 축 → 종이심(빼낼 수 있음) → 감긴 테이프. 앞쪽에 작은 풀리 */}
        <group position={[reelP[0], reelP[1], 0]} rotation={[0, 0, reelA]} onClick={hit('reel')}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.8, 12]} />
            <meshStandardMaterial color={C.steel} metalness={0.3} roughness={0.4} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.108, 0.108, 0.5, 24]} />
            <meshStandardMaterial color="#9aa0a6" roughness={0.6} />
          </mesh>
          {/* 종이심: 속이 빈 관. 잘린 끝은 조금 진하게 */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[REEL_R0, REEL_R0, 0.52, 40, 1, true]} />
            <meshStandardMaterial color="#e6d3ad" roughness={0.85} emissive={em('reel')} emissiveIntensity={0.6} />
          </mesh>
          {[0.26, -0.26].map((z) => (
            <mesh key={z} position={[0, 0, z]} rotation={[0, z > 0 ? 0 : Math.PI, 0]}>
              <ringGeometry args={[0.112, REEL_R0, 40]} />
              <meshStandardMaterial color="#c9ad7c" roughness={0.9} />
            </mesh>
          ))}
          {/* 테이프 끝을 끼우는 홈과, 도는 것이 보이게 하는 표시 */}
          <mesh position={[0, REEL_R0, 0]}>
            <boxGeometry args={[0.02, 0.004, 0.5]} />
            <meshStandardMaterial color="#8a6a3c" />
          </mesh>
          <mesh position={[0, 0.131, 0.2615]}>
            <boxGeometry args={[0.02, 0.038, 0.002]} />
            <meshStandardMaterial color="#8a6a3c" />
          </mesh>
          {wound + woundBefore(start) > 0.02 && (
            <>
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[reelR, reelR, TAPE_W, 40, 1, true]} />
                <meshStandardMaterial color={start === 'leader' && leadGeo ? leadColor : C.amber} roughness={0.3} transparent opacity={0.95} emissive={em('reel')} emissiveIntensity={0.6} />
              </mesh>
              {[0.241, -0.241].map((z) => (
                <mesh key={z} position={[0, 0, z]} rotation={[0, z > 0 ? 0 : Math.PI, 0]}>
                  <ringGeometry args={[REEL_R0, reelR, 40]} />
                  <meshStandardMaterial color="#e0a94a" roughness={0.4} />
                </mesh>
              ))}
            </>
          )}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, PUL_Z]}>
            <cylinderGeometry args={[PUL_REEL - 0.012, PUL_REEL - 0.012, 0.06, 24]} />
            <meshStandardMaterial color="#80868b" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, PUL_Z + 0.032]}>
            <boxGeometry args={[PUL_REEL * 1.5, 0.03, 0.006]} />
            <meshStandardMaterial color="#dadce0" />
          </mesh>
        </group>
        {/* 고무줄 벨트: 큰 풀리(바퀴)와 작은 풀리(감개)에 걸려 있다 */}
        <mesh geometry={beltGeo} onClick={hit('belt')}>
          <meshStandardMaterial color={C.green} roughness={0.7} emissive={em('belt')} emissiveIntensity={0.6} />
        </mesh>
        {/* 손잡이 */}
        <group onClick={hit('handle')}>
          <mesh position={[0.62, 1.42, 0]} rotation={[0, 0, -0.5]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 0.4, 12]} />
            <meshStandardMaterial color={C.steel} />
          </mesh>
          <RoundedBox args={[0.9, 0.2, 0.3]} radius={0.09} position={[0.95, 1.6, 0]} rotation={[0, 0, 0.15]} castShadow>
            <meshStandardMaterial color={C.orange} roughness={0.5} emissive={em('handle')} emissiveIntensity={0.5} />
          </RoundedBox>
        </group>
        <Label visible={labels} n={1} position={[P.wedge[0] + 0.2, -0.16, 0.7]}>쐐기</Label>
        <Label visible={labels} n={2} position={[P.wheel[0] + 0.3, -0.05, 0.7]}>구름 바퀴</Label>
        <Label visible={labels} n={3} position={[(P.wheel[0] + reelP[0]) / 2 + 0.05, (P.wheel[1] + reelP[1]) / 2 - 0.13, 0.7]}>고무줄 벨트</Label>
        <Label visible={labels} n={4} position={[reelP[0], reelP[1] + 0.38, 0.5]}>감개</Label>
        <Label visible={labels} n={5} position={[P.roller[0] - 0.28, P.roller[1] + 0.22, 0.7]}>벗김 롤러</Label>
        <Label visible={labels} n={6} position={[1.1, 1.92, 0]}>손잡이</Label>
      </group>
    </group>
  )
}

// clutch: 0 약함, 1 알맞음, 2 셈
export function useTapeSim() {
  const [d, setD] = useState(0)
  const [clutch, setClutch] = useState(1)
  const [playing, setPlaying] = useState(false)
  const max = 3.2
  const wound = clutch === 0 ? d * 0.55 : d
  const slack = clutch === 0 ? d - wound : 0
  const tear = clutch === 2 && d > 0.3
  return { d, setD, clutch, setClutch, playing, setPlaying, max, wound, slack, tear }
}

export function TapeDriver({ sim }) {
  const acc = useRef(0)
  useFrame((_, dt) => {
    if (!sim.playing) return
    acc.current += dt
    const nd = Math.min(sim.max, sim.d + dt * 0.45)
    if (acc.current > 0.03) { acc.current = 0; sim.setD(nd); if (nd >= sim.max) sim.setPlaying(false) }
  })
  return null
}
