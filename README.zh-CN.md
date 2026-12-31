# 视频工坊网站

[English](README.md) · [看 90 秒审片示例](https://github.com/lilinping/video-workflow-showcase)

访客在网站上交一份需求，拿到咨询编号。工作室用这个编号找到原文、起草方案、指定负责人，最后核对送审文件。报价和客户确认也能在同一条咨询里跟进。

例如，给记账软件的新用户做一条 **30 秒抖音竖屏宣传片**。本地规则会拟出 3 项制作任务和 4 项交付物。立项后，去第三项任务检查平台、时长和画幅是否都保留了。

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

这个示例不依赖样片。仓库附有[作品清单](docs-works-assets.md)和[素材说明](public/assets/works/README.md)，要测试播放，请另备有权使用的媒体文件。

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
