(() => {
  const isTop = window.top === window;
  if (window.__beisenHelper) return;
  window.__beisenHelper = true;

  const cooldown = new Map();
  const log = [];
  let badge = null;
  let lastDone = null;
  let lastAdvanceAt = Date.now();
  let finishedSince = null;
  let activeChapter = null;

  function ready(key, ms) {
    const now = Date.now();
    if (now - (cooldown.get(key) || 0) < ms) return false;
    cooldown.set(key, now);
    return true;
  }
  function note(msg) {
    log.unshift(new Date().toLocaleTimeString() + ' ' + msg);
    if (log.length > 6) log.pop();
    console.log('[北森助手]', msg);
    render();
  }
  function docs() {
    const out = [];
    const seen = new Set();
    const walk = (doc, depth) => {
      if (!doc || seen.has(doc) || depth > 4) return;
      seen.add(doc);
      out.push(doc);
      doc.querySelectorAll('iframe').forEach((f) => {
        try { if (f.contentDocument && f.contentDocument.body) walk(f.contentDocument, depth + 1); } catch (e) { /* 跨域子页跳过 */ }
      });
    };
    walk(document, 0);
    return out;
  }
  function visible(el) {
    if (!el) return false;
    const win = el.ownerDocument.defaultView;
    const r = el.getBoundingClientRect();
    const s = win.getComputedStyle(el);
    if (!(r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0)) return false;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return cx >= 0 && cy >= 0 && cx <= win.innerWidth && cy <= win.innerHeight;
  }
  function findByText(texts) {
    let best = null;
    for (const doc of docs()) {
      for (const el of doc.querySelectorAll('button, a, [role="button"], div, span')) {
        const t = (el.innerText || el.textContent || '').replace(/\s+/g, '');
        if (!texts.some((x) => t === x || (t.length <= x.length + 2 && t.includes(x))) || !visible(el)) continue;
        const r = el.getBoundingClientRect();
        const area = r.width * r.height;
        if (!best || area < best.area) best = { el, area, t };
      }
    }
    return best;
  }
  function click(found, label) {
    if (!found) return false;
    found.el.scrollIntoView({ block: 'center' });
    found.el.click();
    note('已点「' + label + '」');
    return true;
  }
  function pageText() {
    return docs().map((d) => (d.body && d.body.innerText) || '').join('\n');
  }
  function studyMinutes() {
    const t = pageText();
    const m = t.match(/学习时长\s*(?:(\d+)\s*分钟?\s*)?(?:(\d+)\s*秒\s*)?\/\s*(\d+)\s*分钟/);
    if (!m) return null;
    return { done: m[1] === undefined && m[2] === undefined ? null : Number(m[1] || 0) + Number(m[2] || 0) / 60, need: Number(m[3]) };
  }
  const VERSION = '1.0.24';
  let updateInfo = null;
  function render(status) {
    if (!isTop && !document.querySelector('.active-course-ware')) return;
    if (!badge) {
      badge = document.createElement('div');
      badge.title = '按住可拖动';
      badge.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;background:rgba(20,24,32,.88);color:#fff;font:12px/1.6 sans-serif;padding:8px 10px;border-radius:8px;max-width:320px;white-space:pre-line;cursor:move;user-select:none';
      try {
        const pos = JSON.parse(localStorage.getItem('beisen-helper-pos') || 'null');
        if (pos && pos.left >= 0 && pos.top >= 0) { badge.style.left = pos.left + 'px'; badge.style.top = pos.top + 'px'; badge.style.bottom = 'auto'; }
      } catch (e) { /* 忽略 */ }
      badge.addEventListener('mousedown', (e) => {
        if (e.target.tagName === 'A') return;
        const r = badge.getBoundingClientRect();
        const dx = e.clientX - r.left, dy = e.clientY - r.top;
        const move = (ev) => {
          const left = Math.max(0, Math.min(innerWidth - 60, ev.clientX - dx));
          const top = Math.max(0, Math.min(innerHeight - 30, ev.clientY - dy));
          badge.style.left = left + 'px'; badge.style.top = top + 'px'; badge.style.bottom = 'auto';
        };
        const up = () => {
          removeEventListener('mousemove', move); removeEventListener('mouseup', up);
          const r2 = badge.getBoundingClientRect();
          try { localStorage.setItem('beisen-helper-pos', JSON.stringify({ left: r2.left, top: r2.top })); } catch (err) { /* 忽略 */ }
        };
        addEventListener('mousemove', move); addEventListener('mouseup', up);
        e.preventDefault();
      });
      document.documentElement.appendChild(badge);
    }
    badge.textContent = '北森助手 v' + VERSION + ' 运行中' + (status ? '｜' + status : '') + (log.length ? '\n' + log.join('\n') : '');
    if (updateInfo) {
      const a = document.createElement('a');
      a.href = updateInfo.download;
      a.target = '_blank';
      a.textContent = '\n有新版 v' + updateInfo.version + '，点此下载覆盖后在扩展页重新加载';
      a.style.cssText = 'color:#7dd3fc;pointer-events:auto';
      badge.appendChild(a);
    }
  }
  // 版本检查：查 GitHub 仓库的 version.json（gh-proxy 加速优先，raw 兜底），有新版在小窗提示下载
  async function checkUpdate() {
    const urls = [
      'https://gh-proxy.com/https://raw.githubusercontent.com/cadenwang106-boop/beisen-helper/main/version.json',
      'https://raw.githubusercontent.com/cadenwang106-boop/beisen-helper/main/version.json',
    ];
    for (const u of urls) {
      try {
        const r = await fetch(u + '?t=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) continue;
        const j = await r.json();
        const newer = String(j.version).split('.').map(Number);
        const cur = VERSION.split('.').map(Number);
        for (let i = 0; i < 3; i++) {
          if ((newer[i] || 0) > (cur[i] || 0)) { updateInfo = j; render(); return; }
          if ((newer[i] || 0) < (cur[i] || 0)) return;
        }
        return;
      } catch (e) { /* 查不到就静默，下轮再试 */ }
    }
  }

  // 学满且没有「下一个」：点左侧目录里当前节之后的下一节；下一节在未展开的课程里就先点课程头展开
  function clickSidebarNext() {
    const items = [];
    const headers = [];
    for (const doc of docs()) {
      doc.querySelectorAll('.course-ware-item').forEach((el) => {
        if (visible(el)) items.push({ el, top: el.getBoundingClientRect().top, active: el.classList.contains('active-course-ware'), t: (el.innerText || '').replace(/\s+/g, ' ').trim() });
      });
      doc.querySelectorAll('.chapter-expand-container-header').forEach((el) => {
        if (visible(el)) headers.push({ el, top: el.getBoundingClientRect().top, t: (el.innerText || '').replace(/\s+/g, ' ').trim() });
      });
    }
    items.sort((a, b) => a.top - b.top);
    headers.sort((a, b) => a.top - b.top);
    const active = items.find((i) => i.active);
    const after = active ? items.filter((i) => i.top > active.top + 5) : items;
    if (after.length) {
      if (ready('sidebar:' + after[0].t, 120000)) { after[0].el.scrollIntoView({ block: 'center' }); after[0].el.click(); note('已点左侧下一节「' + after[0].t.slice(0, 20) + '」'); }
      return true;
    }
    const nextHeader = active ? headers.find((h) => h.top > active.top + 5) : headers[0];
    if (nextHeader) {
      if (ready('sidebar:' + nextHeader.t, 120000)) { nextHeader.el.scrollIntoView({ block: 'center' }); nextHeader.el.click(); note('已点左侧课程「' + nextHeader.t.slice(0, 20) + '」展开'); }
      return true;
    }
    return false;
  }

  function tick() {
    try {
      const text = pageText();
      const study = studyMinutes();
      render((study ? ('学习时长 ' + (study.done === null ? '未开始' : study.done.toFixed(1)) + '/' + study.need + '分钟') : '未读到学习时长')
        + '｜立即学习:' + (findByText(['立即学习']) ? '有' : '无')
        + ' 下一个:' + (findByText(['下一个']) ? '有' : '无')
        + ' 已完成:' + (findByText(['已完成']) ? '有' : '无')
        + (activeChapter ? '｜当前:' + activeChapter.slice(0, 24) : '')
        + (!study ? '\n诊断:' + location.hostname + (isTop ? '(顶)' : '(框)') + ' docs=' + docs().map((d) => { try { return d.location.hostname; } catch (e) { return '?'; } }).join(',') + ' 片段=' + (text.match(/.{0,10}学习时长.{0,30}/s) || ['无'])[0].replace(/\s+/g, ' ') : ''));

      const activeEl = docs().map((d) => d.querySelector('.active-course-ware')).find(Boolean);
      const activeText = activeEl ? (activeEl.innerText || '').replace(/\s+/g, ' ').trim() : null;
      if (activeText && activeChapter && activeText !== activeChapter) {
        cooldown.delete('start:' + location.href); // 切到新一节，重新点立即学习
        finishedSince = null;
        lastDone = null;
        lastAdvanceAt = Date.now();
      }
      if (activeText) activeChapter = activeText;

      // 顶层与播放框跨域（如 www.italent.cn 嵌 cloud.italent.cn）时，顶层读不到时长，
      // 交给带目录的播放框实例干活，顶层只显示小窗，避免两边重复点击
      const hasCrossFrame = [...document.querySelectorAll('iframe')].some((f) => { try { return !f.contentDocument; } catch (e) { return true; } });
      if (isTop && hasCrossFrame && !study) return;
      if (!isTop && !activeText) return; // 子框只在带左侧目录的那层动作，防与播放框重复点

      if (study && study.done !== null && study.done !== lastDone) {
        if (lastDone !== null && study.done < lastDone - 1) cooldown.delete('start:' + location.href); // 切到新一节
        lastDone = study.done;
        lastAdvanceAt = Date.now();
      }
      const stalled = study && study.done !== null && Date.now() - lastAdvanceAt > 180000;

      docs().forEach((doc) => doc.querySelectorAll('video').forEach((v) => {
        if (v.playbackRate !== 2) v.playbackRate = 2;
      }));

      // 1) 防挂机弹窗优先：点屏幕中央弹窗里那个「继续学习」，别点到目录页同名按钮
      if (/还在吗|休息一下/.test(text)) {
        if (ready('anti-idle', 8000)) {
          let best = null;
          for (const doc of docs()) {
            const win = doc.defaultView;
            for (const el of doc.querySelectorAll('button, a, [role="button"], div, span')) {
              const t = (el.innerText || el.textContent || '').replace(/\s+/g, '');
              if (t !== '继续学习' || !visible(el)) continue;
              const r = el.getBoundingClientRect();
              const dist = Math.abs(r.left + r.width / 2 - win.innerWidth / 2) + Math.abs(r.top + r.height / 2 - win.innerHeight / 2);
              const score = dist - r.width; // 越靠中央、越大越优先
              if (!best || score < best.score) best = { el, score };
            }
          }
          if (best) {
            const r = best.el.getBoundingClientRect();
            const win = best.el.ownerDocument.defaultView;
            const target = best.el.ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) || best.el;
            target.click();
            best.el.click();
            note('已点「继续学习（防挂机）」@' + Math.round(r.left + r.width / 2) + ',' + Math.round(r.top + r.height / 2) + '/' + win.innerWidth + 'x' + win.innerHeight);
          }
        }
        return;
      }
      // 2) 学满 -> 下一个（学满后页眉变成「已完成」、不再显示学习时长，有时没有「下一个」按钮）
      const nextBtn = findByText(['下一个']);
      const startBtn0 = findByText(['立即学习']);
      const doneByTime = study && study.done !== null && study.done >= study.need - 0.05;
      // 页眉「已完成」在播放 iframe 左上角（top<60），左侧目录里的已完成不算
      let headerDone = false;
      for (const doc of docs().slice(1)) {
        for (const el of doc.querySelectorAll('div, span')) {
          const t = (el.innerText || '').replace(/\s+/g, '');
          if (t !== '已完成') continue;
          const r = el.getBoundingClientRect();
          if (r.top < 60 && r.width > 0 && r.width < 200) headerDone = true;
        }
      }
      // 页眉「已完成」即学满（视频类课件没有「立即学习」按钮，不能拿它当条件）
      const doneByHeader = !study && headerDone;
      if (doneByTime || doneByHeader) {
        if (!finishedSince) finishedSince = Date.now();
        if (nextBtn && Date.now() - finishedSince > 6000) {
          if (ready('next', 30000)) click(nextBtn, '下一个（已学满）');
        } else if (!nextBtn && Date.now() - finishedSince > 6000) {
          clickSidebarNext();
        }
        return;
      }
      finishedSince = null;
      // 3) URL 课件：只要「立即学习」在就点（每节一次；计时停滞3分钟再补点）
      const startBtn = findByText(['立即学习']);
      if (startBtn) {
        const key = 'start:' + location.href;
        if (stalled) cooldown.delete(key);
        if (ready(key, 600000)) {
          click(startBtn, '立即学习');
          lastAdvanceAt = Date.now();
        }
        return;
      }
      // 4) 停在目录页没在计时：点继续学习重开播放页（播放页里不点，避免反复重开当前节）
      if (!study && !activeChapter && /上次学到这里/.test(text)) {
        if (ready('resume', 90000)) click(findByText(['继续学习']), '继续学习（重开播放页）');
      }
    } catch (e) {
      console.warn('[北森助手]', e);
    }
  }

  setInterval(tick, 3000);
  setInterval(checkUpdate, 6 * 3600 * 1000);
  checkUpdate();
  tick();
  note('已启动');
})();
