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

## 视频存储与媒体库

空间盘点（按项目代码与配置定位；不代表实时容量统计）：

| 七牛空间 | 当前使用业务 |
| --- | --- |
| `sgy-mini-pintuan-space` | 拼多多拼团小程序图片 |
| `sgy-shop-space` | 商品推广图片 |
| `sgy-lie-sspace` | 游戏避雷榜图片 |
| `sgy-ai-space` | AI 网站运营后台的商品图片 |

AI 视频工坊复用 `sgy-ai-space`，对象统一放到 `video-studio/` 前缀，避免与现有 AI 图片互相覆盖。空间保持私有；播放地址由服务器生成一小时有效的签名 URL。上传凭证十分钟有效，限定到单个随机对象名，前端不会接触 AK/SK。

1. 复制 `.env.example` 为本机/服务器私有 `.env`，填写拥有 `sgy-ai-space` 上传权限的 `QINIU_AK` / `QINIU_SK`，以及该 bucket 可访问的 CDN 域名 `QINIU_DOMAIN`。不要把真实密钥写入代码、前端或 Git。
2. `QINIU_REGION=z2` 对应华东浙江。若 bucket 在其他区域，按七牛区域标识调整。
3. 访问 `/admin/media`，上传视频、可选封面，填写标题、分类、简介和时长；发布开关控制是否加入前台作品集。
4. 下架只移除 `data/media.json` 中的网站条目，保留云端源文件。媒体元数据与订单线索一样会存放在服务端 `data/` 中，部署时应持久化并备份该目录。

支持 MP4 / WebM / MOV 视频，JPG / PNG / WebP 封面。项目仅保留精选的本地作品资产；新上传文件直传七牛，不进 Git。

媒体接口：`GET /api/public/works`（仅已发布作品）；后台 `GET /api/media`、`POST /api/media/upload-token`、`POST /api/media`、`DELETE /api/media/:id` 均需要管理员鉴权。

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
