import { useState } from 'react'

// 테이프 감개 4차시 화면 실험: 화면 속 자로 길이를 잰다.
// band = 빗면에서 끌 때 고무줄 길이, circ = 병뚜껑·휴지심 둘레(실로 감아 펴기 / 한 바퀴 굴리기)
// 값은 예시이고 다시 할 때마다 조금씩 달라진다. 학생은 숫자를 받지 않고 자의 눈금을 읽는다.
const PX = 26 // 1 cm = 26
const X0 = 25, W = 14 // 자의 0 위치, 자 길이(cm). 좁은 칸(태블릿 왼쪽 단)에도 다 들어가게 잡았다
const RY = 166 // 자 윗변
const cmx = (cm) => X0 + cm * PX
const r1 = (v) => Math.round(v * 10) / 10
const jit = (a) => r1((Math.random() - 0.5) * 2 * a)

function Ruler() {
  return (
    <g>
      <rect x={X0 - 12} y={RY} width={W * PX + 24} height="56" rx="6" fill="#fff8e1" stroke="#e0b25c" strokeWidth="2" />
      {Array.from({ length: W * 10 + 1 }, (_, i) => i).map((i) => {
        const big = i % 10 === 0, mid = i % 5 === 0
        return <line key={i} x1={X0 + i * (PX / 10)} x2={X0 + i * (PX / 10)} y1={RY} y2={RY + (big ? 22 : mid ? 15 : 9)} stroke="#5f6368" strokeWidth={big ? 1.8 : 1} />
      })}
      {Array.from({ length: W + 1 }, (_, i) => i).map((i) => <text key={i} x={cmx(i)} y={RY + 42} textAnchor="middle" className="vl-tick">{i}</text>)}
      <text x={cmx(W) + 2} y={RY + 54} textAnchor="end" className="vl-unit">cm</text>
    </g>
  )
}

// 고무줄: 원래 길이 6 cm쯤, 판자가 짧을수록(가파를수록) 많이 늘어난다
const BAND0 = 6.0
const STRETCH = { 20: 5.2, 30: 3.9, 40: 3.2 }

function Band() {
  const [board, setBoard] = useState(0) // 0 = 당기지 않음
  const [len, setLen] = useState(BAND0)
  const [show, setShow] = useState(false)
  const pick = (b) => { setBoard(b); setLen(b ? r1(BAND0 + STRETCH[b] + jit(0.25)) : BAND0); setShow(false) }
  const x1 = cmx(len)
  return (
    <>
      <div className="vlab-scroll"><svg className="vlab-pic wide" viewBox="0 0 420 232" role="img" aria-label={`화면 자. ${board ? `판자 ${board} cm 빗면에서 끌 때` : '당기지 않은'} 고무줄 길이 ${len.toFixed(1)} cm`}>
        <text x="210" y="22" textAnchor="middle" className="vl-cap">{board ? `판자 ${board} cm 빗면에서 필통을 끄는 중` : '당기지 않은 고무줄'}</text>
        {/* 고무줄(고리)과 양 끝 표시 */}
        <path d={`M${cmx(0)} 104 C${cmx(0) + 12} ${board ? 96 : 88}, ${x1 - 12} ${board ? 96 : 88}, ${x1} 104 C${x1 - 12} ${board ? 112 : 120}, ${cmx(0) + 12} ${board ? 112 : 120}, ${cmx(0)} 104 Z`} fill="none" stroke="#bf5600" strokeWidth={board ? 3 : 4.5} />
        <circle cx={cmx(0)} cy="104" r="6" fill="#5f6368" />
        <text x={cmx(0)} y="82" textAnchor="middle" className="vl-unit">손가락</text>
        <rect x={x1} y="86" width="58" height="36" rx="8" fill="#d3e3fd" stroke="#0b57d0" strokeWidth="2" />
        <text x={x1 + 29} y="109" textAnchor="middle" className="vl-unit">필통</text>
        <line x1={cmx(0)} x2={cmx(0)} y1="112" y2={RY} stroke="#5f6368" strokeDasharray="3 3" />
        <line x1={x1} x2={x1} y1="122" y2={RY} stroke="#b3261e" strokeWidth="2" strokeDasharray="3 3" />
        <Ruler />
      </svg></div>
      <div className="vlab-ctrl">
        <div className="vlab-group" role="group" aria-label="고무줄 길이 재기">
          <b>고르기</b>
          <button type="button" className="btn small tone" aria-pressed={board === 0} onClick={() => pick(0)}>원래 길이</button>
          {[20, 30, 40].map((b) => <button key={b} type="button" className="btn small tone" aria-pressed={board === b} onClick={() => pick(b)}>판자 {b} cm</button>)}
          <button type="button" className="btn small ghost" disabled={!board} onClick={() => pick(board)}>다시 끌기</button>
        </div>
      </div>
      <p className="vlab-msg" role="status">
        {board ? '빨간 점선이 닿은 눈금을 읽어 종이에 적어요. 늘어난 길이 = 당길 때 길이 − 원래 길이.' : '빨간 점선이 닿은 눈금이 고무줄의 원래 길이예요. 종이에 적어요.'}
        {show && <b className="nv"> 지금 길이는 {len.toFixed(1)} cm예요.</b>}
      </p>
      <button type="button" className="btn small ghost" onClick={() => setShow(!show)} aria-pressed={show}>{show ? '값 가리기' : '값 확인'}</button>
    </>
  )
}

// 둘레: 병뚜껑 지름 3.0 cm, 휴지심 지름 4.0 cm
const THINGS = { cap: ['병뚜껑', 3.0], roll: ['휴지심', 4.0] }

function Circ() {
  const [thing, setThing] = useState('cap')
  const [how, setHow] = useState('string') // string 실로 감아 펴기 / roll 한 바퀴 굴리기
  const [t, setT] = useState(0) // 굴린 정도(0~1)
  const [err, setErr] = useState(0)
  const [show, setShow] = useState(false)
  const d = THINGS[thing][1], C = Math.PI * d
  const len = r1(C + err)
  const set = (th, h) => { setThing(th); setHow(h); setT(0); setErr(h === 'string' ? jit(0.2) : jit(0.1)); setShow(false) }
  const R = (d / 2) * PX, cx = cmx(len * t), cy = RY - R
  const ang = t * Math.PI * 2
  const done = how === 'string' || t >= 0.999
  return (
    <>
      <div className="vlab-scroll"><svg className="vlab-pic wide" viewBox="0 0 420 232" role="img" aria-label={`화면 자. ${THINGS[thing][0]} ${how === 'string' ? '둘레에 감았던 실을 편 길이' : '를 한 바퀴 굴린 거리'} ${done ? len.toFixed(1) + ' cm' : '아직 굴리는 중'}`}>
        <text x="210" y="22" textAnchor="middle" className="vl-cap">{THINGS[thing][0]}: {how === 'string' ? '한 바퀴 감았던 실을 폈어요' : '점이 다시 바닥에 닿을 때까지 굴려요'}</text>
        {how === 'string' ? (
          <g>
            <circle cx="356" cy="86" r={R * 0.8} fill="#e8eaed" stroke="#5f6368" strokeWidth="2" />
            <circle cx="356" cy="86" r={R * 0.8 + 3} fill="none" stroke="#b3261e" strokeWidth="2" strokeDasharray="5 4" />
            <line x1={cmx(0)} x2={cmx(len)} y1={RY - 10} y2={RY - 10} stroke="#b3261e" strokeWidth="3.5" strokeLinecap="round" />
            <line x1={cmx(0)} x2={cmx(0)} y1={RY - 22} y2={RY} stroke="#5f6368" strokeDasharray="3 3" />
            <line x1={cmx(len)} x2={cmx(len)} y1={RY - 22} y2={RY} stroke="#b3261e" strokeWidth="2" strokeDasharray="3 3" />
          </g>
        ) : (
          <g>
            <line x1={cmx(0)} x2={cmx(0)} y1={RY - 2 * R - 8} y2={RY} stroke="#5f6368" strokeDasharray="3 3" />
            <circle cx={cx} cy={cy} r={R} fill="#e8eaed" stroke="#5f6368" strokeWidth="2" />
            <line x1={cx} y1={cy} x2={cx - Math.sin(ang) * R} y2={cy + Math.cos(ang) * R} stroke="#9aa0a6" strokeWidth="1.5" />
            <circle cx={cx - Math.sin(ang) * R * 0.94} cy={cy + Math.cos(ang) * R * 0.94} r="5" fill="#b3261e" />
            {done && <line x1={cx} x2={cx} y1={RY - 14} y2={RY} stroke="#b3261e" strokeWidth="2" strokeDasharray="3 3" />}
          </g>
        )}
        <Ruler />
      </svg></div>
      <div className="vlab-ctrl">
        <div className="vlab-group" role="group" aria-label="잴 물건">
          <b>물건</b>
          {Object.keys(THINGS).map((k) => <button key={k} type="button" className="btn small tone" aria-pressed={thing === k} onClick={() => set(k, how)}>{THINGS[k][0]}</button>)}
        </div>
        <div className="vlab-group" role="group" aria-label="재는 방법">
          <b>방법</b>
          <button type="button" className="btn small tone" aria-pressed={how === 'string'} onClick={() => set(thing, 'string')}>실로 감아 펴기</button>
          <button type="button" className="btn small tone" aria-pressed={how === 'roll'} onClick={() => set(thing, 'roll')}>한 바퀴 굴리기</button>
        </div>
        {how === 'roll' && (
          <label className="vlab-group vlab-slide">
            <b>굴리기</b>
            <input type="range" min="0" max="1" step="0.01" value={t} onChange={(e) => setT(Number(e.target.value))} aria-label="굴리기" aria-valuetext={t >= 0.999 ? '한 바퀴를 다 굴렸어요' : `${Math.round(t * 100)}% 굴렸어요`} />
          </label>
        )}
      </div>
      <p className="vlab-msg" role="status">
        {how === 'string' ? '실의 오른쪽 끝(빨간 점선)이 닿은 눈금을 읽어 종이에 적어요.' : done ? '빨간 점이 다시 바닥에 닿았어요. 그곳의 눈금을 읽어 종이에 적어요.' : '막대를 끝까지 밀어 빨간 점이 다시 바닥에 닿게 해요.'}
        {show && done && <b className="nv"> 지금 길이는 {len.toFixed(1)} cm예요.</b>}
      </p>
      <button type="button" className="btn small ghost" onClick={() => setShow(!show)} aria-pressed={show} disabled={!done}>{show ? '값 가리기' : '값 확인'}</button>
    </>
  )
}

export function RulerLab({ mode }) {
  return (
    <div className="vlab">
      {mode === 'circ' ? <Circ /> : <Band />}
      <p className="small muted">화면 자의 값은 예시예요. 진짜 고무줄과 병뚜껑으로 재면 다르게 나와요.</p>
    </div>
  )
}
