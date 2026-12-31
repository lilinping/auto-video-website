# 视频工坊网站

**视频工坊是一套给视频团队用的接单和交片系统。** 客户可以选一条喜欢的样片说明需求，团队从同一笔咨询接着报价、分工、审片，最后找到验收通过的成片。

[English](README.md) · [进入视频工坊](https://video.morain.xin/) · [浏览样片](https://video.morain.xin/#works) · [本地试用](#本地试用)

| 遇到的问题 | 视频工坊怎么帮你 |
| --- | --- |
| 客户说想要“这样的片子”，却说不清风格 | 从样片发起咨询，团队能看到客户选的是哪一条。 |
| 需求、报价、分工散在不同聊天里 | 按咨询编号找到原需求，接着拟方案、记报价、分配制作任务。 |
| 只有剪辑要改，已做好的部分也得重交 | 把修改意见退给对应的任务，其他已完成的工作保留。 |
| 好几版成片重名，怕发错文件 | 查清谁验收了哪一版，按版本下载对应的视频和封面。 |

线上咨询会交给真实团队。练习请使用[本地演练包](https://github.com/lilinping/auto-video-website/releases/download/v2026.12.31/budget-review.zip)。[看 90 秒审片示例](https://github.com/lilinping/video-workflow-showcase/blob/main/README.zh-CN.md)

用下面的 **30 秒记账软件宣传片** 试一次。本地规则生成 3 项任务和 4 项交付物。试着只退回剪辑，确认前两项仍已完成。验收后再下载成片，用 SHA-256 对照上传原件。

## 本地试用

使用 Node.js 18 或更高版本。在新取出的仓库根目录运行，无须安装额外依赖。试用时把模型、外部通知和云存储配置留空。

```sh
npm test
npm start
```

1. 打开[需求表单](http://127.0.0.1:4173/#contact)，称呼填 `River`，联系方式填 `river@example.invalid`。把下面这句话粘贴到「需求说明」。
2. 点「提交需求」，复制页面返回的线索编号。到[运营后台](http://127.0.0.1:4173/admin)搜索编号，打开这一行，点「生成规则草案」。
3. 展开「核对方案并立项」，保留推荐的「成品视频」，制作负责人填 `Sam`，其他内容保持原样，点「确认并创建项目」。
4. 在[制作台](http://127.0.0.1:4173/admin/projects)找到「River · 成品视频」，状态应为「待开始」。第三项任务包含「抖音 · 30秒 · 竖屏」。四项交付物依次是分镜脚本、审片版与发布成片、封面帧、逐项质检记录。

```text
给第一次用记账软件的人拍一条30秒抖音竖屏宣传片，展示如何记下第一笔开支。
```

## 退回剪辑，再核验交付版本

下载并解压[演练包 budget-review.zip](https://github.com/lilinping/auto-video-website/releases/download/v2026.12.31/budget-review.zip)。包里有 540 × 960 的无声样片和封面，演示一笔虚构的 18 元咖啡支出。先保留本地原件，替换会删除旧文件，退回会清空本版的两份文件。

1. 每项依次点「开始任务」，填一条演练记录，点「完成任务」。做完第三项后，项目进入「待验收」。
2. 在「成片」选择 `budget-demo.mp4`。此时还不能验收。在「封面」加上 `cover.png`。每次选取都会立即上传。
3. 填写修改意见，选第 3 项，点「退回修改」。前两项仍已完成。点「重新开始」，填记录、完成第三项，再上传两份文件。
4. 播放样片并查看封面，00:10 金额是 18 元，00:20 这笔支出已入账。按演练内容逐项核对 5 项，验收人填 `Casey`，在结论注明样片无声，点「内部验收通过」。
5. 刷新制作台，确认能看到「内部验收完成」、验收人和两个「下载本版」链接。展开 SHA-256，与包内的 `SHA256SUMS.txt` 对照。内部验收不会自动发给客户。

作品区播放另见[作品清单](docs-works-assets.md)和[素材说明](public/assets/works/README.md)。请使用有权展示的媒体。

## 开发时从哪里读

| 想做什么 | 对应文件 | 怎么检查 |
| --- | --- | --- |
| 修改作品区和表单 | [页面](public/index.html) · [前台交互](public/assets/app.js) | 从作品进入表单，检查提交后能否追溯到这条作品。 |
| 调整方案推荐 | [服务入口](server.js) · [方案规则](proposal.js) | 访客提交后先拿编号，运营人员再按需生成内部草案。 |
| 跟进报价和成交 | [销售记录](sales.js) · [运营后台](public/assets/admin.js) | 重复咨询无法报价，成交需记录客户确认凭据。 |
| 退回或验收交付物 | [项目进度](production.js) · [文件校验](review.js) · [验收界面](public/assets/projects.js) | 核对送审版本，记录退回原因。替换文件或退回前，先在本地保留副本。 |

[测试用例](test/leads.test.js)覆盖通知失败与重试、旧版本提交和交付退回。服务默认监听 `127.0.0.1`，本地记录存入 `data/`。上线前按[接入说明](docs-integrations.md)和[上线指南](docs/launch.md)配置后台访问控制和存储。

网站记录制作进度。视频由团队使用制作工具完成，发布由团队另行安排。想练习如何给一条成片写带时码的修改意见，可以看[审片示例](https://github.com/lilinping/video-workflow-showcase)。

## 引用与版本

本项目派生自 [morainWarehouse/auto-video-website](https://github.com/morainWarehouse/auto-video-website)，引用原始实现时请注明上游。引用本仓库时，按 [CITATION.cff](CITATION.cff) 注明项目和维护者。运行 `git rev-parse HEAD` 取得提交号，在[提交记录](https://github.com/lilinping/auto-video-website/commits/main/)中复制对应版本的固定链接。
