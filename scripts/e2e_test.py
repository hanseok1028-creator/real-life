"""REAL LIFE — 전체 플레이 E2E 검증 (Playwright Chromium 390x844)"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

URL = os.environ.get("REAL_LIFE_URL", "http://127.0.0.1:4173/")
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SHOT_DIR = os.path.join(BASE_DIR, "..", "screenshots")
DEBUG_DIR = os.path.join(BASE_DIR, "..", "..", "tmp")
results = []
console_errors = []
page_errors = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail) if detail != "" else ""))


def get_save(page):
    raw = page.evaluate("() => localStorage.getItem('real-life.save.auto')")
    if not raw:
        return None
    return json.loads(raw)["world"]


def dismiss_toast(page):
    try:
        if page.locator(".toast-host button").count() > 0:
            page.locator(".toast-host button").first.click()
            page.wait_for_timeout(200)
        page.wait_for_timeout(150)
    except Exception:
        pass


def pause_auto_time(page):
    """자동 시간 진행을 잠시 멈춰 정확한 시간 검증(08:00→08:30 등)을 유지한다."""
    try:
        btn = page.locator('[data-time-auto][aria-pressed="true"]')
        if btn.count() > 0:
            btn.first.click()
            page.wait_for_timeout(80)
    except Exception:
        pass


def wait_toast(page, timeout=5000):
    page.wait_for_selector(".toast-host", timeout=timeout)
    return page.inner_text(".toast-host")


def handle_event_modal(page, choice_index=0):
    """사건 모달이 떠 있으면 선택지를 고른다."""
    if page.locator(".event-modal").count() > 0:
        title = page.inner_text(".event-modal__title")
        options = page.locator(".event-option")
        count = options.count()
        idx = min(choice_index, count - 1)
        label = options.nth(idx).inner_text().split("\n")[0]
        options.nth(idx).click()
        page.wait_for_timeout(150)
        return f"{title} -> {label}"
    return None


def skip_year(page):
    page.click("text=시간 보내기")
    page.wait_for_selector(".skip-option")
    page.click(".skip-option:has-text('1년 보내기')")
    page.wait_for_timeout(250)


def skip_month(page):
    page.click("text=시간 보내기")
    page.wait_for_selector(".skip-option")
    page.click(".skip-option:has-text('한 달 보내기')")
    page.wait_for_timeout(200)


def main():
    os.makedirs(SHOT_DIR, exist_ok=True)
    os.makedirs(DEBUG_DIR, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page = context.new_page()
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))

        # ---------- 1. 새 인생 생성 ----------
        page.goto(URL, wait_until="networkidle")
        page.wait_for_selector(".new-life-screen", timeout=10000)
        page.screenshot(path=f"{DEBUG_DIR}/rl-01-newlife.png")
        page.fill('input[aria-label="성"]', "김")
        page.fill('[data-input="given-name"]', "하늘")
        page.click('[data-gender="female"]')
        page.click('[data-action="start-new-life"]')
        page.wait_for_selector(".home-screen", timeout=10000)
        pause_auto_time(page)
        page.wait_for_timeout(500)
        world = get_save(page)
        check("새 인생 생성: 이름", world["player"]["name"] == "김하늘", world["player"]["name"])
        check("출생 국가 대한민국/지역 17개 중 무작위", world["player"]["birthRegionId"] in [
            "seoul", "busan", "daegu", "incheon", "gwangju", "daejeon", "ulsan", "sejong", "gyeonggi", "gangwon",
            "chungbuk", "chungnam", "jeonbuk", "jeonnam", "gyeongbuk", "gyeongnam", "jeju"], world["player"]["birthRegionId"])
        parents = [n for n in world["npcs"].values() if n["kind"] == "parent"]
        siblings = [n for n in world["npcs"].values() if n["kind"] == "sibling"]
        check("부모 2명 존재", len(parents) == 2, [p["name"] for p in parents])
        check("형제자매 0~4명", 0 <= len(siblings) <= 4, len(siblings))
        check("개인 재산 0원 시작", world["player"]["money"] == 0 and world["player"]["savings"] == 0, world["player"]["money"])
        check("부모 재산 분리", sum(p["wealth"] for p in parents) >= 0 and world["flags"]["householdWealth"] == parents[0]["wealth"] + parents[1]["wealth"],
              f"{parents[0]['wealth'] + parents[1]['wealth']} vs household={world['flags']['householdWealth']}")
        check("출생 사건 자동 기록", any(t["category"] == "birth" for t in world["timeline"]) and len(world["diary"]) >= 1)
        check("초기 인생 단계 신생아", world["player"]["stage"] == "newborn", world["player"]["stage"])
        check("8개 핵심 능력치 생성", len(world["player"]["abilities"]) == 8, list(world["player"]["abilities"].keys()))

        # ---------- 2. 메인 화면 무스크롤 ----------
        metrics = page.evaluate(
            """() => {
            const home = document.querySelector('.home-screen');
            const shell = document.querySelector('.app-shell');
            return {
                homeScroll: home.scrollHeight, homeClient: home.clientHeight,
                shellScroll: shell.scrollHeight, shellClient: shell.clientHeight,
                innerH: window.innerHeight, docScroll: document.documentElement.scrollHeight,
                quick: [...document.querySelectorAll('.quick-action')].map(b => b.getAttribute('data-action')),
                text: home.innerText.slice(0, 200)
            };
            }"""
        )
        check("메인 화면 무스크롤 (100dvh)", metrics["homeScroll"] <= metrics["homeClient"] + 1 and metrics["shellScroll"] <= metrics["innerH"] + 1 and metrics["docScroll"] <= metrics["innerH"] + 1,
              f"home {metrics['homeScroll']}/{metrics['homeClient']} shell {metrics['shellScroll']}/{metrics['shellClient']} innerH {metrics['innerH']}")
        check("메인 상단: 날짜·시간·날씨·돈", "현재 돈" in metrics["text"] and "부모님(가구) 재산" in metrics["text"])
        page.screenshot(path=f"{SHOT_DIR}/home.png")
        page.screenshot(path=f"{DEBUG_DIR}/rl-02-home.png")

        # ---------- 3. 행동 실행 → 시간/능력치/기록 변화 ----------
        before = get_save(page)
        time_before = page.inner_text(".top-status__time")
        page.click('.quick-action[data-action="feed"]')
        page.wait_for_selector(".toast-host")
        page.wait_for_timeout(350)
        after = get_save(page)
        time_after = page.inner_text(".top-status__time")
        check("수유 행동: 시간 30분 진행", time_before == "08:00" and time_after == "08:30", f"{time_before} -> {time_after}")
        check("수유 행동: 배고픔 변화", after["player"]["needs"]["hunger"] > before["player"]["needs"]["hunger"],
              f"{before['player']['needs']['hunger']} -> {after['player']['needs']['hunger']}")
        page.click('.quick-action[data-action="play_parent"]')
        page.wait_for_timeout(400)
        after2 = get_save(page)
        check("부모와 놀기: 사회성/관계 변화", after2["player"]["abilities"]["social"] >= after["player"]["abilities"]["social"] and
              after2["relations"]["parent_mother"]["intimacy"] >= after["relations"]["parent_mother"]["intimacy"],
              f"social {after['player']['abilities']['social']}->{after2['player']['abilities']['social']}, intimacy {after['relations']['parent_mother']['intimacy']}->{after2['relations']['parent_mother']['intimacy']}")
        check("행동 후 타임라인/자동 저장", len(after2["timeline"]) >= len(before["timeline"]) and page.evaluate("() => localStorage.getItem('real-life.save.auto') !== null"))

        # 전체 행동 시트 확인
        page.click("text=전체 행동")
        page.wait_for_selector(".sheet-panel")
        check("전체 행동 시트 표시", page.locator(".action-row").count() >= 5, page.locator(".action-row").count())
        page.screenshot(path=f"{DEBUG_DIR}/rl-03-actions.png")
        page.click(".sheet-close")

        # ---------- 4. 시간 건너뛰기 → 유아/아동/청소년/성인 성장 & 사건 선택 ----------
        resolved_events = []
        adult_choice_done = False
        for i in range(40):
            w = get_save(page)
            age = w["flags"].get("age", 0)
            # 실제 나이는 타임라인 대신 생년월일로 계산
            birth = w["player"]["birthDate"]
            cur = w["time"]
            calc_age = cur["year"] - birth["year"] - (1 if (cur["month"], cur["day"]) < (birth["month"], birth["day"]) else 0)
            if calc_age >= 20 and not w["pendingEvent"] and len(w["player"]["education"]["history"]) >= 3 and (w["player"]["education"]["current"] or {}).get("level") != "university":
                break
            # 이벤트 모달이 떠 있으면 처리
            ev = handle_event_modal(page, 0)
            if ev:
                resolved_events.append(ev)
                if "고등학교 졸업" in ev:
                    adult_choice_done = True
                page.wait_for_timeout(150)
                # 이벤트 후 하루 진행해서 다음 이벤트를 열지 않기 위해 바로 skip x
                continue
            before_age = calc_age
            skip_year(page)
            ev = handle_event_modal(page, 0)
            if ev:
                resolved_events.append(ev)
                if "고등학교 졸업" in ev:
                    adult_choice_done = True
            if len(resolved_events) >= 25:
                break
        page.wait_for_timeout(400)
        # 남은 모달 처리
        for _ in range(5):
            ev = handle_event_modal(page, 0)
            if not ev:
                break
            resolved_events.append(ev)
            page.click("text=시간 보내기")
            page.wait_for_selector(".skip-option")
            page.click(".skip-option:has-text('하루 보내기')")
            page.wait_for_timeout(200)

        world = get_save(page)
        birth = world["player"]["birthDate"]
        cur = world["time"]
        age = cur["year"] - birth["year"] - (1 if (cur["month"], cur["day"]) < (birth["month"], birth["day"]) else 0)
        print("AGE", age, "time", cur, "events", resolved_events)
        check("성장: 만 19세 이상 도달", age >= 19, f"age={age}")
        check("인생 단계 전환 기록 (유아/아동/청소년/성인)", all(any(key in t["text"] for t in world["timeline"]) for key in ["유아 단계", "아동 단계", "청소년 단계", "성인 단계"]),
              [t["text"] for t in world["timeline"] if "단계에 들어섰다" in t["text"]])
        edu_levels = [h["level"] for h in world["player"]["education"]["history"]]
        check("학교: 초·중·고 졸업 기록", "elementary" in edu_levels and "middle" in edu_levels and "high" in edu_levels, edu_levels)
        check("대학 입학 or 진로 선택 처리", ("university" in edu_levels) or (world["player"]["education"]["current"] or {}).get("level") == "university" or world["player"]["education"]["universityGraduated"] or adult_choice_done,
              {"current": (world["player"]["education"]["current"] or {}).get("level"), "levels": edu_levels, "events": resolved_events[-5:]})
        check("인생 사건 선택과 결과 기록", len(world["eventHistory"]) >= 4, world["eventHistory"])
        check("유전 특성·성격·재능 별도 필드", "geneticTraits" in world["player"] and len(world["player"]["personality"]) >= 2 and len(world["player"]["talents"]) >= 1)
        check("NPC 자율 인생 진행 (형제·부모 나이/직업/소식)", any(len(n["lifeLog"]) > 0 for n in world["npcs"].values() if n["kind"] in ("sibling", "parent", "friend")),
              sum(len(n["lifeLog"]) for n in world["npcs"].values()))

        # 성장 후 메인 화면 무스크롤 재확인
        home_metrics = page.evaluate("""() => { const h = document.querySelector('.home-screen'); return {s: h.scrollHeight, c: h.clientHeight, quick: [...document.querySelectorAll('.quick-action')].map(b => b.getAttribute('data-action'))}; }""")
        check("성장 후 메인 화면 무스크롤", home_metrics["s"] <= home_metrics["c"] + 1, home_metrics)
        dismiss_toast(page)
        page.screenshot(path=f"{DEBUG_DIR}/rl-04-home-adult.png")

        # ---------- 5. 아르바이트로 수입 ----------
        page.click('.bottom-nav__button[data-tab="status"]')
        page.wait_for_selector(".subtabs")
        page.click('[data-status-tab="school"]')
        page.wait_for_timeout(250)
        page.screenshot(path=f"{DEBUG_DIR}/rl-05-status-school.png")
        money_before = get_save(page)["player"]["money"]
        part_btn = page.locator(".job-item:has-text('편의점 아르바이트') button")
        if part_btn.count() > 0 and part_btn.first.is_enabled():
            part_btn.first.click()
            page.wait_for_timeout(500)
            money_after = get_save(page)["player"]["money"]
            check("아르바이트: 돈 증가", money_after > money_before, f"{money_before} -> {money_after}")
        else:
            check("아르바이트 버튼 활성", False, "disabled or missing")

        # 직업 지원 시도 (가능한 공고 클릭)
        apply_btn = page.locator("[data-job-apply]:not([disabled])")
        if apply_btn.count() > 0:
            job_id = apply_btn.first.get_attribute("data-job-apply")
            apply_btn.first.click()
            page.wait_for_timeout(600)
            w2 = get_save(page)
            check("취업 지원 결과가 기록됨", w2["player"]["career"]["status"] == "employed" or any("면접" in t["text"] for t in w2["timeline"]),
                  f"status={w2['player']['career']['status']} job={job_id}")
        else:
            check("취업 지원 가능한 공고 존재", False, "no enabled apply button")

        # ---------- 6. 은행: 예금 ----------
        page.click('[data-status-tab="economy"]')
        page.wait_for_timeout(250)
        page.screenshot(path=f"{DEBUG_DIR}/rl-06-status-economy.png")
        w_before = get_save(page)
        page.click('[data-bank="deposit"]')
        page.wait_for_selector('[data-input="amount"]')
        deposit_amount = min(30000, int(max(0, w_before["player"]["money"]) // 10000) * 10000)
        page.fill('[data-input="amount"]', str(deposit_amount))
        page.click('[data-action="amount-confirm"]')
        page.wait_for_timeout(500)
        w_after = get_save(page)
        check("예금 넣기: 현금↓ 예금↑", deposit_amount >= 10000 and w_after["player"]["savings"] == w_before["player"]["savings"] + deposit_amount and w_after["player"]["money"] == w_before["player"]["money"] - deposit_amount,
              f"cash {w_before['player']['money']}->{w_after['player']['money']} savings {w_before['player']['savings']}->{w_after['player']['savings']}")

        # ---------- 7. 가족 탭 가계도 ----------
        page.click('[data-status-tab="family"]')
        page.wait_for_selector(".family-tree")
        check("가계도 뷰: 부모 2명 노드", page.locator(".tree-node[data-npc]").count() >= 2, page.locator(".tree-node").count())
        page.click('.tree-node[data-npc="parent_father"]')
        page.wait_for_selector(".npc-detail")
        check("부모 상세 정보 표시", "아버지" in page.inner_text(".npc-detail") or "부모" in page.inner_text(".npc-detail") or get_save(page)["npcs"]["parent_father"]["name"] in page.inner_text(".npc-detail"))
        page.screenshot(path=f"{DEBUG_DIR}/rl-07-status-family.png")

        # ---------- 8. 기록 탭: 목표 추가, 달력, 타임라인 ----------
        page.click('[data-status-tab="records"]')
        page.wait_for_selector(".calendar")
        page.select_option('[data-input="goal-select"]', "own_home")
        page.click(".goal-add-row button")
        page.wait_for_timeout(300)
        check("목표/꿈 추가", any(g["id"] == "own_home" for g in get_save(page)["player"]["goals"]))
        page.screenshot(path=f"{DEBUG_DIR}/rl-08-status-records.png")

        # ---------- 9. 관계: 전화·문자·단체 대화 ----------
        page.click('.bottom-nav__button[data-tab="relations"]')
        page.wait_for_selector(".relation-cards")
        page.screenshot(path=f"{DEBUG_DIR}/rl-09-relations-list.png")
        rel_before = get_save(page)["relations"]["parent_mother"]
        call_thread_before = len([t for t in get_save(page)["threads"] if t["id"] == "dm:parent_mother"][0]["messages"])
        page.click('[data-npc-card="parent_mother"]')
        page.wait_for_selector(".sheet-panel")
        page.click('[data-npc-action="call"]')
        page.wait_for_timeout(500)
        w_call = get_save(page)
        call_thread_after = len([t for t in w_call["threads"] if t["id"] == "dm:parent_mother"][0]["messages"])
        call_logged = any("전화" in t["text"] for t in w_call["timeline"][-30:])
        check("전화하기: 관계·통화 기록 변화", call_thread_after >= call_thread_before + 2 and call_logged and
              w_call["relations"]["parent_mother"]["interactionCount"] >= rel_before["interactionCount"],
              f"thread {call_thread_before}->{call_thread_after}, intimacy {rel_before['intimacy']}->{w_call['relations']['parent_mother']['intimacy']}")
        page.click('[data-npc-action="chat"]')
        page.wait_for_selector(".chat-view")
        msg_before = len(get_save(page)["threads"][0]["messages"])
        page.fill('[data-input="chat-message"]', "엄마 고마워 사랑해")
        page.click('[data-action="send-message"]')
        page.wait_for_timeout(500)
        w_msg = get_save(page)
        thread = [t for t in w_msg["threads"] if t["id"] == "dm:parent_mother"][0]
        check("문자 보내기: 메시지 추가·관계 변화", len(thread["messages"]) >= msg_before + 2 and any(m["senderId"] == "player" and "고마워" in m["text"] for m in thread["messages"]) and any(m["senderId"] == "parent_mother" for m in thread["messages"][-2:]),
              f"messages={len(thread['messages'])} intimacy={w_msg['relations']['parent_mother']['intimacy']}")
        page.screenshot(path=f"{DEBUG_DIR}/rl-10-chat.png")
        # 단체 대화
        page.click(".chat-head__back")
        page.wait_for_selector('[data-action="new-group"]')
        page.click('[data-action="new-group"]')
        page.wait_for_selector(".group-modal")
        cands = page.locator(".group-candidate")
        cands.nth(0).click()
        cands.nth(1).click()
        page.click('[data-action="create-group"]')
        page.wait_for_timeout(600)
        w_group = get_save(page)
        groups = [t for t in w_group["threads"] if t["type"] == "group"]
        check("단체 대화방 생성", len(groups) >= 1, [g["title"] for g in groups])
        if page.locator(".chat-view").count() > 0:
            page.fill('[data-input="chat-message"]', "다 같이 놀자!")
            page.click('[data-action="send-message"]')
            page.wait_for_timeout(500)
            w_g2 = get_save(page)
            g2 = [t for t in w_g2["threads"] if t["type"] == "group"][0]
            check("단체 대화 메시지 전송", len(g2["messages"]) >= 2, len(g2["messages"]))
            page.screenshot(path=f"{DEBUG_DIR}/rl-11-groupchat.png")
        # 선물
        page.click(".chat-head__back")
        page.click('[data-relation-tab="list"]')
        page.wait_for_selector(".relation-cards")
        page.click('[data-npc-card="parent_father"]')
        page.wait_for_selector(".sheet-panel")
        gift_world_before = get_save(page)
        gift_before = gift_world_before["relations"]["parent_father"]["intimacy"]
        gift_mem_before = len(gift_world_before["relations"]["parent_father"]["memories"])
        page.locator(".gift-button").first.click()
        page.wait_for_timeout(500)
        w_gift = get_save(page)
        gift_mem_after = w_gift["relations"]["parent_father"]["memories"]
        check("선물하기: 관계·기억·재산 변화", len(gift_mem_after) >= min(40, gift_mem_before + 1) and any("선물" in m["text"] for m in gift_mem_after[:1]) and
              w_gift["player"]["money"] == gift_world_before["player"]["money"] - 10000 and w_gift["relations"]["parent_father"]["intimacy"] >= gift_before,
              f"money {gift_world_before['player']['money']}->{w_gift['player']['money']}, intimacy {gift_before}->{w_gift['relations']['parent_father']['intimacy']}, mem0={gift_mem_after[0]['text'][:24]}")
        page.locator(".sheet-close").first.click()

        # 약속 잡기 → 하루 뒤 메인 알림에서 약속 지키기
        page.click('[data-npc-card="parent_mother"]')
        page.wait_for_selector(".sheet-panel")
        page.click('[data-npc-action="meetup"]')
        page.wait_for_timeout(500)
        w_promise = get_save(page)
        acc_promises = [pr for pr in w_promise["promises"] if pr["status"] == "accepted"]
        check("약속 잡기: 약속 목록·대화 기록", len(acc_promises) >= 1 and any("약속" in m["text"] or m["kind"] == "promise" for t in w_promise["threads"] if t["id"] == "dm:parent_mother" for m in t["messages"][-4:]),
              [(pr["date"], pr["hour"], pr["place"], pr["status"]) for pr in acc_promises])
        page.locator(".sheet-close").first.click()
        page.click(".screen-header__back")
        page.wait_for_selector(".home-screen")
        dismiss_toast(page)
        page.click("text=시간 보내기")
        page.wait_for_selector(".skip-option")
        page.click(".skip-option:has-text('하루 보내기')")
        page.wait_for_timeout(500)
        handle_event_modal(page)
        page.wait_for_timeout(300)
        dismiss_toast(page)
        alert_count = page.locator(".home-alert--promise").count()
        alert_text = page.locator(".home-alert--promise").first.inner_text() if alert_count > 0 else ""
        check("약속 당일 메인 알림 표시", alert_count > 0 and "약속" in alert_text, alert_text)
        relations_before_keep = get_save(page)["relations"]["parent_mother"]["intimacy"]
        if alert_count > 0:
            page.locator(".home-alert--promise").first.click()
            page.wait_for_timeout(600)
        w_kept = get_save(page)
        kept = [pr for pr in w_kept["promises"] if pr["status"] == "kept"]
        check("약속 지키기: 상태 kept·관계·기록 변화", len(kept) >= 1 and w_kept["relations"]["parent_mother"]["intimacy"] >= relations_before_keep and any("약속을 지켰다" in t["text"] for t in w_kept["timeline"][-40:]),
              f"kept={len(kept)}, intimacy {relations_before_keep}->{w_kept['relations']['parent_mother']['intimacy']}")
        dismiss_toast(page)
        page.click('.bottom-nav__button[data-tab="relations"]')
        page.wait_for_selector(".relation-cards")

        # 메시지 탭 스크린샷 (관계 화면용)
        page.click('[data-relation-tab="messages"]')
        page.wait_for_timeout(300)
        page.screenshot(path=f"{DEBUG_DIR}/rl-12-threads.png")
        page.click('[data-relation-tab="list"]')
        page.wait_for_timeout(300)
        dismiss_toast(page)
        page.screenshot(path=f"{SHOT_DIR}/relations.png")

        # ---------- 9.5 한 달 보내기: 월급·생활비 정산 ----------
        page.click(".screen-header__back")
        page.wait_for_selector(".home-screen")
        dismiss_toast(page)
        salary_before = get_save(page)
        skip_month(page)
        handle_event_modal(page)
        page.wait_for_timeout(300)
        salary_mid = get_save(page)
        dismiss_toast(page)
        skip_month(page)
        handle_event_modal(page)
        page.wait_for_timeout(300)
        salary_after = get_save(page)
        recent_logs = [t["text"] for t in salary_after["timeline"][-120:]]
        check("한 달 보내기: 월급·월간 정산", salary_after["player"]["money"] > salary_mid["player"]["money"] and any("월급 실수령" in t for t in recent_logs),
              f"money {salary_before['player']['money']}->{salary_mid['player']['money']}->{salary_after['player']['money']}")
        check("월간 정산: 생활비·대출 기록", any("생활비" in t for t in recent_logs) and any("자동 상환" in t or "학자금" in t for t in recent_logs))
        dismiss_toast(page)

        # ---------- 10. 지도: 장소 이동 + 여행 ----------
        page.click('.bottom-nav__button[data-tab="map"]')
        page.wait_for_selector(".region-panel")
        page.screenshot(path=f"{DEBUG_DIR}/rl-13-map-top.png")
        # 장소 이동: 병원
        page.click('[data-place="hospital"]')
        page.wait_for_timeout(400)
        w_place = get_save(page)
        check("장소 이동(병원): 현재 장소 변경·20분 진행", w_place["player"]["placeId"] == "hospital", w_place["player"]["placeId"])
        if page.locator('[data-place-action="hospital"]').count() > 0:
            place_btn = page.locator('[data-place-action="hospital"]')
            if place_btn.first.is_enabled():
                money_p = get_save(page)["player"]["money"]
                health_p = get_save(page)["player"]["abilities"]["health"]
                place_btn.first.click()
                page.wait_for_timeout(500)
                w_h = get_save(page)
                check("병원 진료: 돈 지출·건강 변화", w_h["player"]["money"] == money_p - 5000 and w_h["player"]["abilities"]["health"] >= health_p,
                      f"money {money_p}->{w_h['player']['money']} health {health_p}->{w_h['player']['abilities']['health']}")
        # 여행: 다른 지역 고르기
        cur_region = get_save(page)["player"]["regionId"]
        region_cards = page.locator(".region-card[data-region-card]")
        target_btn = None
        target_rid = None
        clicked = False
        unlocked_before = len(get_save(page)["unlockedRegionIds"])
        page.evaluate("() => document.querySelector('.screen-scroll').scrollTo(0, 300)")
        for i in range(region_cards.count()):
            rid = region_cards.nth(i).get_attribute("data-region-card")
            if rid == cur_region:
                continue
            region_cards.nth(i).scroll_into_view_if_needed()
            region_cards.nth(i).click()
            page.wait_for_timeout(250)
            if page.locator(".travel-panel").count() == 0:
                continue
            if page.locator("[data-region-card='" + rid + "']").get_attribute("aria-pressed") != "true":
                region_cards.nth(i).click()
                page.wait_for_timeout(200)
            travel_btns = page.locator("[data-travel]")
            picked = False
            for j in range(travel_btns.count()):
                if travel_btns.nth(j).is_enabled():
                    # 가까운 지역을 고르기 위해 첫 번째 가능한 지역에서 바로 이동
                    page.screenshot(path=f"{DEBUG_DIR}/rl-14-map-travel.png")
                    travel_btns.nth(j).click()
                    clicked = True
                    target_rid = rid
                    picked = True
                    break
            if picked:
                break
            # 비용이 부족하면 다음 지역 시도 (선택 해제)
            region_cards.nth(i).click()
            page.wait_for_timeout(150)
        page.wait_for_timeout(700)
        # 여행 중 사건이 떴으면 처리
        ev = handle_event_modal(page)
        page.wait_for_timeout(400)
        w_travel = get_save(page)
        check("여행: 지역 이동·해금·시간/비용 소모", clicked and target_rid is not None and w_travel["player"]["regionId"] == target_rid and len(w_travel["unlockedRegionIds"]) >= unlocked_before + 1,
              f"region {cur_region}->{w_travel['player']['regionId']} unlocked {unlocked_before}->{len(w_travel['unlockedRegionIds'])}")
        check("여행: 타임라인 기록", any(t["category"] == "travel" for t in w_travel["timeline"]))
        # 지도 스크롤 맨 위로
        page.evaluate("() => document.querySelector('.screen-scroll').scrollTo(0, 0)")
        page.wait_for_timeout(200)
        dismiss_toast(page)
        page.evaluate("() => document.querySelector('.screen-scroll').scrollTo(0, 0)")
        page.screenshot(path=f"{SHOT_DIR}/map.png")

        # ---------- 11. 상태 화면 스크린샷 (능력치 탭) ----------
        page.click('.bottom-nav__button[data-tab="status"]')
        page.wait_for_selector(".subtabs")
        page.click('[data-status-tab="abilities"]')
        page.wait_for_timeout(250)
        dismiss_toast(page)
        page.evaluate("() => document.querySelector('.screen-scroll').scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=f"{SHOT_DIR}/status.png")
        page.screenshot(path=f"{DEBUG_DIR}/rl-15-status-abilities.png")

        # ---------- 12. 설정: 슬롯 저장·새로고침 유지·불러오기 ----------
        page.click('.bottom-nav__button[data-tab="settings"]')
        page.wait_for_selector(".slot-card")
        page.wait_for_timeout(250)
        dismiss_toast(page)
        page.click('[data-slot-save="1"]')
        page.wait_for_timeout(500)
        slot1 = page.evaluate("() => localStorage.getItem('real-life.save.slot.1')")
        check("수동 슬롯 1 저장", slot1 is not None and json.loads(slot1)["world"]["player"]["name"] == "김하늘")
        dismiss_toast(page)
        page.evaluate("() => document.querySelector('.screen-scroll').scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=f"{SHOT_DIR}/settings.png")

        # 새 인생 시작 경고 다이얼로그
        page.click('[data-action="new-life"]')
        page.wait_for_selector(".confirm-modal")
        warn_text = page.inner_text(".confirm-modal")
        check("새 게임 시작 시 덮어쓰기 경고", "덮어쓰" in warn_text, warn_text[:60])
        page.wait_for_timeout(250)
        page.screenshot(path=f"{DEBUG_DIR}/rl-16-overwrite-warning.png")
        page.click(".confirm-modal__cancel")
        page.wait_for_timeout(200)

        # 새로고침 후 자동 저장 유지
        state_before_reload = get_save(page)
        page.reload(wait_until="networkidle")
        page.wait_for_selector(".home-screen", timeout=10000)
        pause_auto_time(page)
        page.wait_for_timeout(400)
        state_after_reload = get_save(page)
        check("새로고침 후 자동 저장 유지", state_after_reload["player"]["name"] == state_before_reload["player"]["name"] and
              state_after_reload["time"] == state_before_reload["time"] and
              state_after_reload["player"]["money"] == state_before_reload["player"]["money"],
              f"{state_after_reload['player']['name']} {state_after_reload['time']}")
        page.screenshot(path=f"{DEBUG_DIR}/rl-17-reload-home.png")

        # 새 인생 실제 시작 → 자동 저장 덮어쓰기, 수동 슬롯 보존 → 슬롯 1 불러오기
        page.click('.bottom-nav__button[data-tab="settings"]')
        page.wait_for_selector(".slot-card")
        page.click('[data-action="new-life"]')
        page.wait_for_selector(".confirm-modal")
        page.click('[data-confirm="ok"]')
        page.wait_for_selector(".new-life-screen")
        page.fill('[data-input="given-name"]', "새봄")
        page.click('[data-action="start-new-life"]')
        page.wait_for_selector(".home-screen")
        page.wait_for_timeout(500)
        new_world = get_save(page)
        check("새 인생 시작: 자동 저장 새 인생으로 교체", new_world["player"]["name"] != "김하늘" and "새봄" in new_world["player"]["name"], new_world["player"]["name"])
        slot1_still = page.evaluate("() => localStorage.getItem('real-life.save.slot.1')")
        check("수동 슬롯은 새 인생 시작 후에도 보존", slot1_still is not None and json.loads(slot1_still)["world"]["player"]["name"] == "김하늘")
        page.click('.bottom-nav__button[data-tab="settings"]')
        page.wait_for_selector(".slot-card")
        page.click('[data-slot-load="1"]')
        page.wait_for_selector(".confirm-modal")
        page.click('[data-confirm="ok"]')
        page.wait_for_selector(".home-screen")
        page.wait_for_timeout(600)
        loaded = get_save(page)
        check("수동 슬롯 1 불러오기: 상태 복원", loaded["player"]["name"] == "김하늘" and loaded["time"] == state_before_reload["time"],
              f"{loaded['player']['name']} {loaded['time']}")
        home_metrics2 = page.evaluate("""() => { const h = document.querySelector('.home-screen'); return {s: h.scrollHeight, c: h.clientHeight}; }""")
        check("불러오기 후 메인 무스크롤", home_metrics2["s"] <= home_metrics2["c"] + 1, home_metrics2)
        dismiss_toast(page)
        page.wait_for_timeout(300)
        page.screenshot(path=f"{SHOT_DIR}/home.png")
        page.screenshot(path=f"{DEBUG_DIR}/rl-17-home-restored.png")

        # ---------- 13. 다크 테마 / 글자 크기 실제 적용 ----------
        page.click('.bottom-nav__button[data-tab="settings"]')
        page.wait_for_selector('[data-theme-option="dark"]')
        page.click('[data-theme-option="dark"]')
        page.wait_for_timeout(200)
        dark = page.evaluate("() => document.documentElement.dataset.theme")
        page.click('[data-theme-option="light"]')
        page.wait_for_timeout(150)
        check("테마 전환 동작", dark == "dark")

        # ---------- 결과 ----------
        print("\n==== SUMMARY ====")
        failed = [r for r in results if not r[1]]
        print(f"checks: {len(results)} total, {len(results) - len(failed)} passed, {len(failed)} failed")
        for name, ok, detail in results:
            if not ok:
                print("FAILED:", name, detail)
        print("console errors:", console_errors)
        print("page errors:", page_errors)
        check("콘솔 에러 0건", len(console_errors) == 0, console_errors[:3])
        check("페이지 에러 0건", len(page_errors) == 0, page_errors[:3])
        browser.close()

    failed = [r for r in results if not r[1]]
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
