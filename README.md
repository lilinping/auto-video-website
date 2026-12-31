# Video Skill Studio

**Video Skill Studio gives a video team one place to manage client requests, quotes, production and delivery.** A client can pick a sample to explain what they want. The team can then follow the job through revisions to the exact files approved for delivery.

[简体中文](README.zh-CN.md) · [Visit the studio](https://video.morain.xin/) · [Browse sample videos](https://video.morain.xin/#works) · [Try the local project](#try-it-locally)

| What goes wrong | How the studio helps |
| --- | --- |
| A client likes a video but cannot describe the style. | Start an inquiry from that sample and keep the reference with the request. |
| The quote and the production plan are scattered across chat messages. | Use the inquiry number to find the brief, draft a proposal, record the quote and assign work. |
| Only the edit needs changing. | Return that task with a review note and keep the accepted work in place. |
| Two cuts have similar filenames. | Check which version the reviewer approved, then download the matching video and cover. |

## When a client changes their mind

[Open the sample for *The Third Call at the Ferry*, Part 1](https://video.morain.xin/?workId=case-ferry24-night#works). Choose another video and select a service. Check the title on the form, then stop before submitting.

Suppose a client follows a link to A but asks the team to review B. **Before the fix**, the notification named B but lost the link to A and where the client chose B. **After the fix**, the team sees A as the entry point and B as the reference to review. If the client clears the selection, the request carries no reference.

We tested the hosted studio’s notification code locally in Chrome at 390 and 1440 px. At each width we switched A → B, switched B → A and cleared A. The original link appeared in 0 of 6 notifications before the fix and 6 of 6 after. These were simulated requests. The public example in this repository does not include the hosted studio’s extra tracking fields.

The public site takes real inquiries. Use the [local practice files](https://github.com/lilinping/auto-video-website/releases/download/v2026.12.31/budget-review.zip) for the walkthrough. [How to review a cut](https://github.com/lilinping/video-workflow-showcase)

Try the **30-second budgeting app** example below. The Chinese brief produces three tasks and four deliverables. You can return just the edit, keep the first two tasks complete, then download the approved MP4 and compare its SHA-256 with the file you submitted.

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

## Return a cut and check the approved version

Download and unzip [budget-review.zip](https://github.com/lilinping/auto-video-website/releases/download/v2026.12.31/budget-review.zip). The silent 540 × 960 demo shows a fictional ¥18 coffee purchase. The cover and video are practice files. Keep the originals because replacing a file deletes its previous version and returning the project clears both uploads.

1. For each task click **开始任务**, add a short practice note, then click **完成任务**. After task three the project enters **待验收**.
2. Choose `budget-demo.mp4` under **成片**. Approval stays disabled until you add `cover.png` under **封面**. Each selection uploads immediately.
3. Enter a revision note, choose task **3** and click **退回修改**. Tasks 1 and 2 stay complete. Click **重新开始**, finish task 3 with a note and upload both files again.
4. Play the demo and check the cover. At 00:10 the amount is ¥18. At 00:20 it appears as an expense. Complete the five checks for this exercise, enter `Casey` as **验收人**, note that the clip is silent and click **内部验收通过**.
5. Reload the project. Look for **内部验收完成**, the reviewer and two **下载本版** links. Compare the expanded SHA-256 values with `SHA256SUMS.txt` in the ZIP. Internal approval sends nothing to the client.

For gallery playback, see the [asset inventory](docs-works-assets.md) and [media notes](public/assets/works/README.md). Use media you have permission to share.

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
