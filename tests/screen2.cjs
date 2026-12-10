// 화면으로 배우기 점검: 2~5차시 고르기, 화면 저울, 화면 자, 숫자 기록표가 없는지, 교사 지도안
const { chromium } = require('playwright')
const BASE = 'http://localhost:4173/'
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const SHOT = process.env.SHOT_DIR

;(async () => {
  const browser = await chromium.launch({ args: ARGS })
  const errs = []
  const mk = async (work, vp) => {
    const state = { records: {} }
    const ctx = await browser.newContext({ viewport: vp })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errs.push(e.message))
    await page.route('**/rest/v1/rpc/**', async (route) => {
      const fn = route.request().url().split('/').pop()
      const body = JSON.parse(route.request().postData() || '{}')
      const j = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) })
      if (fn === 'inv_join') return j({ id: 'x', name: body.p_name, work: body.p_work })
      if (fn === 'inv_load') return j({ student: { id: 'x', name: body.p_name, work }, records: state.records, feedback: {} })
      if (fn === 'inv_save') { state.records[body.p_key] = body.p_data; return j({ at: new Date().toISOString() }) }
      if (fn === 'inv_t_overview') return j([])
      return j({ ok: true })
    })
    await page.goto(BASE)
    await page.click(`[role=radio] >> nth=${work === 'rain' ? 0 : 1}`)
    await page.fill('input[maxlength="20"]', '김하늘'); await page.fill('input[type=password]', '1234')
    await page.click('button[type=submit]'); await page.waitForSelector('text=탐구 지도')
    return { ctx, page, state }
  }
  const closeHelp = async (page) => { const b = page.locator('.lab-help .btn'); if (await b.count()) await b.first().click() }
  const shot = async (page, name, sel) => { if (!SHOT) return; if (sel) await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(350); await page.screenshot({ path: `${SHOT}/${name}.png` }) }
  const toScreen = async (page, n) => {
    await page.goto(BASE + '#/s/' + n); await page.waitForSelector('.way-pick'); await closeHelp(page)
    await page.getByRole('button', { name: '화면으로 배우기', exact: true }).click(); await page.waitForTimeout(350)
  }
  const names = (page) => page.locator('.flow section h2').allInnerTexts()

  // ── 빗물 덮개 학생
  const R = await mk('rain', { width: 1180, height: 820 })
  const page = R.page
  await page.goto(BASE + '#/s/2'); await page.waitForSelector('.way-pick'); await closeHelp(page)
  ok(await page.locator('#b-steps').count() === 1 && await page.locator('#b-v1').count() === 0, '2차시: 처음에는 실험으로 배우는 기존 판')
  ok(await page.locator('table.rec').count() === 0 && await page.locator('#b-record').count() === 0, '2차시 기존 판: 숫자 기록표가 없음')
  ok((await page.locator('#b-steps .paper-note').innerText()).includes('1번, 2번, 3번, 평균'), '2차시 기존 판: 종이에 적을 칸을 알려 줌')
  await page.getByRole('button', { name: '화면으로 배우기', exact: true }).click(); await page.waitForSelector('#b-v1')
  ok(await page.locator('#b-steps').count() === 0 && await page.locator('table.rec').count() === 0, '2차시 화면 판: 도구가 필요한 실험과 기록표가 없음')
  ok(!(await page.locator('#b-mission .tools').innerText()).includes('저울'), '2차시 화면 판: 준비물에 저울이 없음')
  await shot(page, 's2_top')

  // 화면 저울
  const V = page.locator('#b-v1 .vlab')
  const btn = (n) => V.getByRole('button', { name: n, exact: true })
  const lcd = async () => parseFloat(await V.locator('.vl-lcd').textContent())
  ok(await lcd() === 0, '화면 저울: 아무것도 없을 때 0.0 g')
  await btn('빈 컵 올리기').click()
  ok(await lcd() === 3.4, '화면 저울: 빈 컵을 올리면 3.4 g')
  for (let i = 0; i < 5; i++) await btn('물 20 mL').click()
  await btn('종이컵에 붓기').click(); await page.waitForTimeout(150)
  const wrong = await lcd()
  ok(wrong > 102 && wrong < 105 && await V.locator('.vlab-msg.no').count() === 1, `화면 저울: 0을 맞추지 않으면 컵 무게까지 나오고(${wrong} g) 빨간 안내`)
  const vals = []
  for (let k = 0; k < 3; k++) {
    await btn('컵 비우기').click(); await btn('0 맞추기').click()
    for (let i = 0; i < 5; i++) await btn('물 20 mL').click()
    await btn('종이컵에 붓기').click(); await page.waitForTimeout(120)
    vals.push(await lcd())
  }
  ok(vals.every((v) => v > 98.5 && v < 101) && new Set(vals).size > 1, `화면 저울: 물 100 mL가 100 g쯤, 잴 때마다 조금 다름(${vals.join(', ')})`)
  ok(await V.locator('.vlab-msg.ok').count() === 1 && await V.getByRole('button', { name: /기록표/ }).count() === 0, '화면 저울: 바르게 재면 초록 안내가 나오고, 기록표에 옮기는 단추는 없음')
  ok((await page.locator('#b-v1 .paper-note').innerText()).includes('종이에 적어요'), '화면 실험 1: 종이에 적을 것을 알려 줌')
  await shot(page, 's2_scale', '#b-v1 .vlab')
  await page.locator('#b-lab textarea').fill('털실이 더 많이 들었어요'); await page.waitForTimeout(1500)
  ok(R.state.records.s2.way === 'screen' && R.state.records.s2.observe === '털실이 더 많이 들었어요', '고른 방법과 적은 글이 저장됨')
  ok(Object.keys(R.state.records.s2).every((k) => !/^v?(w100|base|changed)/.test(k)), '숫자 기록은 저장되지 않음')

  // 3·4·5차시(빗물)
  for (const [n, word] of [[3, '쟁반'], [4, '자석'], [5, '세 병']]) {
    await toScreen(page, n)
    const h = await names(page)
    console.log(`   빗물 ${n}차시: ` + h.join(' → '))
    ok(h.some((x) => x.startsWith('화면 실험') && x.includes(word)), `빗물 ${n}차시: 화면 실험 구역이 나옴`)
    ok(await page.locator('#b-steps').count() === 0 && await page.locator('table.rec').count() === 0, `빗물 ${n}차시: 도구가 필요한 실험과 기록표가 없음`)
    ok((await page.locator('#b-lab .paper-note').innerText()).includes('종이에 적어요'), `빗물 ${n}차시: 종이에 적을 것을 알려 줌`)
    ok(!/저울|분무기|자석|페트병/.test(await page.locator('#b-mission .tools').innerText()), `빗물 ${n}차시: 준비물에 실험 도구가 없음`)
    if (n === 4) {
      await shot(page, 'r4_lab', '#b-lab')
      // 자석 실험: 매달린 와셔와 컵(5 g)보다 약한 힘은 잴 수 없다고 알려 주는지
      const L = page.locator('aside.lab'); await closeHelp(page)
      await L.getByRole('button', { name: '5장', exact: true }).click(); await page.waitForTimeout(300)
      ok((await L.locator('.state').innerText()).includes('종이를 줄여요') && await L.locator('.lab-top .glass').count() === 0, '빗물 4차시 화면 실험: 종이 5장은 물을 넣기도 전에 떨어지고 기록으로 남지 않음')
      await L.getByRole('button', { name: '3장', exact: true }).click()
      for (let i = 0; i < 60 && !(await L.getByRole('button', { name: '몇 방울(0.2 g)' }).isDisabled()); i++) await L.getByRole('button', { name: '몇 방울(0.2 g)' }).click()
      const g3 = parseFloat((await L.locator('.state').innerText()).replace(/[^0-9.]/g, ''))
      ok(g3 > 7.5 && g3 < 9.6, `빗물 4차시 화면 실험: 종이 3장에서 ${g3} g(목표 7.5 g 가까이)`)
    }
    if (n === 5) {
      // 물 빼기: 구멍을 꼭 두 배로 견줄 수 있는지(1.0과 2.0 mm), 뚜껑 없는 병
      const opts = await page.locator('aside.lab select').first().locator('option').allInnerTexts()
      ok(['0.5', '1.0', '2.0'].every((v) => opts.some((o) => o.startsWith(v))), '빗물 5차시 화면 실험: 구멍 0.5·1.0·2.0 mm를 고를 수 있음(두 배 견주기)')
    }
  }
  await page.goto(BASE + '#/s/3'); await page.waitForSelector('#b-recall')
  ok(await page.locator('#b-recall .recall-num').count() === 0, '지난 시간 돌아보기에 평균 칸이 없음')
  await page.goto(BASE + '#/journal'); await page.waitForTimeout(500)
  await R.ctx.close()

  // ── 테이프 감개 학생
  const T = await mk('tape', { width: 1180, height: 820 })
  const tp = T.page
  await tp.goto(BASE + '#/s/3'); await tp.waitForSelector('.way-pick'); await closeHelp(tp)
  ok(await tp.locator('#b-hand').count() === 1 && await tp.locator('#b-hand button.pick').count() === 0 && (await tp.locator('#b-hand .paper-note').innerText()).includes('끊겼나요'), '테이프 3차시 기존 판: 손으로 벗겨 보기는 종이에 표시')
  await toScreen(tp, 3)
  ok(await tp.locator('#b-hand').count() === 0 && (await names(tp)).some((x) => x.startsWith('화면 실험') && x.includes('각도')), '테이프 3차시 화면 판: 화면 실험만 나옴')
  await toScreen(tp, 5)
  ok((await names(tp)).some((x) => x.startsWith('화면 실험') && x.includes('고무줄')) && await tp.locator('table.rec').count() === 0, '테이프 5차시 화면 판: 화면 실험이 나오고 기록표가 없음')
  // 고무줄 실험: 안내한 1·2·3개 안에서 약함·알맞음·셈이 모두 나오고, 종이컵에 담을 수 있는 물(180 g) 안에서 끝나는지
  {
    const L = tp.locator('aside.lab'); await closeHelp(tp)
    const seen = []
    for (const n of [1, 2, 3]) {
      await L.getByRole('button', { name: n + '개', exact: true }).click()
      for (let i = 0; i < 40 && !(await L.getByRole('button', { name: '물 10 g' }).isDisabled()); i++) await L.getByRole('button', { name: '물 10 g' }).click()
      seen.push(await L.locator('.state').innerText())
    }
    ok(seen[0].includes('약해요') && seen[1].includes('알맞아요') && seen[2].includes('세요'), '테이프 5차시 화면 실험: 고무줄 1개 약함, 2개 알맞음, 3개 셈')
    const logs = (await L.locator('.lab-top .glass').innerText()).match(/[0-9.]+ g/g).map(parseFloat)
    ok(logs.length === 3 && Math.max(...logs) <= 185 && await L.getByRole('button', { name: '4개', exact: true }).count() === 0, `테이프 5차시 화면 실험: 가장 무거운 컵이 ${Math.max(...logs)} g(종이컵에 담을 수 있는 양)`)
  }

  // 4차시: 화면 자
  await toScreen(tp, 4)
  const h4 = await names(tp)
  console.log('   테이프 4차시: ' + h4.join(' → '))
  ok(['화면 실험 1', '화면 실험 2', '화면 실험 3'].every((w) => h4.some((x) => x.startsWith(w))), '테이프 4차시: 화면 실험 1·2·3이 나옴')
  const B = tp.locator('#b-v1 .vlab')
  const len = async (box) => parseFloat((await box.locator('svg').getAttribute('aria-label')).match(/([\d.]+) cm$/)?.[1])
  const base = await len(B)
  ok(base === 6, '화면 자: 고무줄 원래 길이 6.0 cm')
  const L = {}
  for (const b of [20, 30, 40]) { await B.getByRole('button', { name: `판자 ${b} cm`, exact: true }).click(); await tp.waitForTimeout(80); L[b] = await len(B) }
  ok(L[20] > L[30] && L[30] > L[40] && L[40] > base, `화면 자: 판자가 길수록 덜 늘어남(${L[20]}, ${L[30]}, ${L[40]} cm)`)
  ok(!(await B.locator('.vlab-msg').innerText()).includes('지금 길이는'), '화면 자: 값은 눈금으로 읽고, 처음에는 숫자를 알려 주지 않음')
  await B.getByRole('button', { name: '값 확인', exact: true }).click()
  ok((await B.locator('.vlab-msg').innerText()).includes(L[40].toFixed(1)), '화면 자: 「값 확인」을 누르면 읽은 값과 견줄 수 있음')
  await shot(tp, 't4_band', '#b-v1 .vlab')
  const C = tp.locator('#b-v2 .vlab')
  const capS = await len(C)
  ok(capS > 9.1 && capS < 9.8, `화면 자: 병뚜껑을 실로 잰 둘레 ${capS} cm`)
  await C.getByRole('button', { name: '한 바퀴 굴리기', exact: true }).click()
  ok(Number.isNaN(await len(C)), '화면 자: 다 굴리기 전에는 거리가 나오지 않음')
  await C.locator('input[type=range]').fill('1'); await tp.waitForTimeout(100)
  const capR = await len(C)
  ok(capR > 9.2 && capR < 9.7, `화면 자: 병뚜껑을 한 바퀴 굴린 거리 ${capR} cm`)
  await shot(tp, 't4_roll', '#b-v2 .vlab')
  await C.getByRole('button', { name: '휴지심', exact: true }).click(); await C.locator('input[type=range]').fill('1'); await tp.waitForTimeout(100)
  const rollR = await len(C)
  ok(rollR > 12.3 && rollR < 12.9, `화면 자: 휴지심을 한 바퀴 굴린 거리 ${rollR} cm`)
  await tp.getByRole('button', { name: '실험으로 배우기', exact: true }).click(); await tp.waitForSelector('#b-steps')
  ok(await tp.locator('#b-v1').count() === 0 && await tp.locator('#b-steps2').count() === 1, '실험으로 배우기로 돌아오면 기존 판이 그대로')
  await T.ctx.close()

  // ── 좁은 화면
  const M = await mk('tape', { width: 390, height: 800 })
  await toScreen(M.page, 4)
  const ov = await M.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok(ov <= 0, '휴대폰 너비에서 가로로 넘치지 않음')
  const small = await M.page.evaluate(() => [...document.querySelectorAll('.way-pick button, .vlab button, .vlab input')].filter((b) => b.getBoundingClientRect().height < 44).length)
  ok(small === 0, '누르는 곳이 모두 44px 이상')
  await shot(M.page, 'phone', '#b-v1 .vlab')
  await M.ctx.close()

  // ── 교사 지도안
  const G = await mk('rain', { width: 1180, height: 820 })
  const gp = G.page
  await gp.goto(BASE + '#/teacher'); await gp.fill('input[type=password]', '1324'); await gp.click('button:has-text("열기")'); await gp.waitForTimeout(700)
  for (const n of [2, 3, 4, 5]) {
    await gp.goto(BASE + '#/teacher/plan/' + n); await gp.waitForSelector('#p-flow')
    const real = await gp.locator('.plan').innerText()
    ok(!real.includes('기록해요') && !real.includes('자동으로 그려'), `${n}차시 지도안: 앱 기록표 이야기가 없음`)
    await gp.getByRole('button', { name: '화면으로', exact: true }).click(); await gp.waitForTimeout(300)
    const plan = await gp.locator('.plan').innerText()
    ok(plan.includes('화면 실험은 연습입니다') && plan.includes('화면으로 배우기') && (await gp.locator('.plan-table').first().innerText()).includes('태블릿'), `${n}차시 지도안: 「화면으로」를 고르면 화면 실험 지도안`)
    if (n === 4) await shot(gp, 'plan4', '#p-flow')
  }
  await gp.goto(BASE + '#/teacher/plan/1'); await gp.waitForSelector('#p-flow')
  ok(await gp.getByRole('button', { name: '화면으로', exact: true }).count() === 0, '1차시 지도안에는 방법 고르기가 없음')
  await G.ctx.close()

  ok(errs.length === 0, '페이지 오류 없음' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''))
  await browser.close()
})()
