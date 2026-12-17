#!/usr/bin/env python3
"""🧪 만능 학교 투표 — 흐름 시험 (가짜 Firebase SDK + Playwright)

  python3 tools/e2e.py        → '모두 통과 ✅'

진짜 js/fb.js 를 그대로 쓰고, 그 밑의 Firebase SDK(gstatic)와 REST 주소만 tools/fake/ 의 가짜로 바꾼다.
(점수 계산은 node tools/test-score.cjs) 실제 Firebase 서버·보안 규칙은 이 시험이 확인하지 못한다.
"""
import asyncio, json, os, re, sys, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = os.path.join(ROOT, 'tools', 'fake')
OK = []; BAD = []
def check(name, cond, extra=''):
    (OK if cond else BAD).append(name)
    print(('  ✅ ' if cond else '  ❌ ') + name + ('' if cond else '  ← ' + str(extra)[:300]))

def base_db():
    now = int(time.time() * 1000)
    W = {'w%d' % i: {'no': i, 'title': '작품%d' % i, 'cls': '5-1', 'at': 1} for i in range(1, 4)}
    return {'classes': {'5-1': {'n': 3, 'nums': {'01': True, '02': True, '03': True}}}, 'staff': {},
            'plist': {'p1': {'t': '공익광고 투표', 'o': 0, 'open': True, 'ico': '🎬', 'at': 1}},
            'polls': {'p1': {'config': {'title': '공익광고 투표', 'open': True, 'type': 'pick', 'pick': 2, 'self': False},
                             'groups': {'g1': {'name': '5학년', 'how': 'ind', 'o': 0, 'cls': {'5-1': True}}}, 'cmode': {'5-1': 'ind'}, 'works': W,
                             'votes': {'5-1': {'01': {'p1': 'w1', 'p2': 'w2', 'at': now - 60000}, '02': {'p1': 'w1', 'p2': 'w3', 'at': now - 50000}}},
                             'voted': {'5-1': {'01': now - 60000, '02': now - 50000}}}}}

async def page(br, url, errs, db, admin=False, rest='ok', w=1280, h=900, ak_auto=True):
    pg = await br.new_page(viewport={'width': w, 'height': h})
    pg.on('pageerror', lambda e: errs.append(url + ': ' + str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.add_init_script('window.__DB=' + json.dumps(db, ensure_ascii=False) + ';window.__ADMIN=' + ('true' if admin else 'false') + ';window.__restN=0;window.__AK_AUTO=' + ('true' if ak_auto else 'false') + ';')
    async def route(r):
        u = r.request.url
        m = re.search(r'gstatic\.com/firebasejs/[^/]+/(firebase-(?:app|auth|database)\.js)', u)
        if m: return await r.fulfill(path=os.path.join(FAKE, m.group(1)), content_type='text/javascript; charset=utf-8')
        m = re.match(r'https://[^/]*firebasedatabase\.app/(.*)\.json', u)
        if m:
            if rest == 'down': return await r.abort()
            from urllib.parse import unquote
            res = await pg.evaluate('(p) => { window.__restN++; return window.__rest(p); }', unquote(m.group(1)))
            return await r.fulfill(status=res['status'], body=res['body'], content_type='application/json', headers={'access-control-allow-origin': '*'})
        if u.startswith('http://local/'):
            f = os.path.join(ROOT, u[13:].split('?')[0])
            return await r.fulfill(path=f) if os.path.isfile(f) else await r.fulfill(status=404, body='')
        return await r.fulfill(body='', status=200)
    await pg.route('**/*', route)
    await pg.goto('http://local/' + url); await pg.wait_for_timeout(900)
    return pg

async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(); errs = []

        print('① 학생 투표 + 🔌 접속 아끼기')
        v = await page(br, 'index.html?p=p1', errs, base_db(), w=820, h=1100)
        check('처음 화면이 열림', '5학년' in await v.inner_text('#main'), await v.inner_text('#main'))
        await v.wait_for_timeout(6500)
        check('가만히 두면 연결을 끊음', await v.evaluate('FB.asleep() && !__net.online'))
        check('끊겨 있어도 빨간 띠는 안 뜸', await v.locator('#conn.bad').count() == 0)
        t0 = await v.evaluate('__net.total()')
        await v.evaluate("__DB.polls.p1.voted['5-1']['02'] = null; delete __DB.polls.p1.voted['5-1']['02']; delete __DB.polls.p1.votes['5-1']['02']")   # 끊긴 사이 선생님이 2번 표를 지움
        await v.click('#main button.path'); await v.wait_for_timeout(700)
        if await v.locator('[data-c]').count(): await v.click('[data-c="5-1"]')
        await v.wait_for_timeout(900)
        t = await v.inner_text('#main')
        check('누르면 잠깐 붙어 새 소식을 받음(2번이 다시 열림)', await v.locator('[data-n="02"]:not([disabled]):not(.done)').count() == 1, t[:200])
        await v.click('[data-n="03"]'); await v.wait_for_timeout(400)
        yes = v.locator('#mYes, .modal .btn.main')
        if await yes.count(): await yes.first.click()
        await v.wait_for_timeout(5200)
        check('작품을 고르는 동안은 끊겨 있음', await v.evaluate('V.screen') == 'vote' and await v.evaluate('!__net.online'), await v.evaluate('V.screen'))
        cards = v.locator('[data-pick], .work .pick, .card [data-id]')
        ids = await v.evaluate("Array.from(document.querySelectorAll('#main [data-id]')).map(e => e.dataset.id).filter((x, i, a) => a.indexOf(x) === i)")
        await v.evaluate("togglePick('%s'); togglePick('%s')" % (ids[0], ids[1])); await v.wait_for_timeout(200)
        await v.click('#submit'); await v.wait_for_timeout(300)
        go = v.locator('#cfYes, .modal .btn.main')
        if await go.count(): await go.first.click()
        await v.wait_for_timeout(1200)
        rec = await v.evaluate("__DB.polls.p1.votes['5-1']['03']")
        check('표 저장(붙어서 보냄) + 완료 화면', bool(rec) and rec.get('p1') and '투표 완료' in await v.inner_text('#main'), rec)
        check('표시(voted)도 저장', bool(await v.evaluate("__DB.polls.p1.voted['5-1']['03']")))
        await v.wait_for_timeout(2500)
        check('보낸 뒤 다시 끊음', await v.evaluate('!__net.online'))
        tot = await v.evaluate('__net.total()') - t0
        check('한 번 투표하는 동안 붙어 있던 시간은 몇 초뿐(고르는 화면 누를 때 + 보낼 때)', tot < 9000, '%d ms' % tot)
        await v.close()

        print('①-2 ?live=1 이면 예전처럼 늘 붙어 있음')
        v = await page(br, 'index.html?p=p1&live=1', errs, base_db()); await v.wait_for_timeout(6800)
        check('끊지 않음', await v.evaluate('__net.online && __net.downs === 0'))
        await v.close()

        print('② 자동 마감(학생): 시각이 되면 닫힘, 그 뒤 표는 규칙이 거절')
        db = base_db(); ca = int(time.time() * 1000) + 2500; db['polls']['p1']['config']['closeAt'] = ca; db['plist']['p1']['ca'] = ca
        v = await page(br, 'index.html?p=p1', errs, db)
        check('마감 전: 투표 중', '투표 중' in await v.inner_text('#main') or '5학년' in await v.inner_text('#main'))
        await v.wait_for_timeout(3200)
        check('마감 뒤: 끝났어요', '끝났' in await v.inner_text('#main'), (await v.inner_text('#main'))[:120])
        r = await v.evaluate("FB.set('votes/5-1/03', {p1:'w1',p2:'w2',at:Date.now()}).then(()=> 'ok', e => e.code)")
        check('마감 뒤 표 쓰기 거절', r == 'PERMISSION_DENIED', r)
        await v.close()

        print('③ 관리자: 자동 마감 예약 → 저절로 닫고 공개')
        a = await page(br, 'admin.html?p=p1', errs, base_db(), admin=True)
        check('관리 화면은 아끼지 않음(늘 붙어 있음)', await a.evaluate('!FB.saver && !FB.lite && __net.online'))
        await a.select_option('#pTheme', 'bar'); await a.select_option('#pDur', '30')
        t = time.localtime(time.time() + 180); await a.fill('#acAt', '%02d:%02d' % (t.tm_hour, t.tm_min))
        await a.click('#acSet'); await a.wait_for_timeout(500)
        c = await a.evaluate('__DB.polls.p1.config')
        check('예약 저장(closeAt·auto·목록 ca)', c.get('closeAt', 0) > time.time() * 1000 and json.loads(c['auto'])['theme'] == 'bar' and (await a.evaluate('__DB.plist.p1.ca')) == c['closeAt'], c)
        await a.evaluate("__setAt('polls/p1/config/closeAt', Date.now()+1500)"); await a.wait_for_timeout(7000)
        c = await a.evaluate('__DB.polls.p1.config'); pub = await a.evaluate('__DB.polls.p1.public && __DB.polls.p1.public.result')
        check('마감 뒤 닫힘 + 예약 지움', c.get('open') is False and 'auto' not in c, c)
        check('결과 공개(잠금·함께 시작 30초 뒤)', bool(pub) and pub.get('seal') == 1 and pub['go'] >= c['closeAt'] + 29000, pub)
        seal = await a.evaluate('__DB.polls.p1.sealed'); pl = await a.evaluate('__DB.plist.p1')
        check('순위는 sealed 에, 목록에 공개 도장(pub)', bool(seal) and seal['rows'][0]['title'] == '작품1' and bool(pl.get('pub')) and 'ca' not in pl, pl)
        snap = await a.evaluate('JSON.parse(JSON.stringify(__DB))')
        await a.close()

        print('④-0 공개 전 결과 화면(가볍게): 불러오는 중에 멈추지 않음')
        db = base_db()
        r = await page(br, 'result.html?p=p1', errs, db); await r.wait_for_timeout(1500)
        t = await r.inner_text('body')
        check('공개 전: "기다리고 있어요" 화면', '불러오는 중' not in t and '기다리고' in t, t[:120])
        await r.close()
        db = base_db(); db['plist']['p1']['ca'] = int(time.time() * 1000) + 600000; db['plist']['p9'] = {'t': '옛 투표', 'o': 9, 'pub': 5, 'ar': True}
        r = await page(br, 'result.html?p=p1', errs, db); await r.wait_for_timeout(1500)
        t = await r.inner_text('body')
        check('자동 마감 예약 중: 마감까지 기다리는 화면', await r.locator('#awLeft').count() == 1 and '지난 투표 결과' not in t, t[:160])
        check('기다리는 화면에 샘플 미리보기 단추', await r.locator('[data-demo]').count() >= 2)
        await r.click('[data-demo="pick"]'); await r.wait_for_timeout(500)
        check('샘플 화면 + 돌아가기 단추', await r.locator('#go').count() == 1 and '기다리는 화면으로' in await r.inner_text('#demoOff'))
        await r.click('#skip'); await r.wait_for_timeout(1500)
        check('샘플 결과 화면에도 돌아가기', await r.locator('#demoOff').count() == 1)
        await r.click('#demoOff'); await r.wait_for_timeout(500)
        t = await r.inner_text('body')
        check('돌아가면 다시 마감 기다리는 화면', await r.locator('#awLeft').count() == 1 and '지난 투표 결과' not in t, await r.inner_text('main, #main, body > *:last-child'))
        await r.click('[data-demo="elect"]'); await r.wait_for_timeout(400)
        await r.evaluate("RS.plist[RS.pid].ca = FB.now() + 30000"); await r.wait_for_timeout(1500)
        check('샘플 중이어도 마감 1분 전이면 저절로 기다리는 화면', await r.locator('#awLeft').count() == 1 and await r.evaluate('!RS.demo'))
        await r.close()
        print('④ 결과 화면: 🔌 가볍게(REST) — 붙어 있지 않고 몇 초마다 물어봄')
        snap['polls']['p1']['public']['result']['go'] = int(time.time() * 1000) + 9000
        r = await page(br, 'result.html?p=p1', errs, snap); await r.wait_for_timeout(1200)
        check('실시간 연결을 끊음', await r.evaluate('FB.lite && !__net.online'))
        check('REST 로 결과를 받아 기다리는 화면', await r.locator('.go-wait, #goWait, .gowait').count() >= 1 or '함께' in await r.inner_text('#main') or '시작' in await r.inner_text('#main'), (await r.inner_text('#main'))[:150])
        check('시각 전에는 순위를 모름', await r.evaluate('!RS.res.rows && !RS.res.ev'))
        n0 = await r.evaluate('__restN')
        await r.evaluate("__DB.polls.p1.public.result.go = Date.now() + 5000; __DB.plist.p1.pub = Date.now()")   # 선생님이 시각을 바꿈
        await r.wait_for_timeout(6200)
        check('공개 도장이 바뀌면 다시 받음(시각 바뀜 반영)', abs(await r.evaluate('RS.res.go') - await r.evaluate('__DB.polls.p1.public.result.go')) < 5)
        await r.wait_for_timeout(4500)
        check('시각이 되면 잠금 풀린 순위를 받아 개표', await r.evaluate('!!RS.res._got && RS.res.rows[0].title') == '작품1' and await r.evaluate('RS.playing || RS.fin'), await r.evaluate('JSON.stringify([RS.res._got, RS.playing, RS.fin])'))
        n1 = await r.evaluate('__restN')
        check('큰 결과는 필요할 때만 받음(요청 수 적당)', n1 - n0 < 40, n1 - n0)
        await r.close()

        print('④-2 REST 가 막힌 곳 → 저절로 실시간으로')
        snap['polls']['p1']['public']['result'].pop('go', None); snap['polls']['p1']['public']['result'].pop('seal', None)
        snap['polls']['p1']['public']['result'].update(snap['polls']['p1'].get('sealed') or {})
        r = await page(br, 'result.html?p=p1', errs, snap, rest='down'); await r.wait_for_timeout(13000)
        check('실시간으로 바뀌어 결과가 보임', await r.evaluate('!FB.lite && __net.online && !!RS.res && !!RS.res.rows'), await r.evaluate('JSON.stringify([FB.lite, __net.online, !!RS.res])'))
        await r.close()

        print('④-3 결과로·결과만 바로 보기: 처음엔 없고, 한 번 끝까지 본 뒤에만')
        r = await page(br, 'result.html?p=p1', errs, snap); await r.wait_for_timeout(1800)
        check('처음: 개표 시작만(바로 보기 없음)', await r.locator('#go').count() == 1 and await r.locator('#skip').count() == 0)
        await r.click('#go'); await r.wait_for_timeout(3200)
        check('개표 중: 멈춤은 있고 결과로는 없음', await r.locator('#pause').count() == 1 and await r.locator('#fast').count() == 0)
        await r.evaluate('RS.playing = false; cancelAnimationFrame(RS.raf); finale()'); await r.wait_for_timeout(400)
        await r.click('#again'); await r.wait_for_timeout(400)
        check('한 번 본 뒤: 결과만 바로 보기가 생김', await r.locator('#skip').count() == 1)
        await r.click('#go'); await r.wait_for_timeout(3200)
        check('다시 볼 때: 결과로가 생김', await r.locator('#fast').count() == 1)
        await r.close()
        print('⑤ 샘플 미리보기(Firebase 없이도)')
        r = await page(br, 'result.html?demo=pick', errs, {}); await r.wait_for_timeout(800)
        check('샘플 화면', await r.locator('#main').count() == 1 and len(await r.inner_text('#main')) > 20)
        await r.close()

        print('⑥ 앱 안 확인 창(appkit.js): 브라우저 기본 창 대신')
        a = await page(br, 'admin.html?p=p1', errs, base_db(), admin=True, ak_auto=False)
        await a.click('#openTg'); await a.wait_for_timeout(300)
        check('닫기 → 앱 안 확인 창이 뜸', await a.locator('.ak-bg .ak-msg').count() == 1 and '닫을까요' in await a.inner_text('.ak-msg'))
        await a.click('.ak-btn.no'); await a.wait_for_timeout(300)
        check('취소하면 그대로 열려 있음', await a.evaluate('__DB.polls.p1.config.open') is True)
        await a.click('#openTg'); await a.wait_for_timeout(200); await a.click('.ak-btn.ok'); await a.wait_for_timeout(500)
        check('확인하면 닫힘', await a.evaluate('__DB.polls.p1.config.open') is False)
        await a.close()

        check('화면 오류 없음', not errs, errs[:3])
        await br.close()
    print('\n통과 %d · 실패 %d' % (len(OK), len(BAD)))
    print('모두 통과 ✅' if not BAD else '실패: ' + ', '.join(BAD))
    sys.exit(1 if BAD else 0)
asyncio.run(main())
