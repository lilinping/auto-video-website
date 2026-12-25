# Video Skill Studio

[简体中文](README.zh-CN.md) · [Video workflow demo](https://github.com/lilinping/video-workflow-showcase)

A visitor can watch a sample and describe the video they need. The studio team can follow the same brief through a proposal, a quote, production and review. Each review belongs to a specific version.

## Try it locally

Use Node.js 18 or newer. In a clean checkout, leave notifications, model providers and external storage unconfigured for this local exercise.

```sh
npm test
npm start
```

1. Open the [showcase](http://127.0.0.1:4173/). Pick a sample and submit a fictional brief with an audience, a purpose and a distribution channel.
2. Find that brief in the [local admin view](http://127.0.0.1:4173/admin). Check that the channel and the requested outcome survived the handoff.
3. Inspect the [projects view](http://127.0.0.1:4173/admin/projects) for briefs that have entered production. The [tests](test/leads.test.js) cover duplicates, rejected deliveries and retries.

## Where to make changes

| Task | Entry points | What to verify |
| --- | --- | --- |
| Replace a sample | [Asset inventory](docs-works-assets.md) and [media notes](public/assets/works/README.md) | The description matches the actual cut, aspect ratio and duration. |
| Review a quote | [Server](server.js), [proposals](proposal.js) and [sales](sales.js) | Duplicate submissions cannot create two valid quotes for one request. |
| Track a delivery | [Production](production.js) and [review](review.js) | A revision records its reason and version. Internal approval and a sale remain distinct. |
| Prepare a deployment | [Integrations](docs-integrations.md) and [launch notes](docs/launch.md) | Configure access control and storage before exposing the admin interface. |

The default server listens on the loopback interface. Generation tools and publisher accounts require separate configuration. The integration and launch guides are in Chinese.

## Attribution and citation

This is a fork of [morainWarehouse/auto-video-website](https://github.com/morainWarehouse/auto-video-website). Credit the upstream project for its original implementation. Cite this fork with [CITATION.cff](CITATION.cff) and the commit from `git rev-parse HEAD`.
