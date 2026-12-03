// 2차시 화면 실험 판 점검: 고르기, 화면 저울, 기록이 따로 남는지, 다음 차시 돌아보기, 교사 지도안
const { chromium } = require('playwright')
const BASE = 'http://localhost:4173/'
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const SHOT = process.env.SHOT_DIR

;(async () => {
  const browser = await chromium.launch({ args: ARGS })
  const errs = []
  const state = { calls: [], work: 'rain', records: { s2: { w100_0: '100', w100_1: '98', w100_2: '102', base_0: '3', base_1: '4', base_2: '5' } } }
  const mk = async (vp) => {
    const ctx = await browser.newContext({ viewport: vp })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errs.push(e.message))
    await page.route('**/rest/v1/rpc/**', async (route) => {
      const fn = route.request().url().split('/').pop()
      const body = JSON.parse(route.request().postData() || '{}')
      state.calls.push([fn, body])
      const j = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) })
      if (fn === 'inv_join') return j({ id: 'x', name: body.p_name, work: body.p_work })
      if (fn === 'inv_load') return j({ student: { id: 'x', name: body.p_name, work: state.work }, records: state.records, feedback: {} })
      if (fn === 'inv_save') { state.records[body.p_key] = body.p_data; return j({ at: new Date().toISOString() }) }
      if (fn === 'inv_teacher_list' || fn === 'inv_teacher') return j([])
      return j({ ok: true })
    })
    return { ctx, page }
  }
  const login = async (page) => {
    await page.goto(BASE)
    await page.click('[role=radio] >> nth=0')
    await page.fill('input[maxlength="20"]', '김하늘'); await page.fill('input[type=password]', '1234')
    await page.click('button[type=submit]'); await page.waitForSelector('text=탐구 지도')
  }
  const closeHelp = async (page) => { const b = page.locator('.lab-help .btn'); if (await b.count()) await b.first().click() }
  const shot = async (page, name, sel) => { if (!SHOT) return; if (sel) await page.locator(sel).scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOT}/${name}.png` }) }

  const { ctx, page } = await mk({ width: 1180, height: 820 })
  await login(page)
  await page.goto(BASE + '#/s/2'); await page.waitForSelector('.way-pick'); await closeHelp(page)

  // ── 1. 기존 판이 그대로 있고, 고르면 화면 실험 판으로 바뀜
  ok(await page.locator('#b-steps').count() === 1 && await page.locator('#b-vscale').count() === 0, '처음에는 실험으로 배우는 기존 2차시가 나옴')
  ok(await page.locator('#b-record input >> nth=0').inputValue() === '100', '진짜 실험 기록표에 전에 적은 값이 있음')
  await shot(page, 'real_top')
  await page.getByRole('button', { name: '화면으로 배우기', exact: true }).click(); await page.waitForSelector('#b-vscale')
  ok(await page.locator('#b-steps').count() === 0 && await page.locator('#b-steps2').count() === 0, '화면으로 배우기를 고르면 준비물이 필요한 실험 순서가 사라짐')
  const names = await page.locator('.flow section h2').allInnerTexts()
  console.log('   구역 순서: ' + names.join(' → '))
  ok(names.some((x) => x.includes('화면 실험 1')) && names.some((x) => x.includes('화면 실험 2')), '화면 실험 1과 2가 구역으로 나옴')
  ok(await page.locator('#b-record input >> nth=0').inputValue() === '', '화면 실험 기록표는 비어 있음(진짜 값과 섞이지 않음)')
  ok(!(await page.locator('#b-mission .tools').innerText()).includes('저울'), '준비물에 저울이 없음')
  await shot(page, 'screen_top')

  // ── 2. 화면 저울: 0을 맞추지 않으면 알려 줌
  const V = page.locator('#b-vscale .vlab')
  const btn = (n) => V.getByRole('button', { name: n, exact: true })
  const lcd = async () => parseFloat(await V.locator('.vl-lcd').textContent())
  ok(await lcd() === 0, '아무것도 없을 때 0.0 g')
  await btn('빈 컵 올리기').click()
  ok(await lcd() === 3.4, '빈 컵을 올리면 컵 무게 3.4 g')
  for (let i = 0; i < 5; i++) await btn('물 20 mL').click()
  await btn('종이컵에 붓기').click(); await page.waitForTimeout(150)
  const wrong = await lcd()
  ok(wrong > 102 && wrong < 105 && await V.locator('.vlab-msg.no').count() === 1, `0을 맞추지 않고 부으면 컵 무게까지 나오고(${wrong} g) 빨간 안내가 나옴`)
  ok(await V.getByRole('button', { name: /기록표 .번 칸에 옮기기/ }).count() === 0, '잘못 잰 값은 기록표에 옮길 수 없음')
  await shot(page, 'scale_wrong', '#b-vscale .vlab')

  // ── 3. 바르게 세 번 재서 기록표에 옮김
  const vals = []
  for (let k = 0; k < 3; k++) {
    await btn('컵 비우기').click(); await btn('0 맞추기').click()
    ok(await lcd() === 0, `${k + 1}번째: 컵을 비우고 0을 맞추면 0.0 g`)
    for (let i = 0; i < 4; i++) await btn('물 20 mL').click()
    for (let i = 0; i < 3; i++) await btn('5 mL').click()
    for (let i = 0; i < 5; i++) await btn('1 mL').click()
    await btn('종이컵에 붓기').click(); await page.waitForTimeout(120)
    vals.push(await lcd())
    if (k === 0) await shot(page, 'scale_right', '#b-vscale .vlab')
    await V.getByRole('button', { name: /기록표 .번 칸에 옮기기/ }).click(); await page.waitForTimeout(120)
  }
  ok(vals.every((v) => v > 98.5 && v < 101), `물 100 mL가 100 g쯤으로 나옴(${vals.join(', ')})`)
  ok(new Set(vals).size > 1, '잴 때마다 값이 조금씩 다름')
  const cells = await page.locator('#b-record input').evaluateAll((els) => els.map((e) => e.value))
  ok(cells.slice(0, 3).every((c, i) => parseFloat(c) === vals[i]), '세 값이 기록표 1~3번 칸에 들어감: ' + cells.slice(0, 3).join(', '))
  ok((await page.locator('#b-record').innerText()).includes((vals.reduce((a, b) => a + b, 0) / 3).toFixed(1)), '평균이 자동으로 나옴')
  await shot(page, 'record', '#b-record')

  // ── 4. 화면 실험 2(3D 줄다리기) 안내와 기록표
  const lab = await page.locator('#b-lab').innerText()
  ok(lab.includes('면실') && lab.includes('바꾼 실'), '화면 실험 2 안내가 실 하나만 바꾸도록 이끎')
  const r2 = await page.locator('#b-record2').innerText()
  ok(r2.includes('처음 실') && r2.includes('바꾼 실'), '화면 실험 2 기록표 줄 이름이 맞음')
  await page.locator('#b-record2 input >> nth=0').fill('6.2'); await page.locator('#b-record2 input >> nth=1').fill('5.8'); await page.locator('#b-record2 input >> nth=2').fill('6.4')
  await page.waitForTimeout(1500)
  const saved = state.records.s2
  ok(saved.way === 'screen' && saved.vw100_0 !== undefined && saved.vbase_0 === '6.2', '고른 방법과 화면 실험 값이 저장됨')
  ok(saved.w100_0 === '100' && saved.base_0 === '3', '진짜 실험 값은 그대로 남음')
  await shot(page, 'lab2', '#b-lab')

  // ── 5. 3차시 돌아보기는 화면 실험 값을 보여 줌
  await page.goto(BASE + '#/s/3'); await page.waitForSelector('#b-recall'); await closeHelp(page)
  const rc = await page.locator('#b-recall').innerText()
  ok(rc.includes('화면 실험') && rc.includes('6.1'), '다음 차시 돌아보기에 화면 실험 평균(6.1 g)과 「화면 실험」 표시가 나옴')

  // ── 6. 다시 실험으로 바꾸면 기존 판과 값이 그대로
  await page.goto(BASE + '#/s/2'); await page.waitForSelector('.way-pick')
  await page.getByRole('button', { name: '실험으로 배우기', exact: true }).click(); await page.waitForSelector('#b-steps')
  ok(await page.locator('#b-record input >> nth=0').inputValue() === '100' && await page.locator('#b-vscale').count() === 0, '실험으로 배우기로 돌아오면 기존 판과 진짜 값이 그대로')
  await page.getByRole('button', { name: '화면으로 배우기', exact: true }).click(); await page.waitForSelector('#b-vscale')
  ok(parseFloat(await page.locator('#b-record input >> nth=0').inputValue()) === vals[0], '다시 화면으로 오면 화면 실험 값이 그대로')

  // ── 7. 좁은 화면
  const m = await mk({ width: 390, height: 800 })
  await login(m.page); await m.page.goto(BASE + '#/s/2'); await m.page.waitForSelector('#b-vscale'); await closeHelp(m.page)
  const ov = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok(ov <= 0, '휴대폰 너비에서 가로로 넘치지 않음')
  const small = await m.page.evaluate(() => [...document.querySelectorAll('.way-pick button, .vlab button')].filter((b) => b.getBoundingClientRect().height < 44).length)
  ok(small === 0, '누르는 곳이 모두 44px 이상')
  await shot(m.page, 'phone', '#b-vscale .vlab')
  await m.ctx.close()

  // ── 8. 교사 지도안
  await page.goto(BASE + '#/teacher'); await page.waitForSelector('input[type=password]')
  await page.fill('input[type=password]', '1324'); await page.click('button:has-text("열기")'); await page.waitForTimeout(700)
  await page.goto(BASE + '#/teacher/plan/2'); await page.waitForSelector('#p-flow')
  ok((await page.locator('.plan').innerText()).includes('빨대 도르래 설치를 도와줌'), '지도안 처음에는 실험으로 가르치는 흐름')
  await page.getByRole('button', { name: '화면으로', exact: true }).click(); await page.waitForTimeout(300)
  const plan = await page.locator('.plan').innerText()
  ok(plan.includes('화면 저울로 물') && plan.includes('화면 실험은 연습입니다') && !plan.includes('빨대 도르래 설치를 도와줌'), '화면으로를 고르면 화면 실험 지도안으로 바뀜')
  const mat = await page.locator('.plan-table').first().innerText()
  ok(mat.includes('태블릿') && !mat.includes('스포이트'), '준비물이 태블릿 중심으로 바뀜')
  ok((await page.locator('#p-flow').locator('xpath=ancestor::section').innerText()).includes('화면 실험 1'), '40분 흐름의 앱 화면 칸이 화면 실험 구역 이름과 같음')
  await shot(page, 'plan', '#p-flow')
  await page.goto(BASE + '#/teacher/plan/3'); await page.waitForSelector('#p-flow')
  ok(await page.getByRole('button', { name: '화면으로', exact: true }).count() === 0, '다른 차시 지도안에는 방법 고르기가 없음')

  ok(errs.length === 0, '페이지 오류 없음' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''))
  await ctx.close(); await browser.close()
})()
