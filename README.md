# dsh-brief-forge · 需求锻词坊

一句话说想要什么，锻成能直接喂给模型的**提示词包**。给 [DeepSeek Harness](https://github.com/deepseek-ai) 用的 Host 插件，挂一个工具 **`prompt_forge`**。

> 非官方社区插件，与 DeepSeek 官方无隶属关系。MIT。

## 为什么有它

做图最烦的不是「生成」，是**把一句话写成一整段提示词**——构图、光线、风格、比例、别到手、别写糊字……
`dsh-brief-forge` 把这一步做成模板：你说「春节贺图，两个鲸鱼女仆」，它给你三套可以直接用的提示词包。

它的边界很清楚：**只管「怎么说」，不管「怎么画」**。真正生图交给 [dsh-image-gen](https://www.npmjs.com/package/dsh-image-gen) 的 `generate_image` / `edit_image`。

## 工具 `prompt_forge`

| action | 参数 | 做什么 |
|---|---|---|
| `forge` | `goal`（一句话需求）；可选 `aspect`（3:4 / 16:9 / 1:1…）、`text`（要不要字） | 识别场景（贺图 / 头像 / 表情包 / 海报 / 漫画 / 壁纸 / 产品图 / 自由场景）→ 出 3 套提示词包 A/B/C（清透插画 · 电影写真 · 海报平涂），每套带 `prompt`、`params` 和可直接用的 `call.args`；另给要追问的问题 |
| `table` | `goal` | 表格 / 文档的规格卡（列、样式、导出、做法）——这类不走生图 |
| `templates` | — | 列出场景模板与风格 |

### 输出长什么样

`prompt_forge { action:"forge", goal:"春节贺图，两个鲸鱼女仆，要喜庆" }` 会得到 3 个 pack，每个大致是：

```
画面：贺岁气氛，红色与金色点缀，可留出空白卷轴、牌匾或横批给文字（文字后期渲染）。
风格：清透的日系插画，柔和自然光，细线条，干净配色，高细节。
构图：主体居中偏下，留白充足。
画幅：3:4。
文字：不要在画面里写任何汉字或英文；需要文字的地方留空白（卷轴 / 牌匾 / 标题区），文字后期排版。
避免：杂乱背景, 多余手指, 畸形手, 乱码文字, 水印。
```

外加 `call: {tool:"generate_image", args:{prompt, aspect_ratio}}`，直接喂给生图工具。

### 然后呢

1. 挑一套（A / B / C）
2. 把 `call.args` 交给 `generate_image`
3. 不满意，把要改的点说回来（太卡通 / 更暖 / 字换掉…）→ 再 forge

## 几个提醒

- **别让模型写汉字**：要文字时，提示词会让它留白，字后期渲染。
- **参考图 / 角色一致性**：有参考图就用 `edit_image`，并在提示词里写「保持同一角色」。
- **表格不是图**：走 `table` 的规格卡，用 openpyxl / HTML 之类去渲染。

## 限制

- 模板是内置的（场景 8 个 × 风格 3 个），`forge` 本身不调模型；想要更聪明的改写，可以在它给的提示词上再让模型润色。
- 只有 `forge` 的 `call.args` 按 dsh-image-gen 的 `generate_image` 参数写的；别的生图工具照 prompt 用。

## 安全

纯本地、无网络请求、不读环境变量、不收集数据。详见 [SECURITY.md](SECURITY.md)。

## English (short)

`dsh-brief-forge` is an unofficial DeepSeek Harness plugin exposing a `prompt_forge` tool: turn a one-line brief into three ready-to-use prompt packs (scenario hints for greeting/avatar/sticker/poster/manga/wallpaper/product, three styles: clean illustration, cinematic photo, flat poster) with aspect ratio, an "avoid" list, and ready `generate_image` arguments. `table` returns a spec card for tables/docs instead. It only writes the prompt; actual image generation is left to dsh-image-gen. MIT.
