// 蜀作 · 髹 —— 全站文字内容（由美术/内容负责人维护，实现方请原样使用，不要改写史实）
// 史实来源见文末 SOURCES；带 hedge 的表述请保留原措辞。

export const SITE = {
  name: '蜀作 · 髹',
  nameEn: 'Shu Craft — Lacquer',
  seal: '蜀作',
  heroTitle: '一层漆，\n一层时间。',
  heroLead: '从一只葫芦、一颗木珠开始，在屏幕上走完犀皮漆的十一道工序，再用戗金刻上自己的纹样；然后带着你的工艺单，去工作室亲手做一次。',
  heroCta: '开始做一件漆器',
  heroHint: '点空白处丢进一件漆器 · 拖动它们 · 甩出画面即可拿走',
  nav: [
    { id: 'home', label: '漆器堆', short: '序' },
    { id: 'history', label: '漆史', short: '史' },
    { id: 'material', label: '胎与漆', short: '材' },
    { id: 'technique', label: '髹饰', short: '技' },
    { id: 'studio', label: '动手髹漆', short: '作' },
    { id: 'cabinet', label: '展柜', short: '藏' },
    { id: 'visit', label: '去工作室', short: '行' }
  ]
};

// —— 漆史 ——  model 字段对应 3D 模型 id（见 DESIGN-BRIEF 模型清单）
export const HISTORY = [
  {
    id: 'kuahuqiao', era: '约八千年前', place: '浙江 · 萧山 跨湖桥',
    title: '一张漆弓',
    text: '2002 年，跨湖桥遗址出土一柄木弓，表面残留的涂层被鉴定为天然漆。它常被视为中国已知最早的漆器之一——人类最早用漆，也许只是为了让一张弓更耐用。',
    note: '宁波井头山遗址也发现了年代相近的含漆木器，"最早"的归属学界仍在讨论。',
    model: 'bow'
  },
  {
    id: 'hemudu', era: '约七千年前', place: '浙江 · 余姚 河姆渡',
    title: '一只朱漆木碗',
    text: '木胎、圆腹、圈足。碗面的红，是在天然漆里调入了朱砂。用漆保护器物，也让它好看——漆从一开始就同时做着这两件事。',
    model: 'hemuduBowl'
  },
  {
    id: 'jinsha', era: '商周', place: '四川 · 成都 金沙',
    title: '泥土里的鲜红',
    text: '成都金沙遗址出土的漆器残片，埋藏三千年，色彩依然鲜明。蜀地用漆的历史，和这座城一样古老。',
    model: 'fragment'
  },
  {
    id: 'han', era: '战国 — 秦汉', place: '楚地 · 蜀郡',
    title: '"成市"的耳杯',
    text: '漆器成为贵族的日常：耳杯、漆奁、漆案。长沙马王堆汉墓出土的漆木器中有 869 件保存完整，不少带有"成市"戳记，说明出自成都官府作坊。蜀郡、广汉郡工官制作的漆器，远播到朝鲜半岛的乐浪与蒙古高原。',
    model: 'earCup'
  },
  {
    id: 'tang', era: '唐', place: '长安 · 洛阳',
    title: '金银平脱',
    text: '把镂刻好的金银薄片贴在漆面上，再髹漆、研磨，让金银纹样与漆面齐平显露。再华丽，也是一层层"磨"出来的。',
    model: 'pingtuoBox'
  },
  {
    id: 'songyuan', era: '宋 — 元', place: '江南',
    title: '素与雕',
    text: '宋代一色漆器只用一种颜色，凭器形与光泽取胜；元代雕漆名家张成、杨茂，把层层髹叠的朱漆雕出深厚圆润的花纹。',
    model: 'carvedDish'
  },
  {
    id: 'ming', era: '明', place: '徽州 · 嘉兴',
    title: '一本《髹饰录》',
    text: '隆庆年间，漆工黄成写下《髹饰录》，天启年间杨明为之作注。它把漆工的材料、工具、禁忌与各类髹饰方法分门别类，是研究中国漆艺最重要的古代专著。',
    quote: '犀皮，或作西皮，或犀毗。文有片云、圆花、松鳞诸斑。',
    quoteSource: '《髹饰录》',
    model: 'xipiGourd'
  },
  {
    id: 'qing', era: '清', place: '北京 · 福州',
    title: '宫廷与脱胎',
    text: '清代宫廷漆器精工繁缛；福州的脱胎漆器以麻布与漆在模具上层层裱褙，成形后取出内模，器物轻得出奇。',
    model: 'tuotaiVase'
  },
  {
    id: 'ich2006', era: '2006', place: '四川 · 成都',
    title: '成都漆艺 · 国家级非遗',
    text: '成都漆艺列入第一批国家级非物质文化遗产名录（传统技艺，Ⅷ-56）。雕嵌填彩、雕填影花、雕锡丝光、拉刀针刻、隐花变涂，是它闻名的髹饰手法；一件作品动辄几十上百道工序，至今仍靠口传心授。',
    model: 'chengduBox'
  },
  {
    id: 'today', era: '今天', place: '你身边的工作室',
    title: '漆走进日常',
    text: '葫芦、珠串、元宝、发簪、茶盏……在今天的漆艺工作室里，漆不再只属于宫廷与博物馆。你也可以亲手做一件。',
    model: 'gourd'
  }
];

// —— 胎与漆 ——
export const MATERIAL = {
  lacquer: {
    title: '漆，是一棵树的汁液',
    text: '漆树的树皮被割开后，会渗出乳白色的汁液，这就是生漆。它遇到空气，慢慢变成褐色、黑色。一棵漆树一生能产的漆很有限，民间说"百里千刀一斤漆"。',
    facts: [
      { k: '来源', v: '漆树（Toxicodendron vernicifluum）割口渗出的汁液' },
      { k: '颜色', v: '乳白 → 褐 → 黑；调入朱砂等颜料成为色漆' },
      { k: '成膜', v: '靠漆酶在温暖潮湿中催化固化，不是"晒干"' }
    ]
  },
  curing: {
    title: '漆不是晒干的，是"潮"干的',
    text: '生漆要放进温暖、潮湿的荫房里，靠漆中的漆酶慢慢固化成膜——空气太干，漆反而干不透。每髹一道，都要等它荫干，再打磨，再髹下一道。',
    gauge: { temp: '约 25 ℃', humidity: '相对湿度约七八成', days: '每道 1 – 3 天' }
  },
  safety: {
    title: '漆会"咬人"',
    text: '未干的生漆含漆酚，皮肤接触可能引起过敏，俗称"漆咬人"。去工作室请戴手套、穿长袖，沾到后用肥皂清水冲洗。完全固化后的漆膜稳定无毒，可以日常使用。'
  },
  bodiesIntro: {
    title: '漆不挑胎',
    text: '胎，是漆附着的身体。木、竹、麻布、瓷、陶、金属、葫芦、纸……几乎任何能稳定定型的材料，都可以成为漆胎。古代还有经过硬化处理的皮胎；但会反复弯折的软皮革并不合适——漆膜会开裂。'
  },
  bodies: [
    { id: 'wood', name: '木胎', text: '最常见的胎。旋、挖、斫、卷，木材做出几乎所有器形。' },
    { id: 'bamboo', name: '竹胎', text: '竹篾编成或竹筒做成，轻而有弹性。' },
    { id: 'jiazhu', name: '夹纻胎', text: '以麻布和漆在模上层层裱褙，取出内模即"脱胎"，轻而坚。' },
    { id: 'porcelain', name: '瓷胎', text: '在烧好的瓷器上髹漆，杯里常留白瓷。瓷面光滑，要先打毛。' },
    { id: 'gourd', name: '葫芦胎', text: '晒干的老葫芦，壳硬形美，是天生的漆胎。' },
    { id: 'metal', name: '金属胎', text: '铜、锡等金属作胎，常见于雕漆与镶嵌。' },
    { id: 'paper', name: '纸胎', text: '纸浆或纸层层裱糊成形，轻便易塑。' },
    { id: 'leather', name: '皮胎', text: '古代以硬化处理的皮革作胎，用于甲胄、盾牌与盒具。' }
  ]
};

// —— 动手髹漆：可选的胎（载体）——  geometry 见 DESIGN-BRIEF「模型清单」
export const CARRIERS = [
  { id: 'gourd', name: '葫芦', body: '葫芦胎', bodyMat: 'gourd', text: '晒干的老葫芦，外壳坚硬，天生的器形。工作室里最受欢迎的胎。', paintInside: false },
  { id: 'bead', name: '木珠', body: '木胎', bodyMat: 'wood', text: '一颗圆珠，做好后可以串成手串。圆面最适合看犀皮的花纹。', paintInside: false },
  { id: 'cup', name: '茶杯', body: '瓷胎', bodyMat: 'porcelain', text: '杯里保留白瓷，只在外壁髹漆。瓷面光滑，打磨就是为了"打毛"。', paintInside: false },
  { id: 'bowl', name: '漆碗', body: '木胎', bodyMat: 'wood', text: '旋木成碗，内外都可髹漆。碗心最考验刷漆是否均匀。', paintInside: true },
  { id: 'yuanbao', name: '元宝', body: '木胎', bodyMat: 'wood', text: '吉祥的小摆件。曲面高低变化，纹路会随起伏流动。', paintInside: true },
  { id: 'hairpin', name: '发簪', body: '木胎 · 竹杆', bodyMat: 'wood', text: '簪头是一枚小葫芦，簪杆用竹。', paintInside: false },
  { id: 'tile', name: '漆板', body: '木胎', bodyMat: 'wood', text: '一块平板，像工作室墙上的色板，最适合试配色。', paintInside: false },
  { id: 'vase', name: '花瓶', body: '夹纻胎', bodyMat: 'jiazhu', text: '麻布与漆层层裱褙、取出内模而成，轻而坚。', paintInside: false }
];

// —— 漆色 ——  metal:true 表示金属质感（金箔）
export const LACQUER_COLORS = [
  { id: 'zhu', name: '朱砂', hex: '#A9322B' },
  { id: 'yinzhu', name: '银朱', hex: '#C8432F' },
  { id: 'hei', name: '墨黑', hex: '#16120F' },
  { id: 'li', name: '栗壳', hex: '#5A2E1E' },
  { id: 'huang', name: '石黄', hex: '#D4AA45' },
  { id: 'lv', name: '石绿', hex: '#2E6A4F' },
  { id: 'song', name: '松绿', hex: '#3C8C7A' },
  { id: 'dai', name: '黛蓝', hex: '#2A4A86' },
  { id: 'qun', name: '群青', hex: '#3B5DB8' },
  { id: 'zi', name: '绛紫', hex: '#5C3B8E' },
  { id: 'bai', name: '漆白', hex: '#ECE5D6' },
  { id: 'fen', name: '粉', hex: '#E0827F' },
  { id: 'qianfen', name: '浅粉', hex: '#F1C3BC' },
  { id: 'jin', name: '金箔', hex: '#C9A24E', metal: true }
];

// —— 配色方案 ——  base=底漆；layers=三道色漆（由下到上）；shell=是否贴螺钿
// 第一个方案即工作室流程板上的做法：底漆 → 贴螺钿 → 刷白漆 → 刷粉漆 → 刷浅粉 → 打磨 → 抛光
export const RECIPES = [
  { id: 'board', name: '樱粉螺钿', from: '工作室流程板', base: 'bai', layers: ['bai', 'fen', 'qianfen'], shell: true },
  { id: 'zhujin', name: '朱地金斑', from: '红元宝', base: 'hei', layers: ['jin', 'hei', 'zhu'], shell: false },
  { id: 'shilv', name: '石绿洒金', from: '绿葫芦挂件', base: 'huang', layers: ['jin', 'hei', 'lv'], shell: true },
  { id: 'daijin', name: '黛蓝金纹', from: '鱼形挂件', base: 'hei', layers: ['jin', 'qun', 'dai'], shell: false },
  { id: 'zijin', name: '紫金', from: '紫金盖碗', base: 'bai', layers: ['jin', 'bai', 'zi'], shell: false },
  { id: 'mojin', name: '墨里藏朱', from: '黑漆色板', base: 'huang', layers: ['zhu', 'jin', 'hei'], shell: true }
];

// —— 动手髹漆：流程 ——
// 0 选胎、配色 → 1–11 工作室流程板上的 11 道工序 → 12 戗金（流程板之外加的一道装饰，extra:true）→ 成品
// tool: sandpaper-coarse | brush | spatula | sandpaper-wet | tweezers | polish | needle | gild
// tools: 一道工序里可切换的多件工具（按使用顺序）
// goal.type: coverage(覆盖率) | count(放置数量) | reveal(显纹度) | polish(光泽度)
//            | qiangjin(min = 刻线面积占比，fill = 刻痕上金比例)
export const STEPS = [
  { n: 1, id: 'sand1', name: '打磨', tool: 'sandpaper-coarse', verb: '在胎面上来回拖动砂纸',
    text: '用粗砂纸把胎面打磨平整，去掉毛刺。', why: '胎面越平，后面的灰与漆越均匀。瓷胎要"打毛"，漆才抓得住。',
    real: '约半小时', goal: { type: 'coverage', min: 0.85 } },
  { n: 2, id: 'seal', name: '固胎', tool: 'brush', paint: 'raw', verb: '用漆刷刷满整个胎面',
    text: '刷一层稀释的生漆，让它渗进胎体。', why: '生漆渗入后把胎"锁"住：防潮、防变形，也让后面的灰与漆附着得牢。',
    real: '刷后荫干 1 – 2 天', cure: true, goal: { type: 'coverage', min: 0.9 } },
  { n: 3, id: 'putty', name: '批灰', tool: 'spatula', verb: '用刮刀把漆灰刮满胎面',
    text: '用刮刀把漆灰刮满胎面，填平孔隙与接缝。', why: '漆灰由生漆调入瓦灰或砖灰，干后坚硬，是漆器的"骨"。',
    real: '荫干 1 – 3 天，常要刮好几遍', cure: true, goal: { type: 'coverage', min: 0.9 } },
  { n: 4, id: 'sand2', name: '打磨', tool: 'sandpaper-wet', verb: '蘸水细磨灰面',
    text: '灰干透后，用水砂纸蘸水细磨，直到摸不出起伏。', why: '水磨粉尘少，也更容易磨得平整。',
    real: '约一小时', goal: { type: 'coverage', min: 0.85 } },
  { n: 5, id: 'base', name: '底漆', tool: 'brush', paint: 'base', verb: '刷一道底漆',
    text: '在磨平的灰面上刷一道底漆。', why: '底漆封住灰层，也是日后磨显时最深处露出的颜色。',
    real: '荫干 1 – 2 天', cure: true, goal: { type: 'coverage', min: 0.9 } },
  { n: 6, id: 'shell', name: '贴螺钿 · 起花', tool: 'tweezers', verb: '点击胎面放下螺钿与漆点',
    text: '用镊子把细碎的螺钿贴到漆面上，再点上稠漆，让表面高低起伏。', why: '犀皮漆的纹，来自起伏：凸起的地方，日后会被磨出一圈圈色环。',
    real: '约一小时，起花后荫干 2 – 3 天', cure: true, goal: { type: 'count', min: 24 } },
  { n: 7, id: 'layer1', name: '刷第一道色漆', tool: 'brush', paint: 'layer0', verb: '刷满第一道色漆',
    text: '薄而匀地刷上第一道色漆，盖住螺钿与漆点。', why: '每一道都要薄、要匀。厚了会起皱，薄了磨时容易穿。',
    real: '荫干 1 – 2 天', cure: true, goal: { type: 'coverage', min: 0.9 } },
  { n: 8, id: 'layer2', name: '刷第二道色漆', tool: 'brush', paint: 'layer1', verb: '刷满第二道色漆',
    text: '换第二种颜色，再刷一道。', why: '颜色的顺序，决定了磨开后色环从里到外的次序。',
    real: '荫干 1 – 2 天', cure: true, goal: { type: 'coverage', min: 0.9 } },
  { n: 9, id: 'layer3', name: '刷第三道色漆', tool: 'brush', paint: 'layer2', verb: '刷满面漆',
    text: '最后一道是"面漆"，它会是成品上面积最大的颜色。', why: '磨显之前，你看到的只有这一种颜色——花纹全藏在下面。',
    real: '荫干 2 – 3 天', cure: true, goal: { type: 'coverage', min: 0.9 } },
  { n: 10, id: 'reveal', name: '打磨显纹', tool: 'sandpaper-wet', verb: '在起伏处反复打磨',
    text: '把起伏的表面磨平。凸起处的漆层被一层层磨开，颜色像年轮一样显露出来。',
    why: '这就是犀皮漆的"磨显"：磨得浅，纹少；磨得深，色环多；磨穿了，就会露出灰底。',
    real: '数小时，边磨边看', goal: { type: 'reveal', min: 0.45, maxBurn: 0.05 } },
  { n: 11, id: 'polish', name: '抛光', tool: 'polish', verb: '画圈推擦漆面',
    text: '用细粉与油反复推擦，直到漆面像镜子一样映出光。', why: '传统叫"推光"：手掌蘸细灰推磨，漆面越推越亮。',
    real: '约一小时', goal: { type: 'polish', min: 0.8 } },
  { n: 12, id: 'qiangjin', name: '戗金', tool: 'needle', tools: ['needle', 'gild'], extra: true,
    verb: '先用针刀刻线，再用丝绵把金粉揉进刻痕',
    text: '选一张纹样稿"过稿"到漆面上，用针刀沿线刻出细痕；再换丝绵，把金粉揉进刻痕，擦净余金，只留下一道道金线。',
    why: '戗金的金在"线里"：刻痕里先擦一层金胶漆，等它将干未干，再上金箔或金粉，金就牢牢咬在刻痕里，平整漆面上的余金一擦就掉。线要一气呵成——停顿与回刀，都会留在漆上。',
    real: '刻线一两个小时；金胶漆将干未干时上金', goal: { type: 'qiangjin', min: 0.012, fill: 0.9 } }
];

// —— 戗金：纹样稿 ——  id 对应 data/motifs.js；free = 不用稿，自由刻
export const QIANGJIN = {
  guideTitle: '纹样稿',
  guideHint: '白粉印出的稿线只是参考，刻到哪里由你决定。',
  motifs: [
    { id: 'yun', name: '卷云', text: '云头相向卷入，一笔 S 形云脚相连。' },
    { id: 'hui', name: '回纹', text: '方折回旋，一笔到底，寓意绵延不断。' },
    { id: 'chanzhi', name: '缠枝', text: '主藤起伏，卷须与叶片交替生出。' },
    { id: 'free', name: '自由刻', text: '不用稿，直接在漆面上刻你自己的纹样。' }
  ],
  tools: { needle: '针刀', gild: '丝绵 · 金粉' },
  lineWidth: '线宽',
  metrics: { needle: '刻线', gild: '上金' },
  remaining: {
    needle: gap => `刻线还差 ${gap}%`,
    switch: '刻好了就换丝绵上金',
    gild: gap => `上金还差 ${gap}%`
  }
};

// —— 动手髹漆：返回与重置 ——
export const STEP_NAV = {
  prev: '← 上一道',
  prevFirst: '← 重新配色',
  prevFinish: '← 回到上一道',
  prevTitle: '回到上一道工序继续修改，这一道的改动会清空',
  prevShort: '←',
  reset: '重置本道',
  resetShort: '重置',
  resetTitle: '把这一道恢复到刚开始的样子',
  confirm: '确定吗？再点一次'
};

export const CURING = {
  title: '送进荫房',
  text: '漆在温暖潮湿中固化。真实工作室里，这一步要等上一到三天。',
  dayLabel: (d) => `第 ${d} 天`
};

export const FINISH = {
  title: '成器',
  text: '十二道工序，在屏幕上只用了几分钟；在工作室里，它要几周。把这件作品存进展柜，再带着工艺单去亲手做一次。',
  actions: { save: '存入展柜', image: '保存成品图', sheet: '打印工艺单', again: '再做一件' }
};

// —— 髹饰 ——  photos 字段对应 assets/photos/ 下的文件名（不含扩展名）
export const TECHNIQUES = [
  {
    id: 'xipi', name: '犀皮漆', alias: '变涂 · 虎皮漆',
    text: '先在漆面上起花，让表面高低起伏；再一层层髹上不同颜色的漆；最后把表面磨平——凸起处被磨开，层层色漆像年轮般显露。每一件的花纹都无法复制。',
    quote: '文有片云、圆花、松鳞诸斑。', quoteSource: '《髹饰录》',
    photos: ['bracelet', 'yuanbao-row', 'gourd-green', 'tiles-color', 'gourd-blue-raised', 'bead-single', 'hairpins'],
    studio: true
  },
  {
    id: 'tihong', name: '剔红', alias: '雕漆',
    text: '在器物上反复髹朱漆，积到相当厚度，再用刀雕出花纹。刀口处能看到漆层的厚度——一刀下去，是几十上百道漆。',
    note: '另有"剔犀"：用两三种色漆交替髹叠后雕出云纹，刀口显出色线。它和"犀皮"名字相近，却是两种做法。',
    photos: ['red-cup-carved', 'red-cup-lotus', 'red-cup-foot']
  },
  {
    id: 'miaojin', name: '描金', alias: '',
    text: '在黑漆或朱漆地上，用金漆或金粉描出纹样。线条的轻重缓急，全在一支笔上。',
    photos: ['black-bowl-gold-line']
  },
  {
    id: 'qiangjin', name: '戗金', alias: '鎗金 · 日本称沈金',
    text: '在已经髹好、推光的漆面上，用针或刀刻出细线，刻痕里擦进金胶漆，再把金箔或金粉压进去，擦净余金。纹样成了嵌在漆面以下的金线，摸上去几乎是平的。',
    note: '已知较早的实物出自江苏武进的南宋墓；明代最为流行。元代前后传到日本，称"沈金"。成都漆艺的"拉刀针刻"，同样是以针与刀在漆面上走线。',
    photos: [], diagram: 'qiangjin'
  },
  {
    id: 'sajin', name: '洒金', alias: '撒金',
    text: '趁漆未干时撒上金片、金粉，再罩漆磨平。金色像星点一样浮在漆里。',
    photos: ['black-bowl-gold-splash', 'black-bowl-foot']
  },
  {
    id: 'danke', name: '蛋壳镶嵌', alias: '',
    text: '把蛋壳压碎成细片，一片片嵌进漆面，拼出白色的纹样，再罩漆、磨平。白色里自然的裂纹，是蛋壳独有的质感。',
    photos: ['eggshell-panel']
  },
  {
    id: 'ciTai', name: '瓷胎髹漆', alias: '',
    text: '在白瓷上髹漆：杯里留着瓷的白，杯外是漆的色与光。两种材料，各司其职。',
    photos: ['gaiwan-purple-gold', 'gaiwan-top', 'gaiwan-saucer', 'cup-purple-foot']
  },
  {
    id: 'jili', name: '肌理漆', alias: '',
    text: '用稠漆堆出起伏，或在半干时做出皱纹，让漆面本身有触感。光在凹凸之间流动。',
    photos: ['red-cup-texture', 'red-cup-inside']
  }
];

// 成都漆艺的代表手法（文字说明为概述，具体做法以传承人讲解为准）
export const CHENGDU = {
  title: '成都漆艺的五种看家手法',
  lead: '以天然生漆为料、胎体不拘，工序繁多、耗时久长，只能手工制作。',
  items: [
    { name: '雕嵌填彩', text: '在漆面雕出纹样，嵌入或填进色漆，再磨平，纹样与漆面齐平。' },
    { name: '雕填影花', text: '雕刻后填漆，纹样若隐若现，如影随形。' },
    { name: '雕锡丝光', text: '以锡片雕出纹样嵌于漆面，经处理后泛出丝缎般的光泽。' },
    { name: '拉刀针刻', text: '用针与拉刀在漆面刻出细密流畅的线条。' },
    { name: '隐花变涂', text: '先做出隐约的花纹，再以变涂层层髹饰、磨显，花纹似有若无。' }
  ],
  inheritors: '国家级代表性传承人包括尹利萍、宋西平等。'
};

// —— 展柜：工作室实物照片 ——
export const PHOTOS = [
  { id: 'process-board', title: '犀皮漆流程板', note: '从木胎到抛光，每一步各留一只小葫芦', tags: ['xipi', 'process'] },
  { id: 'gourd-blue-raised', title: '起花后的葫芦', note: '刷完色漆、尚未磨显，表面还是一颗颗凸点', tags: ['xipi', 'process'] },
  { id: 'bracelet', title: '犀皮漆手串', note: '木胎 · 十四种配色', tags: ['xipi'] },
  { id: 'bracelet-hand', title: '手串', note: '每一颗的花纹都不相同', tags: ['xipi'] },
  { id: 'bead-single', title: '单珠', note: '色环里夹着金与螺钿', tags: ['xipi'] },
  { id: 'yuanbao-row', title: '五色元宝', note: '木胎 · 犀皮漆', tags: ['xipi'] },
  { id: 'yuanbao-red', title: '朱地金斑元宝', note: '木胎 · 犀皮漆', tags: ['xipi'] },
  { id: 'gourd-green', title: '石绿葫芦挂件', note: '葫芦胎 · 犀皮漆', tags: ['xipi'] },
  { id: 'gourd-green-tassel', title: '葫芦挂件', note: '配流苏与盘长结', tags: ['xipi'] },
  { id: 'hairpins', title: '葫芦发簪', note: '木胎 · 竹杆', tags: ['xipi'] },
  { id: 'earrings-gourd', title: '葫芦耳坠', note: '绛紫 · 金', tags: ['xipi'] },
  { id: 'fish-pendant', title: '鱼形挂件', note: '黛蓝 · 金纹', tags: ['xipi'] },
  { id: 'tiles-color', title: '彩色色板', note: '同一种方法，不同配色与起花', tags: ['xipi', 'tiles'] },
  { id: 'tiles-dark', title: '深色色板', note: '墨、金、绿、褐的变化', tags: ['xipi', 'tiles'] },
  { id: 'tiles-tools', title: '色板与工具', note: '', tags: ['tiles'] },
  { id: 'gourd-red', title: '朱漆葫芦', note: '葫芦胎 · 素髹', tags: ['gourd'] },
  { id: 'gourd-red-hang', title: '朱漆葫芦', note: '木塞 · 彩绳', tags: ['gourd'] },
  { id: 'red-cup-carved', title: '朱漆雕花杯', note: '瓷胎 · 剔红风格', tags: ['tihong'] },
  { id: 'red-cup-lotus', title: '荷叶纹', note: '刀口见漆层', tags: ['tihong'] },
  { id: 'red-cup-foot', title: '杯底', note: '', tags: ['tihong'] },
  { id: 'black-bowl-gold-line', title: '黑漆描金盏', note: '金线勾叶', tags: ['miaojin'] },
  { id: 'black-bowl-gold-splash', title: '黑漆洒金盏', note: '', tags: ['sajin'] },
  { id: 'black-bowl-foot', title: '盏底', note: '金色圈足与印款', tags: ['sajin'] },
  { id: 'eggshell-panel', title: '蛋壳镶嵌漆画', note: '花瓣与叶片由碎蛋壳拼成', tags: ['danke'] },
  { id: 'gaiwan-purple-gold', title: '紫金盖碗', note: '瓷胎 · 变涂', tags: ['ciTai'] },
  { id: 'gaiwan-top', title: '盖碗俯视', note: '', tags: ['ciTai'] },
  { id: 'gaiwan-saucer', title: '盏托', note: '', tags: ['ciTai'] },
  { id: 'cup-purple-foot', title: '杯底金足', note: '', tags: ['ciTai'] },
  { id: 'red-cup-texture', title: '朱漆肌理杯', note: '稠漆堆出起伏', tags: ['jili'] },
  { id: 'red-cup-inside', title: '杯内黑漆', note: '', tags: ['jili'] }
];

// —— 去工作室 ——
export const VISIT = {
  title: '然后，去工作室',
  lead: '屏幕上的十二道工序，帮你先弄懂"为什么"。真正的漆，要用手去摸、用时间去等。',
  boardNote: '流程板从右往左竖读——这正是网站里前 11 道工序的来源。第 12 道戗金，是犀皮漆做成之后再加的一道装饰。',
  compare: [
    { k: '一道漆的荫干', online: '两秒动画', offline: '一到三天' },
    { k: '一件犀皮漆作品', online: '十几分钟', offline: '两三周甚至更久' },
    { k: '打磨', online: '拖动鼠标', offline: '蘸水手磨，边磨边看' },
    { k: '戗金', online: '拖动针刀、揉上金粉', offline: '针刀刻线，金胶漆将干未干时上金' }
  ],
  bring: ['打印好的工艺单（在"成器"一步生成）', '长袖衣服、头发扎起', '耐心'],
  safety: [
    '全程佩戴手套，未干的生漆不要碰到皮肤',
    '过敏体质或皮肤有伤口，请提前告诉老师',
    '沾到漆后立刻用肥皂和清水冲洗',
    '完全固化的漆器稳定无毒，可以放心使用'
  ]
};

export const SOURCES = [
  { title: '中国非物质文化遗产网 · 成都漆艺（Ⅷ-56）', url: 'https://www.ihchina.cn/project_details/14364/' },
  { title: '人民日报 · 我国漆艺传承兴盛的秘诀（2023-04-01）', url: 'https://paper.people.com.cn/rmrb/html/2023-04/01/nw.D110000renmrb_20230401_3-07.htm' },
  { title: '新华网 · 河姆渡文化朱漆木碗（2024-08-09）', url: 'https://www.news.cn/politics/20240809/dfe5299aa27140e196db12370f9c150e/c.html' },
  { title: '央视新闻 · 马王堆汉墓考古发掘 50 周年（2024-08-18）', url: 'https://news.ycwb.com/2024-08/18/content_52873169.htm' },
  { title: '中国非物质文化遗产网 · 剔犀', url: 'https://www.ihchina.cn/project_details/14546' }
];
