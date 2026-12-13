/* ==========================================================================
   실리콘 작업 앱 PC 버전 - 추가 섹션
   오늘의 일정 · 거래명세표 · 견적서 · 발주 · 재고 · 직원 연차 · 회사 정보
   (작업 앱 PC.html 에서 불러옴. sb / clientsCache / materialsCache / additivesCache /
    navigateTo 는 작업 앱 본문 스크립트의 것을 그대로 사용)
   필요한 테이블: 작업앱_supabase_PC섹션.sql
   ========================================================================== */
(function () {
'use strict';

/* ---------------- 공통 도구 ---------------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = Number(String(v ?? '').replace(/,/g, '').trim()); return isFinite(n) ? n : 0; };
const won = n => Math.round(num(n)).toLocaleString('ko-KR');
const fmtQty = n => num(n).toLocaleString('ko-KR', { maximumFractionDigits: 3 });
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const parseYmd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const dateLabel = s => { if (!s) return ''; const d = parseYmd(s); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} (${WD[d.getDay()]})`; };
const shortDate = s => { if (!s) return ''; const d = parseYmd(s); return `${d.getMonth() + 1}/${d.getDate()} (${WD[d.getDay()]})`; };
const dotDate = s => s ? s.replace(/-/g, '.') : '';
const weekdays = (a, b) => { let n = 0; if (!a || !b || a > b) return 0; for (let d = a; d <= b; d = addDays(d, 1)) { const w = parseYmd(d).getDay(); if (w !== 0 && w !== 6) n++; } return n; };

function korAmount(n) {
    n = Math.round(num(n)); if (n <= 0) return '영';
    const dg = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'], sm = ['', '십', '백', '천'], bg = ['', '만', '억', '조'];
    let res = '', i = 0;
    while (n > 0) {
        let c = n % 10000, s = '';
        for (let j = 0; j < 4; j++) { const d = c % 10; if (d) s = dg[d] + sm[j] + s; c = Math.floor(c / 10); }
        if (s) res = s + bg[i] + res;
        n = Math.floor(n / 10000); i++;
    }
    return res;
}

let missingTables = false;
const isMissing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache|Could not find the table/i.test(e.message || ''));
async function q(p) {
    const { data, error } = await p;
    if (error) { if (isMissing(error)) missingTables = true; console.error(error); throw error; }
    return data;
}

function toast(msg) {
    const t = document.createElement('div');
    t.className = 'ps-toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('out'), 1800);
    setTimeout(() => t.remove(), 2200);
}

/* ---------------- 달력: PC의 모든 날짜 칸(input type=date)에 기본 달력 대신 표시 ----------------
   칸을 누르면 열림 · 숫자 직접 입력도 그대로 가능 · ↑↓←→ 이동, PageUp/Down 달 이동, Enter 선택, Esc 닫기 */
(function datePicker() {
    let pop = null, inp = null, view = null, sel = '', kf = '', mode = 'day';
    const ARW = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="${d}"/></svg>`;
    const close = () => { if (pop) pop.remove(); pop = null; inp = null; };
    const outOfRange = s => (inp.min && s < inp.min) || (inp.max && s > inp.max);
    const pick = s => {
        if (!inp || (s && outOfRange(s))) return;
        const el = inp; close();
        el.value = s;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.focus();
    };
    const place = () => {
        if (!pop || !inp) return;
        const r = inp.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth;
        let top = r.bottom + 6;
        if (top + h > innerHeight - 8 && r.top - h - 6 > 8) top = r.top - h - 6;
        pop.style.top = Math.max(8, top) + 'px';
        pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    };
    const draw = () => {
        const y = view.getFullYear(), mo = view.getMonth(), t = today();
        if (mode === 'month') {
            pop.innerHTML = `
                <div class="dp-h"><button type="button" class="dp-nav" data-nav="-12" aria-label="이전 해">${ARW('15 18 9 12 15 6')}</button>
                    <button type="button" class="dp-t" data-mode>${y}년</button>
                    <button type="button" class="dp-nav" data-nav="12" aria-label="다음 해">${ARW('9 18 15 12 9 6')}</button></div>
                <div class="dp-months">${Array.from({ length: 12 }, (_, i) => `<button type="button" data-month="${i}" class="${i === mo ? 'on' : ''}">${i + 1}월</button>`).join('')}</div>`;
            return;
        }
        const start = new Date(y, mo, 1 - new Date(y, mo, 1).getDay());
        let cells = '';
        for (let i = 0; i < 42; i++) {
            const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), s = ymd(d), w = d.getDay();
            const cls = ['dp-d', d.getMonth() !== mo && 'out', w === 0 && 'sun', w === 6 && 'sat', s === t && 'today', s === sel && 'on', s === kf && 'kf'].filter(Boolean).join(' ');
            cells += `<button type="button" class="${cls}" data-d="${s}" ${outOfRange(s) ? 'disabled' : ''}>${d.getDate()}</button>`;
        }
        const tt = parseYmd(t);
        pop.innerHTML = `
            <div class="dp-h"><button type="button" class="dp-nav" data-nav="-1" aria-label="이전 달">${ARW('15 18 9 12 15 6')}</button>
                <button type="button" class="dp-t" data-mode title="연·월 고르기">${y}년 ${mo + 1}월 <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg></button>
                <button type="button" class="dp-nav" data-nav="1" aria-label="다음 달">${ARW('9 18 15 12 9 6')}</button></div>
            <div class="dp-w">${WD.map((w, i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</span>`).join('')}</div>
            <div class="dp-g">${cells}</div>
            <div class="dp-f">
                <button type="button" class="dp-today" data-d="${t}">오늘 · ${tt.getMonth() + 1}월 ${tt.getDate()}일 (${WD[tt.getDay()]})</button>
                ${inp.required || inp.dataset.noClear != null ? '' : '<button type="button" class="dp-clear" data-clear>지우기</button>'}
            </div>`;
    };
    const open = el => {
        if (pop && inp === el) return;
        close();
        inp = el; sel = el.value || ''; kf = sel || today(); mode = 'day';
        const b = parseYmd(kf); view = new Date(b.getFullYear(), b.getMonth(), 1);
        pop = document.createElement('div');
        pop.className = 'dp-pop';
        document.body.appendChild(pop);
        draw(); place();
    };
    const moveKf = n => {
        kf = addDays(kf, n);
        const d = parseYmd(kf);
        if (d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear()) view = new Date(d.getFullYear(), d.getMonth(), 1);
        draw();
    };

    document.addEventListener('click', e => {
        const el = e.target.closest && e.target.closest('input[type=date]');
        if (el && !el.disabled && !el.readOnly) open(el);
    });
    document.addEventListener('mousedown', e => {
        if (!pop) return;
        if (pop.contains(e.target)) { e.preventDefault(); return; } /* 칸의 포커스 유지 */
        if (e.target !== inp) close();
    }, true);
    document.addEventListener('focusin', e => { if (pop && e.target !== inp && !pop.contains(e.target)) close(); });
    addEventListener('resize', close);
    addEventListener('scroll', e => { if (pop && !pop.contains(e.target)) place(); }, true);
    /* 숫자를 직접 쳐서 바꾸면 달력도 따라감 */
    document.addEventListener('input', e => {
        if (!pop || e.target !== inp || !e.isTrusted) return;
        sel = inp.value || ''; if (sel) { kf = sel; const d = parseYmd(sel); view = new Date(d.getFullYear(), d.getMonth(), 1); }
        draw();
    });

    document.addEventListener('click', e => {
        if (!pop || !pop.contains(e.target)) return;
        e.stopPropagation();
        const b = e.target.closest('button'); if (!b || b.disabled) return;
        if (b.dataset.d) return pick(b.dataset.d);
        if (b.hasAttribute('data-clear')) return pick('');
        if (b.hasAttribute('data-mode')) { mode = mode === 'day' ? 'month' : 'day'; draw(); place(); return; }
        if (b.dataset.nav) { view = new Date(view.getFullYear(), view.getMonth() + Number(b.dataset.nav), 1); draw(); place(); return; }
        if (b.dataset.month) { view = new Date(view.getFullYear(), Number(b.dataset.month), 1); mode = 'day'; draw(); place(); }
    }, true);

    /* 키보드: 날짜 칸에서 Alt+↓ / F4 / Space 로 열기, 열린 뒤엔 방향키로 이동 */
    addEventListener('keydown', e => {
        const t = e.target;
        if (!pop) {
            if (t && t.matches && t.matches('input[type=date]') && (e.key === 'F4' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown'))) { e.preventDefault(); open(t); }
            return;
        }
        if (t !== inp) return;
        const k = e.key;
        if (k === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
        if (k === 'Tab') { close(); return; }
        if (mode !== 'day') return;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[k];
        if (step) { e.preventDefault(); e.stopImmediatePropagation(); moveKf(step); return; }
        if (k === 'PageUp' || k === 'PageDown') {
            e.preventDefault(); e.stopImmediatePropagation();
            const d = parseYmd(kf), n = new Date(d.getFullYear(), d.getMonth() + (k === 'PageUp' ? -1 : 1), 1);
            const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
            kf = ymd(new Date(n.getFullYear(), n.getMonth(), Math.min(d.getDate(), last)));
            view = n; draw(); return;
        }
        if (k === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); pick(kf); }
    }, true);
})();

/* 팝업: guard=true 이면 입력 후 닫을 때 한 번 확인 */
function openModal({ title, width = 560, body, foot = '', guard = false, flush = false }) {
    const ov = document.createElement('div');
    ov.className = 'ps-ov fixed inset-0';
    ov.innerHTML = `
        <div class="ps-modal" style="max-width:${width}px">
            <div class="ps-mh"><h3>${title}</h3><button type="button" class="ps-x" data-close aria-label="닫기">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#191F28" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
            <div class="ps-mb${flush ? ' flush' : ''}">${body}</div>
            ${foot ? `<div class="ps-mf">${foot}</div>` : ''}
        </div>`;
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    let dirty = false;
    if (guard) { ov.addEventListener('input', () => dirty = true); ov.addEventListener('change', () => dirty = true); }
    const close = (force) => {
        if (force !== true && dirty && !confirm('저장하지 않은 내용이 사라져요. 닫을까요?')) return;
        ov.remove();
        if (!document.querySelector('body > .fixed.inset-0')) document.body.style.overflow = '';
    };
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) close(); });
    return { el: ov, close, $: s => ov.querySelector(s), $$: s => [...ov.querySelectorAll(s)], clean: () => { dirty = false; } };
}
const val = (m, name) => { const el = m.$(`[name="${name}"]`); return el ? el.value.trim() : ''; };

/* ---------------- 데이터 ---------------- */
const store = { schedules: [], docs: [], items: [], employees: [], leaves: [], company: {}, products: [] };
const load = {
    schedules: async () => store.schedules = await q(sb.from('work_schedules').select('*').order('date').order('time', { nullsFirst: true })),
    docs: async () => store.docs = await q(sb.from('work_docs').select('*').order('doc_date', { ascending: false }).order('doc_no', { ascending: false })),
    items: async () => store.items = await q(sb.from('work_stock_items').select('*').order('category').order('name')),
    employees: async () => store.employees = await q(sb.from('work_employees').select('*').order('hire_date', { nullsFirst: false }).order('name')),
    leaves: async () => store.leaves = await q(sb.from('work_leaves').select('*').order('start_date', { ascending: false })),
    company: async () => { const d = await q(sb.from('work_settings').select('*').eq('key', 'company')); store.company = (d[0] && d[0].value) || {}; },
    products: async () => store.products = await q(sb.from('work_products').select('*').order('client_name', { nullsFirst: true }).order('name')),
};
async function saveRow(table, row, id) {
    return id
        ? q(sb.from(table).update(row).eq('id', id).select().single())
        : q(sb.from(table).insert(row).select().single());
}
async function ensureClient(name) {
    if (!name || (typeof clientsCache !== 'undefined' && clientsCache.includes(name))) return;
    await sb.from('clients').insert({ name });
    if (typeof refreshClientsCache === 'function') refreshClientsCache();
}
const lowItems = () => store.items.filter(i => num(i.min_qty) > 0 && num(i.qty) <= num(i.min_qty));
const empName = id => (store.employees.find(e => e.id === id) || {}).name || '(삭제된 직원)';
const itemsSummary = items => { const v = (items || []).filter(i => i.name); return v.length ? esc(v[0].name) + (v.length > 1 ? ` <span class="ps-mute">외 ${v.length - 1}건</span>` : '') : '<span class="ps-mute">-</span>'; };

function refreshDatalists() {
    let dl = document.getElementById('psClients');
    if (!dl) { dl = document.createElement('datalist'); dl.id = 'psClients'; document.body.appendChild(dl); }
    dl.innerHTML = (typeof clientsCache !== 'undefined' ? clientsCache : []).map(n => `<option value="${esc(n)}">`).join('');
    let il = document.getElementById('psItemNames');
    if (!il) { il = document.createElement('datalist'); il.id = 'psItemNames'; document.body.appendChild(il); }
    const names = new Set(store.items.map(i => i.name));
    store.docs.forEach(d => (d.items || []).forEach(it => it.name && names.add(it.name)));
    il.innerHTML = [...names].map(n => `<option value="${esc(n)}">`).join('');
}

/* ---------------- 섹션 틀 ---------------- */
const SECTIONS = {
    schedule:  { nav: 'pcNavSchedule',  render: v => renderSchedule(v) },
    statement: { nav: 'pcNavStatement', render: v => renderDocs(v, 'statement') },
    quote:     { nav: 'pcNavQuote',     render: v => renderDocs(v, 'quote') },
    order:     { nav: 'pcNavOrder',     render: v => renderDocs(v, 'order') },
    stock:     { nav: 'pcNavStock',     render: v => renderStock(v) },
    leave:     { nav: 'pcNavLeave',     render: v => renderLeave(v) },
    clients:   { nav: 'pcNavClient',    render: v => renderClients(v) },
    blend:     { nav: 'pcNavBlend',     render: v => renderBlend(v) },
    products:  { nav: 'pcNavProducts',  render: v => renderProducts(v) },
    trash:     { nav: 'pcNavTrash',     render: v => renderTrash(v) },
    company:   { nav: 'pcNavCompany',   render: v => renderCompany(v) },
    access:    { nav: 'pcNavAccess',    render: v => renderAccess(v) },
};
let current = null;
const view = () => document.getElementById('pcSectionView');

function pcSetActive(id) {
    document.querySelectorAll('#pcSidebar .pc-nav').forEach(b => b.classList.toggle('active', b.id === id));
}

/* 뒤로가기: 지나온 화면 기억 */
const navStack = [];
let curScreen = null, backing = false;
function pushScreen(id) {
    if (curScreen && curScreen !== id && !backing) { navStack.push(curScreen); if (navStack.length > 30) navStack.shift(); }
    curScreen = id;
}
window.pcBack = function () {
    let prev = navStack.pop();
    while (prev && prev === curScreen) prev = navStack.pop();
    backing = true;
    try {
        if (!prev) pcOpenSection('schedule');
        else if (prev.startsWith('sec:')) pcOpenSection(prev.slice(4));
        else navigateTo(prev.slice(5));
    } finally { backing = false; }
};
/* 반응형: 제목 옆 메뉴 버튼 (예전 뒤로가기 자리) */
const BACK_BTN = '<button type="button" class="pc-back pc-menu" onclick="pcDrawer(true)" aria-label="메뉴 열기"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"></line><line x1="4" y1="12" x2="20" y2="12"></line><line x1="4" y1="18" x2="20" y2="18"></line></svg></button>';
function addBackBtn(v) {
    const t = v.querySelector('.ps-head > .ps-title');
    if (!t || t.parentElement.classList.contains('pc-title-row')) return;
    const row = document.createElement('div'); row.className = 'pc-title-row';
    t.replaceWith(row); row.innerHTML = BACK_BTN; row.appendChild(t);
}

window.pcOpenSection = async function (key) {
    if (!SECTIONS[key]) key = 'schedule';
    if (!auth.user) return;
    if (!can(key)) {
        const alt = firstAllowed();
        if (!alt) { if (can('form')) navigateTo('formView'); else if (can('logs')) navigateTo('listView'); return; }
        key = alt;
    }
    const switching = current !== key || !document.getElementById('pcSectionView').classList.contains('active');
    current = key;
    pushScreen('sec:' + key);
    if (!view().classList.contains('active')) navigateTo('pcSectionView');
    pcSetActive(SECTIONS[key].nav);
    history.replaceState(null, '', '#' + key);
    if (switching) { view().innerHTML = '<div class="ps-wrap"><div class="ps-empty">불러오는 중입니다...</div></div>'; window.scrollTo(0, 0); }
    await rerender();
};

async function rerender() {
    const v = view(), key = current;
    try {
        await SECTIONS[key].render(v);
        if (current === key) addBackBtn(v);
    } catch (e) {
        if (current !== key) return;
        v.onclick = null;
        v.innerHTML = missingTables ? setupHtml() : `<div class="ps-wrap"><div class="ps-card ps-empty">불러오지 못했어요: ${esc(e.message || e)}</div></div>`;
    }
}

function setupHtml() {
    return `<div class="ps-wrap"><div class="ps-card" style="padding:32px;max-width:640px">
        <div style="font-size:18px;font-weight:700;margin-bottom:8px">처음 한 번 준비가 필요해요</div>
        <p style="color:#4E5968;font-size:14px;line-height:1.7">이 섹션에 쓰는 표가 아직 Supabase에 없어요.<br>
        <b>작업앱/작업앱_supabase_PC섹션.sql</b> 파일 내용을 Supabase 대시보드 → SQL Editor에 붙여넣고 Run 해 주세요.<br>
        실행한 뒤 이 화면을 새로고침하면 바로 쓸 수 있어요.</p>
        <button class="ps-btn pri" style="margin-top:16px" onclick="location.reload()">새로고침</button></div></div>`;
}

/* 날짜/색 표시 */
const KIND_COLORS = { 납품: ['#E8F3FF', '#3182F6'], 작업: ['#E6F7EF', '#12A26A'], 미팅: ['#F3EEFF', '#7B5CF0'], 입고: ['#FFF4E0', '#E08A00'], 기타: ['#F2F4F6', '#4E5968'], 연차: ['#FDECEE', '#F04452'] };
const badge = (k, label) => { const [bg, fg] = KIND_COLORS[k] || KIND_COLORS['기타']; return `<span class="ps-badge" style="background:${bg};color:${fg}">${esc(label || k)}</span>`; };

/* =====================================================================
   1. 오늘의 일정
   ===================================================================== */
let schedDate = today();
let schedQ = '';
let schedShowDone = false;   /* 끝난 일정 보기 */
let schedRange = '3m';   /* 검색 기간: 3m·6m·1y·all (기본 최근 3개월) */
const SCHED_RANGES = [['3m', '최근 3개월', 91], ['6m', '최근 6개월', 183], ['1y', '최근 1년', 365], ['all', '전체', 0]];
const SCHED_KINDS = ['작업', '납품', '미팅', '입고', '기타'];

async function renderSchedule(v) {
    const d = schedDate = today();   /* 날짜 이동 없음: 항상 오늘 기준 */
    const [logs] = await Promise.all([
        q(sb.from('work_logs').select('id,type,title,subtitle,created_at').is('deleted_at', null)
            .gte('created_at', parseYmd(d).toISOString()).lt('created_at', parseYmd(addDays(d, 1)).toISOString()).order('created_at')),
        load.schedules(), load.docs(), load.items(), load.employees(), load.leaves(),
    ]);
    if (current !== 'schedule') return;

    const t = today();
    const isToday = d === t;
    /* 로그인한 직원의 남은 연차 */
    const me = auth.user && store.employees.find(e => e.id === auth.user.id);
    let myLeaveHtml = '';
    if (me && !can('access')) {   /* 직원(사원·대리 급) 로그인일 때만 */
        const li = leaveInfo(me);
        myLeaveHtml = `<div class="ps-card ps-myleave">
            <div><div class="l">${esc(me.name)}님의 남은 연차</div>
                ${li.left === null ? '<div class="t" style="margin-top:4px">입사일이 없어 계산할 수 없어요</div>' : `<div class="n">${fmtQty(li.left)}<small>일</small></div>`}</div>
            ${li.left === null ? '' : `<div style="margin-left:auto;text-align:right">
                <div class="t">발생 ${fmtQty(li.granted)}일 · 사용 ${fmtQty(li.used)}일</div>
                <div class="l" style="margin-top:2px">${li.period}</div></div>`}
        </div>`;
    }
    const md = x => { const z = parseYmd(x); return `${z.getMonth() + 1}/${z.getDate()}`; };
    /* 기록된 일정 중 완료 안 한 것 전부 (지난 것·앞으로 것 모두). 완료한 것은 숨기고 검색으로 찾음 */
    const todays = store.schedules.filter(s => !s.done)
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
    const incoming = store.docs.filter(x => x.kind === 'order' && x.status !== '입고완료' && x.due_date === d);
    const late = store.docs.filter(x => x.kind === 'order' && x.status !== '입고완료' && x.due_date && x.due_date < t);
    /* 직원 연차: 오늘 화면에선 등록한 연차를 끝나는 날이 지날 때까지 계속 표시 */
    const offs = store.leaves.filter(l => isToday ? l.end_date >= d : (l.start_date <= d && l.end_date >= d))
        .sort((a, b) => a.start_date.localeCompare(b.start_date));
    const low = lowItems();
    const upTo = addDays(d, 7);
    const upcoming = [
        ...store.docs.filter(x => x.kind === 'order' && x.status !== '입고완료' && x.due_date > d && x.due_date <= upTo)
            .map(x => ({ date: x.due_date, kind: '입고', title: `${x.client_name || '공급처 미입력'} 입고 예정`, subHtml: itemsSummary(x.items), act: 'open-order', id: x.id })),
        ...store.leaves.filter(l => !isToday && l.end_date > d && l.start_date <= upTo)
            .map(l => ({ date: l.start_date > d ? l.start_date : addDays(d, 1), kind: '연차', label: l.kind || '연차', title: empName(l.employee_id), sub: [l.start_date === l.end_date ? '' : `${shortDate(l.start_date)} ~ ${shortDate(l.end_date)}`, l.memo || ''].filter(Boolean).join(' · '), act: 'go', sec: 'leave' })),
    ].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));


    /* 수정 버튼 (오른쪽 끝) — 줄의 다른 곳을 누르면 완료 ↔ 원래대로 */
    const editBtn = id => `<button type="button" class="ps-btn sm ps-edit" data-act="edit-s" data-id="${id}">수정</button>`;
    const schedRow = s => `
        <div class="ps-li ps-tog ${s.done ? 'done' : ''}" data-act="toggle" data-id="${s.id}" title="${s.done ? '누르면 원래대로' : '누르면 완료'}">
            ${s.date < d && !s.done ? `<div class="ps-time ps-late" title="${dateLabel(s.date)} 일정 · 아직 완료 안 됨">${md(s.date)}</div>` : `<div class="ps-time">${md(s.date)}</div>`}
            ${badge(s.kind)}
            <div class="ps-li-main">
                <div class="t">${esc(s.title)}</div>
                ${(s.client_name || s.memo) ? `<div class="s">${esc([s.client_name, s.memo].filter(Boolean).join(' · '))}</div>` : ''}
            </div>
            ${editBtn(s.id)}
        </div>`;

    const autoRows = [
        ...incoming.map(x => `
            <div class="ps-li"><div class="ps-time">${md(d)}</div>${badge('입고')}
                <div class="ps-li-main" data-act="open-order" data-id="${x.id}"><div class="t">${esc(x.client_name || '공급처 미입력')} 입고 예정</div><div class="s">발주 ${esc(x.doc_no)} · ${itemsSummary(x.items)}</div></div></div>`),
        ...offs.map(l => `
            <div class="ps-li"><div class="ps-time">${md(l.start_date > d ? l.start_date : d)}</div>${badge('연차', l.kind || '연차')}
                <div class="ps-li-main" data-act="go" data-sec="leave"><div class="t">${esc(empName(l.employee_id))}</div>${(() => { const sub = [l.start_date === l.end_date ? (l.start_date > d ? shortDate(l.start_date) : '') : `${shortDate(l.start_date)} ~ ${shortDate(l.end_date)}`, l.memo || ''].filter(Boolean).join(' · '); return sub ? `<div class="s">${esc(sub)}</div>` : ''; })()}</div></div>`),
    ];

    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head ps-sched-head">
            <div class="ps-title">오늘의 일정</div>
            <div class="ps-head-act" style="margin-left:auto"><button type="button" class="ps-btn ps-showdone ${schedShowDone ? 'on' : ''}" data-act="show-done" aria-pressed="${schedShowDone}"><span class="ps-cb">${schedShowDone ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ''}</span>끝난 일정<span class="ps-sd-x"> 보기</span></button><button type="button" class="ps-btn pri" data-act="new-s">+ <span class="ps-imp-x">일정 </span>추가</button></div>
        </div>
        ${myLeaveHtml}
        <div class="ps-sched-search"><input class="ps-input" id="psSchedSearch" placeholder="일정 검색 (내용, 거래처, 메모)" value="${esc(schedQ)}"><select class="ps-input" id="psSchedRange" aria-label="검색 기간">${SCHED_RANGES.map(([k, l]) => `<option value="${k}"${k === schedRange ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="ps-card ps-sec" id="psSchedResults" hidden></div>

        <div class="ps-cols" id="psSchedMain">
            <div>
                <div class="ps-card ps-sec">
                    <div class="ps-sec-h">남은 일정 <span class="ps-mute" style="font-weight:600">${todays.length + autoRows.length}건</span></div>
                    ${todays.length || autoRows.length ? todays.map(schedRow).join('') + autoRows.join('') : '<div class="ps-empty sm">남은 일정이 없어요. 오른쪽 위 "+ 일정 추가"로 넣어 보세요.</div>'}
                </div>
                ${schedShowDone ? (() => {
                    const rg = SCHED_RANGES.find(r => r[0] === schedRange) || SCHED_RANGES[0];
                    const from = rg[2] ? addDays(t, -rg[2]) : '';
                    const dones = store.schedules.filter(s => s.done && (!from || s.date >= from)).sort((a, b) => b.date.localeCompare(a.date));
                    return `<div class="ps-card ps-sec" style="margin-top:16px">
                        <div class="ps-sec-h">끝난 일정 <span class="ps-mute" style="font-weight:600">${dones.length}건 · ${rg[1]}</span></div>
                        ${dones.length ? dones.map(schedRow).join('') : '<div class="ps-empty sm">이 기간에 끝난 일정이 없어요.</div>'}
                    </div>`;
                })() : ''}
                <div class="ps-card ps-sec" style="margin-top:16px">
                    <div class="ps-sec-h">오늘 작업 데이터</div>
                    ${logs.length ? logs.map(l => `
                        <div class="ps-li" data-act="open-log" data-id="${l.id}" style="cursor:pointer">
                            <div class="ps-time">${new Date(l.created_at).toTimeString().slice(0, 5)}</div>
                            <span class="ps-badge" style="background:#F2F4F6;color:#4E5968">${esc(l.type)}</span>
                            <div class="ps-li-main"><div class="t">${esc(l.title || '')}</div><div class="s">${esc(l.subtitle || '')}</div></div>
                        </div>`).join('') : '<div class="ps-empty sm">오늘 작업 데이터가 없어요.</div>'}
                </div>
            </div>
            <div>
                <div class="ps-card ps-sec">
                    <div class="ps-sec-h">다가오는 입고 (7일)</div>
                    ${upcoming.length ? upcoming.map(u => `
                        <div class="ps-li ${u.sched ? 'ps-tog' : ''} ${u.done ? 'done' : ''}" ${u.act ? `data-act="${u.act}" data-id="${u.id || ''}"${u.sec ? ` data-sec="${u.sec}"` : ''} style="cursor:pointer"` : ''}>
                            <div class="ps-time" style="width:64px">${shortDate(u.date)}</div>
                            ${badge(u.kind, u.label)}
                            <div class="ps-li-main"><div class="t">${esc(u.title)}</div>${u.subHtml ? `<div class="s">${u.subHtml}</div>` : u.sub ? `<div class="s">${esc(u.sub)}</div>` : ''}</div>
                            ${u.sched ? editBtn(u.id) : ''}
                        </div>`).join('') : '<div class="ps-empty sm">7일 안에 입고 예정인 발주가 없어요.</div>'}
                </div>
                ${late.length ? `
                <div class="ps-card ps-sec" style="margin-top:16px">
                    <div class="ps-sec-h" style="color:#E08A00">입고 예정일이 지난 발주</div>
                    ${late.map(x => `<div class="ps-li" data-act="open-order" data-id="${x.id}" style="cursor:pointer"><div class="ps-time" style="width:64px">${shortDate(x.due_date)}</div><div class="ps-li-main"><div class="t">${esc(x.client_name || '공급처 미입력')}</div><div class="s">${itemsSummary(x.items)}</div></div></div>`).join('')}
                </div>` : ''}
                ${low.length ? `
                <div class="ps-card ps-sec" style="margin-top:16px">
                    <div class="ps-sec-h" style="color:#F04452">재고 부족</div>
                    ${low.slice(0, 8).map(i => `<div class="ps-li"><div class="ps-li-main"><div class="t">${esc(i.name)}</div><div class="s">${fmtQty(i.qty)} / 안전 ${fmtQty(i.min_qty)} ${esc(i.unit)}</div></div></div>`).join('')}
                    <div style="padding:12px 16px"><button type="button" class="ps-btn sm" data-act="low-order">부족 품목 발주서 만들기</button></div>
                </div>` : ''}
            </div>
        </div>
    </div>`;

    /* 일정 검색: 모든 날짜의 일정에서 찾기 */
    const runSearch = () => {
        const kw = schedQ.trim().toLowerCase();
        const box = v.querySelector('#psSchedResults'), main = v.querySelector('#psSchedMain');
        if (!box) return;
        if (!kw) { box.hidden = true; main.hidden = false; return; }
        const days = (SCHED_RANGES.find(r => r[0] === schedRange) || SCHED_RANGES[0])[2];
        const from = days ? addDays(t, -days) : '';
        const hits = store.schedules.filter(s => (!from || s.date >= from) && [s.title, s.client_name, s.memo, s.kind].some(x => (x || '').toLowerCase().includes(kw)))
            .sort((a, b) => b.date.localeCompare(a.date));
        const row = s => `
            <div class="ps-li ps-tog ${s.done ? 'done' : ''}" data-act="toggle" data-id="${s.id}">
                <div class="ps-time" style="width:64px;${!s.done && s.date < t ? 'color:#F04452' : ''}">${shortDate(s.date)}</div>
                ${badge(s.kind)}
                <div class="ps-li-main"><div class="t">${esc(s.title)}</div>${(s.client_name || s.memo) ? `<div class="s">${esc([s.client_name, s.memo].filter(Boolean).join(' · '))}</div>` : ''}</div>
                ${editBtn(s.id)}
            </div>`;
        box.innerHTML = `<div class="ps-sec-h">검색 결과 ${hits.length}건 <span class="ps-mute" style="font-weight:600;font-size:13px">· ${(SCHED_RANGES.find(r => r[0] === schedRange) || SCHED_RANGES[0])[1]} · 완료한 일정 포함</span></div>` + (hits.length ? hits.map(row).join('') : '<div class="ps-empty sm">찾는 일정이 없어요.</div>');
        box.hidden = false; main.hidden = true;
    };
    const si = v.querySelector('#psSchedSearch');
    si.oninput = () => { schedQ = si.value; runSearch(); };
    v.querySelector('#psSchedRange').onchange = e => { schedRange = e.target.value; if (schedShowDone && !schedQ.trim()) rerender(); else runSearch(); };
    runSearch();

    v.onclick = async e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act, id = b.dataset.id;
        if (a === 'show-done') { schedShowDone = !schedShowDone; rerender(); }
        else if (a === 'new-s') openScheduleEditor(null);
        else if (a === 'edit-s') openScheduleEditor(store.schedules.find(s => s.id === id));
        else if (a === 'toggle') {
            const s = store.schedules.find(x => x.id === id); if (!s) return;
            const row = b.closest('.ps-li'); if (row) row.classList.toggle('done', !s.done);
            s.done = !s.done;
            await q(sb.from('work_schedules').update({ done: s.done }).eq('id', id)); rerender();
        }
        else if (a === 'go-logs') navigateTo('listView');
        else if (a === 'go-order') pcOpenSection('order');
        else if (a === 'go-leave' || (a === 'go' && b.dataset.sec === 'leave')) pcOpenSection('leave');
        else if (a === 'go-stock') pcOpenSection('stock');
        else if (a === 'open-order') openDocEditor('order', store.docs.find(x => x.id === id));
        else if (a === 'open-log') openDetailView(id);
        else if (a === 'low-order') draftOrderFromLow();
    };
}

function openScheduleEditor(s, opts = {}) {
    refreshDatalists();
    const isNew = !s || !s.id;
    s = { date: schedDate, time: '', kind: '작업', title: '', client_name: '', memo: '', ...(s || {}) };
    const m = openModal({
        title: isNew ? '일정 추가' : '일정 수정', width: 520, guard: true,
        body: `
            <label class="ps-label">날짜</label><input type="date" class="ps-input" name="date" value="${esc(s.date)}">
            <label class="ps-label">구분</label>
            <div class="ps-seg" id="psKindSeg">${SCHED_KINDS.map(k => `<button type="button" data-k="${k}" class="${k === s.kind ? 'on' : ''}">${k}</button>`).join('')}</div>
            <label class="ps-label">거래처 <span class="ps-mute">(선택)</span></label><input class="ps-input" name="client_name" list="psClients" value="${esc(s.client_name || '')}">
            <label class="ps-label">내용</label><input class="ps-input" name="title" value="${esc(s.title)}" placeholder="예: 4*7*290_1,000EA 납품">
            <label class="ps-label">메모</label><textarea class="ps-input" name="memo" rows="2">${esc(s.memo || '')}</textarea>`,
        foot: `${isNew ? '' : '<button type="button" class="ps-btn red" data-del>삭제</button>'}<span style="flex:1"></span>
               <button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    let kind = s.kind;
    m.$('#psKindSeg').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k; m.$$('#psKindSeg button').forEach(x => x.classList.toggle('on', x === b)); };
    setTimeout(() => m.$(isNew && !s.client_name ? '[name=client_name]' : '[name=title]').focus(), 50);
    m.$('[data-save]').onclick = async () => {
        const row = { date: val(m, 'date'), time: s.time || null, kind, title: val(m, 'title'), client_name: val(m, 'client_name') || null, memo: val(m, 'memo') || null };
        if (!row.date || !row.title) return alert('날짜와 내용을 입력해 주세요.');
        await saveRow('work_schedules', row, isNew ? null : s.id);
        m.close(true); toast(opts.savedMsg || '일정을 저장했어요'); rerender();
    };
    const del = m.$('[data-del]');
    if (del) del.onclick = async () => {
        if (!confirm('이 일정을 삭제할까요? 되돌릴 수 없어요.')) return;
        await q(sb.from('work_schedules').delete().eq('id', s.id));
        m.close(true); toast('삭제했어요'); rerender();
    };
}

/* =====================================================================
   2~4. 거래명세표 · 견적서 · 발주
   ===================================================================== */
const DOC = {
    statement: { label: '거래명세표', prefix: 'S', party: '거래처', statuses: null, due: null },
    quote:     { label: '견적서',     prefix: 'Q', party: '거래처', statuses: ['작성', '명세표 전환'], due: '유효기간' },
    order:     { label: '발주서',     prefix: 'P', party: '공급처', statuses: ['발주', '입고완료'], due: '입고 예정일' },
};
const docState = { statement: { period: 'month', q: '', status: 'all' }, quote: { period: 'all', q: '', status: 'all' }, order: { period: 'all', q: '', status: 'all' } };
const PERIODS = [['month', '이번 달'], ['last', '지난 달'], ['3m', '최근 3개월'], ['all', '전체']];

function inPeriod(ds, p) {
    if (p === 'all' || !ds) return true;
    const t = today(), y = +t.slice(0, 4), mo = +t.slice(5, 7);
    if (/^\d{4}-\d{2}$/.test(p)) return ds.slice(0, 7) === p;
    if (p === 'month') return ds.slice(0, 7) === t.slice(0, 7);
    if (p === 'last') return ds.slice(0, 7) === (mo === 1 ? `${y - 1}-12` : `${y}-${pad(mo - 1)}`);
    if (p === '3m') return ds >= ymd(new Date(y, mo - 3, 1));
    return true;
}

function nextDocNo(kind, date) {
    const p = DOC[kind].prefix + date.replace(/-/g, '').slice(2);
    let max = 0;
    store.docs.forEach(d => { if (d.kind === kind && (d.doc_no || '').startsWith(p + '-')) max = Math.max(max, parseInt(d.doc_no.split('-')[1], 10) || 0); });
    return `${p}-${pad(max + 1)}`;
}
function lastPrice(name) {
    for (const d of store.docs) if (d.kind === 'order') for (const it of d.items || []) if (it.name === name && num(it.price) > 0) return it.price;
    return '';
}
function lastSupplier(name) {
    for (const d of store.docs) if (d.kind === 'order' && (d.items || []).some(it => it.name === name) && d.client_name) return d.client_name;
    return '';
}
function statusBadge(kind, st) {
    if (!st) return '';
    const done = (kind === 'order' && st === '입고완료') || (kind === 'quote' && st === '명세표 전환');
    return `<span class="ps-badge" style="background:${done ? '#E6F7EF' : '#FFF4E0'};color:${done ? '#12A26A' : '#E08A00'}">${esc(st)}</span>`;
}

async function renderDocs(v, kind) {
    await Promise.all([load.docs(), load.items(), load.company(), load.products()]);
    if (current !== kind) return;
    const cfg = DOC[kind], st = docState[kind];
    const all = store.docs.filter(d => d.kind === kind);
    const monthly = kind === 'statement';
    const months = monthly ? [...new Set([today().slice(0, 7), ...all.map(d => (d.doc_date || '').slice(0, 7)).filter(Boolean)])].sort() : [];
    const mCount = ym => all.filter(d => (d.doc_date || '').startsWith(ym)).length;
    const mLabel = ym => `${ym.slice(2, 4)}년 ${+ym.slice(5, 7)}월`;
    const list = all.filter(d => inPeriod(d.doc_date, st.period)
        && (st.status === 'all' || d.status === st.status)
        && (!st.q || `${d.doc_no} ${d.client_name || ''} ${(d.items || []).map(i => i.name).join(' ')} ${d.memo || ''}`.toLowerCase().includes(st.q.toLowerCase())));
    const sum = list.reduce((a, d) => ({ s: a.s + num(d.supply_total), t: a.t + num(d.tax_total) }), { s: 0, t: 0 });
    const sectionTitle = kind === 'order' ? '발주' : cfg.label;
    const hasDue = !!cfg.due, hasStatus = !!cfg.statuses;
    const t = today();

    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head">
            <div class="ps-title">${sectionTitle}</div>
            <div style="margin-left:auto;display:flex;gap:8px">
                ${kind === 'order' && lowItems().length ? `<button type="button" class="ps-btn" data-act="low-order">재고 부족 ${lowItems().length}개 발주서 만들기</button>` : ''}
                <button type="button" class="ps-btn pri" data-act="new">+ 새 ${cfg.label}</button>
            </div>
        </div>
        <div class="ps-toolbar">
            <div class="ps-chips">${PERIODS.map(([k, l]) => `<button type="button" class="ps-chip ${st.period === k ? 'on' : ''}" data-act="period" data-k="${k}">${l}</button>`).join('')}</div>
            ${hasStatus ? `<div class="ps-chips">${[['all', '상태 전체'], ...cfg.statuses.map(s => [s, s])].map(([k, l]) => `<button type="button" class="ps-chip ${st.status === k ? 'on' : ''}" data-act="status" data-k="${esc(k)}">${l}</button>`).join('')}</div>` : ''}
            <input class="ps-input" id="psDocSearch" placeholder="번호, ${cfg.party}, 품목 검색" value="${esc(st.q)}" style="max-width:300px;margin-left:auto">
        </div>
        ${monthly ? `<div class="ps-monthbar"><span class="ps-monthbar-l">월별</span><div class="ps-months" id="psMonths">${months.map(ym => `<button type="button" class="ps-chip ${st.period === ym ? 'on' : ''}" data-act="period" data-k="${ym}">${mLabel(ym)}<span class="n">${mCount(ym)}</span></button>`).join('')}</div></div>` : ''}
        <table class="pc-table ps-doc-${kind}">
            <thead><tr><th class="col-no">번호</th><th>날짜</th><th>${cfg.party}</th><th>품목</th><th style="text-align:right">공급가액</th><th style="text-align:right">세액</th><th style="text-align:right">합계</th>
                ${hasDue ? `<th>${cfg.due}</th>` : ''}${hasStatus ? '<th>상태</th>' : ''}<th>메모</th><th style="text-align:center;width:${kind === 'statement' ? 150 : 72}px">${kind === 'statement' ? '일정 · 인쇄' : '인쇄'}</th></tr></thead>
            <tbody>
            ${list.length ? list.map(d => `
                <tr class="pc-row" data-act="open" data-id="${d.id}">
                    <td class="col-no" style="white-space:nowrap;color:#4E5968">${esc(d.doc_no)}</td>
                    <td style="white-space:nowrap">${dotDate(d.doc_date)}</td>
                    <td style="font-weight:700;white-space:nowrap">${esc(d.client_name || '-')}</td>
                    <td>${itemsSummary(d.items)}</td>
                    <td style="text-align:right">${won(d.supply_total)}</td>
                    <td style="text-align:right;color:#4E5968">${won(d.tax_total)}</td>
                    <td style="text-align:right;font-weight:700">${won(num(d.supply_total) + num(d.tax_total))}</td>
                    ${hasDue ? `<td style="white-space:nowrap;${d.due_date && d.due_date < t && d.status !== '입고완료' && d.status !== '명세표 전환' ? 'color:#F04452;font-weight:600' : ''}">${dotDate(d.due_date) || '-'}</td>` : ''}
                    ${hasStatus ? `<td>${statusBadge(kind, d.status)}</td>` : ''}
                    <td class="ps-memo-cell" title="${esc((d.extra && d.extra.note) || '')}">${d.extra && d.extra.note ? esc(d.extra.note) : '<span class="ps-mute">-</span>'}</td>
                    <td style="text-align:center;white-space:nowrap">${kind === 'statement' ? `<button type="button" class="ps-btn sm" data-act="to-sched" data-id="${d.id}" title="오늘의 일정에 추가">+ 일정</button> ` : ''}<button type="button" class="ps-btn sm" data-act="print" data-id="${d.id}">인쇄</button></td>
                </tr>`).join('') : `<tr><td colspan="${9 + (hasDue ? 1 : 0) + (hasStatus ? 1 : 0)}" class="ps-empty sm">${all.length ? '조건에 맞는 문서가 없어요.' : `아직 ${cfg.label}가 없어요. "+ 새 ${cfg.label}"로 만들어 보세요.`}</td></tr>`}
            </tbody>
            ${list.length ? `<tfoot><tr><td class="col-no"></td><td colspan="3" style="font-weight:700;white-space:nowrap">합계 ${list.length}건</td><td style="text-align:right;font-weight:700">${won(sum.s)}</td><td style="text-align:right;font-weight:700">${won(sum.t)}</td><td style="text-align:right;font-weight:800;color:#3182F6">${won(sum.s + sum.t)}</td><td colspan="${2 + (hasDue ? 1 : 0) + (hasStatus ? 1 : 0)}"></td></tr></tfoot>` : ''}
        </table>
        ${!store.company.name ? `<div class="ps-hint">인쇄할 때 공급자 칸에 들어갈 <a href="#" data-act="company">회사 정보</a>를 먼저 넣어 두세요.</div>` : ''}
    </div>`;

    const mBar = v.querySelector('#psMonths');
    if (mBar) { const on = mBar.querySelector('.on'); if (on) mBar.scrollLeft = on.offsetLeft - mBar.clientWidth / 2 + on.offsetWidth / 2; }
    const search = v.querySelector('#psDocSearch');
    search.oninput = () => { st.q = search.value.trim(); clearTimeout(search._t); search._t = setTimeout(async () => { await rerender(); const s = view().querySelector('#psDocSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 250); };
    v.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act, id = b.dataset.id;
        if (a === 'new') openDocEditor(kind, null);
        else if (a === 'open') openDocEditor(kind, store.docs.find(d => d.id === id));
        else if (a === 'print') { e.stopPropagation(); printDoc(kind, store.docs.find(d => d.id === id)); }
        else if (a === 'to-sched') { e.stopPropagation(); docToSchedule(store.docs.find(d => d.id === id)); }
        else if (a === 'period') { st.period = b.dataset.k; rerender(); }
        else if (a === 'status') { st.status = b.dataset.k; rerender(); }
        else if (a === 'low-order') draftOrderFromLow();
        else if (a === 'company') { e.preventDefault(); pcOpenSection('company'); }
    };
}

/* 거래명세표 → 오늘의 일정 (납품) */
async function docToSchedule(d) {
    if (!d) return;
    await load.schedules().catch(() => {});
    const names = (d.items || []).filter(i => i.name).map(i => i.name + (i.qty ? `_${fmtQty(i.qty)}${i.unit || ''}` : ''));
    const what = names.slice(0, 2).join(', ') + (names.length > 2 ? ` 외 ${names.length - 2}건` : '');
    const memo = `거래명세표 ${d.doc_no}`;
    const dup = store.schedules.find(s => (s.memo || '').includes(memo));
    if (dup && !confirm(`이 명세표는 ${dotDate(dup.date)} 일정에 이미 있어요. 하나 더 추가할까요?`)) return;
    openScheduleEditor({ date: today(), kind: '작업', title: what, client_name: d.client_name || '', memo }, { savedMsg: '오늘의 일정에 추가했어요' });
}

function calcItems(list, mode) {
    let s = 0, t = 0;
    const rows = list.map(it => {
        const supply = Math.round(num(it.qty) * num(it.price));
        const tax = mode === 'excl' ? Math.round(supply * 0.1) : 0;
        s += supply; t += tax;
        return { ...it, supply, tax };
    });
    return { rows, supply: s, tax: t };
}

function openDocEditor(kind, doc, preset) {
    refreshDatalists();
    const cfg = DOC[kind], isNew = !doc;
    const d = doc ? { ...doc } : {
        kind, doc_date: today(), client_name: '', items: [], tax_mode: 'excl',
        status: cfg.statuses ? cfg.statuses[0] : null,
        due_date: kind === 'quote' ? addDays(today(), 30) : kind === 'order' ? addDays(today(), 3) : null,
        memo: '', extra: {}, ...(preset || {}),
    };
    if (isNew) d.doc_no = nextDocNo(kind, d.doc_date);
    let items = (d.items || []).map(x => ({ ...x }));
    while (items.length < 3) items.push({});
    const autoNo = d.doc_no;

    const dateLabelText = kind === 'order' ? '발주일' : kind === 'quote' ? '견적일' : '거래일';
    const topCols = 2 + (cfg.due ? 1 : 0) + (cfg.statuses ? 1 : 0);
    const m = openModal({
        title: `${isNew ? '새 ' : ''}${cfg.label} <span class="de-no" id="psDocNoLabel">${esc(d.doc_no)}</span>`,
        width: 1200, guard: true, flush: true,
        body: `
        <div class="de-wrap">
            <div class="de-main">
                <div class="de-top" style="grid-template-columns:1.5fr ${'1fr '.repeat(topCols - 1)}">
                    <div><label class="ps-label">${cfg.party}</label><input class="de-inp" name="client_name" list="psClients" value="${esc(d.client_name || '')}" placeholder="${cfg.party} 이름" style="font-weight:700"></div>
                    <div><label class="ps-label">${dateLabelText}</label><input type="date" class="de-inp" name="doc_date" data-no-clear value="${esc(d.doc_date)}"></div>
                    ${cfg.due ? `<div><label class="ps-label">${cfg.due}</label><input type="date" class="de-inp" name="due_date" value="${esc(d.due_date || '')}"></div>` : ''}
                    ${cfg.statuses ? `<div><label class="ps-label">상태</label><select class="de-inp" name="status">${cfg.statuses.map(s => `<option ${s === d.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>` : ''}
                </div>
                <input type="hidden" name="doc_no" value="${esc(d.doc_no)}">
                <table class="de-grid">
                    <thead><tr><th class="c" style="width:48px">No.</th><th>품명</th><th class="c" style="width:120px">규격</th><th class="r" style="width:88px">수량</th><th class="r" style="width:62px">단위</th><th class="r" style="width:104px">단가</th><th class="r" style="width:116px">공급가액</th><th class="r" style="width:96px">세액</th><th style="width:40px"></th></tr></thead>
                    <tbody id="psItemsBody"></tbody>
                    <tbody><tr class="add"><td colspan="9"><div class="de-addrow"><span>+ 품목 추가</span><input type="number" id="psAddCount" min="1" max="50" value="1" aria-label="추가할 줄 수"><span class="ps-mute">줄</span><button type="button" class="de-rowbtn add" data-add-row>추가</button><button type="button" class="de-rowbtn del" data-del-rows>삭제</button></div></td></tr></tbody>
                </table>
                <label class="ps-label" style="margin-top:20px">비고</label>
                <textarea class="de-inp" name="memo" rows="2" placeholder="${kind === 'quote' ? '예: 납기 발주 후 7일, 운송비 별도' : kind === 'order' ? '예: 오전 입고 부탁드립니다' : '예: 납품 장소, 결제 조건'}">${esc(d.memo || '')}</textarea>
                ${d.extra && d.extra.from_quote ? `<div class="ps-hint">견적서 ${esc(d.extra.from_quote)}에서 만든 명세표예요.</div>` : ''}
                ${d.extra && d.extra.received_date ? `<div class="ps-hint">${dotDate(d.extra.received_date)} 입고 처리됨 (재고에 반영)</div>` : ''}
            </div>
            <div class="de-side">
                <div class="de-card" id="psClientInfo"></div>
                <div class="de-card" id="psTotals"></div>
                <div class="de-card de-note" id="psNote" ${d.extra && d.extra.note ? '' : 'hidden'}>
                    <div class="de-card-h"><h5>메모</h5><span class="ps-mute" style="font-size:12px">인쇄되지 않아요</span></div>
                    <textarea class="de-inp" id="psNoteText" rows="3" placeholder="나만 보는 메모 (예: 입금 확인 필요)">${esc((d.extra && d.extra.note) || '')}</textarea>
                </div>
                <div class="de-actions">
                    <button type="button" class="ps-btn pri" data-save>저장</button>
                    <button type="button" class="ps-btn" data-print>인쇄 · PDF</button>
                    ${kind === 'quote' ? '<button type="button" class="ps-btn" data-convert>거래명세표로 만들기</button>' : ''}
                    ${kind === 'order' && d.status !== '입고완료' ? '<button type="button" class="ps-btn" data-receive>입고 처리 (재고 +)</button>' : ''}
                    <div class="de-foot">
                        <span>문서번호 <b id="psDocNoText">${esc(d.doc_no)}</b> (자동)</span>
                        ${isNew ? '' : '<button type="button" class="de-del" data-del>삭제</button>'}
                    </div>
                </div>
            </div>
        </div>`,
    });

    const tbody = m.$('#psItemsBody');
    const fmtIn = (v, f) => (v === '' || v == null) ? '' : (f === 'price' ? won(v) : fmtQty(v));
    const rowHtml = (it, i) => `
        <tr>
            <td class="n">${i + 1}</td>
            <td><input data-f="name" autocomplete="off" value="${esc(it.name || '')}" placeholder="품명"></td>
            <td><input class="c" data-f="spec" value="${esc(it.spec || '')}" placeholder="규격"></td>
            <td><input class="r" data-f="qty" inputmode="decimal" value="${esc(fmtIn(it.qty, 'qty'))}" placeholder="0"></td>
            <td><input class="r" data-f="unit" value="${esc(it.unit || '')}" placeholder="EA"></td>
            <td><input class="r" data-f="price" inputmode="decimal" value="${esc(fmtIn(it.price, 'price'))}" placeholder="0"></td>
            <td class="calc r" data-o="supply"></td>
            <td class="calc tax r" data-o="tax"></td>
            <td class="del"><button type="button" data-del-row="${i}" aria-label="행 삭제">✕</button></td>
        </tr>`;
    const readRows = () => { items = [...tbody.querySelectorAll('tr')].map(tr => { const g = f => tr.querySelector(`[data-f="${f}"]`).value.trim(); return { name: g('name'), spec: g('spec'), qty: g('qty').replace(/,/g, ''), unit: g('unit'), price: g('price').replace(/,/g, '') }; }); };
    const recalc = () => {
        readRows();
        const r = calcItems(items, 'excl');
        [...tbody.querySelectorAll('tr')].forEach((tr, i) => {
            const has = items[i].qty !== '' && items[i].price !== '';
            const cell = tr.querySelector('[data-o=supply]'), taxCell = tr.querySelector('[data-o=tax]');
            cell.textContent = has ? won(r.rows[i].supply) : '-';
            taxCell.textContent = has ? won(r.rows[i].tax) : '-';
            cell.classList.toggle('empty', !has); taxCell.classList.toggle('empty', !has);
        });
        const total = r.supply + r.tax;
        m.$('#psTotals').innerHTML = `
            <div class="de-card-h"><h5>합계</h5><div class="de-tools">
                <button type="button" class="de-mini" data-preview>미리보기</button>
                <button type="button" class="de-mini${m.$('#psNoteText').value.trim() ? ' has' : ''}" data-memo>메모</button></div></div>
            <div class="de-kv"><span>공급가액</span><span>${won(r.supply)}원</span></div>
            <div class="de-kv"><span>세액 (10%)</span><span>${won(r.tax)}원</span></div>
            <div class="de-line"></div>
            <div class="de-total">${won(total)}원</div>
            <div class="de-kor">일금 ${korAmount(total)}원정</div>`;
    };
    const drawRows = () => { tbody.innerHTML = items.map(rowHtml).join(''); recalc(); };
    drawRows();

    tbody.addEventListener('input', recalc);
    /* 수량·단가: 칸을 떠나면 1,000 단위 쉼표 */
    tbody.addEventListener('focusout', e => {
        const f = e.target.dataset && e.target.dataset.f;
        if (f !== 'qty' && f !== 'price') return;
        const raw = e.target.value.replace(/,/g, '').trim();
        if (raw !== '' && !isNaN(Number(raw))) e.target.value = fmtIn(raw, f);
    });
    tbody.addEventListener('focusin', e => {
        const f = e.target.dataset && e.target.dataset.f;
        if (f === 'qty' || f === 'price') e.target.value = e.target.value.replace(/,/g, '');
    });
    tbody.addEventListener('change', e => {
        if (e.target.dataset.f !== 'name') return;
        const tr = e.target.closest('tr'), name = e.target.value.trim();
        const si = store.items.find(i => i.name === name);
        const unit = tr.querySelector('[data-f=unit]'), price = tr.querySelector('[data-f=price]');
        if (si && !unit.value) unit.value = si.unit;
        if (!price.value) { const lp = lastPriceFor(kind, name); if (lp) price.value = won(lp); }
        recalc();
    });
    tbody.addEventListener('click', e => {
        const b = e.target.closest('[data-del-row]'); if (!b) return;
        readRows(); items.splice(Number(b.dataset.delRow), 1); if (!items.length) items.push({}); drawRows();
    });
    const showClientInfo = () => {
        const name = val(m, 'client_name'), cl = clientByName(name);
        const box = m.$('#psClientInfo');
        const head = chip => `<div class="de-card-h"><h5>${cfg.party} 정보</h5>${chip || ''}</div>`;
        if (!name) { box.innerHTML = head() + `<div class="ps-mute" style="font-size:13px">${cfg.party}를 입력하면 사업자번호·담당자가 여기 보여요.</div>`; return; }
        if (!cl) { box.innerHTML = head('<span class="de-chip new">새 거래처</span>') + `<div class="ps-mute" style="font-size:13px">저장하면 거래처 목록에 추가돼요. 사업자번호 등은 왼쪽 메뉴 '거래처'에서 넣을 수 있어요.</div>`; return; }
        const kv = (k, v) => `<div class="de-kv"><span>${k}</span><span>${v ? esc(v) : '<span class="ps-mute">-</span>'}</span></div>`;
        box.innerHTML = head('<span class="de-chip">등록됨</span>')
            + kv('사업자', cl.bizno) + kv('담당자', cl.contact_name) + kv('연락처', cl.contact_phone) + kv('주소', cl.address) + kv('계산서', cl.tax_email);
    };
    m.$('[name=client_name]').addEventListener('input', showClientInfo);
    showClientInfo();
    loadClients().then(showClientInfo).catch(() => {});
    /* 품목 여러 줄 한 번에 추가 */
    const addCountEl = m.$('#psAddCount');
    const addRows = () => {
        const n = Math.max(1, Math.min(50, Math.floor(num(addCountEl.value)) || 1));
        readRows();
        const firstNew = items.length;
        for (let i = 0; i < n; i++) items.push({});
        drawRows();
        addCountEl.value = 1;
        tbody.querySelectorAll('tr')[firstNew].querySelector('[data-f=name]').focus();
    };
    /* 적힌 숫자만큼 아래에서부터 줄 삭제 (최소 1줄은 남김) */
    const delRows = () => {
        const n = Math.max(1, Math.min(50, Math.floor(num(addCountEl.value)) || 1));
        readRows();
        const cut = Math.min(n, items.length - 1);
        if (cut <= 0) { items = [{}]; drawRows(); return; }
        const gone = items.slice(items.length - cut);
        if (gone.some(it => it.name || it.spec || it.qty || it.price)
            && !confirm(`아래 ${cut}줄에 입력된 내용이 있어요. 삭제할까요?`)) return;
        items.splice(items.length - cut, cut);
        drawRows();
        addCountEl.value = 1;
    };
    m.$('[data-add-row]').onclick = addRows;
    m.$('[data-del-rows]').onclick = delRows;
    addCountEl.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addRows(); } };

    /* 품명 자동 추천: 거래처 품목 → 그 거래처 지난 거래 → 공통 품목 순. ↑↓ 선택, Enter 입력, Esc 닫기 */
    load.products().catch(() => {});
    const ac = document.createElement('div');
    ac.className = 'de-ac'; ac.hidden = true;
    m.el.appendChild(ac);
    let acInput = null, acList = [], acIdx = 0;
    const SRC = { client: ['이 거래처', '#E8F3FF', '#3182F6'], history: ['지난 거래', '#E6F7EF', '#12A26A'], common: ['공통', '#F2F4F6', '#4E5968'], stock: ['재고 품목', '#FFF4E0', '#E08A00'], other: ['다른 거래처', '#F2F4F6', '#8B95A1'] };
    const hl = (s, ql) => { s = s || ''; const i = ql ? s.toLowerCase().indexOf(ql) : -1; return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + ql.length)) + '</mark>' + esc(s.slice(i + ql.length)); };
    const acClose = () => { ac.hidden = true; acInput = null; acList = []; };
    const acDraw = () => {
        const ql = acInput.value.trim().toLowerCase();
        ac.innerHTML = acList.map((s, i) => { const [lab, bg, fg] = SRC[s.src]; return `
            <div class="de-ac-i ${i === acIdx ? 'on' : ''}" data-i="${i}">
                <div class="t">${hl(s.name, ql)}${s.spec ? ` <span class="sp">${hl(s.spec, ql)}</span>` : ''}</div>
                <div class="m">${s.unit ? esc(s.unit) : ''}${s.price ? ` · ${won(s.price)}원` : ''}</div>
                <span class="b" style="background:${bg};color:${fg}">${lab}</span>
            </div>`; }).join('') + `<div class="de-ac-h">↑↓ 선택 · Enter 입력 · Esc 닫기</div>`;
        const r = acInput.getBoundingClientRect();
        ac.style.left = r.left + 'px'; ac.style.top = (r.bottom + 2) + 'px'; ac.style.width = Math.max(r.width, 380) + 'px';
        ac.hidden = false;
        const on = ac.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const acOpen = input => {
        acList = productSuggestions(input.value, val(m, 'client_name'), kind);
        if (!acList.length) return acClose();
        acInput = input; acIdx = 0; acDraw();
    };
    const acApply = s => {
        const tr = acInput.closest('tr');
        const set = (f, v) => { const el = tr.querySelector(`[data-f="${f}"]`); if (v !== undefined && v !== '' && v !== null) el.value = v; };
        tr.querySelector('[data-f=name]').value = s.name;
        set('spec', s.spec); set('unit', s.unit);
        if (s.price) set('price', won(s.price));
        acClose(); recalc();
        tr.querySelector('[data-f=qty]').focus();
    };
    tbody.addEventListener('input', e => { if (e.target.dataset.f === 'name') acOpen(e.target); });
    tbody.addEventListener('focusin', e => { if (e.target.dataset.f === 'name' && val(m, 'client_name')) acOpen(e.target); });
    tbody.addEventListener('focusout', e => { if (e.target.dataset.f === 'name') setTimeout(() => { if (acInput === e.target && document.activeElement !== e.target) acClose(); }, 150); });
    let enterPending = false;
    /* 한글 입력 중(조합 중) Enter → 글자 확정 후 바로 추천값 입력 */
    tbody.addEventListener('compositionend', e => {
        if (!enterPending || e.target.dataset.f !== 'name') return;
        enterPending = false;
        setTimeout(() => { if (acInput === e.target && acList.length) acApply(acList[acIdx]); }, 0);
    });
    tbody.addEventListener('keydown', e => {
        if (e.target.dataset.f !== 'name' || ac.hidden || acInput !== e.target) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); acIdx = (acIdx + 1) % acList.length; acDraw(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); acIdx = (acIdx - 1 + acList.length) % acList.length; acDraw(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (e.isComposing || e.keyCode === 229) enterPending = true; else acApply(acList[acIdx]); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); acClose(); }
    });
    /* 마우스 선택: mousedown은 포커스 유지만, 실제 입력은 click에서 (창 바깥 클릭으로 오인해 닫힘 확인이 뜨지 않도록) */
    ac.addEventListener('mousedown', e => e.preventDefault());
    ac.addEventListener('click', e => { e.stopPropagation(); const it = e.target.closest('[data-i]'); if (it) acApply(acList[Number(it.dataset.i)]); });
    m.$('.ps-mb').addEventListener('scroll', acClose);
    if (isNew) m.$('[name=doc_date]').onchange = e => {
        const no = m.$('[name=doc_no]');
        if (no.value === autoNo || no.dataset.auto) {
            no.value = nextDocNo(kind, e.target.value || today()); no.dataset.auto = '1';
            m.$('#psDocNoLabel').textContent = no.value; m.$('#psDocNoText').textContent = no.value;
        }
    };
    setTimeout(() => { const c = m.$('[name=client_name]'); if (!c.value) c.focus(); }, 50);

    const collect = () => {
        readRows();
        const r = calcItems(items.filter(it => it.name || it.qty || it.price), 'excl');
        return {
            kind, doc_no: val(m, 'doc_no'), doc_date: val(m, 'doc_date'), client_name: val(m, 'client_name') || null,
            items: r.rows.map(it => ({ name: it.name, spec: it.spec, qty: num(it.qty), unit: it.unit, price: num(it.price), supply: it.supply, tax: it.tax })),
            tax_mode: 'excl', supply_total: r.supply, tax_total: r.tax,
            status: cfg.statuses ? val(m, 'status') : null,
            due_date: cfg.due ? (val(m, 'due_date') || null) : null,
            memo: val(m, 'memo') || null, extra: { ...(d.extra || {}), note: m.$('#psNoteText').value.trim() || undefined },
        };
    };
    const save = async () => {
        const row = collect();
        if (!row.doc_date) { alert('날짜를 입력해 주세요.'); return null; }
        if (!row.client_name) { alert(`${cfg.party}를 입력해 주세요.`); return null; }
        if (!row.items.length) { alert('품목을 하나 이상 입력해 주세요.'); return null; }
        const saved = await saveRow('work_docs', row, isNew && !d.id ? null : d.id);
        d.id = saved.id;
        ensureClient(row.client_name);
        m.clean();
        return saved;
    };

    m.$('[data-save]').onclick = async () => { if (await save()) { m.close(true); toast(`${cfg.label}를 저장했어요`); rerender(); } };
    m.$('[data-print]').onclick = () => { const row = collect(); if (!row.items.length) return alert('품목을 입력해 주세요.'); printDoc(kind, row); };
    /* 합계 옆: 미리보기(인쇄 모양 그대로) · 메모(인쇄 안 되는 내부 메모) */
    m.$('#psTotals').addEventListener('click', e => {
        if (e.target.closest('[data-preview]')) { previewDoc(kind, collect()); return; }
        if (e.target.closest('[data-memo]')) {
            const box = m.$('#psNote'); box.hidden = !box.hidden;
            if (!box.hidden) m.$('#psNoteText').focus();
        }
    });
    m.$('#psNoteText').addEventListener('input', () => { const b = m.$('[data-memo]'); if (b) b.classList.toggle('has', !!m.$('#psNoteText').value.trim()); });
    const del = m.$('[data-del]');
    if (del) del.onclick = async () => {
        if (!confirm(`${cfg.label} ${d.doc_no}를 삭제할까요? 되돌릴 수 없어요.`)) return;
        await q(sb.from('work_docs').delete().eq('id', d.id));
        m.close(true); toast('삭제했어요'); rerender();
    };
    const conv = m.$('[data-convert]');
    if (conv) conv.onclick = async () => {
        m.$('[name=status]').value = '명세표 전환';
        const qd = await save(); if (!qd) return;
        await load.docs();
        const st = await saveRow('work_docs', {
            kind: 'statement', doc_no: nextDocNo('statement', today()), doc_date: today(), client_name: qd.client_name,
            items: qd.items, tax_mode: qd.tax_mode, supply_total: qd.supply_total, tax_total: qd.tax_total,
            status: null, due_date: null, memo: qd.memo, extra: { from_quote: qd.doc_no },
        });
        m.close(true); toast('거래명세표를 만들었어요');
        await pcOpenSection('statement');
        openDocEditor('statement', st);
    };
    const rec = m.$('[data-receive]');
    if (rec) rec.onclick = async () => {
        const od = await save(); if (!od) return;
        const ok = await receiveOrder(od);
        if (ok) { m.close(true); rerender(); }
    };
}
function lastPriceFor(kind, name) {
    for (const d of store.docs) if (d.kind === kind) for (const it of d.items || []) if (it.name === name && num(it.price) > 0) return it.price;
    return '';
}

/* 발주서 입고 처리 → 재고 증가 */
async function receiveOrder(od) {
    await load.items();
    const lines = (od.items || []).filter(it => it.name && num(it.qty) > 0);
    if (!lines.length) { alert('수량이 있는 품목이 없어요.'); return false; }
    const date = prompt(`입고일을 확인해 주세요 (YYYY-MM-DD)\n\n${lines.map(l => `· ${l.name} ${fmtQty(l.qty)}${l.unit || ''}`).join('\n')}\n\n위 수량만큼 재고가 늘어납니다.`, today());
    if (!date) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { alert('날짜 형식이 맞지 않아요. 예: 2026-12-05'); return false; }
    const missing = lines.filter(l => !store.items.find(i => i.name === l.name));
    if (missing.length && !confirm(`재고에 없는 품목 ${missing.length}개가 있어요.\n${missing.map(l => '· ' + l.name).join('\n')}\n\n새 재고 품목으로 등록하고 입고할까요?\n(취소하면 입고 처리를 멈춰요)`)) return false;
    for (const l of missing) {
        const it = await q(sb.from('work_stock_items').insert({ name: l.name, category: '원자재', unit: l.unit || 'kg', qty: 0, min_qty: 0 }).select().single());
        store.items.push(it);
    }
    for (const l of lines) {
        const it = store.items.find(i => i.name === l.name);
        await q(sb.from('work_stock_moves').insert({ item_id: it.id, kind: 'in', qty: num(l.qty), move_date: date, memo: `발주 ${od.doc_no} 입고`, ref_doc: od.id }));
        const newQty = num(it.qty) + num(l.qty);
        await q(sb.from('work_stock_items').update({ qty: newQty }).eq('id', it.id));
        it.qty = newQty;
    }
    await q(sb.from('work_docs').update({ status: '입고완료', extra: { ...(od.extra || {}), received_date: date } }).eq('id', od.id));
    toast(`입고 처리했어요 · 재고 ${lines.length}개 품목 증가`);
    return true;
}

async function draftOrderFromLow() {
    await Promise.all([load.items(), load.docs()]);
    const low = lowItems();
    if (!low.length) return toast('부족한 품목이 없어요');
    const items = low.map(i => ({ name: i.name, unit: i.unit, qty: Math.max(1, Math.ceil(num(i.min_qty) * 2 - num(i.qty))), price: lastPrice(i.name) }));
    await pcOpenSection('order');
    openDocEditor('order', null, { items, client_name: lastSupplier(low[0].name), memo: '' });
    toast('수량은 안전재고의 2배까지 채우는 양으로 넣었어요');
}

/* 인쇄 (새 창 → 인쇄 / PDF로 저장) */
async function printDoc(kind, d) {
    if (!d) return;
    await Promise.all([load.company().catch(() => {}), loadClients().catch(() => {})]);
    const c = store.company || {};
    if (!c.name && confirm('회사 정보(상호·사업자번호 등)가 비어 있어요. 지금 입력할까요?\n(취소하면 빈칸으로 인쇄해요)')) {
        document.querySelectorAll('.ps-ov').forEach(o => o.remove()); document.body.style.overflow = '';
        pcOpenSection('company'); return;
    }
    const w = window.open('', '_blank');
    if (!w) return alert('팝업이 막혀 있어요. 브라우저 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(docHtml(kind, d, true)); w.document.close();
}
/* 미리보기: 인쇄될 모양을 창 안에서 확인 */
async function previewDoc(kind, d) {
    await Promise.all([load.company().catch(() => {}), loadClients().catch(() => {})]);
    const pm = openModal({
        title: `미리보기 <span class="de-no">${esc(d.doc_no || '')}</span>`, width: 900, flush: true,
        body: `<div class="de-prev"><iframe title="미리보기"></iframe></div>`,
        foot: `<button type="button" class="ps-btn" data-close>닫기</button><button type="button" class="ps-btn pri" data-pp>인쇄 · PDF</button>`,
    });
    pm.$('iframe').srcdoc = docHtml(kind, d, false);
    pm.$('[data-pp]').onclick = () => { pm.close(true); printDoc(kind, d); };
}
function docHtml(kind, d, autoPrint) {
    const c = store.company || {};
    const cl = clientByName(d.client_name) || {};
    const clInfo = (cl.bizno ? `<div class="ci">등록번호 : ${esc(cl.bizno)}</div>` : '')
        + `<div class="ci">담당자 : ${esc(cl.contact_name || '')}</div><div class="ci">연락처 : ${esc(cl.contact_phone || '')}</div><div class="ci">주소 : ${esc(cl.address || '')}</div>`;
    const total = num(d.supply_total) + num(d.tax_total);
    const excl = d.tax_mode !== 'none';
    const title = { statement: '거 래 명 세 표', quote: '견 적 서', order: '발 주 서' }[kind];
    const items = (d.items || []).filter(i => i.name || i.qty);
    const blank = Math.max(0, 12 - items.length);
    const left = {
        statement: `<div class="to"><b>${esc(d.client_name || '')}</b> 귀하</div>${clInfo}<div>거래일자 : ${dotDate(d.doc_date)}</div><div>문서번호 : ${esc(d.doc_no)}</div><div class="msg">아래와 같이 거래합니다.</div>`,
        quote: `<div class="to"><b>${esc(d.client_name || '')}</b> 귀하</div>${clInfo}<div>견적일자 : ${dotDate(d.doc_date)}</div><div>유효기간 : ${d.due_date ? dotDate(d.due_date) + ' 까지' : '-'}</div><div>견적번호 : ${esc(d.doc_no)}</div><div class="msg">아래와 같이 견적합니다.</div>`,
        order: `<div class="to"><b>${esc(d.client_name || '')}</b> 귀중</div>${clInfo}<div>발주일자 : ${dotDate(d.doc_date)}</div><div>입고 예정일 : ${d.due_date ? dotDate(d.due_date) : '-'}</div><div>발주번호 : ${esc(d.doc_no)}</div><div class="msg">아래와 같이 발주합니다.</div>`,
    }[kind];
    const who = kind === 'order' ? '발<br>주<br>자' : '공<br>급<br>자';
    const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>${title.replace(/ /g, '')} ${esc(d.doc_no)} ${esc(d.client_name || '')}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.8/dist/web/static/pretendard.css">
<style>
@page{size:A4;margin:0}
*{box-sizing:border-box}body{font-family:Pretendard,'Malgun Gothic',sans-serif;color:#111;font-size:12px;margin:0;padding:14mm}
@media print{html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
h1{text-align:center;font-size:26px;letter-spacing:6px;margin:0 0 4px}
.sub{text-align:center;color:#555;margin-bottom:14px}
.top{display:flex;gap:12px;align-items:stretch;margin-bottom:10px}
.lft{flex:1;border:1.5px solid #222;padding:12px 14px;line-height:1.9}
.lft .to{font-size:16px;border-bottom:1px solid #999;padding-bottom:4px;margin-bottom:6px}
.lft .msg{margin-top:6px;color:#333}
.lft .ci{font-size:11px;color:#444;line-height:1.6}
table{border-collapse:collapse;width:100%}
.box{flex:1.25}.box th,.box td{border:1px solid #222;padding:5px 6px;font-size:11.5px}
.box th{background:#f3f3f3;font-weight:600;white-space:nowrap;width:58px}.box th.v{width:26px;text-align:center;line-height:1.4}
.amt{border:1.5px solid #222;padding:9px 14px;font-size:14px;margin-bottom:10px;display:flex;gap:14px;align-items:center}
.amt b{font-size:16px}.amt small{color:#555;margin-left:auto}
.items th,.items td{border:1px solid #222;padding:6px 6px;height:26px}
.items th{background:#f3f3f3;font-weight:600}
.items td.r{text-align:right}.items td.c{text-align:center}
.items tfoot td{font-weight:700;background:#fafafa}
.memo{border:1px solid #222;border-top:none;padding:8px 10px;min-height:44px;white-space:pre-wrap}
.bank{margin-top:8px;color:#333}
</style></head><body>
<h1>${title}</h1>
<div class="sub">${kind === 'statement' ? '(공급받는자 보관용)' : ''}</div>
<div class="top">
  <div class="lft">${left}</div>
  <table class="box">
    <tr><th rowspan="5" class="v">${who}</th><th>등록번호</th><td colspan="3">${esc(c.bizno || '')}</td></tr>
    <tr><th>상호</th><td>${esc(c.name || '')}</td><th>대표</th><td>${esc(c.ceo || '')}</td></tr>
    <tr><th>주소</th><td colspan="3">${esc(c.address || '')}</td></tr>
    <tr><th>업태</th><td>${esc(c.type || '')}</td><th>종목</th><td>${esc(c.item || '')}</td></tr>
    <tr><th>전화</th><td>${esc(c.tel || '')}</td><th>팩스</th><td>${esc(c.fax || '')}</td></tr>
  </table>
</div>
<div class="amt">합계금액 <b>일금 ${korAmount(total)}원정</b> (₩${won(total)}) <small>${excl ? '부가세 포함' : '부가세 없음'}</small></div>
<table class="items">
  <thead><tr><th style="width:34px">No</th><th>품목</th><th style="width:90px">규격</th><th style="width:60px">수량</th><th style="width:44px">단위</th><th style="width:80px">단가</th><th style="width:96px">공급가액</th>${excl ? '<th style="width:80px">세액</th>' : ''}</tr></thead>
  <tbody>
    ${items.map((it, i) => `<tr><td class="c">${i + 1}</td><td>${esc(it.name)}</td><td>${esc(it.spec || '')}</td><td class="r">${fmtQty(it.qty)}</td><td class="c">${esc(it.unit || '')}</td><td class="r">${won(it.price)}</td><td class="r">${won(it.supply)}</td>${excl ? `<td class="r">${won(it.tax)}</td>` : ''}</tr>`).join('')}
    ${Array(blank).fill(`<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td>${excl ? '<td></td>' : ''}</tr>`).join('')}
  </tbody>
  <tfoot><tr><td colspan="6" class="c">합 계</td><td class="r">${won(d.supply_total)}</td>${excl ? `<td class="r">${won(d.tax_total)}</td>` : ''}</tr></tfoot>
</table>
<div class="memo"><b>비고</b>  ${esc(d.memo || '')}</div>
${kind !== 'order' && c.bank ? `<div class="bank">입금 계좌 : ${esc(c.bank)}</div>` : ''}
${autoPrint ? '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' : ''}
</body></html>`;
    return html;
}

/* =====================================================================
   회사 정보 (페이지)
   ===================================================================== */
const COMPANY_FIELDS = [
    ['name', '상호', ''], ['ceo', '대표자', ''], ['bizno', '사업자등록번호', '000-00-00000'], ['tel', '전화', ''],
    ['address', '주소', '', true], ['type', '업태', '제조업'], ['item', '종목', '실리콘 고무제품'],
    ['fax', '팩스', ''], ['email', '이메일', ''], ['bank', '입금 계좌', '은행 계좌번호 예금주', true],
];
async function renderCompany(v) {
    await load.company();
    if (current !== 'company') return;
    const c = store.company || {};
    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head"><div class="ps-title">회사 정보</div>
            <span class="ps-mute" style="font-size:14px">거래명세표·견적서·발주서의 공급자(발주자) 칸에 들어가요.</span></div>
        <div class="ps-card" style="padding:8px 28px 28px;max-width:820px">
            <div class="ps-grid2" id="psCompanyForm">
                ${COMPANY_FIELDS.map(([k, l, ph, wide]) => `<div style="${wide ? 'grid-column:1/-1' : ''}"><label class="ps-label">${l}</label><input class="ps-input" name="${k}" value="${esc(c[k] || '')}" placeholder="${ph}"></div>`).join('')}
            </div>
            <div style="display:flex;align-items:center;gap:12px;margin-top:22px">
                <span class="ps-mute" id="psCompanySaved" style="font-size:13px">${c.name ? '저장된 정보예요. 고친 뒤 저장을 누르세요.' : '아직 입력된 정보가 없어요.'}</span>
                <button type="button" class="ps-btn pri" data-act="save" style="margin-left:auto;padding:12px 28px">저장</button>
            </div>
        </div>
    </div>`;
    const form = v.querySelector('#psCompanyForm');
    form.oninput = () => { v.querySelector('#psCompanySaved').textContent = '저장하지 않은 변경이 있어요.'; v.querySelector('#psCompanySaved').style.color = '#E08A00'; };
    v.onclick = async e => {
        if (!e.target.closest('[data-act=save]')) return;
        const value = {};
        COMPANY_FIELDS.forEach(([k]) => value[k] = form.querySelector(`[name="${k}"]`).value.trim());
        await q(sb.from('work_settings').upsert({ key: 'company', value, updated_at: new Date().toISOString() }));
        store.company = value;
        toast('회사 정보를 저장했어요');
        const s = v.querySelector('#psCompanySaved'); s.textContent = '저장했어요.'; s.style.color = '#12A26A';
    };
}

/* =====================================================================
   거래처 (페이지)
   ===================================================================== */
const clientState = { q: '' };
let clientRows = [];
async function loadClients() { clientRows = await q(sb.from('clients').select('*').order('name')); return clientRows; }
const clientByName = name => clientRows.find(c => c.name === name);

async function renderClients(v) {
    await loadClients();
    if (current !== 'clients') return;
    const st = clientState;
    const list = clientRows.filter(c => !st.q || `${c.name} ${c.bizno || ''} ${c.contact_name || ''} ${c.contact_phone || ''} ${c.tax_email || ''} ${c.address || ''}`.toLowerCase().includes(st.q.toLowerCase()));
    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head">
            <div class="ps-title">거래처</div><span class="ps-mute">${clientRows.length}곳</span>
            <div style="margin-left:auto"><button type="button" class="ps-btn pri" data-act="new">+ 거래처 추가</button></div>
        </div>
        <div class="ps-toolbar">
            <input class="ps-input" id="psClientSearch" placeholder="거래처명, 사업자번호, 담당자, 연락처 검색" value="${esc(st.q)}" style="max-width:360px">
        </div>
        <table class="pc-table">
            <thead><tr><th>거래처명</th><th>사업자번호</th><th>대표</th><th>담당자</th><th>연락처</th><th>세금계산서 이메일</th><th>주소</th></tr></thead>
            <tbody>
            ${list.length ? list.map(c => `
                <tr class="pc-row" data-act="open" data-id="${c.id}">
                    <td style="font-weight:700">${esc(c.name)}</td>
                    <td style="white-space:nowrap">${esc(c.bizno || '') || '<span class="ps-mute">-</span>'}</td>
                    <td>${esc(c.ceo || '') || '<span class="ps-mute">-</span>'}</td>
                    <td>${esc(c.contact_name || '') || '<span class="ps-mute">-</span>'}</td>
                    <td style="white-space:nowrap">${esc(c.contact_phone || '') || '<span class="ps-mute">-</span>'}</td>
                    <td>${esc(c.tax_email || '') || '<span class="ps-mute">-</span>'}</td>
                    <td class="memo">${esc(c.address || '')}</td>
                </tr>`).join('') : `<tr><td colspan="7" class="ps-empty sm">${clientRows.length ? '검색 결과가 없어요.' : '거래처가 없어요.'}</td></tr>`}
            </tbody>
        </table>
        <div class="ps-hint">거래처를 누르면 사업자번호·주소·담당자·세금계산서 이메일을 적을 수 있어요.</div>
    </div>`;
    const search = v.querySelector('#psClientSearch');
    search.oninput = () => { st.q = search.value.trim(); clearTimeout(search._t); search._t = setTimeout(async () => { await rerender(); const s = view().querySelector('#psClientSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 200); };
    v.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'new') openClientEditor(null);
        else if (b.dataset.act === 'open') openClientEditor(clientRows.find(c => c.id === b.dataset.id));
    };
}

function openClientEditor(c) {
    const isNew = !c;
    c = c || {};
    const f = (k, l, ph = '', wide) => `<div style="${wide ? 'grid-column:1/-1' : ''}"><label class="ps-label">${l}</label><input class="ps-input" name="${k}" value="${esc(c[k] || '')}" placeholder="${ph}"></div>`;
    const m = openModal({
        title: isNew ? '거래처 추가' : esc(c.name), width: 620, guard: true,
        body: `
            <div class="ps-grid2">
                <div style="grid-column:1/-1"><label class="ps-label">거래처명</label>
                    <input class="ps-input" name="name" value="${esc(c.name || '')}" ${isNew ? '' : 'readonly style="background:#F9FAFB;color:#8B95A1"'}>
                    ${isNew ? '' : '<div class="ps-mute" style="font-size:12px;margin-top:4px">작업 기록·문서와 이름으로 연결돼 있어 이름은 바꿀 수 없어요.</div>'}</div>
                ${f('bizno', '사업자등록번호', '000-00-00000')}${f('ceo', '대표자')}
                ${f('contact_name', '담당자')}${f('contact_phone', '담당자 연락처', '010-0000-0000')}
                ${f('tax_email', '세금계산서 이메일', 'tax@example.com', true)}
                ${f('address', '주소', '', true)}
                ${f('memo', '메모', '', true)}
            </div>`,
        foot: `${isNew ? '' : '<button type="button" class="ps-btn red" data-del>삭제</button>'}<span style="flex:1"></span>
               <button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    setTimeout(() => m.$(isNew ? '[name=name]' : '[name=bizno]').focus(), 50);
    m.$('[data-save]').onclick = async () => {
        const row = {};
        ['bizno', 'ceo', 'contact_name', 'contact_phone', 'tax_email', 'address', 'memo'].forEach(k => row[k] = val(m, k) || null);
        if (row.tax_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.tax_email)) return alert('세금계산서 이메일 형식을 확인해 주세요.');
        if (isNew) {
            row.name = val(m, 'name');
            if (!row.name) return alert('거래처명을 입력해 주세요.');
            if (clientRows.some(x => x.name === row.name)) return alert('같은 이름의 거래처가 이미 있어요.');
        }
        await saveRow('clients', row, isNew ? null : c.id);
        if (typeof refreshClientsCache === 'function') await refreshClientsCache();
        m.close(true); toast('거래처를 저장했어요'); rerender();
    };
    const del = m.$('[data-del]');
    if (del) del.onclick = async () => {
        if (!confirm(`'${c.name}' 거래처를 삭제할까요? 되돌릴 수 없어요.\n(이미 적힌 작업 기록·문서의 거래처 이름은 그대로 남아요)`)) return;
        await q(sb.from('clients').delete().eq('id', c.id));
        if (typeof refreshClientsCache === 'function') await refreshClientsCache();
        m.close(true); toast('삭제했어요'); rerender();
    };
}

/* =====================================================================
   배합 (원자재 · 첨가제) 페이지 — 모바일의 배합 관리 팝업과 같은 materials / additives 표 사용
   ===================================================================== */
const blendState = { brand: 'all', q: '' };
const BRANDS = () => (typeof MATERIAL_BRANDS !== 'undefined' ? MATERIAL_BRANDS : ['대일', '어울림', 'KCC']);
const PURPOSES = () => (typeof MATERIAL_PURPOSES !== 'undefined' ? MATERIAL_PURPOSES : ['몰딩', '압출', '기타']);
let materialRows = [], additiveRows = [];
async function afterBlendChange(kind) {
    if (kind === 'material' && typeof refreshMaterialsCache === 'function') await refreshMaterialsCache();
    if (kind === 'additive' && typeof refreshAdditivesCache === 'function') await refreshAdditivesCache();
    if (typeof refreshBlendChips === 'function') refreshBlendChips(kind);
}

async function renderBlend(v) {
    [materialRows, additiveRows] = await Promise.all([
        q(sb.from('materials').select('*').order('brand').order('name')),
        q(sb.from('additives').select('*').order('name')),
    ]);
    if (current !== 'blend') return;
    const st = blendState;
    const match = s => !st.q || String(s || '').toLowerCase().includes(st.q.toLowerCase());
    const mats = materialRows.filter(r => (st.brand === 'all' || r.brand === st.brand) && (match(r.name) || match(r.purpose)));
    const adds = additiveRows.filter(r => match(r.name));
    const cnt = b => materialRows.filter(r => r.brand === b).length;
    const purposeColor = p => p === '몰딩' ? ['#F3EEFF', '#7B5CF0'] : p === '압출' ? ['#E8F3FF', '#3182F6'] : ['#F2F4F6', '#4E5968'];

    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head">
            <div class="ps-title">원자재 및 첨가제</div>
            <span class="ps-mute" style="font-size:14px">작업 기록의 배합 정보에서 고르는 원자재·첨가제 목록이에요.</span>
        </div>
        <div class="ps-toolbar">
            <input class="ps-input" id="psBlendSearch" placeholder="원자재·첨가제 이름, 용도 검색" value="${esc(st.q)}" style="max-width:360px">
        </div>
        <div class="ps-cols" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)">
            <div class="ps-card ps-sec">
                <div class="ps-sec-h" style="display:flex;align-items:center;gap:8px">원자재 <span class="ps-mute">${materialRows.length}개</span>
                    <button type="button" class="ps-btn sm pri" data-act="new-mat" style="margin-left:auto">+ 원자재 추가</button></div>
                <div style="padding:12px 18px 4px" class="ps-chips">
                    <button type="button" class="ps-chip ${st.brand === 'all' ? 'on' : ''}" data-act="brand" data-k="all">전체 ${materialRows.length}</button>
                    ${BRANDS().map(b => `<button type="button" class="ps-chip ${st.brand === b ? 'on' : ''}" data-act="brand" data-k="${esc(b)}">${esc(b)} ${cnt(b)}</button>`).join('')}
                </div>
                <table class="pc-table" style="box-shadow:none;border-radius:0">
                    <thead><tr><th>원자재명</th><th>브랜드</th><th>용도</th><th></th></tr></thead>
                    <tbody>
                    ${mats.length ? mats.map(r => { const [bg, fg] = purposeColor(r.purpose); return `
                        <tr class="pc-row" data-act="edit-mat" data-id="${r.id}">
                            <td style="font-weight:700">${esc(r.name)}</td>
                            <td>${esc(r.brand || '-')}</td>
                            <td><span class="ps-badge" style="background:${bg};color:${fg}">${esc(r.purpose || '-')}</span></td>
                            <td style="text-align:right"><button type="button" class="ps-btn sm red" data-act="del-mat" data-id="${r.id}">삭제</button></td>
                        </tr>`; }).join('') : `<tr><td colspan="4" class="ps-empty sm">${materialRows.length ? '조건에 맞는 원자재가 없어요.' : '등록된 원자재가 없어요.'}</td></tr>`}
                    </tbody>
                </table>
            </div>
            <div class="ps-card ps-sec">
                <div class="ps-sec-h">첨가제 · 안료 <span class="ps-mute">${additiveRows.length}개</span></div>
                <div style="display:flex;gap:8px;padding:12px 18px">
                    <input class="ps-input" id="psNewAdditive" placeholder="첨가제/안료명 입력 후 Enter">
                    <button type="button" class="ps-btn pri" data-act="add-add">추가</button>
                </div>
                ${adds.length ? adds.map(r => `
                    <div class="ps-li">
                        <div class="ps-li-main" data-act="edit-add" data-id="${r.id}"><div class="t">${esc(r.name)}</div></div>
                        <button type="button" class="ps-btn sm" data-act="edit-add" data-id="${r.id}">수정</button>
                        <button type="button" class="ps-btn sm red" data-act="del-add" data-id="${r.id}">삭제</button>
                    </div>`).join('') : `<div class="ps-empty sm">${additiveRows.length ? '조건에 맞는 첨가제가 없어요.' : '등록된 첨가제가 없어요.'}</div>`}
            </div>
        </div>
    </div>`;

    const search = v.querySelector('#psBlendSearch');
    search.oninput = () => { st.q = search.value.trim(); clearTimeout(search._t); search._t = setTimeout(async () => { await rerender(); const s = view().querySelector('#psBlendSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 200); };
    const newAdd = v.querySelector('#psNewAdditive');
    const addAdditive = async () => {
        const name = newAdd.value.trim(); if (!name) return newAdd.focus();
        if (additiveRows.some(r => r.name === name)) return alert('이미 등록된 첨가제예요.');
        await q(sb.from('additives').insert({ name }));
        await afterBlendChange('additive'); toast('첨가제를 추가했어요');
        await rerender(); const n = view().querySelector('#psNewAdditive'); if (n) n.focus();
    };
    newAdd.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addAdditive(); } };
    v.onclick = async e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act, id = b.dataset.id;
        if (a === 'brand') { st.brand = b.dataset.k; rerender(); }
        else if (a === 'new-mat') openMaterialEditor(null);
        else if (a === 'edit-mat') openMaterialEditor(materialRows.find(r => r.id === id));
        else if (a === 'del-mat') {
            e.stopPropagation();
            const r = materialRows.find(x => x.id === id);
            if (!confirm(`원자재 '${r.name}'을(를) 목록에서 삭제할까요?\n(이미 저장된 작업 기록의 배합 내용은 그대로 남아요)`)) return;
            await q(sb.from('materials').delete().eq('id', id));
            await afterBlendChange('material'); toast('삭제했어요'); rerender();
        }
        else if (a === 'add-add') addAdditive();
        else if (a === 'edit-add') openAdditiveEditor(additiveRows.find(r => r.id === id));
        else if (a === 'del-add') {
            const r = additiveRows.find(x => x.id === id);
            if (!confirm(`첨가제 '${r.name}'을(를) 목록에서 삭제할까요?\n(이미 저장된 작업 기록의 배합 내용은 그대로 남아요)`)) return;
            await q(sb.from('additives').delete().eq('id', id));
            await afterBlendChange('additive'); toast('삭제했어요'); rerender();
        }
    };
}

function openMaterialEditor(r) {
    const isNew = !r;
    r = r || { name: '', brand: blendState.brand !== 'all' ? blendState.brand : BRANDS()[0], purpose: PURPOSES()[0] };
    const known = PURPOSES().filter(p => p !== '기타');
    let brand = r.brand, purposeTab = known.includes(r.purpose) ? r.purpose : '기타';
    const m = openModal({
        title: isNew ? '원자재 추가' : '원자재 수정', width: 480, guard: true,
        body: `
            <label class="ps-label">원자재명</label><input class="ps-input" name="name" value="${esc(r.name)}">
            <label class="ps-label">브랜드</label>
            <div class="ps-seg" id="psBrandSeg">${BRANDS().map(b => `<button type="button" data-k="${esc(b)}" class="${b === brand ? 'on' : ''}">${esc(b)}</button>`).join('')}</div>
            <label class="ps-label">용도</label>
            <div class="ps-seg" id="psPurposeSeg">${PURPOSES().map(p => `<button type="button" data-k="${esc(p)}" class="${p === purposeTab ? 'on' : ''}">${p === '기타' ? '기타(직접입력)' : esc(p)}</button>`).join('')}</div>
            <input class="ps-input" name="purpose_custom" placeholder="용도 직접 입력" value="${purposeTab === '기타' ? esc(r.purpose || '') : ''}" style="margin-top:8px;${purposeTab === '기타' ? '' : 'display:none'}">`,
        foot: `<span style="flex:1"></span><button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    const seg = (sel, set) => m.$(sel).onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; set(b.dataset.k); m.$$(sel + ' button').forEach(x => x.classList.toggle('on', x === b)); };
    seg('#psBrandSeg', k => brand = k);
    seg('#psPurposeSeg', k => { purposeTab = k; const c = m.$('[name=purpose_custom]'); c.style.display = k === '기타' ? '' : 'none'; if (k === '기타') c.focus(); });
    setTimeout(() => m.$('[name=name]').focus(), 50);
    m.$('[data-save]').onclick = async () => {
        const name = val(m, 'name');
        const purpose = purposeTab === '기타' ? val(m, 'purpose_custom') : purposeTab;
        if (!name) return alert('원자재명을 입력해 주세요.');
        if (!purpose) return alert('용도를 입력해 주세요.');
        if (materialRows.some(x => x.name === name && x.id !== r.id)) return alert('이미 등록된 원자재명이에요.');
        await saveRow('materials', { name, brand, purpose }, isNew ? null : r.id);
        await afterBlendChange('material');
        m.close(true); toast('원자재를 저장했어요'); rerender();
    };
}

function openAdditiveEditor(r) {
    const m = openModal({
        title: '첨가제 수정', width: 420, guard: true,
        body: `<label class="ps-label">첨가제/안료명</label><input class="ps-input" name="name" value="${esc(r.name)}">`,
        foot: `<span style="flex:1"></span><button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    setTimeout(() => m.$('[name=name]').focus(), 50);
    m.$('[data-save]').onclick = async () => {
        const name = val(m, 'name');
        if (!name) return alert('이름을 입력해 주세요.');
        if (additiveRows.some(x => x.name === name && x.id !== r.id)) return alert('이미 등록된 첨가제예요.');
        await saveRow('additives', { name }, r.id);
        await afterBlendChange('additive');
        m.close(true); toast('저장했어요'); rerender();
    };
}

/* =====================================================================
   휴지통 (페이지) — 삭제한 작업 기록 복원 / 완전 삭제
   ===================================================================== */
const trashState = { q: '', type: 'all', sel: new Set() };
let trashRows = [];

async function renderTrash(v) {
    const data = await q(sb.from('work_logs').select('id, type, created_at, title, subtitle, memo, detail, deleted_at')
        .not('deleted_at', 'is', null).order('deleted_at', { ascending: false }));
    if (current !== 'trash') return;
    trashRows = data.map(r => ({ ...mapLogRow(r), deletedAt: r.deleted_at }));
    const st = trashState;
    st.sel = new Set([...st.sel].filter(id => trashRows.some(r => r.id === id)));
    const list = trashRows.filter(l => (st.type === 'all' || l.type === st.type)
        && (!st.q || `${l.title || ''} ${l.subtitle || ''} ${l.memo || ''} ${(l.detail || {}).업체명 || ''} ${(l.detail || {}).제품명 || ''}`.toLowerCase().includes(st.q.toLowerCase())));
    const allOn = list.length > 0 && list.every(l => st.sel.has(l.id));
    const dt = s => { const d = new Date(s); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    const check = on => `<span class="pc-check ${on ? 'on' : ''}">${on ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}</span>`;
    const typeCnt = t => trashRows.filter(l => l.type === t).length;

    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head">
            <div class="ps-title">휴지통</div><span class="ps-mute">${trashRows.length}건</span>
            <span class="ps-mute" style="font-size:14px;margin-left:8px">작업 데이터에서 삭제한 기록이에요. 복원하면 작업 데이터로 돌아가요.</span>
        </div>
        <div class="ps-toolbar">
            <div class="ps-chips">
                <button type="button" class="ps-chip ${st.type === 'all' ? 'on' : ''}" data-act="type" data-k="all">전체 ${trashRows.length}</button>
                ${['압출', '프레스', '배합'].map(t => `<button type="button" class="ps-chip ${st.type === t ? 'on' : ''}" data-act="type" data-k="${t}">${t} ${typeCnt(t)}</button>`).join('')}
            </div>
            <input class="ps-input" id="psTrashSearch" placeholder="업체명, 제품명, 메모 검색" value="${esc(st.q)}" style="max-width:320px;margin-left:auto">
        </div>
        ${st.sel.size ? `<div class="ps-alert" style="background:#E8F3FF;color:#1B64DA"><b>${st.sel.size}건 선택</b><span style="flex:1"></span>
            <button type="button" class="ps-btn sm" data-act="clear-sel">선택 해제</button>
            <button type="button" class="ps-btn sm pri" data-act="restore-sel">선택 복원</button>
            <button type="button" class="ps-btn sm red" data-act="purge-sel">선택 완전 삭제</button></div>` : ''}
        <table class="pc-table">
            <thead><tr><th style="width:44px;cursor:pointer" data-act="all">${check(allOn)}</th><th>삭제한 날</th><th>작업 일시</th><th>공정</th><th>업체 · 제품</th><th>메모</th><th style="text-align:right"></th></tr></thead>
            <tbody>
            ${list.length ? list.map(l => {
                const style = (typeof typeStyleMap !== 'undefined' && (typeStyleMap[l.type] || typeStyleMap['프레스'])) || { badge: '' };
                const on = st.sel.has(l.id);
                return `<tr class="pc-row ${on ? 'sel' : ''}" data-act="toggle" data-id="${l.id}">
                    <td>${check(on)}</td>
                    <td style="white-space:nowrap;color:#4E5968">${dt(l.deletedAt)}</td>
                    <td style="white-space:nowrap">${dt(l.createdAt)}</td>
                    <td><span class="text-[13px] font-bold ${style.badge} px-2.5 py-1 rounded-[8px] whitespace-nowrap">${esc(l.type)}</span></td>
                    <td><div style="font-weight:700">${getLogDisplayTitle(l) || ''}</div><div style="font-size:13px;color:#4E5968;margin-top:2px">${getLogDisplaySubtitle(l) || ''}</div></td>
                    <td class="memo">${esc(l.memo || '')}</td>
                    <td style="text-align:right;white-space:nowrap">
                        <button type="button" class="ps-btn sm" data-act="restore" data-id="${l.id}">복원</button>
                        <button type="button" class="ps-btn sm red" data-act="purge" data-id="${l.id}">완전 삭제</button>
                    </td></tr>`;
            }).join('') : `<tr><td colspan="7" class="ps-empty sm">${trashRows.length ? '조건에 맞는 기록이 없어요.' : '휴지통이 비어 있어요.'}</td></tr>`}
            </tbody>
        </table>
    </div>`;

    const search = v.querySelector('#psTrashSearch');
    search.oninput = () => { st.q = search.value.trim(); clearTimeout(search._t); search._t = setTimeout(async () => { await rerender(); const s = view().querySelector('#psTrashSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 200); };

    const restore = async ids => {
        await q(sb.from('work_logs').update({ deleted_at: null }).in('id', ids));
        ids.forEach(id => st.sel.delete(id));
        if (typeof refreshLogsCache === 'function') refreshLogsCache().then(() => typeof renderList === 'function' && renderList());
        toast(`${ids.length}건을 작업 데이터로 복원했어요`); rerender();
    };
    const purge = async ids => {
        if (!confirm(`${ids.length}건을 완전히 삭제할까요?\n완전히 삭제하면 사진까지 모두 지워지고 복구할 수 없어요.`)) return;
        await q(sb.from('work_logs').delete().in('id', ids));
        ids.forEach(id => st.sel.delete(id));
        toast(`${ids.length}건을 완전히 삭제했어요`); rerender();
    };
    v.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act, id = b.dataset.id;
        if (a === 'restore') { e.stopPropagation(); restore([id]); }
        else if (a === 'purge') { e.stopPropagation(); purge([id]); }
        else if (a === 'toggle') { st.sel.has(id) ? st.sel.delete(id) : st.sel.add(id); rerender(); }
        else if (a === 'all') { if (allOn) list.forEach(l => st.sel.delete(l.id)); else list.forEach(l => st.sel.add(l.id)); rerender(); }
        else if (a === 'clear-sel') { st.sel.clear(); rerender(); }
        else if (a === 'restore-sel') restore([...st.sel]);
        else if (a === 'purge-sel') purge([...st.sel]);
        else if (a === 'type') { st.type = b.dataset.k; rerender(); }
    };
}

/* =====================================================================
   품목 관리 (페이지) — 문서 입력 시 품명 추천에 쓰임
   거래처를 비우면 '공통 품목' (모든 거래처에 추천)
   ===================================================================== */
const prodState = { client: 'all', q: '' };

async function renderProducts(v) {
    await Promise.all([load.products(), load.docs(), loadClients()]);
    if (current !== 'products') return;
    const st = prodState, P = store.products;
    const clientNames = [...new Set(P.map(p => p.client_name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const list = P.filter(p => (st.client === 'all' || (st.client === '' ? !p.client_name : p.client_name === st.client))
        && (!st.q || `${p.name} ${p.spec || ''} ${p.client_name || ''} ${p.memo || ''}`.toLowerCase().includes(st.q.toLowerCase())));

    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head">
            <div class="ps-title">품목 관리</div><span class="ps-mute">${P.length}개</span>
            <div style="margin-left:auto;display:flex;gap:8px">
                <button type="button" class="ps-btn ps-imp" data-act="import" title="지난 문서에서 가져오기"><span class="ps-imp-x">지난 문서에서 </span>가져오기</button>
                <button type="button" class="ps-btn pri" data-act="new">+ 품목 추가</button>
            </div>
        </div>
        <div class="ps-toolbar">
            <select class="ps-input" id="psProdClient" style="max-width:240px;background:#fff;border-color:#D1D6DB">
                <option value="all" ${st.client === 'all' ? 'selected' : ''}>전체 거래처 (${P.length})</option>
                <option value="" ${st.client === '' ? 'selected' : ''}>공통 품목 (${P.filter(p => !p.client_name).length})</option>
                ${clientNames.map(c => `<option value="${esc(c)}" ${st.client === c ? 'selected' : ''}>${esc(c)} (${P.filter(p => p.client_name === c).length})</option>`).join('')}
            </select>
            <input class="ps-input" id="psProdSearch" placeholder="품명, 규격, 거래처 검색" value="${esc(st.q)}" style="max-width:320px">
        </div>
        <table class="pc-table">
            <thead><tr><th>품명</th><th>규격</th><th>단위</th><th style="text-align:right">기본 단가</th><th>거래처</th><th>메모</th></tr></thead>
            <tbody>
            ${list.length ? list.map(p => `
                <tr class="pc-row" data-act="open" data-id="${p.id}">
                    <td style="font-weight:700">${esc(p.name)}</td>
                    <td>${esc(p.spec || '') || '<span class="ps-mute">-</span>'}</td>
                    <td>${esc(p.unit || '')}</td>
                    <td style="text-align:right">${num(p.price) ? won(p.price) + '원' : '<span class="ps-mute">-</span>'}</td>
                    <td>${p.client_name ? esc(p.client_name) : '<span class="ps-badge" style="background:#F2F4F6;color:#4E5968">공통</span>'}</td>
                    <td class="memo">${esc(p.memo || '')}</td>
                </tr>`).join('') : `<tr><td colspan="6" class="ps-empty sm">${P.length ? '조건에 맞는 품목이 없어요.' : '등록된 품목이 없어요. "+ 품목 추가"를 누르거나, 지난 거래명세표·견적서에서 한 번에 가져올 수 있어요.'}</td></tr>`}
            </tbody>
        </table>
        <div class="ps-hint">거래명세표·견적서·발주서에서 거래처를 입력하고 품명 일부만 쳐도 그 거래처 품목이 먼저 추천돼요. 거래처를 비우면 모든 거래처에 추천되는 공통 품목이에요.</div>
    </div>`;

    v.querySelector('#psProdClient').onchange = e => { st.client = e.target.value; rerender(); };
    const search = v.querySelector('#psProdSearch');
    search.oninput = () => { st.q = search.value.trim(); clearTimeout(search._t); search._t = setTimeout(async () => { await rerender(); const s = view().querySelector('#psProdSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 200); };
    v.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'new') openProductEditor(null);
        else if (b.dataset.act === 'open') openProductEditor(store.products.find(p => p.id === b.dataset.id));
        else if (b.dataset.act === 'import') importProductsFromDocs();
    };
}

const prodKey = (client, name, spec) => `${client || ''}|${name}|${spec || ''}`.toLowerCase();

function openProductEditor(p) {
    refreshDatalists();
    const isNew = !p;
    p = p || { client_name: prodState.client !== 'all' ? prodState.client : '', name: '', spec: '', unit: 'EA', price: 0, memo: '' };
    const m = openModal({
        title: isNew ? '품목 추가' : '품목 수정', width: 560, guard: true,
        body: `
            <label class="ps-label">거래처 <span class="ps-mute">(비우면 공통 품목)</span></label>
            <input class="ps-input" name="client_name" list="psClients" value="${esc(p.client_name || '')}" placeholder="공통">
            <div class="ps-grid2">
                <div style="grid-column:1/-1"><label class="ps-label">품명</label><input class="ps-input" name="name" value="${esc(p.name)}"></div>
                <div><label class="ps-label">규격</label><input class="ps-input" name="spec" value="${esc(p.spec || '')}" placeholder="예: 4×7×290"></div>
                <div><label class="ps-label">단위</label><input class="ps-input" name="unit" value="${esc(p.unit || 'EA')}" list="psUnits"><datalist id="psUnits"><option value="EA"><option value="kg"><option value="m"><option value="box"><option value="롤"><option value="SET"></datalist></div>
                <div><label class="ps-label">기본 단가 (원)</label><input class="ps-input" name="price" inputmode="decimal" value="${num(p.price) ? won(p.price) : ''}" placeholder="0"></div>
            </div>
            <label class="ps-label">메모</label><input class="ps-input" name="memo" value="${esc(p.memo || '')}">`,
        foot: `${isNew ? '' : '<button type="button" class="ps-btn red" data-del>삭제</button>'}<span style="flex:1"></span>
               <button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    setTimeout(() => m.$(isNew && p.client_name ? '[name=name]' : isNew ? '[name=client_name]' : '[name=name]').focus(), 50);
    m.$('[data-save]').onclick = async () => {
        const row = { client_name: val(m, 'client_name') || null, name: val(m, 'name'), spec: val(m, 'spec') || null, unit: val(m, 'unit') || 'EA', price: num(val(m, 'price')), memo: val(m, 'memo') || null };
        if (!row.name) return alert('품명을 입력해 주세요.');
        if (store.products.some(x => x.id !== p.id && prodKey(x.client_name, x.name, x.spec) === prodKey(row.client_name, row.name, row.spec))) return alert('같은 거래처에 같은 품명·규격이 이미 있어요.');
        await saveRow('work_products', row, isNew ? null : p.id);
        if (row.client_name) ensureClient(row.client_name);
        m.close(true); toast('품목을 저장했어요'); rerender();
    };
    const del = m.$('[data-del]');
    if (del) del.onclick = async () => {
        if (!confirm(`품목 '${p.name}'을(를) 삭제할까요?\n(이미 작성한 문서는 그대로 남아요)`)) return;
        await q(sb.from('work_products').delete().eq('id', p.id));
        m.close(true); toast('삭제했어요'); rerender();
    };
}

async function importProductsFromDocs() {
    await Promise.all([load.products(), load.docs()]);
    const have = new Set(store.products.map(p => prodKey(p.client_name, p.name, p.spec)));
    const found = new Map();
    /* docs는 최신 날짜 순 → 처음 만난 값이 가장 최근 단가 */
    store.docs.filter(d => d.kind !== 'order').forEach(d => (d.items || []).forEach(it => {
        if (!it.name) return;
        const k = prodKey(d.client_name, it.name, it.spec);
        if (have.has(k) || found.has(k)) return;
        found.set(k, { client_name: d.client_name || null, name: it.name, spec: it.spec || null, unit: it.unit || 'EA', price: num(it.price) });
    }));
    if (!found.size) return toast('새로 가져올 품목이 없어요');
    if (!confirm(`지난 거래명세표·견적서에서 품목 ${found.size}개를 찾았어요.\n거래처별 품목으로 등록할까요? (단가는 가장 최근 값)`)) return;
    await q(sb.from('work_products').insert([...found.values()]));
    toast(`${found.size}개 품목을 등록했어요`); rerender();
}

/* 문서 입력 시 품명 추천 목록 */
function productSuggestions(query, client, kind) {
    const ql = (query || '').trim().toLowerCase();
    const out = [], seen = new Set();
    const hit = p => !ql || `${p.name} ${p.spec || ''}`.toLowerCase().includes(ql);
    const rank = arr => arr.sort((a, b) => (Number(b.name.toLowerCase().startsWith(ql)) - Number(a.name.toLowerCase().startsWith(ql))) || a.name.localeCompare(b.name));
    const push = (p, src) => { const k = `${p.name}|${p.spec || ''}`.toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push({ name: p.name, spec: p.spec || '', unit: p.unit || '', price: num(p.price), src }); };
    if (client) {
        rank(store.products.filter(p => p.client_name === client && hit(p))).forEach(p => push(p, 'client'));
        store.docs.filter(d => d.client_name === client).forEach(d => (d.items || []).forEach(it => it.name && hit(it) && push(it, 'history')));
    }
    rank(store.products.filter(p => !p.client_name && hit(p))).forEach(p => push(p, 'common'));
    if (kind === 'order') rank(store.items.filter(i => hit(i))).forEach(i => push({ name: i.name, unit: i.unit }, 'stock'));
    if (ql) rank(store.products.filter(p => p.client_name && p.client_name !== client && hit(p))).forEach(p => push(p, 'other'));
    return out.slice(0, 8);
}

/* 회사 정보 팝업 (이전 방식, 내부 호환용) */
async function openCompanyEditor() {
    try { await load.company(); } catch (e) { if (missingTables) return alert('먼저 작업앱_supabase_PC섹션.sql 을 Supabase에서 실행해 주세요.'); throw e; }
    const c = store.company || {};
    const f = (k, l, ph = '') => `<div><label class="ps-label">${l}</label><input class="ps-input" name="${k}" value="${esc(c[k] || '')}" placeholder="${ph}"></div>`;
    const m = openModal({
        title: '회사 정보', width: 620, guard: true,
        body: `<p class="ps-mute" style="margin:0 0 12px;font-size:13px">거래명세표·견적서·발주서의 공급자(발주자) 칸에 들어가요.</p>
            <div class="ps-grid2">${f('name', '상호')}${f('ceo', '대표자')}${f('bizno', '사업자등록번호', '000-00-00000')}${f('tel', '전화')}</div>
            ${f('address', '주소')}
            <div class="ps-grid2">${f('type', '업태', '제조업')}${f('item', '종목', '실리콘 고무제품')}${f('fax', '팩스')}${f('email', '이메일')}</div>
            ${f('bank', '입금 계좌', '은행 계좌번호 예금주')}`,
        foot: `<span style="flex:1"></span><button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    m.$('[data-save]').onclick = async () => {
        const value = {}; ['name', 'ceo', 'bizno', 'tel', 'address', 'type', 'item', 'fax', 'email', 'bank'].forEach(k => value[k] = val(m, k));
        await q(sb.from('work_settings').upsert({ key: 'company', value, updated_at: new Date().toISOString() }));
        store.company = value;
        m.close(true); toast('회사 정보를 저장했어요');
        if (current && view().classList.contains('active')) rerender();
    };
}
window.pcOpenCompany = () => pcOpenSection('company');

/* =====================================================================
   로그인 (직원 이름 + PIN) · 직책별 메뉴 권한
   ===================================================================== */
const MENUS = [
    ['form', '새 작업 기록', 'pcNavNew'], ['schedule', '오늘의 일정', 'pcNavSchedule'], ['logs', '작업 데이터', 'pcNavList'],
    ['blend', '원자재 및 첨가제', 'pcNavBlend'],
    ['statement', '거래명세표', 'pcNavStatement'], ['quote', '견적서', 'pcNavQuote'], ['order', '발주', 'pcNavOrder'], ['products', '품목 관리', 'pcNavProducts'],
    ['stock', '재고', 'pcNavStock'],
    ['clients', '거래처', 'pcNavClient'], ['leave', '직원 연차', 'pcNavLeave'],
    ['company', '회사 정보', 'pcNavCompany'], ['trash', '휴지통', 'pcNavTrash'], ['access', '로그인·권한', 'pcNavAccess'],
];
const ALL_MENUS = MENUS.map(m => m[0]);
const DEFAULT_MENUS = ['form', 'schedule', 'logs'];
const SESSION_KEY = 'pcSession';
/* 자동 로그인: 켜면 이 기기에 계속 저장(localStorage), 끄면 브라우저를 닫을 때까지만(sessionStorage) */
const getSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } };
const setSession = (v, keep) => {
    localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY);
    (keep ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(v));
};
const updateSession = v => { const keep = !!localStorage.getItem(SESSION_KEY); setSession(v, keep); };
const clearSession = () => { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY); };
const auth = { user: null, roles: {} };
const posKey = p => (p || '').trim();
const posLabel = p => posKey(p) || '직책 없음';
const can = k => !!auth.user && (auth.roles[posKey(auth.user.position)] || DEFAULT_MENUS).includes(k);
window.pcCan = can;

async function pinHash(id, pin) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`serin-work:${id}:${pin}`));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function loadRoles() {
    const d = await q(sb.from('work_settings').select('*').eq('key', 'roles'));
    auth.roles = (d[0] && d[0].value) || {};
}
async function saveRoles() {
    await q(sb.from('work_settings').upsert({ key: 'roles', value: auth.roles, updated_at: new Date().toISOString() }));
}

function applyPerms() {
    MENUS.forEach(([k, , id]) => { const el = document.getElementById(id); if (el) el.style.display = can(k) ? '' : 'none'; });
    /* 메뉴가 다 숨겨진 묶음은 제목도 숨김 */
    document.querySelectorAll('#pcSidebar .pc-group').forEach(g => {
        const box = g.nextElementSibling;
        const any = box && [...box.querySelectorAll('.pc-nav')].some(b => b.style.display !== 'none');
        g.style.display = any ? '' : 'none';
    });
    const n = auth.user ? auth.user.name : '';
    document.querySelectorAll('.tb-user-name').forEach(e => e.textContent = n || '로그인');
    const pos = auth.user ? posKey(auth.user.position) : '';
    document.querySelectorAll('.tb-user-pos').forEach(e => { e.textContent = pos || ''; e.hidden = !pos; });
    document.querySelectorAll('.tb-user').forEach(b => b.classList.toggle('empty', !n));
    const su = document.getElementById('pcSideUser');
    if (su) {
        su.classList.toggle('on', !!n);
        su.innerHTML = n ? `<b>${esc(n)}</b><small>${esc(posLabel(auth.user.position))}</small><button type="button" onclick="pcLogout()">로그아웃</button>` : '';
    }
}
const firstAllowed = () => ['schedule', 'blend', 'statement', 'quote', 'order', 'products', 'stock', 'clients', 'leave', 'company', 'trash', 'access'].find(can);

window.pcLogout = () => {
    if (!confirm('로그아웃할까요?')) return;
    clearSession();
    location.hash = '';
    location.reload();
};
window.pcUserMenu = () => {
    if (!auth.user) return;
    const m = openModal({
        title: '로그인 정보', width: 380,
        body: `<div style="font-size:18px;font-weight:700">${esc(auth.user.name)}</div>
            <div class="ps-mute" style="margin-top:4px">${esc(posLabel(auth.user.position))}</div>`,
        foot: `<button type="button" class="ps-btn red" data-out style="margin-left:auto">로그아웃</button>`,
    });
    m.$('[data-out]').onclick = () => { m.close(true); pcLogout(); };
};

/* 로그인 화면 */
const loginBody = () => document.getElementById('pcLoginBody');
const failKey = 'pcLoginFail';
function lockWait() {
    const f = JSON.parse(localStorage.getItem(failKey) || '{"n":0,"t":0}');
    return f.n >= 5 ? Math.max(0, Math.ceil((f.t + 30000 - Date.now()) / 1000)) : 0;
}
function showLogin(msg) {
    document.body.classList.add('pc-locked');
    loginBody().innerHTML = `
        <form class="pl-form" autocomplete="off">
            <label>이름</label>
            <input name="name" placeholder="이름" autocomplete="username">
            <label>PIN 번호</label>
            <input name="pin" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••" autocomplete="current-password">
            <label class="pl-auto"><input type="checkbox" name="auto" ${localStorage.getItem('pcAutoLogin') === '0' ? '' : 'checked'}> 자동 로그인</label>
            <div class="pl-err">${esc(msg || '')}</div>
            <button type="submit" class="pl-btn">로그인</button>
        </form>`;
    const f = loginBody().querySelector('form');
    f.elements['name'].focus();
    f.onsubmit = async e => {
        e.preventDefault();
        const err = f.querySelector('.pl-err'), w = lockWait();
        if (w) { err.textContent = `여러 번 틀렸어요. ${w}초 뒤에 다시 해 주세요.`; return; }
        const name = f.elements['name'].value.trim(), pin = f.elements['pin'].value.trim();
        if (!name || !pin) { err.textContent = '이름과 PIN을 넣어 주세요.'; return; }
        f.querySelector('button').disabled = true;
        try {
            const rows = await q(sb.from('work_employees').select('*').eq('name', name).eq('active', true));
            let hit = null;
            for (const r of rows) if (r.pin_hash && r.pin_hash === await pinHash(r.id, pin)) hit = r;
            if (!hit) {
                const fl = JSON.parse(localStorage.getItem(failKey) || '{"n":0,"t":0}');
                localStorage.setItem(failKey, JSON.stringify({ n: fl.n + 1, t: Date.now() }));
                err.textContent = '이름 또는 PIN이 맞지 않아요.'; f.elements['pin'].value = ''; f.elements['pin'].focus();
                return;
            }
            localStorage.removeItem(failKey);
            const keep = f.elements['auto'].checked;
            localStorage.setItem('pcAutoLogin', keep ? '1' : '0');
            setSession({ id: hit.id, h: hit.pin_hash.slice(0, 16) }, keep);
            await enterApp(hit);
        } catch (ex) { err.textContent = '로그인하지 못했어요: ' + (ex.message || ex); }
        finally { f.querySelector('button').disabled = false; }
    };
}

/* 처음 한 번: PIN 가진 직원이 없을 때 → 관리자 만들기 */
async function showFirstSetup() {
    await load.employees();
    const emps = store.employees.filter(e => e.active !== false);
    loginBody().innerHTML = `
        <form class="pl-form" autocomplete="off">
            <div class="pl-note">처음 한 번만 설정해요. 여기서 만든 사람의 <b>직책</b>은 모든 메뉴와 <b>로그인·권한</b> 관리를 쓸 수 있어요.</div>
            ${emps.length ? `<label>관리자 직원</label>
                <select name="emp">${emps.map(e => `<option value="${e.id}">${esc(e.name)}${e.position ? ` · ${esc(e.position)}` : ''}</option>`).join('')}</select>`
            : `<label>이름</label><input name="ename" placeholder="이름">
               <label>직책</label><input name="epos" placeholder="예: 대표">`}
            <label>PIN 번호 (숫자 4~6자리)</label>
            <input name="pin" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••">
            <label>PIN 한 번 더</label>
            <input name="pin2" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••">
            <div class="pl-err"></div>
            <button type="submit" class="pl-btn">설정하고 시작하기</button>
        </form>`;
    const f = loginBody().querySelector('form');
    f.onsubmit = async e => {
        e.preventDefault();
        const err = f.querySelector('.pl-err');
        const pin = f.elements['pin'].value.trim();
        if (!/^\d{4,6}$/.test(pin)) { err.textContent = 'PIN은 숫자 4~6자리로 넣어 주세요.'; return; }
        if (pin !== f.elements['pin2'].value.trim()) { err.textContent = '두 PIN이 달라요.'; return; }
        f.querySelector('button').disabled = true;
        try {
            let emp;
            if (f.elements['emp']) emp = emps.find(x => x.id === f.elements['emp'].value);
            else {
                const name = f.elements['ename'].value.trim(); if (!name) { err.textContent = '이름을 넣어 주세요.'; return; }
                emp = await saveRow('work_employees', { name, position: f.elements['epos'].value.trim() || null, active: true });
            }
            const h = await pinHash(emp.id, pin);
            await q(sb.from('work_employees').update({ pin_hash: h }).eq('id', emp.id));
            await loadRoles();
            auth.roles[posKey(emp.position)] = [...ALL_MENUS];
            await saveRoles();
            setSession({ id: emp.id, h: h.slice(0, 16) }, true);
            await enterApp({ ...emp, pin_hash: h });
            toast('설정했어요. 로그인·권한에서 다른 직원 PIN을 정해 주세요');
        } catch (ex) { err.textContent = '설정하지 못했어요: ' + (ex.message || ex); }
        finally { f.querySelector('button').disabled = false; }
    };
}

let started = false;
async function enterApp(user) {
    auth.user = user;
    await loadRoles();
    applyPerms();
    document.body.classList.remove('pc-locked');
    if (!started) { started = true; startApp(); }
}

async function pcAuthStart() {
    try {
        const sess = getSession();
        const anyPin = await q(sb.from('work_employees').select('id').not('pin_hash', 'is', null).limit(1));
        if (!anyPin.length) { clearSession(); return showFirstSetup(); }
        if (sess && sess.id) {
            const r = await q(sb.from('work_employees').select('*').eq('id', sess.id));
            const u = r[0];
            if (u && u.active !== false && u.pin_hash && u.pin_hash.slice(0, 16) === sess.h) return enterApp(u);
            clearSession();
            return showLogin('다시 로그인해 주세요.');
        }
        showLogin();
    } catch (ex) {
        if (missingTables || /pin_hash/.test(ex.message || '')) loginBody().innerHTML = '<div class="pl-err">로그인 준비가 안 됐어요. 작업앱_supabase_PC섹션.sql을 실행해 주세요.</div>';
        else loginBody().innerHTML = `<div class="pl-err">불러오지 못했어요: ${esc(ex.message || ex)}</div><button class="pl-btn" style="width:100%" onclick="location.reload()">다시 시도</button>`;
    }
}

/* ---------- 설정 > 로그인·권한 ---------- */
async function renderAccess(v) {
    await Promise.all([load.employees(), loadRoles()]);
    if (current !== 'access') return;
    const emps = store.employees.filter(e => e.active !== false);
    const positions = [...new Set(emps.map(e => posKey(e.position)))].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b));
    const perms = p => auth.roles[p] || DEFAULT_MENUS;
    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head"><div class="ps-title">로그인·권한</div></div>
        <div class="ps-card ps-sec">
            <div class="ps-sec-h">직원 PIN</div>
            <div class="pc-scroll"><table class="pc-table">
                <thead><tr><th>이름</th><th>직책</th><th>PIN</th><th style="text-align:right"></th></tr></thead>
                <tbody>${emps.map(e => `<tr>
                    <td><b>${esc(e.name)}</b>${auth.user && e.id === auth.user.id ? ' <span class="ps-mute">(나)</span>' : ''}</td>
                    <td>${esc(posLabel(e.position))}</td>
                    <td>${e.pin_hash ? '<span style="color:#12A26A;font-weight:700">설정됨</span>' : '<span class="ps-mute">없음 (로그인 불가)</span>'}</td>
                    <td style="text-align:right;white-space:nowrap">
                        <button type="button" class="ps-btn sm" data-act="rename" data-id="${e.id}">이름 바꾸기</button>
                        <button type="button" class="ps-btn sm" data-act="pin" data-id="${e.id}">${e.pin_hash ? 'PIN 바꾸기' : 'PIN 정하기'}</button>
                        ${e.pin_hash && !(auth.user && e.id === auth.user.id) ? `<button type="button" class="ps-btn sm red" data-act="unpin" data-id="${e.id}">PIN 지우기</button>` : ''}
                    </td></tr>`).join('')}</tbody>
            </table></div>
            <div class="ps-hint" style="margin:12px 16px 16px">직원 추가·직책 변경은 <a href="#" data-act="go-leave">직원 연차</a>에서 해요. 퇴사 처리한 직원은 로그인할 수 없어요.</div>
        </div>
        <div class="ps-card ps-sec" style="margin-top:16px">
            <div class="ps-sec-h">직책별로 볼 수 있는 메뉴</div>
            <div class="pc-scroll"><table class="pc-table ps-perm">
                <thead><tr><th>직책</th>${MENUS.map(m => `<th>${m[1]}</th>`).join('')}</tr></thead>
                <tbody>${positions.map(p => `<tr data-pos="${esc(p)}"><td><b>${esc(posLabel(p))}</b></td>${MENUS.map(m => `<td><input type="checkbox" data-k="${m[0]}" ${perms(p).includes(m[0]) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody>
            </table></div>
            <div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
                <span class="ps-mute" style="font-size:13px">처음 정하지 않은 직책은 새 작업 기록·오늘의 일정·작업 데이터만 보여요. '로그인·권한'을 켠 직책이 관리자예요.</span>
                <button type="button" class="ps-btn pri" data-act="save-perm" style="margin-left:auto">권한 저장</button>
            </div>
        </div>
    </div>`;
    v.onclick = async e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act, emp = store.employees.find(x => x.id === b.dataset.id);
        if (a === 'go-leave') { e.preventDefault(); pcOpenSection('leave'); }
        else if (a === 'pin') openPinEditor(emp);
        else if (a === 'rename') openNameEditor(emp);
        else if (a === 'unpin') {
            if (!confirm(`${emp.name}님의 PIN을 지울까요? 지우면 로그인할 수 없어요.`)) return;
            await q(sb.from('work_employees').update({ pin_hash: null }).eq('id', emp.id)); toast('PIN을 지웠어요'); rerender();
        }
        else if (a === 'save-perm') {
            const next = { ...auth.roles };
            v.querySelectorAll('tr[data-pos]').forEach(tr => { next[tr.dataset.pos] = [...tr.querySelectorAll('input:checked')].map(i => i.dataset.k); });
            const mine = posKey(auth.user.position);
            if (!(next[mine] || []).includes('access')) { alert(`내 직책(${posLabel(mine)})의 '로그인·권한'은 끌 수 없어요. 관리할 사람이 없어져요.`); return; }
            auth.roles = next; await saveRoles(); applyPerms(); toast('권한을 저장했어요');
        }
    };
}
/* 직원 이름 바꾸기 — 로그인은 이름으로 찾으므로 재직 중인 다른 직원과 같은 이름은 막음 */
function openNameEditor(emp) {
    const m = openModal({
        title: `${esc(emp.name)} 이름 바꾸기`, width: 400,
        body: `<label class="ps-label">새 이름</label>
            <input class="ps-input" name="nm" value="${esc(emp.name)}" maxlength="20" autocomplete="off">
            <div class="ps-hint">바꾼 뒤에는 새 이름으로 로그인해요. PIN은 그대로예요.</div>`,
        foot: `<button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    const inp = m.$('[name=nm]'); inp.focus(); inp.select();
    m.$('[data-save]').onclick = async () => {
        const name = val(m, 'nm').replace(/\s+/g, ' ');
        if (!name) return alert('이름을 넣어 주세요.');
        if (name === emp.name) { m.close(true); return; }
        if (store.employees.some(x => x.id !== emp.id && x.active !== false && x.name === name)) return alert(`'${name}' 이름의 직원이 이미 있어요. 다른 이름으로 해 주세요.`);
        await q(sb.from('work_employees').update({ name }).eq('id', emp.id));
        emp.name = name;
        if (auth.user && emp.id === auth.user.id) { auth.user.name = name; applyPerms(); }
        m.close(true); toast(`이름을 '${name}'(으)로 바꿨어요`); rerender();
    };
    inp.onkeydown = e => { if (e.key === 'Enter') m.$('[data-save]').click(); };
}
function openPinEditor(emp) {
    const m = openModal({
        title: `${esc(emp.name)} PIN ${emp.pin_hash ? '바꾸기' : '정하기'}`, width: 400,
        body: `<label class="ps-label">새 PIN (숫자 4~6자리)</label>
            <input class="ps-input" name="pin" type="password" inputmode="numeric" maxlength="6" style="letter-spacing:6px;font-size:18px">
            <label class="ps-label" style="margin-top:12px">한 번 더</label>
            <input class="ps-input" name="pin2" type="password" inputmode="numeric" maxlength="6" style="letter-spacing:6px;font-size:18px">`,
        foot: `<button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    m.$('[name=pin]').focus();
    m.$('[data-save]').onclick = async () => {
        const pin = val(m, 'pin');
        if (!/^\d{4,6}$/.test(pin)) return alert('PIN은 숫자 4~6자리로 넣어 주세요.');
        if (pin !== val(m, 'pin2')) return alert('두 PIN이 달라요.');
        const h = await pinHash(emp.id, pin);
        await q(sb.from('work_employees').update({ pin_hash: h }).eq('id', emp.id));
        if (auth.user && emp.id === auth.user.id) updateSession({ id: emp.id, h: h.slice(0, 16) });
        m.close(true); toast(`${emp.name}님 PIN을 저장했어요`); rerender();
    };
}

/* =====================================================================
   5. 재고
   ===================================================================== */
const STOCK_CATS = ['원자재', '첨가제', '제품', '부자재', '기타'];
const stockState = { cat: 'all', q: '', lowOnly: false };

async function renderStock(v) {
    await Promise.all([load.items(), load.docs()]);
    if (current !== 'stock') return;
    const st = stockState, low = lowItems();
    const list = store.items.filter(i => (st.cat === 'all' || i.category === st.cat)
        && (!st.lowOnly || low.includes(i))
        && (!st.q || `${i.name} ${i.memo || ''}`.toLowerCase().includes(st.q.toLowerCase())));
    const cnt = k => store.items.filter(i => i.category === k).length;

    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head">
            <div class="ps-title">재고</div>
            <div style="margin-left:auto;display:flex;gap:8px">
                <button type="button" class="ps-btn ps-imp" data-act="import" title="원자재·첨가제 목록 가져오기"><span class="ps-imp-x">원자재·첨가제 목록 </span>가져오기</button>
                <button type="button" class="ps-btn pri" data-act="new">+ 품목 추가</button>
            </div>
        </div>
        ${low.length ? `<div class="ps-alert"><b>안전재고 이하 ${low.length}개</b> · ${esc(low.slice(0, 5).map(i => i.name).join(', '))}${low.length > 5 ? ' 외' : ''}
            <span style="flex:1"></span><button type="button" class="ps-btn sm" data-act="low-only">${st.lowOnly ? '전체 보기' : '부족만 보기'}</button><button type="button" class="ps-btn sm pri" data-act="low-order">발주서 만들기</button></div>` : ''}
        <div class="ps-toolbar">
            <div class="ps-chips">
                <button type="button" class="ps-chip ${st.cat === 'all' ? 'on' : ''}" data-act="cat" data-k="all">전체 ${store.items.length}</button>
                ${STOCK_CATS.map(k => `<button type="button" class="ps-chip ${st.cat === k ? 'on' : ''}" data-act="cat" data-k="${k}">${k} ${cnt(k)}</button>`).join('')}
            </div>
            <input class="ps-input" id="psStockSearch" placeholder="품목 검색" value="${esc(st.q)}" style="max-width:280px;margin-left:auto">
        </div>
        <table class="pc-table">
            <thead><tr><th>품목</th><th>분류</th><th style="text-align:right">현재고</th><th style="text-align:right">안전재고</th><th>상태</th><th>메모</th><th style="text-align:right">입출고</th></tr></thead>
            <tbody>
            ${list.length ? list.map(i => {
                const isLow = low.includes(i);
                return `<tr class="pc-row" data-act="open" data-id="${i.id}">
                    <td style="font-weight:700">${esc(i.name)}</td>
                    <td><span class="ps-badge" style="background:#F2F4F6;color:#4E5968">${esc(i.category)}</span></td>
                    <td style="text-align:right;font-weight:700;${isLow ? 'color:#F04452' : ''}">${fmtQty(i.qty)} <span class="ps-mute" style="font-weight:500">${esc(i.unit)}</span></td>
                    <td style="text-align:right;color:#4E5968">${num(i.min_qty) ? fmtQty(i.min_qty) + ' ' + esc(i.unit) : '-'}</td>
                    <td>${isLow ? '<span class="ps-badge" style="background:#FDECEE;color:#F04452">부족</span>' : num(i.min_qty) ? '<span class="ps-badge" style="background:#E6F7EF;color:#12A26A">충분</span>' : '<span class="ps-mute">-</span>'}</td>
                    <td class="memo">${esc(i.memo || '')}</td>
                    <td style="text-align:right;white-space:nowrap">
                        <button type="button" class="ps-btn sm" data-act="in" data-id="${i.id}">입고</button>
                        <button type="button" class="ps-btn sm" data-act="out" data-id="${i.id}">출고</button>
                        <button type="button" class="ps-btn sm" data-act="adjust" data-id="${i.id}">실사</button>
                    </td></tr>`;
            }).join('') : `<tr><td colspan="7" class="ps-empty sm">${store.items.length ? '조건에 맞는 품목이 없어요.' : '재고 품목이 없어요. "원자재·첨가제 목록 가져오기"로 한 번에 넣거나 "+ 품목 추가"를 눌러 보세요.'}</td></tr>`}
            </tbody>
        </table>
    </div>`;

    const search = v.querySelector('#psStockSearch');
    search.oninput = () => { st.q = search.value.trim(); clearTimeout(search._t); search._t = setTimeout(async () => { await rerender(); const s = view().querySelector('#psStockSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 250); };
    v.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act, it = store.items.find(i => i.id === b.dataset.id);
        if (['in', 'out', 'adjust'].includes(a)) { e.stopPropagation(); openMoveEditor(it, a); }
        else if (a === 'open') openItemEditor(it);
        else if (a === 'new') openItemEditor(null);
        else if (a === 'cat') { st.cat = b.dataset.k; rerender(); }
        else if (a === 'low-only') { st.lowOnly = !st.lowOnly; rerender(); }
        else if (a === 'low-order') draftOrderFromLow();
        else if (a === 'import') importMaterials();
    };
}

async function importMaterials() {
    if (typeof refreshMaterialsCache === 'function') await Promise.all([refreshMaterialsCache(), refreshAdditivesCache()]);
    const have = new Set(store.items.map(i => i.name));
    const mats = [...new Set(materialsCache)].filter(n => !have.has(n));
    const adds = [...new Set(additivesCache)].filter(n => !have.has(n) && !mats.includes(n));
    if (!mats.length && !adds.length) return toast('새로 가져올 원자재·첨가제가 없어요');
    if (!confirm(`원자재 ${mats.length}개, 첨가제 ${adds.length}개를 재고 품목으로 추가할까요?\n(수량 0, 단위 kg로 들어가요. 나중에 실사로 맞춰 주세요)`)) return;
    const rows = [...mats.map(n => ({ name: n, category: '원자재', unit: 'kg' })), ...adds.map(n => ({ name: n, category: '첨가제', unit: 'kg' }))];
    await q(sb.from('work_stock_items').insert(rows));
    toast(`${rows.length}개 품목을 추가했어요`); rerender();
}

async function applyMove(it, kind, qty, date, memo) {
    const before = num(it.qty);
    const after = kind === 'in' ? before + qty : kind === 'out' ? before - qty : qty;
    await q(sb.from('work_stock_moves').insert({ item_id: it.id, kind, qty, move_date: date, memo: memo || null }));
    await q(sb.from('work_stock_items').update({ qty: after }).eq('id', it.id));
    it.qty = after;
    return after;
}

function openMoveEditor(it, kind, after) {
    const label = { in: '입고', out: '출고', adjust: '실사 (재고 맞추기)' }[kind];
    const m = openModal({
        title: `${esc(it.name)} · ${label}`, width: 440, guard: true,
        body: `<div class="ps-mute" style="font-size:13px;margin-bottom:12px">현재고 <b style="color:#191F28">${fmtQty(it.qty)} ${esc(it.unit)}</b></div>
            <label class="ps-label">${kind === 'adjust' ? '실제 남은 수량' : '수량'} (${esc(it.unit)})</label><input class="ps-input" name="qty" inputmode="decimal">
            <div id="psMovePreview" class="ps-mute" style="font-size:13px;margin-top:6px;min-height:18px"></div>
            <label class="ps-label">날짜</label><input type="date" class="ps-input" name="date" value="${today()}">
            <label class="ps-label">메모</label><input class="ps-input" name="memo" placeholder="${kind === 'out' ? '예: 압출 작업 사용' : kind === 'in' ? '예: 대일 입고' : '예: 월말 실사'}">`,
        foot: `<span style="flex:1"></span><button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    const qtyEl = m.$('[name=qty]');
    setTimeout(() => qtyEl.focus(), 50);
    qtyEl.oninput = () => {
        const v = num(qtyEl.value), b = num(it.qty);
        const r = kind === 'in' ? b + v : kind === 'out' ? b - v : v;
        m.$('#psMovePreview').textContent = qtyEl.value ? `저장하면 재고 ${fmtQty(r)} ${it.unit}` : '';
    };
    m.$('[data-save]').onclick = async () => {
        const raw = val(m, 'qty');
        if (raw === '' || isNaN(Number(raw.replace(/,/g, '')))) return alert('수량을 숫자로 입력해 주세요.');
        const qty = num(raw);
        if (kind !== 'adjust' && qty <= 0) return alert('수량은 0보다 커야 해요.');
        if (kind === 'out' && num(it.qty) - qty < 0 && !confirm('출고하면 재고가 0보다 적어져요. 그래도 저장할까요?')) return;
        await applyMove(it, kind, qty, val(m, 'date') || today(), val(m, 'memo'));
        m.close(true); toast(`${label.split(' ')[0]} 저장했어요`);
        if (after) after(); else rerender();
    };
}

async function openItemEditor(it) {
    const isNew = !it;
    it = it || { name: '', category: stockState.cat !== 'all' ? stockState.cat : '원자재', unit: 'kg', min_qty: 0, memo: '' };
    const moves = isNew ? [] : await q(sb.from('work_stock_moves').select('*').eq('item_id', it.id).order('move_date', { ascending: false }).order('created_at', { ascending: false }).limit(60));
    const kindLabel = { in: '입고', out: '출고', adjust: '실사' };
    const m = openModal({
        title: isNew ? '재고 품목 추가' : esc(it.name), width: 720, guard: true,
        body: `
            <div class="ps-grid2">
                <div><label class="ps-label">품목명</label><input class="ps-input" name="name" value="${esc(it.name)}"></div>
                <div><label class="ps-label">분류</label><select class="ps-input" name="category">${STOCK_CATS.map(c => `<option ${c === it.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
                <div><label class="ps-label">단위</label><input class="ps-input" name="unit" value="${esc(it.unit)}" list="psUnits"><datalist id="psUnits"><option value="kg"><option value="g"><option value="EA"><option value="m"><option value="box"><option value="롤"></datalist></div>
                <div><label class="ps-label">안전재고 <span class="ps-mute">(이하이면 부족 표시)</span></label><input class="ps-input" name="min_qty" inputmode="decimal" value="${num(it.min_qty) || ''}"></div>
                ${isNew ? '<div><label class="ps-label">지금 있는 수량</label><input class="ps-input" name="start_qty" inputmode="decimal" placeholder="0"></div>' : ''}
            </div>
            <label class="ps-label">메모</label><input class="ps-input" name="memo" value="${esc(it.memo || '')}">
            ${isNew ? '' : `
            <div style="display:flex;align-items:center;gap:8px;margin:22px 0 8px">
                <div style="font-weight:700;font-size:15px">입출고 기록</div><span class="ps-mute">현재고 ${fmtQty(it.qty)} ${esc(it.unit)}</span>
                <span style="flex:1"></span>
                <button type="button" class="ps-btn sm" data-mv="in">입고</button><button type="button" class="ps-btn sm" data-mv="out">출고</button><button type="button" class="ps-btn sm" data-mv="adjust">실사</button>
            </div>
            <table class="pc-table" style="box-shadow:none;border:1px solid #E5E8EB">
                <thead><tr><th>날짜</th><th>구분</th><th style="text-align:right">수량</th><th>메모</th></tr></thead>
                <tbody>${moves.length ? moves.map(mv => `<tr><td>${dotDate(mv.move_date)}</td><td>${kindLabel[mv.kind]}</td>
                    <td style="text-align:right;font-weight:600;color:${mv.kind === 'in' ? '#3182F6' : mv.kind === 'out' ? '#F04452' : '#4E5968'}">${mv.kind === 'in' ? '+' : mv.kind === 'out' ? '−' : '→ '}${fmtQty(mv.qty)}</td>
                    <td class="memo">${esc(mv.memo || '')}</td></tr>`).join('') : '<tr><td colspan="4" class="ps-empty sm">기록이 없어요.</td></tr>'}</tbody>
            </table>`}`,
        foot: `${isNew ? '' : '<button type="button" class="ps-btn red" data-del>품목 삭제</button>'}<span style="flex:1"></span>
               <button type="button" class="ps-btn" data-close>닫기</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    if (isNew) setTimeout(() => m.$('[name=name]').focus(), 50);
    m.$$('[data-mv]').forEach(b => b.onclick = () => openMoveEditor(it, b.dataset.mv, () => { m.close(true); rerender().then(() => openItemEditor(store.items.find(x => x.id === it.id))); }));
    m.$('[data-save]').onclick = async () => {
        const row = { name: val(m, 'name'), category: val(m, 'category'), unit: val(m, 'unit') || 'kg', min_qty: num(val(m, 'min_qty')), memo: val(m, 'memo') || null };
        if (!row.name) return alert('품목명을 입력해 주세요.');
        if (store.items.some(i => i.name === row.name && i.id !== it.id)) return alert('같은 이름의 품목이 이미 있어요.');
        const saved = await saveRow('work_stock_items', row, isNew ? null : it.id);
        if (isNew && num(val(m, 'start_qty')) > 0) { saved.qty = 0; await applyMove(saved, 'adjust', num(val(m, 'start_qty')), today(), '처음 등록'); }
        m.close(true); toast('저장했어요'); rerender();
    };
    const del = m.$('[data-del]');
    if (del) del.onclick = async () => {
        if (!confirm(`'${it.name}' 품목과 입출고 기록을 모두 삭제할까요? 되돌릴 수 없어요.`)) return;
        await q(sb.from('work_stock_items').delete().eq('id', it.id));
        m.close(true); toast('삭제했어요'); rerender();
    };
}

/* =====================================================================
   6. 직원 연차
   ===================================================================== */
const LEAVE_KINDS = [['연차', 1], ['반차', 0.5], ['반반차', 0.25], ['병가', 0], ['경조', 0], ['기타', 0]];
const leaveState = { month: today().slice(0, 7), showInactive: false };

/* 입사일 기준 연차: 1년 미만 매달 1일(최대 11일), 1년 이상 15일 + 2년마다 1일(최대 25일) */
function leaveInfo(emp, refDate) {
    const ref = parseYmd(refDate || today());
    let start = null, end = null, granted = null, years = 0, months = 0;
    if (emp.hire_date) {
        const h = parseYmd(emp.hire_date);
        months = (ref.getFullYear() - h.getFullYear()) * 12 + (ref.getMonth() - h.getMonth()) - (ref.getDate() < h.getDate() ? 1 : 0);
        if (months < 0) months = 0;
        years = Math.floor(months / 12);
        if (years < 1) {
            start = h; end = new Date(h.getFullYear() + 1, h.getMonth(), h.getDate());
            granted = Math.min(11, months);
        } else {
            start = new Date(h.getFullYear() + years, h.getMonth(), h.getDate());
            end = new Date(h.getFullYear() + years + 1, h.getMonth(), h.getDate());
            granted = Math.min(25, 15 + Math.floor((years - 1) / 2));
        }
    }
    if (emp.annual_override !== null && emp.annual_override !== undefined && emp.annual_override !== '') granted = num(emp.annual_override);
    const s = start ? ymd(start) : '0000-00-00', e = end ? ymd(end) : '9999-12-31';
    const used = store.leaves.filter(l => l.employee_id === emp.id && l.start_date >= s && l.start_date < e).reduce((a, l) => a + num(l.days), 0);
    return {
        years, months, used, granted,
        left: granted === null ? null : granted - used,
        period: start ? `${dotDate(ymd(start))} ~ ${dotDate(addDays(ymd(end), -1))}` : '입사일 미입력',
        tenure: emp.hire_date ? (years ? `${years}년 ${months % 12}개월` : `${months}개월`) : '-',
    };
}

async function renderLeave(v) {
    await Promise.all([load.employees(), load.leaves()]);
    if (current !== 'leave') return;
    const st = leaveState;
    const emps = store.employees.filter(e => st.showInactive || e.active !== false);
    const inactiveCnt = store.employees.filter(e => e.active === false).length;
    const [yy, mm] = st.month.split('-').map(Number);
    const mStart = `${st.month}-01`, mEnd = ymd(new Date(yy, mm, 0));
    const monthLeaves = store.leaves.filter(l => l.start_date <= mEnd && l.end_date >= mStart).sort((a, b) => a.start_date.localeCompare(b.start_date));
    const prevM = mm === 1 ? `${yy - 1}-12` : `${yy}-${pad(mm - 1)}`, nextM = mm === 12 ? `${yy + 1}-01` : `${yy}-${pad(mm + 1)}`;

    /* 달력 */
    const first = new Date(yy, mm - 1, 1).getDay(), lastDay = new Date(yy, mm, 0).getDate(), t = today();
    let cells = '';
    for (let i = 0; i < first; i++) cells += '<div class="ps-cal-c empty"></div>';
    for (let day = 1; day <= lastDay; day++) {
        const ds = `${st.month}-${pad(day)}`, w = new Date(yy, mm - 1, day).getDay();
        const ls = monthLeaves.filter(l => l.start_date <= ds && l.end_date >= ds);
        cells += `<div class="ps-cal-c ${w === 0 || w === 6 ? 'we' : ''} ${ds === t ? 'today' : ''}" data-act="new-leave-day" data-date="${ds}">
            <div class="d">${day}</div>${ls.map(l => `<div class="ps-cal-chip" data-act="edit-leave" data-id="${l.id}">${esc(empName(l.employee_id))}${l.kind !== '연차' ? ' ' + esc(l.kind) : ''}</div>`).join('')}</div>`;
    }

    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head">
            <div class="ps-title">직원 연차</div>
            <div style="margin-left:auto;display:flex;gap:8px">
                <button type="button" class="ps-btn" data-act="new-emp">+ 직원 추가</button>
                <button type="button" class="ps-btn pri" data-act="new-leave">+ 연차 등록</button>
            </div>
        </div>
        <table class="pc-table">
            <thead><tr><th>이름</th><th>직책</th><th>입사일</th><th>근속</th><th>연차 기간</th><th style="text-align:right">발생</th><th style="text-align:right">사용</th><th style="text-align:right">남음</th></tr></thead>
            <tbody>
            ${emps.length ? emps.map(e => {
                const li = leaveInfo(e);
                return `<tr class="pc-row" data-act="edit-emp" data-id="${e.id}" style="${e.active === false ? 'opacity:.5' : ''}">
                    <td style="font-weight:700">${esc(e.name)}${e.active === false ? ' <span class="ps-mute">(퇴사)</span>' : ''}</td>
                    <td>${esc(e.position || '-')}</td>
                    <td>${dotDate(e.hire_date) || '-'}</td>
                    <td>${li.tenure}</td>
                    <td class="ps-mute">${li.period}</td>
                    <td style="text-align:right">${li.granted === null ? '-' : fmtQty(li.granted) + '일'}${e.annual_override != null ? ' <span class="ps-mute">(직접)</span>' : ''}</td>
                    <td style="text-align:right">${fmtQty(li.used)}일</td>
                    <td style="text-align:right;font-weight:800;color:${li.left !== null && li.left < 0 ? '#F04452' : '#3182F6'}">${li.left === null ? '-' : fmtQty(li.left) + '일'}</td></tr>`;
            }).join('') : '<tr><td colspan="8" class="ps-empty sm">직원이 없어요. "+ 직원 추가"로 등록해 주세요.</td></tr>'}
            </tbody>
        </table>
        <div style="display:flex;gap:12px;align-items:center;margin:8px 2px 0">
            <span class="ps-mute" style="font-size:12px">발생 연차는 입사일 기준으로 자동 계산해요 (1년 미만 매달 1일, 1년 이상 15일 + 2년마다 1일, 최대 25일). 다르면 직원을 눌러 직접 입력하세요.</span>
            ${inactiveCnt ? `<button type="button" class="ps-btn sm" style="margin-left:auto" data-act="toggle-inactive">${st.showInactive ? '퇴사자 숨기기' : `퇴사자 보기 (${inactiveCnt})`}</button>` : ''}
        </div>

        <div class="ps-head" style="margin-top:32px">
            <button type="button" class="ps-btn sm" data-act="month" data-m="${prevM}">‹</button>
            <div style="font-size:18px;font-weight:700">${yy}년 ${mm}월</div>
            <button type="button" class="ps-btn sm" data-act="month" data-m="${nextM}">›</button>
            ${st.month !== t.slice(0, 7) ? `<button type="button" class="ps-btn sm" data-act="month" data-m="${t.slice(0, 7)}">이번 달</button>` : ''}
            <span class="ps-mute" style="margin-left:8px">날짜를 누르면 그날 연차를 등록해요</span>
        </div>
        <div class="ps-cols">
            <div class="ps-card" style="padding:12px">
                <div class="ps-cal">${WD.map((w, i) => `<div class="ps-cal-h ${i === 0 || i === 6 ? 'we' : ''}">${w}</div>`).join('')}${cells}</div>
            </div>
            <div class="ps-card ps-sec">
                <div class="ps-sec-h">${mm}월 연차 내역 <span class="ps-mute">${monthLeaves.length}건</span></div>
                ${monthLeaves.length ? monthLeaves.map(l => `
                    <div class="ps-li" data-act="edit-leave" data-id="${l.id}" style="cursor:pointer">
                        <div class="ps-time" style="width:92px">${l.start_date === l.end_date ? shortDate(l.start_date) : `${shortDate(l.start_date)}~<br>${shortDate(l.end_date)}`}</div>
                        ${badge('연차', l.kind)}
                        <div class="ps-li-main"><div class="t">${esc(empName(l.employee_id))} <span class="ps-mute">${fmtQty(l.days)}일</span></div>${l.memo ? `<div class="s">${esc(l.memo)}</div>` : ''}</div>
                    </div>`).join('') : '<div class="ps-empty sm">이 달 연차가 없어요.</div>'}
            </div>
        </div>
    </div>`;

    v.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act, id = b.dataset.id;
        if (a === 'new-emp') openEmployeeEditor(null);
        else if (a === 'edit-emp') openEmployeeEditor(store.employees.find(x => x.id === id));
        else if (a === 'new-leave') openLeaveEditor(null);
        else if (a === 'new-leave-day') openLeaveEditor(null, b.dataset.date);
        else if (a === 'edit-leave') { e.stopPropagation(); openLeaveEditor(store.leaves.find(x => x.id === id)); }
        else if (a === 'month') { st.month = b.dataset.m; rerender(); }
        else if (a === 'toggle-inactive') { st.showInactive = !st.showInactive; rerender(); }
    };
}

function openEmployeeEditor(emp) {
    const isNew = !emp;
    emp = emp || { name: '', position: '', hire_date: '', annual_override: null, active: true, memo: '' };
    const li = isNew ? null : leaveInfo(emp);
    const m = openModal({
        title: isNew ? '직원 추가' : esc(emp.name), width: 520, guard: true,
        body: `
            <div class="ps-grid2">
                <div><label class="ps-label">이름</label><input class="ps-input" name="name" value="${esc(emp.name)}"></div>
                <div><label class="ps-label">직책</label><input class="ps-input" name="position" value="${esc(emp.position || '')}" placeholder="예: 현장, 사무"></div>
                <div><label class="ps-label">입사일</label><input type="date" class="ps-input" name="hire_date" value="${esc(emp.hire_date || '')}"></div>
                <div><label class="ps-label">발생 연차 직접 입력 <span class="ps-mute">(비우면 자동)</span></label><input class="ps-input" name="annual_override" inputmode="decimal" value="${emp.annual_override ?? ''}" placeholder="${li && li.granted !== null && emp.annual_override == null ? '자동: ' + li.granted + '일' : ''}"></div>
            </div>
            <label class="ps-label">메모</label><input class="ps-input" name="memo" value="${esc(emp.memo || '')}">
            <label style="display:flex;align-items:center;gap:8px;margin-top:14px;font-size:14px"><input type="checkbox" name="active" ${emp.active !== false ? 'checked' : ''} style="width:18px;height:18px"> 재직 중</label>`,
        foot: `${isNew ? '' : '<button type="button" class="ps-btn red" data-del>삭제</button>'}<span style="flex:1"></span>
               <button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    if (isNew) setTimeout(() => m.$('[name=name]').focus(), 50);
    m.$('[data-save]').onclick = async () => {
        const ov = val(m, 'annual_override');
        const row = { name: val(m, 'name'), position: val(m, 'position') || null, hire_date: val(m, 'hire_date') || null, annual_override: ov === '' ? null : num(ov), memo: val(m, 'memo') || null, active: m.$('[name=active]').checked };
        if (!row.name) return alert('이름을 입력해 주세요.');
        await saveRow('work_employees', row, isNew ? null : emp.id);
        m.close(true); toast('저장했어요'); rerender();
    };
    const del = m.$('[data-del]');
    if (del) del.onclick = async () => {
        if (!confirm(`${emp.name} 직원과 연차 기록을 모두 삭제할까요? 되돌릴 수 없어요.\n(퇴사한 경우엔 '재직 중' 체크를 끄는 것을 추천해요)`)) return;
        await q(sb.from('work_employees').delete().eq('id', emp.id));
        m.close(true); toast('삭제했어요'); rerender();
    };
}

function openLeaveEditor(l, date) {
    const active = store.employees.filter(e => e.active !== false);
    if (!active.length && !l) { alert('먼저 직원을 추가해 주세요.'); return openEmployeeEditor(null); }
    const isNew = !l;
    l = l || { employee_id: active[0].id, kind: '연차', start_date: date || today(), end_date: date || today(), days: 1, memo: '' };
    const emps = store.employees.filter(e => e.active !== false || e.id === l.employee_id);
    const m = openModal({
        title: isNew ? '연차 등록' : '연차 수정', width: 520, guard: true,
        body: `
            <label class="ps-label">직원</label>
            <select class="ps-input" name="employee_id">${emps.map(e => `<option value="${e.id}" ${e.id === l.employee_id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select>
            <div id="psLeftInfo" class="ps-mute" style="font-size:13px;margin-top:6px"></div>
            <label class="ps-label">종류</label>
            <div class="ps-seg" id="psLeaveKind">${LEAVE_KINDS.map(([k]) => `<button type="button" data-k="${k}" class="${k === l.kind ? 'on' : ''}">${k}</button>`).join('')}</div>
            <div class="ps-grid2">
                <div><label class="ps-label">시작일</label><input type="date" class="ps-input" name="start_date" value="${esc(l.start_date)}"></div>
                <div><label class="ps-label">종료일</label><input type="date" class="ps-input" name="end_date" value="${esc(l.end_date)}"></div>
            </div>
            <label class="ps-label">연차에서 빠지는 일수 <span class="ps-mute">(주말 빼고 자동 계산 · 공휴일은 직접 고쳐 주세요)</span></label>
            <input class="ps-input" name="days" inputmode="decimal" value="${num(l.days)}">
            <label class="ps-label">메모</label><input class="ps-input" name="memo" value="${esc(l.memo || '')}">`,
        foot: `${isNew ? '' : '<button type="button" class="ps-btn red" data-del>삭제</button>'}<span style="flex:1"></span>
               <button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    let kind = l.kind;
    const sEl = m.$('[name=start_date]'), eEl = m.$('[name=end_date]'), dEl = m.$('[name=days]');
    const autoDays = () => {
        const per = (LEAVE_KINDS.find(x => x[0] === kind) || [0, 0])[1];
        if (per < 1 && per > 0) eEl.value = sEl.value;
        if (eEl.value < sEl.value) eEl.value = sEl.value;
        dEl.value = per === 1 ? weekdays(sEl.value, eEl.value) : per;
    };
    const showLeft = () => {
        const e = store.employees.find(x => x.id === m.$('[name=employee_id]').value);
        const li = e && leaveInfo(e, sEl.value || today());
        m.$('#psLeftInfo').textContent = li && li.granted !== null ? `${li.period} · 발생 ${fmtQty(li.granted)}일 · 사용 ${fmtQty(li.used)}일 · 남음 ${fmtQty(li.left)}일` : '';
    };
    showLeft();
    m.$('[name=employee_id]').onchange = showLeft;
    m.$('#psLeaveKind').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k; m.$$('#psLeaveKind button').forEach(x => x.classList.toggle('on', x === b)); autoDays(); };
    sEl.onchange = () => { if (!eEl.value || eEl.value < sEl.value) eEl.value = sEl.value; autoDays(); showLeft(); };
    eEl.onchange = autoDays;
    m.$('[data-save]').onclick = async () => {
        const row = { employee_id: val(m, 'employee_id'), kind, start_date: val(m, 'start_date'), end_date: val(m, 'end_date'), days: num(val(m, 'days')), memo: val(m, 'memo') || null };
        if (!row.start_date || !row.end_date) return alert('날짜를 입력해 주세요.');
        if (row.end_date < row.start_date) return alert('종료일이 시작일보다 빨라요.');
        await saveRow('work_leaves', row, isNew ? null : l.id);
        m.close(true); toast('저장했어요'); rerender();
    };
    const del = m.$('[data-del]');
    if (del) del.onclick = async () => {
        if (!confirm('이 연차 기록을 삭제할까요? 되돌릴 수 없어요.')) return;
        await q(sb.from('work_leaves').delete().eq('id', l.id));
        m.close(true); toast('삭제했어요'); rerender();
    };
}

/* =====================================================================
   업체별 배합 (설정) — 거래처·제품별 원료(kg)와 첨가제(투입비율)
   ===================================================================== */
const cbState = { client: 'all', q: '' };
let cbRows = [];
const loadCB = async () => cbRows = await q(sb.from('work_client_blends').select('*').order('client_name').order('product_name', { nullsFirst: true }));
const cbTotal = mats => (mats || []).reduce((t, m) => t + num(m.kg), 0);
const cbKey = (c, p) => `${(c || '').trim()}|${(p || '').trim()}`.toLowerCase();
const kgTxt = n => `${fmtQty(n)}kg`;
const gTxt = n => n >= 1000 ? `${fmtQty(Math.round(n / 10) / 100)}kg` : `${fmtQty(Math.round(n * 10) / 10)}g`;

async function renderClientBlends(v) {
    await Promise.all([loadCB(), loadClients().catch(() => {})]);
    if (current !== 'cblend') return;
    const st = cbState, R = cbRows;
    const clientNames = [...new Set(R.map(r => r.client_name))].sort((a, b) => a.localeCompare(b));
    const ql = st.q.toLowerCase();
    const list = R.filter(r => (st.client === 'all' || r.client_name === st.client)
        && (!ql || [r.client_name, r.product_name, r.memo, ...(r.materials || []).map(m => m.name), ...(r.additives || []).map(a => a.name)].join(' ').toLowerCase().includes(ql)));
    let rows = '', last = null;
    list.forEach(r => {
        if (r.client_name !== last) {
            rows += `<tr class="pc-group"><td colspan="6">${esc(r.client_name)} <span style="color:#8B95A1;font-weight:600;margin-left:4px">${list.filter(x => x.client_name === r.client_name).length}개</span></td></tr>`;
            last = r.client_name;
        }
        const mats = (r.materials || []).filter(m => m.name), adds = (r.additives || []).filter(a => a.name);
        rows += `<tr class="pc-row" data-act="open" data-id="${r.id}">
            <td style="font-weight:700">${esc(r.product_name || '') || '<span class="ps-mute">기본 배합</span>'}</td>
            <td>${mats.length ? mats.map(m => `${esc(m.name)} <span class="ps-mute">${kgTxt(num(m.kg))}</span>`).join('<br>') : '<span class="ps-mute">-</span>'}</td>
            <td style="white-space:nowrap;font-weight:700">${mats.length ? kgTxt(cbTotal(mats)) : '-'}</td>
            <td>${adds.length ? adds.map(a => `${esc(a.name)} <span class="ps-mute">${esc(a.ratio)}</span>`).join('<br>') : '<span class="ps-mute">-</span>'}</td>
            <td>${esc(r.hardness || '') || '<span class="ps-mute">-</span>'}</td>
            <td class="memo">${esc(r.memo || '')}</td>
        </tr>`;
    });
    v.innerHTML = `
    <div class="ps-wrap">
        <div class="ps-head">
            <div class="ps-title">업체별 배합</div><span class="ps-mute">${R.length}개</span>
            <div style="margin-left:auto;display:flex;gap:8px">
                <button type="button" class="ps-btn" data-act="import">배합 기록에서 가져오기</button>
                <button type="button" class="ps-btn pri" data-act="new">+ 배합 추가</button>
            </div>
        </div>
        <div class="ps-toolbar">
            <select class="ps-input" id="psCbClient" style="max-width:240px;background:#fff;border-color:#D1D6DB">
                <option value="all" ${st.client === 'all' ? 'selected' : ''}>전체 업체 (${R.length})</option>
                ${clientNames.map(c => `<option value="${esc(c)}" ${st.client === c ? 'selected' : ''}>${esc(c)} (${R.filter(r => r.client_name === c).length})</option>`).join('')}
            </select>
            <input class="ps-input" id="psCbSearch" placeholder="업체, 제품, 원료, 첨가제 검색" value="${esc(st.q)}" style="max-width:320px">
        </div>
        <table class="pc-table">
            <thead><tr><th>제품</th><th>원료</th><th>총 원료</th><th>첨가제 (투입비율)</th><th>경도</th><th>메모</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="6" class="ps-empty sm">${R.length ? '조건에 맞는 배합이 없어요.' : '등록된 업체별 배합이 없어요. "+ 배합 추가"를 누르거나, 지난 배합 기록에서 한 번에 가져올 수 있어요.'}</td></tr>`}</tbody>
        </table>
        <div class="ps-hint">업체마다 제품별 배합(원료 kg · 첨가제 투입비율)을 저장해 두는 곳이에요. 제품을 비우면 그 업체의 기본 배합이에요.</div>
    </div>`;
    v.querySelector('#psCbClient').onchange = e => { st.client = e.target.value; rerender(); };
    const search = v.querySelector('#psCbSearch');
    search.oninput = () => { st.q = search.value.trim(); clearTimeout(search._t); search._t = setTimeout(async () => { await rerender(); const s2 = view().querySelector('#psCbSearch'); if (s2) { s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); } }, 200); };
    v.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'new') openClientBlendEditor(null);
        else if (b.dataset.act === 'open') openClientBlendEditor(cbRows.find(r => r.id === b.dataset.id));
        else if (b.dataset.act === 'import') importClientBlends();
    };
}

function cbDatalists() {
    const mk = (id, names) => {
        let dl = document.getElementById(id);
        if (!dl) { dl = document.createElement('datalist'); dl.id = id; document.body.appendChild(dl); }
        dl.innerHTML = [...new Set(names)].filter(Boolean).map(n => `<option value="${esc(n)}">`).join('');
    };
    const fromLogs = (typeof loadLogs === 'function' ? loadLogs() : []).filter(l => l.type === '배합' && l.detail);
    mk('psMatNames', [...(typeof loadMaterials === 'function' ? loadMaterials() : []), ...fromLogs.flatMap(l => (l.detail.원료 || []).map(m => m.이름))]);
    mk('psAddNames', [...(typeof loadAdditives === 'function' ? loadAdditives() : []), ...fromLogs.flatMap(l => (l.detail.첨가제 || []).map(a => a.이름))]);
}

function openClientBlendEditor(r) {
    refreshDatalists(); cbDatalists();
    const isNew = !r;
    r = r || { client_name: cbState.client !== 'all' ? cbState.client : '', product_name: '', materials: [], additives: [], hardness: '', memo: '' };
    let mats = (r.materials || []).map(x => ({ ...x })), adds = (r.additives || []).map(x => ({ ...x }));
    if (!mats.length) mats.push({}); if (!adds.length) adds.push({});
    const m = openModal({
        title: isNew ? '업체별 배합 추가' : '업체별 배합 수정', width: 760, guard: true,
        body: `
            <div class="ps-grid4">
                <div><label class="ps-label">업체</label><input class="ps-input" name="client_name" list="psClients" value="${esc(r.client_name || '')}" placeholder="업체명"></div>
                <div><label class="ps-label">제품 <span class="ps-mute">(비우면 기본 배합)</span></label><input class="ps-input" name="product_name" value="${esc(r.product_name || '')}" placeholder="예: 치과용 튜브"></div>
                <div><label class="ps-label">경도 <span class="ps-mute">(선택)</span></label><input class="ps-input" name="hardness" value="${esc(r.hardness || '')}" placeholder="예: 50"></div>
            </div>
            <label class="ps-label" style="margin-top:18px">원료 <span class="ps-mute" id="psCbTotal"></span></label>
            <table class="ps-items" style="margin-top:4px"><thead><tr><th>원료명</th><th style="width:140px;text-align:right">중량 (kg)</th><th style="width:36px"></th></tr></thead><tbody id="psCbMats"></tbody></table>
            <button type="button" class="ps-btn sm" data-add="mat" style="margin-top:6px">+ 원료 추가</button>
            <label class="ps-label" style="margin-top:18px">첨가제</label>
            <table class="ps-items" style="margin-top:4px"><thead><tr><th>첨가제명</th><th style="width:140px;text-align:right">투입비율</th><th style="width:120px;text-align:right">예상 투입량</th><th style="width:36px"></th></tr></thead><tbody id="psCbAdds"></tbody></table>
            <button type="button" class="ps-btn sm" data-add="add" style="margin-top:6px">+ 첨가제 추가</button>
            <label class="ps-label" style="margin-top:18px">메모</label><textarea class="ps-input" name="memo" rows="2" placeholder="예: 여름철 경화제 1 줄임">${esc(r.memo || '')}</textarea>`,
        foot: `${isNew ? '' : '<button type="button" class="ps-btn red" data-del>삭제</button>'}<span style="flex:1"></span>
               <button type="button" class="ps-btn" data-close>취소</button><button type="button" class="ps-btn pri" data-save>저장</button>`,
    });
    const delBtn = i => `<button type="button" class="ps-delrow" data-del-row="${i}" aria-label="줄 삭제">✕</button>`;
    const read = () => {
        mats = m.$$('#psCbMats tr').map(tr => ({ name: tr.querySelector('[data-f=name]').value.trim(), kg: tr.querySelector('[data-f=kg]').value.trim() }));
        adds = m.$$('#psCbAdds tr').map(tr => ({ name: tr.querySelector('[data-f=name]').value.trim(), ratio: tr.querySelector('[data-f=ratio]').value.trim() }));
    };
    const calc = () => {
        read();
        const total = cbTotal(mats);
        m.$('#psCbTotal').textContent = total ? `· 총 ${kgTxt(total)}` : '';
        m.$$('#psCbAdds tr').forEach((tr, i) => { const rt = num(adds[i].ratio); tr.querySelector('[data-f=exp]').textContent = rt && total ? gTxt(rt * total) : '-'; });
    };
    const draw = () => {
        m.$('#psCbMats').innerHTML = mats.map((x, i) => `<tr data-kind="mat"><td><input class="ps-input" data-f="name" list="psMatNames" value="${esc(x.name || '')}" placeholder="원료명"></td><td><input class="ps-input r" data-f="kg" inputmode="decimal" value="${esc(x.kg ?? '')}" placeholder="0"></td><td>${delBtn(i)}</td></tr>`).join('');
        m.$('#psCbAdds').innerHTML = adds.map((x, i) => `<tr data-kind="add"><td><input class="ps-input" data-f="name" list="psAddNames" value="${esc(x.name || '')}" placeholder="첨가제명"></td><td><input class="ps-input r" data-f="ratio" inputmode="decimal" value="${esc(x.ratio ?? '')}" placeholder="0"></td><td class="r ps-mute" data-f="exp">-</td><td>${delBtn(i)}</td></tr>`).join('');
        calc();
    };
    draw();
    m.el.addEventListener('input', e => { if (e.target.closest('#psCbMats, #psCbAdds')) calc(); });
    m.el.addEventListener('click', e => {
        const a = e.target.closest('[data-add]');
        if (a) { read(); (a.dataset.add === 'mat' ? mats : adds).push({}); draw(); const tb = m.$(a.dataset.add === 'mat' ? '#psCbMats' : '#psCbAdds'); tb.lastElementChild.querySelector('input').focus(); return; }
        const d = e.target.closest('[data-del-row]');
        if (d) { read(); const kind = d.closest('tr').dataset.kind, arr = kind === 'mat' ? mats : adds; arr.splice(+d.dataset.delRow, 1); if (!arr.length) arr.push({}); draw(); }
    });
    setTimeout(() => m.$(isNew && !r.client_name ? '[name=client_name]' : '[name=product_name]').focus(), 50);
    m.$('[data-save]').onclick = async () => {
        read();
        const row = {
            client_name: val(m, 'client_name'), product_name: val(m, 'product_name') || null, hardness: val(m, 'hardness') || null, memo: val(m, 'memo') || null,
            materials: mats.filter(x => x.name).map(x => ({ name: x.name, kg: x.kg })), additives: adds.filter(x => x.name).map(x => ({ name: x.name, ratio: x.ratio })),
            updated_at: new Date().toISOString(),
        };
        if (!row.client_name) return alert('업체를 입력해 주세요.');
        if (!row.materials.length && !row.additives.length) return alert('원료나 첨가제를 하나 이상 입력해 주세요.');
        if (cbRows.some(x => x.id !== r.id && cbKey(x.client_name, x.product_name) === cbKey(row.client_name, row.product_name))) return alert('같은 업체·제품의 배합이 이미 있어요. 목록에서 그 배합을 열어 고쳐 주세요.');
        await saveRow('work_client_blends', row, isNew ? null : r.id);
        ensureClient(row.client_name);
        m.close(true); toast('배합을 저장했어요'); rerender();
    };
    const del = m.$('[data-del]');
    if (del) del.onclick = async () => {
        if (!confirm(`'${r.client_name}${r.product_name ? ' ' + r.product_name : ''}' 배합을 삭제할까요? 되돌릴 수 없어요.\n(작업 데이터의 배합 기록은 그대로 남아요)`)) return;
        await q(sb.from('work_client_blends').delete().eq('id', r.id));
        m.close(true); toast('삭제했어요'); rerender();
    };
}

/* 지난 배합 기록 → 업체·제품마다 가장 최근 배합을 가져옴 (이미 있는 건 건너뜀) */
async function importClientBlends() {
    await loadCB();
    const logs = (typeof loadLogs === 'function' ? loadLogs() : []).filter(l => l.type === '배합' && l.detail && (l.detail.업체명 || '').trim())
        .slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const have = new Set(cbRows.map(r => cbKey(r.client_name, r.product_name)));
    const pick = new Map();
    logs.forEach(l => { const k = cbKey(l.detail.업체명, l.detail.제품명); if (!have.has(k) && !pick.has(k)) pick.set(k, l); });
    if (!pick.size) return alert('가져올 새 배합이 없어요. (업체명이 있는 배합 기록 중 아직 등록 안 된 것만 가져와요)');
    if (!confirm(`배합 기록에서 업체·제품별 최근 배합 ${pick.size}개를 가져올까요?\n이미 등록된 업체·제품은 건너뛰어요.`)) return;
    const rows = [...pick.values()].map(l => ({
        client_name: l.detail.업체명.trim(), product_name: (l.detail.제품명 || '').trim() || null,
        materials: (l.detail.원료 || []).filter(x => x.이름).map(x => ({ name: x.이름, kg: String(x.중량 ?? '') })),
        additives: (l.detail.첨가제 || []).filter(x => x.이름).map(x => ({ name: x.이름, ratio: String(x.투입비율 ?? '') })),
        memo: `배합 기록 ${new Date(l.createdAt).toLocaleDateString('ko-KR')}에서 가져옴`,
    }));
    await q(sb.from('work_client_blends').insert(rows));
    toast(`${rows.length}개를 가져왔어요`); rerender();
}

/* =====================================================================
   시작
   ===================================================================== */
const sec = document.createElement('div');
sec.id = 'pcSectionView';
sec.className = 'page-view';
document.getElementById('appShell').appendChild(sec);
sec.addEventListener('animationend', e => { if (e.animationName === 'fadeSlideIn') sec.style.animation = 'none'; });

/* 화면 이동 시 사이드바 표시 + 주소(#) 기억 */
const origNav = navigateTo;
navigateTo = function (pageId) {
    if ((pageId === 'formView' && !can('form')) || (pageId === 'listView' && !can('logs'))) { toast('이 메뉴를 볼 권한이 없어요'); return; }
    const r = origNav.apply(this, arguments);
    if (pageId === 'listView' || pageId === 'formView') pushScreen('view:' + pageId);
    if (pageId === 'listView') { current = null; pcSetActive('pcNavList'); history.replaceState(null, '', '#logs'); }
    else if (pageId === 'formView') { current = null; pcSetActive(null); }
    return r;
};

/* 처음 열 때: 로그인 확인 → 주소 뒤 #섹션 → 그 화면, 없으면 오늘의 일정 */
function startApp() {
    const initial = location.hash.slice(1);
    if (initial === 'logs' && can('logs')) { origNav('listView'); pcSetActive('pcNavList'); }
    else pcOpenSection(SECTIONS[initial] ? initial : 'schedule');
}
pcAuthStart();

})();
