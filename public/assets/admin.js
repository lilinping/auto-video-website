/* 运营后台 — 线索列表、详情、跟进状态 */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const state = { q: '', status: '', productType: '', skill: '', from: '', to: '', page: 1, pageSize: 50 };
  const STATUSES = ['新线索', '跟进中', '已成交', '已关闭'];

  const rowsBody = $('[data-rows]');
  const stateBox = $('[data-state]');
  const pager = $('[data-pager]');
  const panel = $('[data-panel]');
  const scrim = $('[data-scrim]');
  const panelBody = $('[data-p-body]');
  const exportLink = $('[data-export]');
  const toastEl = $('[data-toast]');

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  const fmtTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  const toast = (msg, kind = 'ok') => {
    toastEl.textContent = msg;
    toastEl.dataset.kind = kind;
    toastEl.dataset.on = 'true';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.dataset.on = 'false'; }, 2600);
  };

  const query = (extra = {}) => {
    const p = new URLSearchParams();
    const merged = { ...state, ...extra };
    ['q', 'status', 'productType', 'skill', 'from', 'to', 'page', 'pageSize'].forEach((k) => {
      if (merged[k] !== '' && merged[k] != null) p.set(k, merged[k]);
    });
    return p.toString();
  };

  const setState = (mode, html) => {
    stateBox.hidden = false;
    stateBox.dataset.mode = mode;
    stateBox.innerHTML = html;
  };

  const authProblem = (status) => {
    if (status === 401) {
      return '<b>需要管理员凭证</b>请在地址栏重新输入后台账号密码，或检查 ADMIN_USER / ADMIN_PASSWORD 配置。';
    }
    if (status === 403) {
      return '<b>后台仅限本机访问</b>当前未配置管理员凭证，远程请求已被拒绝。设置 ADMIN_USER 与 ADMIN_PASSWORD 后重启服务即可远程使用。';
    }
    return null;
  };

  async function loadStats() {
    try {
      const res = await fetch('/api/stats', { headers: { accept: 'application/json' } });
      if (!res.ok) return;
      const s = await res.json();
      $$('[data-stat]').forEach((el) => { el.textContent = s[el.dataset.stat] ?? '–'; });
      const mode = $('[data-auth-mode]');
      const banner = $('[data-banner]');
      if (s.auth === 'basic') {
        mode.textContent = 'Basic Auth 已启用';
        mode.dataset.warn = 'false';
        banner.hidden = true;
      } else {
        mode.textContent = '本机演示 · 无凭证';
        mode.dataset.warn = 'true';
        banner.hidden = false;
        banner.textContent = '本机演示模式：未配置管理员凭证，后台与线索接口仅允许 127.0.0.1 访问。公网部署前请设置 ADMIN_USER / ADMIN_PASSWORD，否则远程请求一律拒绝。';
      }
      if (s.webhookConfigured) {
        banner.hidden = true;
      } else {
        banner.hidden = false;
        banner.textContent = (banner.textContent ? banner.textContent + ' ' : '') + '线索推送未配置 LEAD_WEBHOOK_URL，线索只存在本地 data/leads.json。';
      }
    } catch { /* 统计失败不阻断列表 */ }
  }

  async function loadLeads() {
    stateBox.hidden = false;
    stateBox.dataset.mode = 'loading';
    stateBox.innerHTML = '<p>正在读取线索…</p>';
    rowsBody.innerHTML = '';
    if (exportLink) exportLink.href = `/api/leads.csv?${query({ page: '', pageSize: '' })}`;

    try {
      const res = await fetch(`/api/leads?${query()}`, { headers: { accept: 'application/json' } });
      if (!res.ok) {
        const tip = authProblem(res.status);
        setState('error', tip || `<b>读取失败</b>服务端返回 ${res.status}`);
        return;
      }
      const data = await res.json();
      const items = data.items || [];

      if (!items.length) {
        const filtered = state.q || state.status || state.productType || state.skill || state.from || state.to;
        setState('empty', filtered
          ? '<b>没有符合条件的线索</b>换个关键词，或点「重置」清除筛选。'
          : '<b>还没有线索</b>前台表单提交后会出现在这里。可先用网站在本机提交一条测试线索。');
      } else {
        stateBox.hidden = true;
      }

      rowsBody.innerHTML = items.map((l) => `
        <tr data-id="${esc(l.id)}">
          <td>
            <span class="admin-id">${esc(l.id)}</span>
            <span class="admin-time">${esc(fmtTime(l.createdAt))}</span>
          </td>
          <td>
            <span class="admin-name">${esc(l.name)}</span>
            <span class="admin-sub">${esc(l.company || '—')}</span>
          </td>
          <td>${esc(l.productType || '—')}</td>
          <td>${l.skill ? esc(l.skill) : '<span class="admin-empty-cell">—</span>'}</td>
          <td><span class="admin-need">${esc((l.need || '').slice(0, 120))}</span></td>
          <td><span class="admin-pill" data-s="${esc(l.status)}">${esc(l.status)}</span></td>
          <td>${l.assignedTo ? esc(l.assignedTo) : '<span class="admin-empty-cell">未分配</span>'}</td>
        </tr>
      `).join('');

      const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
      pager.hidden = data.total <= data.pageSize;
      $('[data-page-info]').textContent = `第 ${data.page} / ${totalPages} 页 · 共 ${data.total} 条`;
      $('[data-prev]').disabled = data.page <= 1;
      $('[data-next]').disabled = data.page >= totalPages;
    } catch (err) {
      setState('error', `<b>网络错误</b>${esc(err.message || '无法连接服务端')}`);
    }
  }

  /* ---------- 详情 ---------- */
  let current = null;
  let lastRow = null;

  const closePanel = () => {
    panel.dataset.open = 'false';
    panel.setAttribute('aria-hidden', 'true');
    scrim.hidden = true;
    if (lastRow) lastRow.dataset.active = 'false';
    current = null;
  };

  const renderPanel = (lead) => {
    current = lead;
    $('[data-p-id]').textContent = lead.id;
    $('[data-p-name]').textContent = lead.name || '未填写称呼';

    const events = (lead.events || []).slice().reverse().map((e) => `
      <li data-t="${esc(e.type || '')}">
        <time>${esc(fmtTime(e.at))}${e.actor ? ' · ' + esc(e.actor) : ''}</time>
        ${esc(e.message || e.action || '')}
      </li>
    `).join('') || '<li><time>—</time>暂无记录</li>';

    const utm = Object.entries(lead.utm || {}).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('，');

    panelBody.innerHTML = `
      <div class="panel-block">
        <h3>联系方式</h3>
        <p class="panel-contact">${esc(lead.contact)}</p>
      </div>

      <div class="panel-block">
        <h3>需求</h3>
        <p>${esc(lead.need)}</p>
      </div>

      <div class="panel-block">
        <div class="panel-kv">
          <div><span>产品类型</span><b>${esc(lead.productType || '—')}</b></div>
          <div><span>关联 Skill</span><b>${esc(lead.skill || '—')}</b></div>
          <div><span>预算</span><b>${esc(lead.budget || '—')}</b></div>
          <div><span>期望时间</span><b>${esc(lead.deadline || '—')}</b></div>
          <div><span>来源</span><b>${esc(lead.source || '—')}</b></div>
          <div><span>关联作品</span><b>${esc(lead.workId || '—')}</b></div>
        </div>
      </div>

      <div class="panel-block">
        <h3>UTM</h3>
        <p>${utm ? esc(utm) : '—'}</p>
      </div>

      <div class="panel-block">
        <h3>状态</h3>
        <div class="panel-status">
          ${STATUSES.map((s) => `<button type="button" data-set-status="${esc(s)}" data-active="${lead.status === s}">${esc(s)}</button>`).join('')}
        </div>
      </div>

      <div class="panel-block">
        <div class="panel-field">
          <label for="p-assignee">负责人</label>
          <input id="p-assignee" type="text" maxlength="40" value="${esc(lead.assignedTo || '')}" placeholder="内部跟进人">
        </div>
        <div class="panel-field">
          <label for="p-notes">内部备注</label>
          <textarea id="p-notes" maxlength="2000" placeholder="沟通记录、报价、下一步动作">${esc(lead.notes || '')}</textarea>
        </div>
        <div class="panel-actions">
          <button class="btn btn--primary btn--sm" type="button" data-save>保存备注与负责人</button>
          <span class="admin-sub">集成状态：${esc(lead.integrationStatus || '—')}</span>
        </div>
      </div>

      <div class="panel-block">
        <h3>时间线</h3>
        <ul class="timeline">${events}</ul>
      </div>
    `;

    panel.dataset.open = 'true';
    panel.setAttribute('aria-hidden', 'false');
    scrim.hidden = false;

    $$('[data-set-status]', panelBody).forEach((btn) => {
      btn.addEventListener('click', () => patch({ status: btn.dataset.setStatus }));
    });
    $('[data-save]', panelBody)?.addEventListener('click', () => {
      patch({
        notes: $('#p-notes', panelBody).value,
        assignedTo: $('#p-assignee', panelBody).value,
      });
    });
  };

  async function openLead(id, row) {
    if (lastRow) lastRow.dataset.active = 'false';
    lastRow = row || null;
    if (lastRow) lastRow.dataset.active = 'true';
    panelBody.innerHTML = '<p class="admin-panel__hint">正在读取…</p>';
    panel.dataset.open = 'true';
    panel.setAttribute('aria-hidden', 'false');
    scrim.hidden = false;

    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(id)}`);
      if (!res.ok) {
        panelBody.innerHTML = '<p class="admin-panel__hint">读取失败：' + esc(authProblem(res.status) ? '请在地址栏重新输入管理员账号' : `服务端 ${res.status}`) + '</p>';
        return;
      }
      renderPanel(await res.json());
    } catch (err) {
      panelBody.innerHTML = '<p class="admin-panel__hint">网络错误：' + esc(err.message) + '</p>';
    }
  }

  async function patch(payload) {
    if (!current) return;
    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(current.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `更新失败（${res.status}）`);
      renderPanel(data);
      toast('已保存');
      loadStats();
      loadLeads();
    } catch (err) {
      toast(err.message || '更新失败', 'error');
    }
  }

  /* ---------- 事件绑定 ---------- */
  rowsBody.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) openLead(tr.dataset.id, tr);
  });
  $('[data-p-close]').addEventListener('click', closePanel);
  scrim.addEventListener('click', closePanel);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.dataset.open === 'true') closePanel(); });

  const debounce = (fn, ms = 280) => {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  };

  $('#q').addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); state.page = 1; loadLeads(); }));
  $('#f-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; loadLeads(); });
  $('#f-type').addEventListener('change', (e) => { state.productType = e.target.value; state.page = 1; loadLeads(); });
  $('#f-skill').addEventListener('change', (e) => { state.skill = e.target.value; state.page = 1; loadLeads(); });
  $('#f-from').addEventListener('change', (e) => { state.from = e.target.value; state.page = 1; loadLeads(); });
  $('#f-to').addEventListener('change', (e) => { state.to = e.target.value; state.page = 1; loadLeads(); });

  $('[data-reset]').addEventListener('click', () => {
    Object.assign(state, { q: '', status: '', productType: '', skill: '', from: '', to: '', page: 1 });
    $('#q').value = ''; $('#f-status').value = ''; $('#f-type').value = ''; $('#f-skill').value = '';
    $('#f-from').value = ''; $('#f-to').value = '';
    loadLeads();
  });

  $('[data-refresh]').addEventListener('click', () => { loadStats(); loadLeads(); });
  $('[data-prev]').addEventListener('click', () => { if (state.page > 1) { state.page -= 1; loadLeads(); } });
  $('[data-next]').addEventListener('click', () => { state.page += 1; loadLeads(); });

  loadStats();
  loadLeads();
})();
