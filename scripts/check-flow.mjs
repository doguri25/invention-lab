// 지도안 40분 흐름과 학생 화면 순서가 맞는지 점검
import { existsSync } from 'node:fs'
const R = new URL('../src/data/', import.meta.url).pathname
const PUB = new URL('../public', import.meta.url).pathname
const { SESSIONS } = await import(R + 'content.js')
const { TEACH, pick } = await import(R + 'guide.js')
const { blockName, sequence } = await import(R + 'blocks.js')
const strip = (x) => x.replace(/[ ⁠]/g, (c) => (c === ' ' ? ' ' : ''))
let bad = 0
// 배우는 방법이 둘인 차시는 화면 실험 판도 함께 본다
const ALL = (w) => SESSIONS[w].flatMap((s) => (s.screen ? [s, s.screen] : [s]))
for (const w of ['rain', 'tape']) for (const s of ALL(w)) {
  const seq = sequence(s), names = seq.map((t) => strip(blockName(t, s)))
  if (s.way === 'screen' && seq.some((t) => ['steps', 'steps2', 'hand'].includes(t))) { console.log(`SCREEN ${w} ${s.n}차시: 화면 실험 판에 도구가 필요한 토막이 있음`); bad++ }
  const T = s.way === 'screen' ? { ...TEACH[s.n], ...TEACH[s.n].screen } : TEACH[s.n]
  const rows = pick(T.flow, w)
  let ptr = 0; const used = new Set(); let prevEnd = 0
  for (const r of rows) {
    const [a, b] = r[0].replace('분', '').split('~').map(Number)
    if (a !== prevEnd) { console.log(`TIME ${w} ${s.n}: ${r[0]} (앞 줄 끝 ${prevEnd})`); bad++ }
    prevEnd = b
    for (const nm of strip(r[3]).split(', ')) {
      let i = names.findIndex((x, k) => k >= ptr && (x === nm || x.startsWith(nm + '.')))
      if (i < 0) { console.log(`ORDER ${w} ${s.n}차시 ${r[0]}: 「${nm}」가 학생 화면에서 앞 순서이거나 없음 → 화면 순서: ${names.join(' > ')}`); bad++; continue }
      ptr = i; used.add(i)
    }
  }
  if (prevEnd !== 40) { console.log(`TIME ${w} ${s.n}: 40분에 끝나지 않음`); bad++ }
  seq.forEach((t, i) => { if (!used.has(i) && !['create', 'more', 'mission'].includes(t)) { console.log(`UNUSED ${w} ${s.n}차시: 학생 화면 「${names[i]}」가 지도안 흐름에 없음`); bad++ } })
  // 예상하기의 답이 그 앞 카드에 미리 나오는지
  const p = s.lab && s.lab.predict
  if (p && s.order.indexOf('learn') < s.order.indexOf('predict')) for (const c of s.learn) if (strip(c.d + (c.ex || '')).includes(strip(p.answer).replace('약 ', '')) && !p.options.every((o) => strip(c.d + (c.ex || '')).includes(strip(o).replace('약 ', '')))) { console.log(`SPOIL ${w} ${s.n}차시: 알아 두기 「${c.t}」에 예상하기 답(${p.answer})이 보임`); bad++ }
  // 겹치는 질문
  const qs = [p && p.q, ...(s.think || []).map((t) => t.q), ...s.quiz.map((q) => q.q)].filter(Boolean).map(strip)
  qs.forEach((q, i) => qs.forEach((q2, j) => { if (i < j && q === q2) { console.log(`DUP ${w} ${s.n}차시: "${q}"`); bad++ } }))
  // 생각해요 id가 겹치지 않는지
  const ids = (s.think || []).map((x) => x.id)
  if (new Set(ids).size !== ids.length) { console.log(`ID ${w} ${s.n}: 겹치는 id`); bad++ }
  // 그림 파일: 실험 순서와 장치 그림이 public 아래에 실제로 있는지
  for (const k of ['steps', 'steps2', 'hand', 'v1', 'v2']) {
    const blk = s[k]; if (!blk) continue
    const imgs = [...(blk.items || []).map((it) => (it[0].startsWith('/') ? it[0] : `/steps/${it[0]}.svg`)), ...(blk.fig ? [blk.fig[0]] : [])]
    for (const src of imgs) if (!existsSync(PUB + src)) { console.log(`IMG ${w} ${s.n}차시: ${src} 파일이 없음`); bad++ }
  }
  for (const c of [...(s.learn || []), ...(s.why || [])]) if (c.img && !existsSync(PUB + c.img)) { console.log(`IMG ${w} ${s.n}차시: ${c.img} 파일이 없음`); bad++ }
}
console.log(bad ? `문제 ${bad}개` : '지도안 흐름과 학생 화면 순서가 모두 맞음(12개 차시와 화면 실험 판 8개)')
if (bad) process.exitCode = 1
