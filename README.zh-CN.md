# 视频工坊网站

[English](README.md)


访客可以先看作品，再说明要给谁看、想拍什么、打算在哪里用。运营人员在同一条需求下跟进方案、报价和制作进度，交付时能追溯到具体版本。

## 本地试用

使用 Node.js 18 或更高版本。从仓库根目录运行，默认只监听本机。

```sh
npm test
npm start
```

1. 打开[前台](http://127.0.0.1:4173/)，从作品进入需求表单。用虚构的测试信息说明一条短片的观众、用途和素材。
2. 到[运营后台](http://127.0.0.1:4173/admin)找到同一条咨询，检查需求和渠道是否保留。在本地测试时保持外部通知、模型和存储服务未配置。
3. 在[项目页](http://127.0.0.1:4173/admin/projects)查看已立项的方案版本和交付状态。具体的重试、重复立项、退回和验收情形见[测试用例](test/leads.test.js)。

## 开发时从哪里读

| 需求 | 实现与资料 | 核验重点 |
| --- | --- | --- |
| 更换作品 | [作品清单](docs-works-assets.md) · [素材说明](public/assets/works/README.md) | 作品和说明指向同一版本，画幅和时长相符 |
| 接收咨询与报价 | [服务入口](server.js) · [方案](proposal.js) · [销售跟进](sales.js) | 重复提交只保留有效咨询，报价能追溯到需求 |
| 组织制作与交付 | [制作](production.js) · [验收](review.js) | 退回时保留原因和版本，内部验收与成交分开记录 |
| 准备上线 | [服务接入](docs-integrations.md) · [上线说明](docs/launch.md) | 先配置后台访问控制和数据存储，再接入外部服务 |

需要看视频制作方法的实例，可以打开[90 秒演示](https://github.com/lilinping/video-workflow-showcase)。本仓库提供工坊网站，视频生成工具与发布账号需要另行接入。

本仓库派生自 [morainWarehouse/auto-video-website](https://github.com/morainWarehouse/auto-video-website)。引用上游实现时请同时注明上游仓库和使用的版本。

## 引用与版本

引用「Video Skill Studio」时，按 [CITATION.cff](CITATION.cff) 注明项目和维护者。用 `git rev-parse HEAD` 取得实际使用的提交号，在[提交记录](https://github.com/lilinping/auto-video-website/commits/main/)中打开对应版本，复制固定链接。
