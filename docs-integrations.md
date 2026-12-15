# 运行与业务系统接入

## 本地预览

```sh
cd "/Volumes/T7/Projects/视频Skill商业网站"
npm start            # 默认 http://127.0.0.1:4173
```

Node 18+，无需安装依赖。前台咨询写入 `data/leads.json`；未配置 webhook 时线索仍保存在本地。

## 内部后台

```sh
ADMIN_USER='ops' ADMIN_PASSWORD='请使用长随机口令' npm start
```

访问 `/admin`，浏览器弹出 Basic Auth 登录。

- 未配置 `ADMIN_USER` / `ADMIN_PASSWORD`：只允许 `127.0.0.1` / `::1`，其他来源一律 **403**，后台顶栏显示「本机演示 · 无凭证」。
- 已配置但凭证错误：**401**，返回 `WWW-Authenticate: Basic`。
- 后台与 API 共用鉴权：`/api/leads*`、`/api/stats`、`/api/webhook-failures*` 均受保护。
- 不要把后台直接发布到公网；正式部署需 HTTPS、反向代理访问控制、备份与账号体系。JSON 存储适合单机原型，多人并发建议迁移 SQLite/PostgreSQL。

## 接口

| 方法与路径 | 说明 |
| --- | --- |
| `POST /api/leads` | 提交线索；必填校验、限流（每 IP 10 分钟 6 次）、honeypot 字段 `website` |
| `GET /api/leads?q=&status=&productType=&skill=&from=&to=&page=&pageSize=` | 后台筛选分页，返回 `{ total, page, pageSize, items }` |
| `GET /api/leads/:id` | 单条详情（含 `events` 时间线） |
| `PATCH /api/leads/:id` | 更新 `status` / `notes` / `assignedTo`，自动写事件 |
| `GET /api/leads.csv` | 按当前筛选导出，UTF-8 BOM |
| `GET /api/stats` | 统计、Webhook 状态、鉴权模式 |
| `GET /api/webhook-failures` | 投递失败记录（不含完整 payload） |
| `POST /api/webhook-failures/retry` | 重投失败队列 |

状态取值：`新线索`、`跟进中`、`已成交`、`已关闭`。

## Webhook 适配

设置 `LEAD_WEBHOOK_URL` 后，新线索**先入库**，再异步 POST（超时 6 秒）。请求体为扁平结构：

```json
{
  "event": "lead.created",
  "leadId": "L...",
  "createdAt": "ISO-8601",
  "name": "称呼",
  "contact": "微信/电话/邮箱",
  "company": "品牌",
  "need": "需求",
  "budget": "预算范围",
  "deadline": "期望交付时间",
  "productType": "流程搭建|单项 Skill|成品视频|团队定制",
  "skill": "Skill 名称",
  "workId": "作品 id（如 weiling-building）",
  "source": "CTA 来源（如 work-dialog/work-weiling-building）",
  "utm": {}
}
```

可用 `LEAD_WEBHOOK_SECRET` 附加 `x-webhook-secret` 头。下游失败不回滚线索：`integrationStatus` 记为「推送失败（待重试）」，同时写入 `data/webhook-failures.json`，后台可查看并重投。

当前工作区没有确认可用的订单/CRM endpoint、凭据或字段映射，因此**未连接任何外部系统**。给出目标 URL、认证方式和字段映射后，只需在 `deliverWebhook` 旁加适配器，不用改表单。

## 作品视频素材

4 条推广视频已接入 `public/assets/works/`，首页作品区按 4 类陈列（自有产品 / 情景短剧 / AI 剧情短片 / 流程实录），支持筛选、封面、简介和弹层播放。

- 文件命名、封面来源、逐条内容核对结论与公开口径：见 [`docs-works-assets.md`](./docs-works-assets.md)。
- 静态媒体支持 `Range` 请求与 `video/mp4`，可拖动进度；点文件（含 macOS `._*`）已拒绝访问。
- 原文件未转码；`works/` 约 120 MB，公网投放前建议压缩或上 CDN。
