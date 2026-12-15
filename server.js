/**
 * AI 视频工坊 / Skill Studio — MVP 服务端
 * 依赖：Node.js 18+（使用全局 fetch / AbortSignal.timeout，无需安装依赖）
 *
 * 环境变量：
 *   PORT=4173                    监听端口
 *   HOST=127.0.0.1               监听地址（默认仅本机；公网部署请置于反向代理之后）
 *   ADMIN_USER / ADMIN_PASSWORD  后台与线索接口 Basic Auth 凭证（未配置时仅允许本机访问）
 *   LEAD_WEBHOOK_URL             线索 webhook（飞书自动化 / CRM / 自建 API）
 *   LEAD_WEBHOOK_SECRET          可选，作为 X-Webhook-Secret 头发送
 *   LEADS_DB                     线索 JSON 路径（默认 data/leads.json）
 */
import http from 'node:http';
import { readFile, writeFile, rename, mkdir, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, 'public');
const dataDir = path.join(root, 'data');
const dbPath = process.env.LEADS_DB || path.join(dataDir, 'leads.json');
const failPath = path.join(dataDir, 'webhook-failures.json');
const mediaPath = path.join(dataDir, 'media.json');
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';

const STATUSES = ['新线索', '跟进中', '已成交', '已关闭'];
const PRODUCT_TYPES = ['流程搭建', '单项 Skill', '成品视频', '团队定制'];

/* ---------------- 存储 ---------------- */
await mkdir(dataDir, { recursive: true });

const readJson = async (file, fallback) => {
  try {
    const raw = await readFile(file, 'utf8');
    return raw.trim() ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeJsonAtomic = async (file, value) => {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  await rename(tmp, file); // 同目录 rename 是原子的，避免并发写入把文件截断
};

// 串行化写入，避免读-改-写竞态丢数据
let writeChain = Promise.resolve();
const withLock = (fn) => {
  const run = writeChain.then(fn, fn);
  writeChain = run.catch(() => {});
  return run;
};
const saveLeads = (rows) => withLock(() => writeJsonAtomic(dbPath, rows));
const listLeads = () => readJson(dbPath, []);

/* ---------------- 响应工具 ---------------- */
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
};

const send = (res, status, body, type = 'application/json; charset=utf-8', extra = {}) => {
  res.writeHead(status, { 'Content-Type': type, ...securityHeaders, ...extra });
  res.end(body);
};
const sendJson = (res, status, obj, extra = {}) =>
  send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store', ...extra });

const jsonBody = async (req, limit = 30_000) => {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > limit) throw Object.assign(new Error('请求内容过长'), { status: 413 });
  }
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('请求内容不是合法 JSON'), { status: 400 });
  }
};

const str = (v, max) => String(v ?? '').trim().slice(0, max);

/* ---------------- 鉴权 ---------------- */
const isLoopback = (req) => {
  const ip = (req.socket.remoteAddress || '').replace('::ffff:', '');
  return ip === '127.0.0.1' || ip === '::1';
};

const adminConfigured = Boolean(process.env.ADMIN_USER && process.env.ADMIN_PASSWORD);

/* ---------------- 七牛私有对象存储 ---------------- */
const qiniuConfig = {
  accessKey: process.env.QINIU_AK || '',
  secretKey: process.env.QINIU_SK || '',
  bucket: process.env.QINIU_BUCKET || 'sgy-ai-space',
  domain: (process.env.QINIU_DOMAIN || '').replace(/\/$/, ''),
  region: process.env.QINIU_REGION || 'z2',
  prefix: (process.env.QINIU_PREFIX || 'video-studio/').replace(/^\/+/, '').replace(/\/?$/, '/'),
};
const qiniuReady = Boolean(qiniuConfig.accessKey && qiniuConfig.secretKey && qiniuConfig.domain);
const qiniuUploadHost = ({ z0: 'up.qiniup.com', z1: 'up-z1.qiniup.com', z2: 'up-z2.qiniup.com', na0: 'up-na0.qiniup.com', as0: 'up-as0.qiniup.com' })[qiniuConfig.region] || 'up.qiniup.com';
const qiniuSign = (value) => crypto.createHmac('sha1', qiniuConfig.secretKey).update(value).digest('base64').replace(/\+/g, '-').replace(/\//g, '_');
const qiniuUploadToken = (key) => {
  const policy = Buffer.from(JSON.stringify({ scope: `${qiniuConfig.bucket}:${key}`, deadline: Math.floor(Date.now() / 1000) + 600, insertOnly: 1 })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  return `${qiniuConfig.accessKey}:${qiniuSign(policy)}:${policy}`;
};
const qiniuPrivateUrl = (key) => {
  const deadline = Math.floor(Date.now() / 1000) + 3600;
  const base = `${qiniuConfig.domain}/${key.split('/').map(encodeURIComponent).join('/')}?e=${deadline}`;
  return `${base}&token=${qiniuConfig.accessKey}:${qiniuSign(base)}`;
};
const safeMediaKey = (value) => {
  const key = str(value, 240);
  return key.startsWith(qiniuConfig.prefix) && !key.includes('..') && !key.includes('\\') ? key : '';
};
const listMedia = async () => readJson(mediaPath, []);
const saveMedia = (rows) => withLock(() => writeJsonAtomic(mediaPath, rows));

const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
};

const checkAdmin = (req) => {
  if (!adminConfigured) return isLoopback(req) ? 'local' : 'denied';
  const header = req.headers.authorization || '';
  if (!header.startsWith('Basic ')) return 'unauthorized';
  let decoded = '';
  try {
    decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  } catch {
    return 'unauthorized';
  }
  const idx = decoded.indexOf(':');
  if (idx < 0) return 'unauthorized';
  const userOk = safeEqual(decoded.slice(0, idx), process.env.ADMIN_USER);
  const passOk = safeEqual(decoded.slice(idx + 1), process.env.ADMIN_PASSWORD);
  return userOk && passOk ? 'ok' : 'unauthorized';
};

const guardAdmin = (req, res) => {
  const state = checkAdmin(req);
  if (state === 'ok' || state === 'local') return true;
  if (state === 'denied') {
    send(res, 403, '后台未配置管理员凭证，仅允许本机访问。请设置 ADMIN_USER / ADMIN_PASSWORD 后再远程使用。', 'text/plain; charset=utf-8');
    return false;
  }
  send(res, 401, '需要管理员凭证', 'text/plain; charset=utf-8', {
    'WWW-Authenticate': 'Basic realm="Skill Studio Admin", charset="UTF-8"',
  });
  return false;
};

/* ---------------- 表单限流 ---------------- */
const hits = new Map();
const rateLimit = (req, max = 6, windowMs = 10 * 60 * 1000) => {
  const ip = (req.socket.remoteAddress || 'unknown').replace('::ffff:', '');
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    hits.set(ip, arr);
    return false;
  }
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 2000) hits.clear();
  return true;
};

/* ---------------- Webhook ---------------- */
const recordFailure = async (lead, error) => {
  const rows = await readJson(failPath, []);
  const index = rows.findIndex((r) => r.leadId === lead.id);
  const entry = {
    leadId: lead.id,
    url: process.env.LEAD_WEBHOOK_URL || '',
    error: String(error?.message || error).slice(0, 500),
    attempts: index >= 0 ? rows[index].attempts + 1 : 1,
    firstAttemptAt: index >= 0 ? rows[index].firstAttemptAt : new Date().toISOString(),
    lastAttemptAt: new Date().toISOString(),
    payload: lead,
  };
  if (index >= 0) rows[index] = entry;
  else rows.push(entry);
  await writeJsonAtomic(failPath, rows.slice(-200));
  return entry;
};

const deliverWebhook = async (lead) => {
  const url = process.env.LEAD_WEBHOOK_URL;
  if (!url) return { skipped: true };

  const payload = {
    event: 'lead.created',
    leadId: lead.id,
    createdAt: lead.createdAt,
    name: lead.name,
    contact: lead.contact,
    company: lead.company,
    need: lead.need,
    budget: lead.budget,
    deadline: lead.deadline,
    productType: lead.productType,
    skill: lead.skill,
    workId: lead.workId,
    source: lead.source,
    utm: lead.utm,
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(process.env.LEAD_WEBHOOK_SECRET ? { 'x-webhook-secret': process.env.LEAD_WEBHOOK_SECRET } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`下游返回 ${res.status}`);
    return { ok: true };
  } catch (err) {
    const entry = await recordFailure(lead, err);
    console.error(`[webhook] 投递失败 lead=${lead.id} attempts=${entry.attempts}: ${entry.error}`);
    return { ok: false, error: entry.error };
  }
};

const updateLeadById = async (id, mutate) => {
  const rows = await listLeads();
  const idx = rows.findIndex((l) => l.id === id);
  if (idx < 0) return null;
  mutate(rows[idx]);
  rows[idx].updatedAt = new Date().toISOString();
  await saveLeads(rows);
  return rows[idx];
};

/* ---------------- 线索工厂 ---------------- */
const makeEvent = (type, message, actor = 'system') => ({
  at: new Date().toISOString(),
  type,
  message,
  actor,
});

const buildLead = (body) => {
  const now = new Date().toISOString();
  const lead = {
    id: `L${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    createdAt: now,
    updatedAt: now,
    name: str(body.name, 60),
    contact: str(body.contact, 120),
    company: str(body.company, 80),
    need: str(body.need, 1500),
    budget: str(body.budget, 40) || '暂不确定',
    deadline: str(body.deadline, 40),
    productType: PRODUCT_TYPES.includes(str(body.productType, 40)) ? str(body.productType, 40) : '团队定制',
    skill: str(body.skill, 120),
    workId: str(body.workId, 80),
    source: str(body.source, 120) || 'contact-form',
    utm: body.utm && typeof body.utm === 'object' ? body.utm : {},
    status: '新线索',
    notes: '',
    assignedTo: '',
    integrationStatus: process.env.LEAD_WEBHOOK_URL ? '待投递' : '未配置 Webhook',
    events: [],
  };
  lead.events.push(makeEvent('created', '线索由网站表单提交', 'website'));
  return lead;
};

/* ---------------- 过滤 / CSV ---------------- */
const applyFilters = (rows, params) => {
  const q = (params.get('q') || '').trim().toLowerCase();
  const status = params.get('status') || '';
  const productType = params.get('productType') || '';
  const skill = params.get('skill') || '';
  const from = params.get('from') || '';
  const to = params.get('to') || '';

  return rows.filter((l) => {
    if (status && l.status !== status) return false;
    if (productType && l.productType !== productType) return false;
    if (skill && l.skill !== skill) return false;
    if (from || to) {
      const day = String(l.createdAt).slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
    }
    if (q) {
      const hay = [l.id, l.name, l.contact, l.company, l.need, l.skill, l.workId, l.productType, l.source, l.assignedTo, l.notes]
        .map((v) => String(v || '').toLowerCase())
        .join(' ');
      if (!hay.includes(q)) return false;
    }
    return true;
  });
};

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
const toCsv = (rows) => {
  const head = ['线索编号', '提交时间', '更新时间', '称呼', '联系方式', '公司/品牌', '产品类型', '关联 Skill', '关联作品', '需求', '预算', '期望时间', '来源', '状态', '负责人', '集成状态', '备注'];
  const lines = rows.map((l) => [
    l.id, l.createdAt, l.updatedAt, l.name, l.contact, l.company, l.productType,
    l.skill, l.workId, l.need, l.budget, l.deadline, l.source, l.status,
    l.assignedTo, l.integrationStatus, l.notes,
  ].map(csvCell).join(','));
  return '\uFEFF' + [head.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n';
};

/* ---------------- 静态文件（含 Range） ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const serveStatic = async (req, res, pathname) => {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return send(res, 400, 'Bad request', 'text/plain; charset=utf-8');
  }
  if (rel === '/' || rel === '') rel = '/index.html';

  // 拒绝点文件（含 macOS 的 ._ AppleDouble 附属文件），避免把系统元数据当资源发出去
  if (rel.split('/').some((seg) => seg.startsWith('.'))) {
    return send(res, 404, '页面不存在', 'text/plain; charset=utf-8');
  }

  const target = path.resolve(publicDir, '.' + rel);
  if (target !== publicDir && !target.startsWith(publicDir + path.sep)) {
    return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
  }

  let info;
  try {
    info = await stat(target);
    if (info.isDirectory()) throw new Error('is dir');
  } catch {
    return send(res, 404, '页面不存在', 'text/plain; charset=utf-8');
  }

  const ext = path.extname(target).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const headers = {
    ...securityHeaders,
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400',
  };

  const range = req.headers.range;
  if (range && /^bytes=/.test(range)) {
    const [startRaw, endRaw] = range.replace('bytes=', '').split('-');
    let start = startRaw ? Number(startRaw) : 0;
    let end = endRaw ? Number(endRaw) : info.size - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      return send(res, 416, 'Range Not Satisfiable', 'text/plain; charset=utf-8', { 'Content-Range': `bytes */${info.size}` });
    }
    start = Math.max(0, Math.min(start, info.size - 1));
    end = Math.max(start, Math.min(end, info.size - 1));
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${info.size}`,
      'Content-Length': end - start + 1,
    });
    if (req.method === 'HEAD') return res.end();
    createReadStream(target, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, { ...headers, 'Content-Length': info.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(target).pipe(res);
};

/* ---------------- 路由 ---------------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  try {
    /* ---- 提交线索 ---- */
    if (p === '/api/leads' && req.method === 'POST') {
      if (!rateLimit(req)) {
        return sendJson(res, 429, { error: '提交过于频繁，请十分钟后再试，或稍后用同一联系方式再来一次' });
      }

      const body = await jsonBody(req);
      if (str(body.website, 100)) {
        // honeypot 命中：返回成功但丢弃，避免给爬虫反馈
        return sendJson(res, 201, { ok: true, id: 'L-IGNORED' });
      }

      const lead = buildLead(body);
      if (!lead.name) return sendJson(res, 400, { error: '请填写称呼' });
      if (!lead.contact) return sendJson(res, 400, { error: '请至少留下一种联系方式' });
      if (!lead.need) return sendJson(res, 400, { error: '请简单描述一下需求' });
      if (lead.need.length < 6) return sendJson(res, 400, { error: '需求描述太短了，至少写一句话' });

      const rows = await listLeads();
      rows.unshift(lead);
      await saveLeads(rows);

      // 先入库再投递：下游失败只记录，不回滚、不丢线索
      deliverWebhook(lead)
        .then(async (r) => {
          await updateLeadById(lead.id, (fresh) => {
            fresh.integrationStatus = r.skipped ? '未配置 Webhook' : r.ok ? '已推送' : '推送失败（待重试）';
            fresh.events.push(makeEvent(
              'integration',
              r.skipped ? '未配置 Webhook，线索仅存本地' : r.ok ? '已推送到下游 Webhook' : `Webhook 投递失败：${r.error}`,
            ));
          });
        })
        .catch((e) => console.error('[webhook] 更新集成状态失败', e));

      return sendJson(res, 201, { ok: true, id: lead.id });
    }

    if (p === '/api/public/works' && req.method === 'GET') {
      if (!qiniuReady) return sendJson(res, 200, { items: [] });
      const items = (await listMedia()).filter((item) => item.published && safeMediaKey(item.key)).map((item) => ({
        id: item.id, title: item.title, category: item.category, description: item.description, duration: item.duration,
        url: qiniuPrivateUrl(item.key), posterUrl: item.posterKey && safeMediaKey(item.posterKey) ? qiniuPrivateUrl(item.posterKey) : '',
      }));
      return sendJson(res, 200, { items }, { 'Cache-Control': 'public, max-age=300' });
    }

    /* ---- 后台：列表 ---- */
    if (p === '/api/leads' && req.method === 'GET') {
      if (!guardAdmin(req, res)) return;
      const filtered = applyFilters(await listLeads(), url.searchParams);
      const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1);
      const pageSize = Math.min(200, Math.max(1, Number(url.searchParams.get('pageSize') || 50) || 50));
      const start = (page - 1) * pageSize;
      return sendJson(res, 200, {
        total: filtered.length,
        page,
        pageSize,
        items: filtered.slice(start, start + pageSize),
      });
    }

    /* ---- 后台：统计 ---- */
    if (p === '/api/stats' && req.method === 'GET') {
      if (!guardAdmin(req, res)) return;
      const rows = await listLeads();
      const by = (s) => rows.filter((l) => l.status === s).length;
      const failures = await readJson(failPath, []);
      return sendJson(res, 200, {
        total: rows.length,
        new: by('新线索'),
        following: by('跟进中'),
        won: by('已成交'),
        closed: by('已关闭'),
        webhookFailures: failures.length,
        webhookConfigured: Boolean(process.env.LEAD_WEBHOOK_URL),
        storageConfigured: qiniuReady,
        auth: adminConfigured ? 'basic' : 'localhost-only',
      });
    }

    /* ---- 后台：媒体库（私有七牛空间，仅授权管理员可管理） ---- */
    if (p === '/api/media' && req.method === 'GET') {
      if (!guardAdmin(req, res)) return;
      const items = (await listMedia()).map((item) => ({ ...item, url: safeMediaKey(item.key) && qiniuReady ? qiniuPrivateUrl(item.key) : '' }));
      return sendJson(res, 200, { configured: qiniuReady, bucket: qiniuConfig.bucket, prefix: qiniuConfig.prefix, items });
    }

    if (p === '/api/media/upload-token' && req.method === 'POST') {
      if (!guardAdmin(req, res)) return;
      if (!qiniuReady) return sendJson(res, 503, { error: '七牛存储未配置，请设置 QINIU_AK / QINIU_SK / QINIU_DOMAIN' });
      const body = await jsonBody(req, 2000);
      const filename = str(body.filename, 180).replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '');
      const ext = path.extname(filename).toLowerCase();
      if (!filename || !['.mp4', '.webm', '.mov', '.m4v', '.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
        return sendJson(res, 400, { error: '仅支持 MP4 / WebM / MOV 视频及 JPG / PNG / WebP 封面' });
      }
      const key = `${qiniuConfig.prefix}${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${filename}`;
      return sendJson(res, 200, { token: qiniuUploadToken(key), key, uploadUrl: `https://${qiniuUploadHost}`, expiresIn: 600 });
    }

    if (p === '/api/media' && req.method === 'POST') {
      if (!guardAdmin(req, res)) return;
      if (!qiniuReady) return sendJson(res, 503, { error: '七牛存储未配置，请先设置服务端环境变量' });
      const body = await jsonBody(req, 8000);
      const key = safeMediaKey(body.key);
      const posterKey = body.posterKey ? safeMediaKey(body.posterKey) : '';
      const title = str(body.title, 100);
      if (!key || !title) return sendJson(res, 400, { error: '视频文件和作品标题不能为空' });
      const ext = path.extname(key).toLowerCase();
      if (!['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) return sendJson(res, 400, { error: '作品文件格式无效' });
      if (body.posterKey && !posterKey) return sendJson(res, 400, { error: '封面文件路径无效' });
      const rows = await listMedia();
      const id = str(body.id, 80) || `media-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const item = {
        id, key, posterKey, title,
        category: str(body.category, 60) || 'AI 视频案例',
        description: str(body.description, 500),
        duration: str(body.duration, 30),
        published: body.published !== false,
        updatedAt: new Date().toISOString(),
        createdAt: rows.find((row) => row.id === id)?.createdAt || new Date().toISOString(),
      };
      const next = [item, ...rows.filter((row) => row.id !== id)];
      await saveMedia(next);
      return sendJson(res, 201, { ...item, url: qiniuPrivateUrl(key), posterUrl: posterKey ? qiniuPrivateUrl(posterKey) : '' });
    }

    const mediaDetail = p.match(/^\/api\/media\/([^/]+)$/);
    if (mediaDetail && req.method === 'DELETE') {
      if (!guardAdmin(req, res)) return;
      const id = decodeURIComponent(mediaDetail[1]);
      const rows = await listMedia();
      const item = rows.find((row) => row.id === id);
      if (!item) return sendJson(res, 404, { error: '未找到该作品' });
      await saveMedia(rows.filter((row) => row.id !== id));
      // 只从作品目录下架，不删除对象存储文件，防止误删正在使用的素材。
      return sendJson(res, 200, { ok: true, id });
    }

    /* ---- 后台：CSV ---- */
    if (p === '/api/leads.csv' && req.method === 'GET') {
      if (!guardAdmin(req, res)) return;
      const rows = applyFilters(await listLeads(), url.searchParams);
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      return send(res, 200, toCsv(rows), 'text/csv; charset=utf-8', {
        'Content-Disposition': `attachment; filename="leads-${stamp}.csv"`,
        'Cache-Control': 'no-store',
      });
    }

    /* ---- 后台：详情 ---- */
    const detail = p.match(/^\/api\/leads\/([^/]+)$/);
    if (detail && req.method === 'GET') {
      if (!guardAdmin(req, res)) return;
      const id = decodeURIComponent(detail[1]);
      const lead = (await listLeads()).find((l) => l.id === id);
      if (!lead) return sendJson(res, 404, { error: '未找到该线索' });
      return sendJson(res, 200, lead);
    }

    /* ---- 后台：跟进 ---- */
    if (detail && req.method === 'PATCH') {
      if (!guardAdmin(req, res)) return;
      const id = decodeURIComponent(detail[1]);
      const body = await jsonBody(req);
      const rows = await listLeads();
      const idx = rows.findIndex((l) => l.id === id);
      if (idx < 0) return sendJson(res, 404, { error: '未找到该线索' });

      const lead = rows[idx];
      const changes = [];

      if (body.status !== undefined) {
        const status = str(body.status, 20);
        if (!STATUSES.includes(status)) return sendJson(res, 400, { error: '无效状态' });
        if (status !== lead.status) {
          changes.push(`状态：${lead.status} → ${status}`);
          lead.status = status;
        }
      }
      if (body.notes !== undefined) {
        const notes = str(body.notes, 2000);
        if (notes !== lead.notes) {
          lead.notes = notes;
          changes.push('更新了内部备注');
        }
      }
      if (body.assignedTo !== undefined) {
        const who = str(body.assignedTo, 40);
        if (who !== (lead.assignedTo || '')) {
          lead.assignedTo = who;
          changes.push(`负责人：${who || '（清空）'}`);
        }
      }

      lead.updatedAt = new Date().toISOString();
      if (changes.length) {
        lead.events = Array.isArray(lead.events) ? lead.events : [];
        lead.events.push(makeEvent('update', changes.join('；'), 'admin'));
      }
      rows[idx] = lead;
      await saveLeads(rows);
      return sendJson(res, 200, lead);
    }

    /* ---- 后台：Webhook 失败记录 ---- */
    if (p === '/api/webhook-failures' && req.method === 'GET') {
      if (!guardAdmin(req, res)) return;
      const rows = await readJson(failPath, []);
      return sendJson(res, 200, {
        total: rows.length,
        items: rows.map(({ payload, ...rest }) => rest),
      });
    }

    if (p === '/api/webhook-failures/retry' && req.method === 'POST') {
      if (!guardAdmin(req, res)) return;
      if (!process.env.LEAD_WEBHOOK_URL) return sendJson(res, 400, { error: '尚未配置 LEAD_WEBHOOK_URL' });
      const rows = await readJson(failPath, []);
      if (!rows.length) return sendJson(res, 200, { ok: true, retried: 0, success: 0, failed: 0 });

      await writeJsonAtomic(failPath, []);
      let success = 0;
      for (const row of rows) {
        const result = await deliverWebhook(row.payload);
        if (result.ok) {
          success += 1;
          await updateLeadById(row.payload.id, (fresh) => {
            fresh.integrationStatus = '已推送';
            fresh.events.push(makeEvent('integration', 'Webhook 重试成功', 'system'));
          });
        }
      }
      return sendJson(res, 200, { ok: true, retried: rows.length, success, failed: rows.length - success });
    }

    if (p.startsWith('/api/')) return sendJson(res, 404, { error: '接口不存在' });

    /* ---- 后台页面 ---- */
    if (p === '/admin/media' || p === '/admin/media/' || p === '/admin/media.html') {
      if (!guardAdmin(req, res)) return;
      return serveStatic(req, res, '/media.html');
    }
    if (p === '/admin' || p === '/admin/' || p === '/admin.html') {
      if (!guardAdmin(req, res)) return;
      return serveStatic(req, res, '/admin.html');
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(res, 405, 'Method Not Allowed', 'text/plain; charset=utf-8', { Allow: 'GET, HEAD' });
    }

    return serveStatic(req, res, p);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    if (!res.headersSent) sendJson(res, status, { error: err.message || '请求失败' });
    else res.end();
  }
});

server.listen(port, host, () => {
  const base = `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`;
  console.log(`AI 视频工坊 / Skill Studio 已启动：${base}`);
  console.log(`运营后台：${base}/admin`);
  console.log(adminConfigured
    ? '后台鉴权：已启用 Basic Auth（ADMIN_USER / ADMIN_PASSWORD）'
    : '后台鉴权：未配置凭证，仅允许本机访问；公网部署前请设置 ADMIN_USER / ADMIN_PASSWORD');
  console.log(process.env.LEAD_WEBHOOK_URL
    ? '线索推送：已配置 Webhook'
    : '线索推送：未配置 LEAD_WEBHOOK_URL，线索仅存本地（data/leads.json）');
});
