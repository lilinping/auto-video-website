# Video Skill Studio

[简体中文](README.zh-CN.md) · [Watch a separate 90-second video review demo](https://github.com/lilinping/video-workflow-showcase)

Video Skill Studio is a website for studios that need to turn a visitor’s request into a production plan. A visitor submits a brief and gets a reference number. The studio can use that number to draft a proposal, assign an owner and check the files delivered for review.

Try asking for a **30-second vertical video for first-time users of a budgeting app**. The local rules produce three tasks and four deliverables. You can open the project and check that its editing instructions still say **Douyin, 30 seconds, vertical**.

## Try it locally

Use Node.js 18 or newer and a clean checkout. The server uses built-in Node modules. Leave model, webhook and external storage settings empty for this exercise. The interface is in Chinese.

```sh
npm test
npm start
```

1. Open the [brief form](http://127.0.0.1:4173/#contact). Enter `River` for the name and `river@example.invalid` for the contact. Paste the Chinese brief below into **需求说明** so the local rules can recognize the format.
2. Click **提交需求** and copy the reference number. In [admin](http://127.0.0.1:4173/admin), search for it, open the row and click **生成规则草案** to create an internal draft.
3. Expand **核对方案并立项**. Keep the suggested service **成品视频** and enter `Sam` as **制作负责人**. Leave the other fields as they are and click **确认并创建项目**.
4. Open [projects](http://127.0.0.1:4173/admin/projects). Look for **River · 成品视频** in **待开始** (ready to start). The third task should contain `抖音 · 30秒 · 竖屏`. The four delivery items are a storyboard, a pair of review and release cuts, a cover frame and a quality checklist.

```text
给第一次用记账软件的人拍一条30秒抖音竖屏宣传片，展示如何记下第一笔开支。
```

This exercise works without sample videos. The repository includes the [asset inventory](docs-works-assets.md) and [media notes](public/assets/works/README.md). Supply your own cleared media to test playback.

## Where to make changes

| What you want to do | Where to look | What to check |
| --- | --- | --- |
| Change the gallery or brief form | [Page](public/index.html) · [Browser code](public/assets/app.js) | A request from a sample retains the sample reference. |
| Change how a brief becomes a proposal | [Server](server.js) · [Proposal rules](proposal.js) | A visitor gets a reference number. An operator separately requests the draft. |
| Track quotes and orders | [Sales](sales.js) · [Admin](public/assets/admin.js) | Duplicate inquiries cannot be quoted. A sale requires customer confirmation. |
| Review a delivery | [Project stages](production.js) · [Files](review.js) · [Review screen](public/assets/projects.js) | Check the exact upload and record why a revision was requested. Keep a local backup before replacing a file or returning a delivery. |

The [tests](test/leads.test.js) exercise failed notifications, retries, stale project versions and returned deliveries. The server defaults to `127.0.0.1` and stores local records under `data/`. Configure admin access and storage before deployment. See the [integration guide](docs-integrations.md) and [launch guide](docs/launch.md), both in Chinese.

The site tracks work. Your production tools create the video, and your team decides when to publish. The [review demo](https://github.com/lilinping/video-workflow-showcase) gives reviewers a finished example they can inspect by timecode.

## Attribution and citation

This project is a fork of [morainWarehouse/auto-video-website](https://github.com/morainWarehouse/auto-video-website). Credit the upstream project for its original implementation. Cite this fork using [CITATION.cff](CITATION.cff) and the commit returned by `git rev-parse HEAD`. Use the [commit history](https://github.com/lilinping/auto-video-website/commits/main/) to link to the revision you ran.
