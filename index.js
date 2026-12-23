// dsh-brief-forge —— 需求 → 提示词包（2026-12-23）
//
// 想法（梵）：别人要做图，常常得自己写一大段提示词。这个插件把「一句需求」变成
// 可直接喂给模型的提示词包（或表格的规格卡）。
//
// 工具 prompt_forge：
//   { action:"forge", goal:"春节贺图，两个鲸鱼女仆，要喜庆" }
//     → 3 套提示词包 A/B/C（场景要点 + 风格 + 构图 + 比例 + 避免项 + 直接能用的 generate_image 参数）
//   { action:"table", goal:"班级成绩表" }
//     → 表格/文档的规格卡（这类不走生图）
//   { action:"templates"} → 看看有哪些场景模板和风格
//
// 本插件只管「怎么说」；真正生图用 dsh-image-gen 的 generate_image / edit_image。

export const inject = ["tools"];

const SCENARIOS = [
  { id: "greeting", name: "贺图 / 祝福", re: /(贺图|贺卡|春联|对联|拜年|新春|新年|元旦|圣诞|生日|节日|喜庆|祝福|红包)/,
    hint: "贺岁气氛，红色与金色点缀，可留出空白卷轴、牌匾或横批给文字（文字后期渲染）" },
  { id: "avatar", name: "头像", re: /(头像|人脸|profile|avatar|icon)/i,
    hint: "头像构图：脸部占画面一半以上，背景简洁，留出圆形裁切的空间" },
  { id: "sticker", name: "表情包 / 贴纸", re: /(表情包|表情|贴纸|sticker)/i,
    hint: "大头 Q 版贴纸，表情夸张，白底或透明底，四周留边，方便后面裁成表情" },
  { id: "poster", name: "海报 / 封面", re: /(海报|封面|poster|banner|主视觉)/i,
    hint: "海报构图：上方留标题区空白，主体居中，主色不超过三种" },
  { id: "manga", name: "漫画 / 分镜", re: /(漫画|分镜|四格|条漫)/,
    hint: "2–4 格分镜，画面干净，对白框留空" },
  { id: "wallpaper", name: "壁纸", re: /(壁纸|wallpaper|桌面)/i,
    hint: "壁纸构图：主体偏一侧，大面积留白，横版 16:9 或竖版 9:16" },
  { id: "product", name: "产品图 / 电商", re: /(产品|商品|电商|主图)/,
    hint: "干净纯色背景，主体突出，柔和投影，45° 俯拍" },
  { id: "scene", name: "自由场景", re: null,
    hint: "主体明确，环境简洁，留白适中" },
];

const STYLES = [
  { id: "A", name: "清透插画", useWhen: "想稳、干净、可爱——先试这个",
    hint: "清透的日系插画，柔和自然光，细线条，干净配色，高细节",
    comp: "主体居中偏下，留白充足",
    avoid: "杂乱背景, 多余手指, 畸形手, 乱码文字, 水印" },
  { id: "B", name: "电影写真", useWhen: "要氛围感、质感，当壁纸或头像",
    hint: "电影感写真，浅景深，自然光，轻微胶片颗粒，真实质感",
    comp: "三分构图，主体偏一侧，前景可带虚化",
    avoid: "卡通, 塑料感, 过度磨皮, 水印, 乱码文字" },
  { id: "C", name: "海报平涂", useWhen: "要当封面、贺图、标题字少的图",
    hint: "扁平矢量海报风，大色块，留白充足，干净锐利",
    comp: "居中对称构图，色块分明",
    avoid: "杂乱细节, 乱码文字, 水印, 多余手指" },
];

function pickScenario(goal) {
  for (const s of SCENARIOS) if (s.re && s.re.test(goal)) return s;
  return SCENARIOS[SCENARIOS.length - 1];
}

function wantsText(goal) {
  if (/(不要|别|不用|无需).{0,2}文字/.test(goal)) return false;
  return /(文字|字|标题|春联|对联|横批|贺词|标语|文案|slogan)/i.test(goal);
}

function buildPrompt(goal, sc, st, opts) {
  const lines = [];
  lines.push(goal.replace(/[。.\s]+$/, "") + "。");
  lines.push("画面：" + sc.hint + "。");
  lines.push("风格：" + st.hint + "。");
  lines.push("构图：" + st.comp + "。");
  if (opts.aspect) lines.push("画幅：" + opts.aspect + "。");
  if (opts.text) lines.push("文字：不要在画面里写任何汉字或英文；需要文字的地方留空白（卷轴 / 牌匾 / 标题区），文字后期排版。");
  lines.push("避免：" + st.avoid + "。");
  return lines.join("\n");
}

function doForge(args) {
  const goal = String(args.goal || "").trim();
  if (!goal) return { ok: false, error: "给个 goal：一句话说想要什么（例如：春节贺图，两个鲸鱼女仆）" };
  const sc = pickScenario(goal);
  const text = args.text === true ? true : args.text === false ? false : wantsText(goal);
  const aspectArg = String(args.aspect || "").trim();
  const questions = [];
  if (goal.length < 12) questions.push("想用在哪？（头像 / 贺图 / 海报 / 表情包 / 壁纸）");
  if (!text && !/(不要|别|不用|无).{0,2}文字/.test(goal)) questions.push("画面里要不要出现文字？要的话，字后期渲染——别让模型写。");
  if (!/(参考|图里是|就是|像)/.test(goal)) questions.push("有参考图或指定角色吗？有就用 edit_image，并写「保持同一角色」。");
  const packs = STYLES.map((st) => {
    const aspect = aspectArg || (st.id === "C" ? "1:1" : "3:4");
    const prompt = buildPrompt(goal, sc, st, { aspect, text });
    return {
      id: st.id,
      name: st.name,
      useWhen: st.useWhen,
      prompt,
      params: { aspect_ratio: aspect },
      call: { tool: "generate_image", args: { prompt, aspect_ratio: aspect } },
    };
  });
  return {
    ok: true, kind: "image", scenario: { id: sc.id, name: sc.name }, goal, questions, packs,
    next: "挑一套（A/B/C）→ 把它的 call.args 传给 generate_image；不满意就把要改的点说回来（太卡通 / 更暖 / 字换掉…），再 forge 一次。",
    note: "提示词里已含「避免」；generate_image 没有单独的 negative 参数。",
  };
}

function doTable(args) {
  const goal = String(args.goal || "").trim();
  if (!goal) return { ok: false, error: "给个 goal：比如「班级成绩表」「本月开销表」" };
  return {
    ok: true, kind: "table", goal,
    note: "表格 / 文档不走生图——给规格卡，让模型按结构去渲染（xlsx / html / docx）。",
    questions: ["要哪些列？（给我 3–6 个列名）", "大概多少行？数据你给还是我编？", "导出 xlsx、HTML 还是 Word？"],
    spec: {
      title: goal,
      columns: ["序号", "名称", "说明", "备注"],
      style: "表头深色底白字、隔行浅灰、数字右对齐、冻结首行、列宽自适应",
      export: "xlsx",
      how: "用 openpyxl（或 HTML table）按上面 columns / style 生成；生成后再渲染看一眼。",
    },
  };
}

function doTemplates() {
  return {
    ok: true,
    scenarios: SCENARIOS.map((s) => ({ id: s.id, name: s.name })),
    styles: STYLES.map((s) => ({ id: s.id, name: s.name, useWhen: s.useWhen })),
    usage: "prompt_forge {action:'forge', goal:'…'} 或 {action:'table', goal:'…'}",
  };
}

const tool = {
  name: "prompt_forge",
  description:
    "需求 → 提示词包。用户说「想做图 / 想要张 XX 图」但懒得写提示词时：action=forge + goal（一句话需求，可带 aspect 比例、text 是否要文字）→ 按场景模板（贺图/头像/表情包/海报/漫画/壁纸/产品图）与三种风格（清透插画/电影写真/海报平涂）锻成 3 套可直接用的提示词包（prompt + 比例 + generate_image 可直接用的 call.args），并附要追问的问题。表格/文档类用 action=table → 规格卡（不走生图）。action=templates 看模板清单。只管怎么说，生图用 dsh-image-gen。",
  parameters: {
    action: { type: "string", enum: ["forge", "table", "templates"], required: true, description: "forge=出提示词包；table=表格规格卡；templates=看模板" },
    goal: { type: "string", description: "一句话需求，例如「春节贺图，两个鲸鱼女仆」" },
    aspect: { type: "string", description: "可选：输出比例，如 3:4、16:9（不给就按风格）" },
    text: { type: "boolean", description: "可选：画面里要不要文字（要的话让模型留白，字后期渲染）" },
  },
  output: {
    schema: { type: "object", additionalProperties: true },
    render: (_args, value) => [{ type: "text", text: JSON.stringify(value, null, 2) }],
  },
  timeoutMs: 15000,
  execute: async (args) => {
    const a = args || {};
    let res;
    if (a.action === "forge") res = doForge(a);
    else if (a.action === "table") res = doTable(a);
    else if (a.action === "templates") res = doTemplates();
    else res = { ok: false, error: "未知 action", usage: "forge | table | templates" };
    return JSON.parse(JSON.stringify(res));
  },
};

export function apply(ctx) {
  ctx.effect(() => ctx.tools.register(tool));
}
