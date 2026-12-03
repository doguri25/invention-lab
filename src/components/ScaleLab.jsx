import { useState } from 'react'

// 2차시 화면 실험 1: 화면 속 저울과 계량컵으로 물 100 mL의 무게를 잰다.
// 익히는 것: 영점 맞추기(컵 무게 빼기), 눈금 읽기, 세 번 재기. 값은 예시이고 잴 때마다 조금씩 달라진다.
const CUP = 3.4 // 빈 종이컵의 무게(g)
const r1 = (v) => Math.round(v * 10) / 10
const f1 = (v) => (Object.is(r1(v), -0) ? 0 : r1(v)).toFixed(1)

// 계량컵 그림: 0~120 mL
const BX = 30, BW = 76, BY0 = 236, BH = 168 // 바닥 y, 120 mL까지의 높이
const yOf = (ml) => BY0 - (Math.min(ml, 126) / 120) * BH
// 큰 눈금(눈높이에서 본 모습): 90~110 mL
const ZX = 130, ZW = 66, ZY0 = 226, ZH = 150
const zy = (ml) => ZY0 - ((ml - 90) / 20) * ZH

export function ScaleLab({ data = {}, onFill, rowId = 'vw100', cols = 3 }) {
  const [cup, setCup] = useState(false) // 종이컵이 저울 위에 있는지
  const [zero, setZero] = useState(0) // 0을 맞춘 무게
  const [ml, setMl] = useState(0) // 계량컵 속 물
  const [inCup, setInCup] = useState(0) // 종이컵 속 물(g)
  const [wet, setWet] = useState(0) // 컵을 비운 뒤 남은 물방울(g)
  const [got, setGot] = useState(null) // 바르게 재서 읽은 값
  const [msg, setMsg] = useState(['', '아무것도 없을 때 저울이 0.0 g인지 보고, 빈 컵을 올려요.'])

  const gross = cup ? CUP + wet + inCup : 0
  const shown = gross - zero
  const next = Array.from({ length: cols }, (_, j) => j).find((j) => (data[`${rowId}_${j}`] ?? '') === '')
  const say = (tone, text) => setMsg([tone, text])

  const putCup = () => { setCup(true); say('', `컵 무게 ${f1(CUP)} g이 나왔어요. 「0 맞추기」를 눌러 컵 무게를 빼요.`) }
  const tare = () => {
    setZero(gross)
    say(cup ? 'ok' : '', cup ? '0.0 g이 됐어요. 이제 컵에 더한 물의 무게만 나와요.' : '저울이 0.0 g이에요. 빈 컵을 올려요.')
  }
  const fill = (n) => { setMl((v) => Math.max(0, Math.min(126, v + n))); setGot(null) }
  const pour = () => {
    if (!cup) return say('no', '먼저 빈 컵을 저울에 올려요.')
    if (ml <= 0) return say('no', '계량컵에 물을 먼저 받아요.')
    // 계량컵 벽에 물방울이 조금 남고(0.1~0.5 g), 눈금 읽기에도 작은 오차가 있다
    const g = ml * 0.998 - (0.1 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.6
    const tared = Math.abs(zero - (CUP + wet)) < 0.05
    const reading = r1(CUP + wet + inCup + g - zero)
    setInCup(inCup + g); setMl(0)
    if (!tared) { setGot(null); return say('no', `${f1(reading)} g이 나왔어요. 0을 맞추지 않아서 컵 무게나 남은 물방울까지 함께 쟀어요. 컵을 비우고 「0 맞추기」부터 다시 해요.`) }
    if (inCup > 0.05) { setGot(null); return say('no', '컵에 물이 남아 있는데 또 부었어요. 컵을 비우고 다시 해요.') }
    if (ml < 97 || ml > 103) { setGot(null); return say('no', `${f1(reading)} g이 나왔어요. 계량컵 물이 100 눈금과 달랐어요. 컵을 비우고 큰 눈금을 보며 다시 맞춰요.`) }
    setGot(reading)
    say('ok', `저울 숫자는 ${f1(reading)} g이에요. 기록표에 옮기고, 컵을 비워 세 번 재요.`)
  }
  const empty = () => {
    if (!cup) return
    const w = inCup > 0 ? r1(0.1 + Math.random() * 0.3) : wet
    setInCup(0); setWet(w); setGot(null)
    say('', inCup > 0 ? '컵을 비웠어요. 물방울이 남아서 0.0 g이 아닐 수 있어요. 「0 맞추기」를 다시 눌러요.' : '컵이 비어 있어요.')
  }
  const reset = () => { setCup(false); setZero(0); setMl(0); setInCup(0); setWet(0); setGot(null); say('', '처음으로 돌아왔어요. 저울이 0.0 g인지 보고, 빈 컵을 올려요.') }
  const move = () => { if (got === null || next === undefined) return; onFill(`${rowId}_${next}`, f1(got)); setGot(null); say('ok', `기록표 ${next + 1}번 칸에 적었어요.${next + 1 < cols ? ' 컵을 비우고 한 번 더 재요.' : ' 세 번을 다 쟀어요. 평균을 확인해요.'}`) }

  const wy = yOf(ml)
  const cupWater = Math.min(1, inCup / 110)
  return (
    <div className="vlab">
      <div className="vlab-scroll"><svg className="vlab-pic" viewBox="0 0 426 270" role="img" aria-label={`화면 저울. 계량컵에 물 ${Math.round(ml)} mL, 저울에 ${cup ? '종이컵이 있고' : '아무것도 없고'} 숫자는 ${f1(shown)} g`}>
        {/* 계량컵 */}
        <text x={BX + BW / 2} y="30" textAnchor="middle" className="vl-cap">계량컵</text>
        {ml > 0 && <rect x={BX + 2} y={wy} width={BW - 4} height={BY0 - wy} fill="#a8c7fa" />}
        <path d={`M${BX} ${BY0 - BH - 12} V${BY0} H${BX + BW} V${BY0 - BH - 12}`} fill="none" stroke="#5f6368" strokeWidth="3" strokeLinejoin="round" />
        {Array.from({ length: 13 }, (_, i) => i * 10).map((v) => (
          <g key={v}>
            {v > 0 && <line x1={BX + BW - (v % 20 === 0 ? 26 : 14)} x2={BX + BW} y1={yOf(v)} y2={yOf(v)} stroke="#5f6368" strokeWidth={v === 100 ? 2.6 : 1.4} />}
            {v > 0 && v % 20 === 0 && <text x={BX + BW - 30} y={yOf(v) + 5} textAnchor="end" className={'vl-tick' + (v === 100 ? ' key' : '')}>{v}</text>}
          </g>
        ))}
        <text x={BX + BW / 2} y={BY0 + 22} textAnchor="middle" className="vl-unit">mL</text>

        {/* 큰 눈금: 100 mL 가까이를 눈높이에서 크게 본 모습 */}
        <text x={ZX + ZW / 2} y="30" textAnchor="middle" className="vl-cap">큰 눈금</text>
        <rect x={ZX} y={ZY0 - ZH - 8} width={ZW} height={ZH + 16} rx="10" fill="#fff" stroke="#dadce0" strokeWidth="2" />
        <clipPath id="vl-zoom"><rect x={ZX + 2} y={ZY0 - ZH - 6} width={ZW - 4} height={ZH + 12} rx="8" /></clipPath>
        {ml > 90 && <rect clipPath="url(#vl-zoom)" x={ZX} y={zy(Math.min(ml, 111))} width={ZW} height={ZY0 + 10 - zy(Math.min(ml, 111))} fill="#a8c7fa" />}
        {Array.from({ length: 21 }, (_, i) => 90 + i).map((v) => (
          <line key={v} x1={ZX + ZW - (v % 10 === 0 ? 34 : v % 5 === 0 ? 24 : 14)} x2={ZX + ZW} y1={zy(v)} y2={zy(v)} stroke={v === 100 ? '#b3261e' : '#5f6368'} strokeWidth={v === 100 ? 3 : v % 5 === 0 ? 1.8 : 1} />
        ))}
        {[90, 100, 110].map((v) => <text key={v} x={ZX + 8} y={zy(v) + 5} className={'vl-tick' + (v === 100 ? ' key' : '')}>{v}</text>)}
        {ml > 90 && ml <= 111 && <line x1={ZX} x2={ZX + ZW} y1={zy(ml)} y2={zy(ml)} stroke="#0b57d0" strokeWidth="3" />}
        <text x={ZX + ZW / 2} y={ZY0 + 30} textAnchor="middle" className="vl-unit">{ml > 111 ? '110보다 많아요' : ml > 90 ? '물 높이를 봐요' : '90보다 적어요'}</text>
        <path d={`M${BX + BW + 4} ${yOf(100)} L${ZX - 4} ${zy(100)}`} stroke="#b3261e" strokeWidth="1.5" strokeDasharray="4 4" fill="none" />

        {/* 저울 */}
        <g transform="translate(-106 0)">
        <text x="420" y="30" textAnchor="middle" className="vl-cap">전자저울</text>
        {cup && (
          <g>
            {cupWater > 0 && <path d={`M${381 + 9 * (1 - cupWater)} ${166 - 62 * cupWater} L${459 - 9 * (1 - cupWater)} ${166 - 62 * cupWater} L450 166 L390 166 Z`} fill="#a8c7fa" />}
            <path d="M378 92 L390 168 H450 L462 92 Z" fill="none" stroke="#5f6368" strokeWidth="3" strokeLinejoin="round" />
            <path d="M374 92 H466" stroke="#5f6368" strokeWidth="4" strokeLinecap="round" />
          </g>
        )}
        <rect x="336" y="168" width="168" height="12" rx="6" fill="#bdc1c6" />
        <rect x="350" y="180" width="140" height="10" fill="#9aa0a6" />
        <rect x="322" y="190" width="196" height="62" rx="14" fill="#e8eaed" stroke="#bdc1c6" strokeWidth="2" />
        <rect x="340" y="202" width="118" height="38" rx="8" fill="#1f1f1f" />
        <text x="450" y="230" textAnchor="end" className="vl-lcd">{f1(shown)} g</text>
        <circle cx="488" cy="221" r="15" fill="#fff" stroke="#bdc1c6" strokeWidth="2" />
        <text x="488" y="227" textAnchor="middle" className="vl-zero">0</text>
        </g>
      </svg></div>

      <div className="vlab-ctrl">
        <div className="vlab-group" role="group" aria-label="계량컵">
          <b>계량컵</b>
          <button type="button" className="btn small tone" onClick={() => fill(20)}>물 20 mL</button>
          <button type="button" className="btn small tone" onClick={() => fill(5)}>5 mL</button>
          <button type="button" className="btn small tone" onClick={() => fill(1)}>1 mL</button>
          <button type="button" className="btn small ghost" onClick={() => fill(-1)} disabled={ml <= 0}>1 mL 덜기</button>
          <button type="button" className="btn small" onClick={pour}>종이컵에 붓기</button>
        </div>
        <div className="vlab-group" role="group" aria-label="저울">
          <b>저울</b>
          <button type="button" className="btn small tone" onClick={putCup} disabled={cup}>빈 컵 올리기</button>
          <button type="button" className="btn small" onClick={tare}>0 맞추기</button>
          <button type="button" className="btn small ghost" onClick={empty} disabled={!cup}>컵 비우기</button>
          <button type="button" className="btn small ghost" onClick={reset}>처음부터</button>
        </div>
      </div>
      <p className={'vlab-msg ' + msg[0]} role="status">{msg[1]}</p>
      {got !== null && (
        <button type="button" className="btn" onClick={move} disabled={next === undefined}>
          {next === undefined ? '기록표가 다 찼어요' : `${f1(got)} g을 기록표 ${next + 1}번 칸에 옮기기`}
        </button>
      )}
      <p className="small muted">화면 저울의 값은 예시예요. 진짜 저울로 재면 조금 다르게 나올 수 있어요.</p>
    </div>
  )
}
