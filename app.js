/* 拾知 · 个人学习知识库 */
(function () {
  'use strict';

  var STORAGE_KEY = 'shizhi.notes.v1';
  var THEME_KEY = 'shizhi.theme.v1';
  var DAY = 86400000;
  var INTERVALS = [1, 2, 4, 7, 15, 30, 60, 90];

  var CATEGORY_GROUPS = [
    {
      key: 'tech',
      label: '技术',
      children: [
        { key: 'tech.llm', label: 'LLM', color: '#5b67b0' },
        { key: 'tech.agent', label: 'Agent', color: '#2f8f83' },
        { key: 'tech.data', label: 'Data', color: '#b07a2a' },
        { key: 'tech.arch', label: '架构', color: '#5c6c8a' },
        { key: 'tech.other', label: '其他', color: '#8a8175' }
      ]
    },
    {
      key: 'biz',
      label: '业务',
      children: [
        { key: 'biz.basic', label: '基础', color: '#b0526a' },
        { key: 'biz.organoid', label: '类器官', color: '#4f8a4f' },
        { key: 'biz.antibody', label: '抗体', color: '#7a5aa6' },
        { key: 'biz.virtualcell', label: '虚拟细胞', color: '#2f7fa8' }
      ]
    }
  ];

  var CATEGORY_MAP = {};
  CATEGORY_GROUPS.forEach(function (g) {
    g.children.forEach(function (c) {
      CATEGORY_MAP[c.key] = { key: c.key, label: c.label, color: c.color, groupKey: g.key, groupLabel: g.label };
    });
  });

  var MASTERY = [
    { value: 0, label: '待学' },
    { value: 1, label: '学习中' },
    { value: 2, label: '已掌握' }
  ];

  var ICONS = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h11l3 3v13H5z"/><path d="M9 10h6M9 14h6"/></svg>',
    review: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
  };

  function icon(name) {
    return '<span class="ic">' + (ICONS[name] || '') + '</span>';
  }

  /* ---------- 基础工具 ---------- */

  function uid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return 'n-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function timeAgo(ts) {
    var diff = Date.now() - ts;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < DAY) return Math.floor(diff / 3600000) + ' 小时前';
    if (diff < DAY * 2) return '昨天';
    if (diff < DAY * 30) return Math.floor(diff / DAY) + ' 天前';
    return fmtDate(ts);
  }

  function todayLabel() {
    var d = new Date();
    var weeks = ['日', '一', '二', '三', '四', '五', '六'];
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 星期' + weeks[d.getDay()];
  }

  /* ---------- Markdown 渲染 ---------- */

  function mdInline(raw) {
    var s = esc(raw);
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (_, c) {
      codes.push('<code>' + c + '</code>');
      return '\u0001' + (codes.length - 1) + '\u0001';
    });
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/\u0001(\d+)\u0001/g, function (_, i) {
      return codes[Number(i)];
    });
    return s;
  }

  function splitTableRow(line) {
    var s = line.trim();
    if (s.charAt(0) === '|') s = s.slice(1);
    if (s.charAt(s.length - 1) === '|') s = s.slice(0, -1);
    return s.split('|').map(function (c) { return c.trim(); });
  }

  function renderMarkdown(src) {
    var text = String(src == null ? '' : src).replace(/\r\n?/g, '\n');
    if (!text.trim()) return '<p class="md-empty">这条笔记还没有内容。</p>';

    var blocks = [];
    text = text.replace(/```([\w+-]*)\n?([\s\S]*?)```/g, function (_, lang, code) {
      blocks.push('<pre><code>' + esc(code.replace(/\n$/, '')) + '</code></pre>');
      return '\n\u0002' + (blocks.length - 1) + '\u0002\n';
    });

    var lines = text.split('\n');
    var out = [];
    var para = [];
    var list = null;
    var quote = [];

    function flushPara() {
      if (para.length) {
        out.push('<p>' + para.map(mdInline).join('<br>') + '</p>');
        para = [];
      }
    }
    function flushList() {
      if (list) {
        out.push('<' + list.type + '>' + list.items.map(function (t) { return '<li>' + mdInline(t) + '</li>'; }).join('') + '</' + list.type + '>');
        list = null;
      }
    }
    function flushQuote() {
      if (quote.length) {
        out.push('<blockquote>' + quote.map(mdInline).join('<br>') + '</blockquote>');
        quote = [];
      }
    }
    function flushAll() {
      flushPara();
      flushList();
      flushQuote();
    }

    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      var bm = line.match(/^\u0002(\d+)\u0002$/);
      if (bm) {
        flushAll();
        out.push(blocks[Number(bm[1])]);
        i++;
        continue;
      }
      if (!line.trim()) {
        flushAll();
        i++;
        continue;
      }
      if (line.indexOf('|') !== -1 && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
        flushAll();
        var headers = splitTableRow(line);
        i += 2;
        var rows = [];
        while (i < lines.length && lines[i].indexOf('|') !== -1 && lines[i].trim()) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        var tableHtml = '<div class="md-table-wrap"><table><thead><tr>' +
          headers.map(function (h) { return '<th>' + mdInline(h) + '</th>'; }).join('') +
          '</tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr>' + r.map(function (c) { return '<td>' + mdInline(c) + '</td>'; }).join('') + '</tr>';
          }).join('') +
          '</tbody></table></div>';
        out.push(tableHtml);
        continue;
      }
      var m;
      if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
        flushAll();
        var level = m[1].length;
        out.push('<h' + level + '>' + mdInline(m[2]) + '</h' + level + '>');
        i++;
        continue;
      }
      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        flushAll();
        out.push('<hr>');
        i++;
        continue;
      }
      if ((m = line.match(/^>\s?(.*)$/))) {
        flushPara();
        flushList();
        quote.push(m[1]);
        i++;
        continue;
      }
      if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) {
        flushPara();
        flushQuote();
        if (list && list.type !== 'ul') flushList();
        if (!list) list = { type: 'ul', items: [] };
        list.items.push(m[1]);
        i++;
        continue;
      }
      if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
        flushPara();
        flushQuote();
        if (list && list.type !== 'ol') flushList();
        if (!list) list = { type: 'ol', items: [] };
        list.items.push(m[1]);
        i++;
        continue;
      }
      flushList();
      flushQuote();
      para.push(line.trim());
      i++;
    }
    flushAll();
    return out.join('\n');
  }

  function excerpt(md, maxLen) {
    var len = maxLen || 110;
    var plain = String(md || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
      .replace(/[*_~`|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return plain.length > len ? plain.slice(0, len) + '…' : plain;
  }

  /* ---------- 示例数据与存储 ---------- */

  function seedNotes() {
    var now = Date.now();
    return [
      {
        id: 'seed-llm-temperature',
        title: 'Temperature 与 Top-p：控制生成随机性的两个旋钮',
        category: 'tech.llm',
        tags: ['示例', '采样策略'],
        mastery: 1,
        content: '**Temperature** 调整概率分布的平滑程度，**Top-p** 截断候选词的累计概率范围。\n\n## 要点\n\n- 温度低（如 0.2）：输出更确定、更保守，适合抽取、分类、代码生成\n- 温度高（如 1.0 以上）：输出更多样，适合创意写作、头脑风暴\n- Top-p = 0.9：只在累计概率前 90% 的词里采样，动态裁掉长尾\n- 实践建议：两个参数**只调其中一个**，不要同时大幅调整\n\n## 调用示例\n\n```python\nresponse = client.chat.completions.create(\n    model="gpt-4o",\n    temperature=0.2,\n    top_p=0.9,\n)\n```\n\n## 记忆锚点\n\n> 温度管「锋利」，Top-p 管「范围」。\n\n---\n\n这是一条示例笔记，可以点右上角「编辑」改成自己的内容，或直接删除。',
        createdAt: now - DAY * 5,
        updatedAt: now - DAY * 2,
        review: null
      },
      {
        id: 'seed-agent-react',
        title: 'ReAct 循环：思考 → 行动 → 观察',
        category: 'tech.agent',
        tags: ['示例', 'Agent 范式'],
        mastery: 1,
        content: 'ReAct（Reason + Act）让模型在**推理**与**行动**之间交替，直到任务完成。\n\n## 循环步骤\n\n1. **Thought**：根据当前上下文分析问题、决定下一步\n2. **Action**：调用一个工具（搜索、计算器、数据库等）\n3. **Observation**：拿到工具返回的结果，写入上下文\n4. 重复以上步骤，直到输出 Final Answer\n\n## 为什么有效\n\n- 推理让行动有依据，观察结果又能反过来修正推理\n- 相比一次性生成，更容易处理多步任务与不确定信息\n\n## 注意点\n\n- 工具描述要清晰，否则模型会选错工具\n- 需要设置最大步数，避免死循环\n\n> 记忆锚点：**想一步，做一步，看一步。**',
        createdAt: now - DAY * 4,
        updatedAt: now - DAY * 3,
        review: null
      },
      {
        id: 'seed-biz-organoid',
        title: '类器官（Organoid）：定义与三要素',
        category: 'biz.organoid',
        tags: ['示例', '概念'],
        mastery: 0,
        content: '**类器官**是由干细胞在体外三维培养、能够自我组装并再现来源组织部分结构与功能的微型组织模型。\n\n## 三要素\n\n- **来源细胞**：成体干细胞（ASC）、多能干细胞（PSC）或肿瘤细胞\n- **三维基质**：常用 Matrigel 或合成水凝胶提供支撑信号\n- **定向诱导**：通过特定生长因子组合驱动分化与自组装\n\n## 常见模型对比\n\n| 模型 | 结构复杂度 | 通量 | 主要局限 |\n| --- | --- | --- | --- |\n| 2D 细胞系 | 低 | 高 | 缺少空间结构与细胞间相互作用 |\n| 类器官 | 中高 | 中 | 批次差异、成本较高 |\n| 动物模型 | 高 | 低 | 周期长、存在种属差异 |\n\n> 记忆锚点：**干细胞 + 3D 基质 + 定向诱导 = 会「长成器官模样」的体外模型。**',
        createdAt: now - DAY * 3,
        updatedAt: now - DAY * 3,
        review: null
      },
      {
        id: 'seed-biz-antibody',
        title: '抗体的基本结构：Y 型四聚体',
        category: 'biz.antibody',
        tags: ['示例', '分子结构'],
        mastery: 0,
        content: '抗体（免疫球蛋白）是由**两条重链 + 两条轻链**组成的 Y 型四聚体糖蛋白。\n\n## 结构分区\n\n- **Fab 段**：两个臂，包含可变区，负责识别并结合抗原\n- **Fc 段**：柄部，介导 ADCC、CDC 等效应功能\n- **可变区（VH / VL）**：决定抗原结合特异性，其中 CDR 区变异最大\n- **恒定区（CH / CL）**：决定抗体亚型与效应功能\n\n## 五类亚型\n\n- IgG：血清中最主要，兼具调理、ADCC、CDC 等功能\n- IgM：五聚体，早期免疫应答主力\n- IgA：黏膜免疫与乳汁中的主要抗体\n- IgE：参与过敏与抗寄生虫免疫\n- IgD：主要作为 B 细胞表面受体\n\n> 记忆锚点：**两臂识抗原（Fab），柄部找免疫帮手（Fc），重链轻链各两条。**',
        createdAt: now - DAY * 2,
        updatedAt: now - DAY * 2,
        review: null
      }
    ];
  }

  function normalizeNote(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var now = Date.now();
    var category = CATEGORY_MAP[raw.category] ? raw.category : 'tech.other';
    var n = {
      id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
      title: String(raw.title || '未命名笔记').slice(0, 200),
      category: category,
      tags: Array.isArray(raw.tags)
        ? raw.tags.map(function (t) { return String(t).trim().replace(/^#+/, ''); }).filter(Boolean).slice(0, 20)
        : [],
      mastery: [0, 1, 2].indexOf(raw.mastery) !== -1 ? raw.mastery : 0,
      content: String(raw.content || ''),
      createdAt: Number(raw.createdAt) || now,
      updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || now,
      review: null
    };
    if (raw.review && typeof raw.review === 'object') {
      n.review = {
        due: Number(raw.review.due) || 0,
        streak: Number(raw.review.streak) || 0,
        interval: Number(raw.review.interval) || 0,
        ease: Number(raw.review.ease) || 2.5,
        lastReviewedAt: Number(raw.review.lastReviewedAt) || 0
      };
    }
    return n;
  }

  function loadNotes() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw == null) {
        var seeded = seedNotes();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded.map(normalizeNote);
      }
      var data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data.map(normalizeNote).filter(Boolean);
    } catch (e) {
      return [];
    }
  }

  function saveNotes() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch (e) {
      /* 本地存储不可用时静默降级 */
    }
  }

  function loadTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) {
      /* ignore */
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  /* ---------- 间隔复习调度 ---------- */

  function isDue(note, now) {
    now = now || Date.now();
    return !note.review || !note.review.due || note.review.due <= now;
  }

  function dueNotes() {
    var now = Date.now();
    return notes.filter(function (n) { return isDue(n, now); });
  }

  function previewInterval(note, grade) {
    var r = note.review || { streak: 0, interval: 0 };
    if (grade === 'again') return '10 分钟后';
    if (grade === 'hard') return Math.max(1, Math.round((r.interval || 1) * 1.2)) + ' 天后';
    var days = INTERVALS[Math.min(r.streak || 0, INTERVALS.length - 1)];
    return days + ' 天后';
  }

  function scheduleAfter(note, grade) {
    var now = Date.now();
    var r = note.review || { due: 0, streak: 0, interval: 0, ease: 2.5, lastReviewedAt: 0 };
    var ease = r.ease || 2.5;
    if (grade === 'again') {
      r.streak = 0;
      r.interval = 0;
      r.ease = Math.max(1.3, ease - 0.2);
      r.due = now + 10 * 60000;
    } else if (grade === 'hard') {
      r.streak = Math.max(0, (r.streak || 0) - 1);
      r.interval = Math.max(1, Math.round((r.interval || 1) * 1.2));
      r.ease = Math.max(1.3, ease - 0.1);
      r.due = now + r.interval * DAY;
    } else {
      r.streak = (r.streak || 0) + 1;
      r.interval = INTERVALS[Math.min(r.streak - 1, INTERVALS.length - 1)];
      r.ease = Math.min(3, ease + 0.05);
      r.due = now + r.interval * DAY;
    }
    r.lastReviewedAt = now;
    note.review = r;
    return r;
  }

  function fmtDue(note) {
    if (!note.review || !note.review.due) return '尚未复习';
    var diff = note.review.due - Date.now();
    if (diff <= 60000) return '现在到期';
    if (diff < 3600000) return Math.ceil(diff / 60000) + ' 分钟后';
    if (diff < DAY) return Math.round(diff / 3600000) + ' 小时后';
    return Math.round(diff / DAY) + ' 天后';
  }

  /* ---------- 状态 ---------- */

  var notes = loadNotes();

  var state = {
    view: 'all',
    activeCategory: 'all',
    query: '',
    tagFilter: '',
    sort: 'updated',
    detailId: null,
    lastCategory: 'tech.llm',
    review: null,
    theme: loadTheme()
  };

  /* ---------- DOM 引用 ---------- */

  var mainEl = document.getElementById('main');
  var navEl = document.getElementById('nav');
  var modalRoot = document.getElementById('modalRoot');
  var toastRoot = document.getElementById('toastRoot');
  var searchInput = document.getElementById('searchInput');
  var searchClear = document.getElementById('searchClear');
  var themeBtn = document.getElementById('themeBtn');

  /* ---------- Toast ---------- */

  var toastTimer = null;
  function toast(msg) {
    toastRoot.innerHTML = '<div class="toast">' + esc(msg) + '</div>';
    var el = toastRoot.firstElementChild;
    if (el) requestAnimationFrame(function () { el.classList.add('show'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastRoot.innerHTML = ''; }, 2200);
  }

  /* ---------- 数据筛选 ---------- */

  function visibleNotes() {
    var list = notes.slice();
    if (state.activeCategory !== 'all') {
      var target = state.activeCategory;
      list = list.filter(function (n) {
        return n.category === target || n.category.indexOf(target + '.') === 0;
      });
    }
    if (state.tagFilter) {
      list = list.filter(function (n) { return n.tags.indexOf(state.tagFilter) !== -1; });
    }
    var q = state.query.toLowerCase();
    if (q) {
      var words = q.split(/\s+/).filter(Boolean);
      list = list.filter(function (n) {
        var cat = CATEGORY_MAP[n.category] || CATEGORY_MAP['tech.other'];
        var hay = (n.title + ' ' + n.content + ' ' + n.tags.join(' ') + ' ' + cat.groupLabel + ' ' + cat.label).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) !== -1; });
      });
    }
    var sorters = {
      updated: function (a, b) { return b.updatedAt - a.updatedAt; },
      created: function (a, b) { return b.createdAt - a.createdAt; },
      title: function (a, b) { return a.title.localeCompare(b.title, 'zh-Hans-CN'); }
    };
    list.sort(sorters[state.sort] || sorters.updated);
    return list;
  }

  function allTags() {
    var map = {};
    notes.forEach(function (n) {
      n.tags.forEach(function (t) { map[t] = (map[t] || 0) + 1; });
    });
    return Object.keys(map).sort(function (a, b) {
      return map[b] - map[a] || a.localeCompare(b, 'zh-Hans-CN');
    });
  }

  /* ---------- 小组件 ---------- */

  function catChip(category, full) {
    var cat = CATEGORY_MAP[category] || CATEGORY_MAP['tech.other'];
    var label = full ? cat.groupLabel + ' · ' + cat.label : cat.label;
    return '<span class="chip cat-chip" style="--cat:' + cat.color + '"><i class="dot"></i>' + esc(label) + '</span>';
  }

  function masteryPill(m) {
    var info = MASTERY[m] || MASTERY[0];
    return '<span class="mastery m-' + info.value + '"><i></i>' + info.label + '</span>';
  }

  /* ---------- 侧边导航 ---------- */

  function isNavActive(val) {
    if (val === 'overview') return state.view === 'overview';
    if (val === 'review') return state.view === 'review';
    if (val === 'all') return state.view === 'all' && state.activeCategory === 'all';
    if (val.indexOf('cat:') === 0) {
      return (state.view === 'all' || state.view === 'detail') && state.activeCategory === val.slice(4);
    }
    if (val.indexOf('group:') === 0) {
      return (state.view === 'all' || state.view === 'detail') && state.activeCategory === val.slice(6);
    }
    return false;
  }

  function navItemHTML(val, label, opts) {
    opts = opts || {};
    var active = isNavActive(val);
    var lead = opts.dot
      ? '<i class="dot" style="background:' + opts.dot + '"></i>'
      : '<span class="nav-ic">' + icon(opts.icon || 'book') + '</span>';
    var cls = 'nav-item' + (active ? ' active' : '') + (opts.child ? ' child' : '') + (opts.group ? ' group' : '');
    var count = opts.count != null
      ? '<span class="nav-count' + (opts.accent ? ' accent' : '') + '">' + opts.count + '</span>'
      : '';
    return '<button type="button" class="' + cls + '" data-nav="' + val + '">' + lead +
      '<span class="nav-label">' + esc(label) + '</span>' + count + '</button>';
  }

  function renderNav() {
    var counts = {};
    notes.forEach(function (n) { counts[n.category] = (counts[n.category] || 0) + 1; });
    var due = dueNotes().length;
    var html = '';
    html += navItemHTML('overview', '概览', { icon: 'home' });
    html += navItemHTML('all', '全部笔记', { icon: 'book', count: notes.length });
    html += navItemHTML('review', '复习计划', { icon: 'review', count: due, accent: due > 0 });
    CATEGORY_GROUPS.forEach(function (g) {
      var total = g.children.reduce(function (sum, c) { return sum + (counts[c.key] || 0); }, 0);
      html += '<div class="nav-group">';
      html += navItemHTML('group:' + g.key, g.label, { icon: 'folder', count: total, group: true });
      g.children.forEach(function (c) {
        html += navItemHTML('cat:' + c.key, c.label, { child: true, dot: c.color, count: counts[c.key] || 0 });
      });
      html += '</div>';
    });
    navEl.innerHTML = html;
  }

  /* ---------- 列表视图 ---------- */

  function noteCard(note) {
    var cat = CATEGORY_MAP[note.category] || CATEGORY_MAP['tech.other'];
    var ex = excerpt(note.content);
    return '<article class="note-card" data-action="open-note" data-id="' + esc(note.id) + '" tabindex="0" role="button" style="--cat:' + cat.color + '">' +
      '<div class="note-card-top">' + catChip(note.category) + masteryPill(note.mastery) + '</div>' +
      '<h3>' + esc(note.title) + '</h3>' +
      '<p class="note-excerpt">' + esc(ex || '暂无内容') + '</p>' +
      '<div class="note-card-foot">' +
        '<div class="card-tags">' +
          note.tags.slice(0, 3).map(function (t) { return '<span class="mini-tag">#' + esc(t) + '</span>'; }).join('') +
          (note.tags.length > 3 ? '<span class="mini-tag">+' + (note.tags.length - 3) + '</span>' : '') +
        '</div>' +
        '<time>' + timeAgo(note.updatedAt) + '</time>' +
      '</div>' +
    '</article>';
  }

  function emptyStateHTML() {
    if (!notes.length) {
      return '<div class="empty">' +
        '<div class="empty-mark">知</div>' +
        '<h3>知识库还是空的</h3>' +
        '<p>从今天学到的第一个知识点开始，写下来，定期回看。</p>' +
        '<button class="btn btn-primary" data-action="new-note">' + icon('plus') + ' 新建第一条笔记</button>' +
      '</div>';
    }
    return '<div class="empty">' +
      '<div class="empty-mark">空</div>' +
      '<h3>没有找到匹配的笔记</h3>' +
      '<p>换个关键词，或清除筛选条件后再看看。</p>' +
      '<button class="btn btn-ghost" data-action="reset-filters">清除筛选条件</button>' +
    '</div>';
  }

  function renderListView() {
    var list = visibleNotes();
    var title = '全部笔记';
    var sub = '共 ' + notes.length + ' 条笔记 · 记录、消化、时常回看';

    if (state.query) {
      title = '搜索结果';
      sub = '关键词「' + state.query + '」· 找到 ' + list.length + ' 条笔记';
    } else if (state.activeCategory !== 'all') {
      if (CATEGORY_MAP[state.activeCategory]) {
        var cat = CATEGORY_MAP[state.activeCategory];
        title = cat.label;
        sub = cat.groupLabel + ' · 共 ' + list.length + ' 条笔记';
      } else {
        var group = null;
        CATEGORY_GROUPS.forEach(function (g) { if (g.key === state.activeCategory) group = g; });
        if (group) {
          title = group.label;
          sub = '共 ' + list.length + ' 条笔记';
        }
      }
    }

    var tags = allTags();
    var leftToolbar;
    if (tags.length) {
      var shown = tags.slice(0, 10);
      if (state.tagFilter && shown.indexOf(state.tagFilter) === -1) shown.unshift(state.tagFilter);
      leftToolbar = '<div class="tag-filter-row"><span class="filter-label">标签</span>' +
        shown.map(function (t) {
          return '<button type="button" class="tag-chip' + (state.tagFilter === t ? ' active' : '') + '" data-action="filter-tag" data-tag="' + esc(t) + '">#' + esc(t) + '</button>';
        }).join('') +
        (state.tagFilter ? '<button type="button" class="clear-filter" data-action="clear-tag">清除筛选</button>' : '') +
        '</div>';
    } else {
      leftToolbar = '<span class="result-count">共 ' + list.length + ' 条</span>';
    }

    var sortBox = '<label class="sort-box">排序' +
      '<select id="sortSelect">' +
        '<option value="updated"' + (state.sort === 'updated' ? ' selected' : '') + '>最近更新</option>' +
        '<option value="created"' + (state.sort === 'created' ? ' selected' : '') + '>最近创建</option>' +
        '<option value="title"' + (state.sort === 'title' ? ' selected' : '') + '>按标题</option>' +
      '</select></label>';

    var body = list.length
      ? '<div class="note-grid">' + list.map(noteCard).join('') + '</div>'
      : emptyStateHTML();

    return '<div class="view-head">' +
        '<div>' +
          '<h1 class="view-title">' + esc(title) + '</h1>' +
          '<p class="view-sub">' + esc(sub) + '</p>' +
        '</div>' +
        '<div class="view-actions">' +
          '<button class="btn btn-primary" data-action="new-note">' + icon('plus') + ' 新建笔记</button>' +
        '</div>' +
      '</div>' +
      '<div class="list-toolbar">' + leftToolbar + sortBox + '</div>' +
      body;
  }

  /* ---------- 概览视图 ---------- */

  function renderOverview() {
    var due = dueNotes();
    var total = notes.length;
    var mastered = notes.filter(function (n) { return n.mastery === 2; }).length;
    var learning = notes.filter(function (n) { return n.mastery === 1; }).length;
    var counts = {};
    notes.forEach(function (n) { counts[n.category] = (counts[n.category] || 0) + 1; });
    var maxCount = 1;
    CATEGORY_GROUPS.forEach(function (g) {
      g.children.forEach(function (c) { if ((counts[c.key] || 0) > maxCount) maxCount = counts[c.key]; });
    });

    var banner;
    if (due.length) {
      banner = '<div class="due-banner">' +
        '<div class="due-main">' +
          '<span class="due-kicker">今日复习</span>' +
          '<strong>' + due.length + ' 条笔记等待回看</strong>' +
          '<p>按记忆节奏安排，趁模糊之前再见一面。</p>' +
        '</div>' +
        '<button class="btn btn-accent" data-action="start-review" data-mode="due">开始复习 ' + icon('arrow') + '</button>' +
      '</div>';
    } else {
      banner = '<div class="due-banner calm">' +
        '<div class="due-main">' +
          '<span class="due-kicker">今日复习</span>' +
          '<strong>' + (total ? '今天的复习已清空' : '开始建立你的知识库') + '</strong>' +
          '<p>' + (total ? '可以随机抽几张卡片，巩固长期记忆。' : '新建一条笔记，它会出现在复习计划里。') + '</p>' +
        '</div>' +
        (total ? '<button class="btn btn-ghost" data-action="start-review" data-mode="all">随机巩固</button>' : '') +
      '</div>';
    }

    var stats = '<div class="stat-row">' +
      '<div class="stat-card"><span class="stat-label">笔记总数</span><strong class="stat-num">' + total + '</strong><span class="stat-hint">覆盖 9 个知识分类</span></div>' +
      '<div class="stat-card accent"><span class="stat-label">待复习</span><strong class="stat-num">' + due.length + '</strong><span class="stat-hint">含尚未复习的新笔记</span></div>' +
      '<div class="stat-card"><span class="stat-label">已掌握</span><strong class="stat-num">' + mastered + '</strong><span class="stat-hint">学习中 ' + learning + ' · 待学 ' + (total - mastered - learning) + '</span></div>' +
    '</div>';

    var dist = CATEGORY_GROUPS.map(function (g) {
      var groupTotal = g.children.reduce(function (sum, c) { return sum + (counts[c.key] || 0); }, 0);
      return '<div class="dist-group">' +
        '<div class="dist-group-head"><span>' + esc(g.label) + '</span><span>' + groupTotal + ' 条</span></div>' +
        g.children.map(function (c) {
          var cnt = counts[c.key] || 0;
          var width = cnt ? Math.max(6, Math.round(cnt / maxCount * 100)) : 0;
          return '<button type="button" class="dist-row" data-action="open-category" data-cat="' + c.key + '">' +
            '<span class="dist-name"><i class="dot" style="background:' + c.color + '"></i>' + esc(c.label) + '</span>' +
            '<span class="dist-bar"><span class="dist-fill" style="width:' + width + '%;background:' + c.color + '"></span></span>' +
            '<span class="dist-count">' + cnt + '</span>' +
          '</button>';
        }).join('') +
      '</div>';
    }).join('');

    var recent = notes.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; }).slice(0, 6);
    var recentHtml = recent.length
      ? '<div class="recent-list">' + recent.map(function (n) {
          var cat = CATEGORY_MAP[n.category] || CATEGORY_MAP['tech.other'];
          return '<button type="button" class="recent-item" data-action="open-note" data-id="' + esc(n.id) + '">' +
            '<i class="dot" style="background:' + cat.color + '"></i>' +
            '<span class="recent-text">' +
              '<span class="recent-title">' + esc(n.title) + '</span>' +
              '<span class="recent-sub">' + esc(cat.label) + ' · ' + timeAgo(n.updatedAt) + '</span>' +
            '</span>' +
            icon('arrow') +
          '</button>';
        }).join('') + '</div>'
      : '<p class="panel-empty">还没有笔记，写下第一条吧。</p>';

    return '<div class="view-head">' +
        '<div>' +
          '<h1 class="view-title">概览</h1>' +
          '<p class="view-sub">' + esc(todayLabel()) + '</p>' +
        '</div>' +
        '<div class="view-actions">' +
          '<button class="btn btn-primary" data-action="new-note">' + icon('plus') + ' 新建笔记</button>' +
        '</div>' +
      '</div>' +
      banner + stats +
      '<div class="overview-grid">' +
        '<section class="panel"><h2 class="panel-title">分类分布</h2>' + dist + '</section>' +
        '<section class="panel"><h2 class="panel-title">最近更新</h2>' + recentHtml + '</section>' +
      '</div>';
  }

  /* ---------- 详情视图 ---------- */

  function renderDetail(note) {
    var tags = note.tags.length
      ? '<div class="tag-row">' + note.tags.map(function (t) {
          return '<button type="button" class="tag-chip" data-action="filter-tag" data-tag="' + esc(t) + '">#' + esc(t) + '</button>';
        }).join('') + '</div>'
      : '';
    return '<div class="detail-head">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="back-list">' + icon('back') + ' 返回列表</button>' +
        '<div class="detail-actions">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="edit-note" data-id="' + esc(note.id) + '">' + icon('edit') + ' 编辑</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger" data-action="delete-note" data-id="' + esc(note.id) + '">' + icon('trash') + ' 删除</button>' +
        '</div>' +
      '</div>' +
      '<article class="detail-card">' +
        '<div class="detail-meta">' +
          catChip(note.category, true) +
          masteryPill(note.mastery) +
          '<span class="meta-dot">·</span>' +
          '<span class="meta-text">更新于 ' + timeAgo(note.updatedAt) + '</span>' +
        '</div>' +
        '<h1 class="detail-title">' + esc(note.title) + '</h1>' +
        tags +
        '<div class="markdown">' + renderMarkdown(note.content) + '</div>' +
        '<footer class="detail-foot">' +
          '<span>创建于 ' + fmtDate(note.createdAt) + '</span>' +
          '<span>下次复习：' + fmtDue(note) + '</span>' +
          '<span>连续记住 ' + (note.review ? note.review.streak : 0) + ' 次</span>' +
        '</footer>' +
      '</article>';
  }

  /* ---------- 复习视图 ---------- */

  function buildQueue(mode) {
    if (mode === 'due') {
      return dueNotes().sort(function (a, b) {
        var da = a.review && a.review.due ? a.review.due : 0;
        var db = b.review && b.review.due ? b.review.due : 0;
        if (da !== db) return da - db;
        return a.createdAt - b.createdAt;
      }).map(function (n) { return n.id; });
    }
    var ids = notes.map(function (n) { return n.id; });
    for (var i = ids.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = ids[i];
      ids[i] = ids[j];
      ids[j] = tmp;
    }
    return ids;
  }

  function startReview(mode) {
    state.view = 'review';
    state.detailId = null;
    state.review = {
      mode: mode,
      queue: buildQueue(mode),
      total: 0,
      stats: { again: 0, hard: 0, good: 0 },
      revealed: false
    };
    state.review.total = state.review.queue.length;
    window.scrollTo(0, 0);
    render();
  }

  function renderReview() {
    var rv = state.review;
    var due = dueNotes().length;
    var head = '<div class="view-head">' +
        '<div>' +
          '<h1 class="view-title">复习计划</h1>' +
          '<p class="view-sub">按遗忘节奏回看 · 当前有 ' + due + ' 条待复习</p>' +
        '</div>' +
      '</div>';

    if (!rv) return head;

    var modeSwitch = '<div class="review-top">' +
      '<div class="segmented">' +
        '<button type="button" data-action="review-mode" data-mode="due" class="' + (rv.mode === 'due' ? 'active' : '') + '">到期复习</button>' +
        '<button type="button" data-action="review-mode" data-mode="all" class="' + (rv.mode === 'all' ? 'active' : '') + '">随机抽卡</button>' +
      '</div>' +
      (rv.queue.length ? '<span class="review-progress">本轮 ' + (rv.total - rv.queue.length + 1) + ' / ' + rv.total + '</span>' : '') +
    '</div>';

    if (!notes.length) {
      return head + '<div class="review-empty panel">' +
        '<div class="empty-mark">知</div>' +
        '<h3>还没有可以复习的笔记</h3>' +
        '<p>先去写下第一条笔记，它会自动进入复习计划。</p>' +
        '<div class="review-empty-actions"><button class="btn btn-primary" data-action="new-note">' + icon('plus') + ' 新建笔记</button></div>' +
      '</div>';
    }

    if (!rv.queue.length) {
      if (rv.total === 0) {
        return head + '<div class="review-empty panel">' +
          '<div class="empty-mark">静</div>' +
          '<h3>当前没有到期的笔记</h3>' +
          '<p>所有笔记都还在记忆保鲜期内。也可以随机抽几张，提前巩固。</p>' +
          '<div class="review-empty-actions">' +
            '<button class="btn btn-primary" data-action="start-review" data-mode="all">随机复习全部 ' + notes.length + ' 条</button>' +
            '<button class="btn btn-ghost" data-action="go-all">返回全部笔记</button>' +
          '</div>' +
        '</div>';
      }
      var s = rv.stats;
      var remain = dueNotes().length;
      return head + '<div class="review-done panel">' +
        '<div class="done-mark">' + icon('check') + '</div>' +
        '<h3>本轮复习完成</h3>' +
        '<p>共回看 ' + rv.total + ' 条笔记' + (remain ? '，还有 ' + remain + ' 条待复习。' : '，今天的复习已清空。') + '</p>' +
        '<div class="done-stats">' +
          '<span class="done-stat good">记住 ' + s.good + '</span>' +
          '<span class="done-stat hard">模糊 ' + s.hard + '</span>' +
          '<span class="done-stat again">忘记 ' + s.again + '</span>' +
        '</div>' +
        '<div class="review-empty-actions">' +
          (remain ? '<button class="btn btn-primary" data-action="start-review" data-mode="due">继续复习下一轮</button>' : '') +
          (!remain ? '<button class="btn btn-primary" data-action="start-review" data-mode="all">再来一轮随机</button>' : '') +
          '<button class="btn btn-ghost" data-action="go-all">返回全部笔记</button>' +
        '</div>' +
      '</div>';
    }

    var note = null;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === rv.queue[0]) { note = notes[i]; break; }
    }
    if (!note) {
      rv.queue.shift();
      return renderReview();
    }

    var cat = CATEGORY_MAP[note.category] || CATEGORY_MAP['tech.other'];
    var answerHtml = rv.revealed
      ? '<div class="review-answer"><div class="markdown">' + renderMarkdown(note.content) + '</div></div>' +
        '<div class="rating-row">' +
          '<button type="button" class="rate-btn rate-again" data-action="rate" data-grade="again"><span>忘记</span><small>' + previewInterval(note, 'again') + '</small></button>' +
          '<button type="button" class="rate-btn rate-hard" data-action="rate" data-grade="hard"><span>模糊</span><small>' + previewInterval(note, 'hard') + '</small></button>' +
          '<button type="button" class="rate-btn rate-good" data-action="rate" data-grade="good"><span>记住</span><small>' + previewInterval(note, 'good') + '</small></button>' +
        '</div>'
      : '<p class="review-hint">先在脑海中回忆这条笔记的要点，再查看答案。</p>' +
        '<div class="review-actions">' +
          '<button type="button" class="btn btn-primary" data-action="reveal">显示答案</button>' +
          '<span class="kbd-hint">或按空格键</span>' +
        '</div>';

    return head + '<div class="review-shell">' +
      modeSwitch +
      '<div class="review-card" style="--cat:' + cat.color + '">' +
        '<div class="review-meta">' +
          catChip(note.category) +
          note.tags.slice(0, 4).map(function (t) { return '<span class="mini-tag">#' + esc(t) + '</span>'; }).join('') +
        '</div>' +
        '<h2 class="review-title">' + esc(note.title) + '</h2>' +
        answerHtml +
      '</div>' +
      '<div class="review-shortcuts">空格 显示答案 · 1 忘记 · 2 模糊 · 3 记住</div>' +
    '</div>';
  }

  function rateCurrent(grade) {
    var rv = state.review;
    if (!rv || !rv.revealed || !rv.queue.length) return;
    var noteId = rv.queue[0];
    var note = null;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === noteId) { note = notes[i]; break; }
    }
    if (note) {
      scheduleAfter(note, grade);
      rv.stats[grade] += 1;
    }
    rv.queue.shift();
    rv.revealed = false;
    saveNotes();
    render();
  }

  /* ---------- 主渲染 ---------- */

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    themeBtn.innerHTML = icon(state.theme === 'dark' ? 'sun' : 'moon');
    var label = state.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式';
    themeBtn.setAttribute('aria-label', label);
    themeBtn.title = label;
  }

  function updateSearchClear() {
    searchClear.hidden = !state.query;
  }

  function renderMain() {
    if (state.view === 'overview') {
      mainEl.innerHTML = renderOverview();
      return;
    }
    if (state.view === 'review') {
      mainEl.innerHTML = renderReview();
      return;
    }
    if (state.view === 'detail') {
      var note = null;
      for (var i = 0; i < notes.length; i++) {
        if (notes[i].id === state.detailId) { note = notes[i]; break; }
      }
      if (note) {
        mainEl.innerHTML = renderDetail(note);
        return;
      }
      state.view = 'all';
      state.detailId = null;
    }
    mainEl.innerHTML = renderListView();
  }

  function render() {
    renderNav();
    renderMain();
    applyTheme();
    updateSearchClear();
  }

  /* ---------- 动作 ---------- */

  function openNote(id) {
    var note = null;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) { note = notes[i]; break; }
    }
    if (!note) return;
    if (state.view === 'overview' || state.view === 'review') state.activeCategory = 'all';
    state.view = 'detail';
    state.detailId = id;
    window.scrollTo(0, 0);
    render();
  }

  function deleteNote(id) {
    var note = null;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) { note = notes[i]; break; }
    }
    if (!note) return;
    if (!window.confirm('确定删除「' + note.title + '」吗？删除后不可恢复。')) return;
    notes = notes.filter(function (n) { return n.id !== id; });
    if (state.review) {
      state.review.queue = state.review.queue.filter(function (qid) { return qid !== id; });
    }
    saveNotes();
    if (state.view === 'detail') {
      state.view = 'all';
      state.detailId = null;
    }
    toast('笔记已删除');
    render();
  }

  /* ---------- 编辑器弹窗 ---------- */

  function setMastery(val) {
    var form = modalRoot.querySelector('#editorForm');
    if (!form) return;
    form.elements['mastery'].value = String(val);
    var btns = form.querySelectorAll('[data-mastery]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', Number(btns[i].dataset.mastery) === val);
    }
  }

  function openEditor(noteId) {
    var editing = null;
    if (noteId) {
      for (var i = 0; i < notes.length; i++) {
        if (notes[i].id === noteId) { editing = notes[i]; break; }
      }
      if (!editing) return;
    }

    var defaultCat = state.lastCategory || 'tech.llm';
    if (CATEGORY_MAP[state.activeCategory]) defaultCat = state.activeCategory;
    else if (state.activeCategory === 'tech') defaultCat = 'tech.llm';
    else if (state.activeCategory === 'biz') defaultCat = 'biz.basic';

    var draft = editing
      ? { title: editing.title, category: editing.category, tags: editing.tags.join(', '), mastery: editing.mastery, content: editing.content }
      : { title: '', category: defaultCat, tags: '', mastery: 0, content: '' };

    var options = CATEGORY_GROUPS.map(function (g) {
      return '<optgroup label="' + esc(g.label) + '">' + g.children.map(function (c) {
        return '<option value="' + c.key + '"' + (c.key === draft.category ? ' selected' : '') + '>' + esc(c.label) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');

    var masteryBtns = MASTERY.map(function (m) {
      return '<button type="button" data-mastery="' + m.value + '" class="' + (m.value === draft.mastery ? 'active' : '') + '">' + m.label + '</button>';
    }).join('');

    modalRoot.innerHTML = '<div class="modal-backdrop">' +
      '<div class="modal editor-modal" role="dialog" aria-modal="true" aria-label="' + (editing ? '编辑笔记' : '新建笔记') + '">' +
        '<div class="modal-head">' +
          '<h2>' + (editing ? '编辑笔记' : '新建笔记') + '</h2>' +
          '<button type="button" class="icon-btn" data-modal-close aria-label="关闭">' + icon('close') + '</button>' +
        '</div>' +
        '<form id="editorForm" class="editor-form" novalidate>' +
          '<label class="field">' +
            '<span class="field-label">标题</span>' +
            '<input class="input" name="title" maxlength="120" placeholder="给这条知识起个标题" value="' + esc(draft.title) + '" autocomplete="off">' +
          '</label>' +
          '<div class="field-row">' +
            '<label class="field">' +
              '<span class="field-label">所属分类</span>' +
              '<select class="input" name="category">' + options + '</select>' +
            '</label>' +
            '<div class="field">' +
              '<span class="field-label">掌握程度</span>' +
              '<div class="segmented" id="masterySeg">' + masteryBtns + '</div>' +
              '<input type="hidden" name="mastery" value="' + draft.mastery + '">' +
            '</div>' +
          '</div>' +
          '<label class="field">' +
            '<span class="field-label">标签<em>用逗号分隔，可选</em></span>' +
            '<input class="input" name="tags" placeholder="例如：注意力机制, 面试高频" value="' + esc(draft.tags) + '" autocomplete="off">' +
          '</label>' +
          '<label class="field">' +
            '<span class="field-label">内容<em>支持 Markdown：# 标题、**加粗**、- 列表、表格等</em></span>' +
            '<textarea class="input textarea" name="content" rows="12" placeholder="记录这条知识的要点、理解与例子……">' + esc(draft.content) + '</textarea>' +
          '</label>' +
          '<div class="modal-foot">' +
            '<button type="button" class="btn btn-ghost" data-modal-close>取消</button>' +
            '<button type="submit" class="btn btn-primary">' + (editing ? '保存修改' : '保存笔记') + '</button>' +
          '</div>' +
        '</form>' +
      '</div>' +
    '</div>';

    var backdrop = modalRoot.firstElementChild;
    var form = modalRoot.querySelector('#editorForm');
    var titleInput = form.elements['title'];

    backdrop.addEventListener('mousedown', function (e) {
      if (e.target === backdrop) closeModal();
    });
    var closeBtns = modalRoot.querySelectorAll('[data-modal-close]');
    for (var j = 0; j < closeBtns.length; j++) closeBtns[j].addEventListener('click', closeModal);

    var segBtns = form.querySelectorAll('[data-mastery]');
    for (var k = 0; k < segBtns.length; k++) {
      segBtns[k].addEventListener('click', function () {
        setMastery(Number(this.dataset.mastery));
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      submitEditor(editing);
    });

    document.body.classList.add('modal-open');
    titleInput.focus();
    if (titleInput.value) titleInput.setSelectionRange(titleInput.value.length, titleInput.value.length);
  }

  function closeModal() {
    modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  function submitEditor(editing) {
    var form = modalRoot.querySelector('#editorForm');
    if (!form) return;
    var title = form.elements['title'].value.trim();
    if (!title) {
      toast('请先填写标题');
      form.elements['title'].focus();
      return;
    }
    var category = CATEGORY_MAP[form.elements['category'].value] ? form.elements['category'].value : 'tech.other';
    var rawTags = form.elements['tags'].value.split(/[,，、;；\n]/);
    var tags = [];
    rawTags.forEach(function (t) {
      var clean = t.trim().replace(/^#+/, '');
      if (clean && tags.indexOf(clean) === -1) tags.push(clean);
    });
    tags = tags.slice(0, 20);
    var mastery = Number(form.elements['mastery'].value);
    if (mastery !== 0 && mastery !== 1 && mastery !== 2) mastery = 0;
    var content = form.elements['content'].value;
    var now = Date.now();

    if (editing) {
      for (var i = 0; i < notes.length; i++) {
        if (notes[i].id === editing.id) {
          notes[i].title = title;
          notes[i].category = category;
          notes[i].tags = tags;
          notes[i].mastery = mastery;
          notes[i].content = content;
          notes[i].updatedAt = now;
          break;
        }
      }
      toast('修改已保存');
    } else {
      notes.unshift({
        id: uid(),
        title: title,
        category: category,
        tags: tags,
        mastery: mastery,
        content: content,
        createdAt: now,
        updatedAt: now,
        review: null
      });
      toast('笔记已保存');
    }
    state.lastCategory = category;
    saveNotes();
    closeModal();
    render();
  }

  /* ---------- 导入导出 ---------- */

  function exportData() {
    var payload = { app: 'shizhi', version: 1, exportedAt: new Date().toISOString(), notes: notes };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'shizhi-backup-' + fmtDate(Date.now()).replace(/-/g, '') + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('已导出备份文件');
  }

  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ''));
        var list = Array.isArray(data) ? data : (data && Array.isArray(data.notes) ? data.notes : null);
        if (!list) {
          toast('文件格式不正确');
          return;
        }
        var merged = notes.slice();
        var index = {};
        merged.forEach(function (n, i) { index[n.id] = i; });
        var added = 0;
        var updated = 0;
        list.forEach(function (raw) {
          var item = normalizeNote(raw);
          if (!item) return;
          if (index[item.id] === undefined) {
            index[item.id] = merged.length;
            merged.push(item);
            added++;
          } else {
            var exist = merged[index[item.id]];
            if (item.updatedAt > exist.updatedAt) {
              merged[index[item.id]] = item;
              updated++;
            }
          }
        });
        notes = merged;
        saveNotes();
        render();
        toast(added || updated ? '导入完成：新增 ' + added + ' 条，更新 ' + updated + ' 条' : '没有需要导入的新内容');
      } catch (err) {
        toast('导入失败：不是有效的备份文件');
      }
    };
    reader.onerror = function () { toast('读取文件失败'); };
    reader.readAsText(file);
  }

  /* ---------- 事件绑定 ---------- */

  searchInput.addEventListener('input', function () {
    state.query = searchInput.value.trim();
    if (state.query) {
      state.view = 'all';
      state.activeCategory = 'all';
      state.detailId = null;
    }
    render();
  });

  searchClear.addEventListener('click', function () {
    searchInput.value = '';
    state.query = '';
    searchInput.focus();
    render();
  });

  navEl.addEventListener('click', function (e) {
    var el = e.target.closest('[data-nav]');
    if (!el) return;
    var val = el.getAttribute('data-nav');
    searchInput.value = '';
    state.query = '';
    state.tagFilter = '';
    state.detailId = null;
    if (val === 'overview') {
      state.view = 'overview';
    } else if (val === 'all') {
      state.view = 'all';
      state.activeCategory = 'all';
    } else if (val === 'review') {
      startReview('due');
      return;
    } else if (val.indexOf('cat:') === 0) {
      state.view = 'all';
      state.activeCategory = val.slice(4);
    } else if (val.indexOf('group:') === 0) {
      state.view = 'all';
      state.activeCategory = val.slice(6);
    }
    window.scrollTo(0, 0);
    render();
  });

  mainEl.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');
    if (action === 'new-note') {
      openEditor(null);
    } else if (action === 'open-note') {
      openNote(el.getAttribute('data-id'));
    } else if (action === 'open-category') {
      searchInput.value = '';
      state.query = '';
      state.tagFilter = '';
      state.view = 'all';
      state.activeCategory = el.getAttribute('data-cat');
      window.scrollTo(0, 0);
      render();
    } else if (action === 'edit-note') {
      openEditor(el.getAttribute('data-id'));
    } else if (action === 'delete-note') {
      deleteNote(el.getAttribute('data-id'));
    } else if (action === 'back-list') {
      state.view = 'all';
      state.detailId = null;
      window.scrollTo(0, 0);
      render();
    } else if (action === 'filter-tag') {
      var tag = el.getAttribute('data-tag');
      state.tagFilter = state.tagFilter === tag ? '' : tag;
      if (state.view !== 'all') {
        state.view = 'all';
        state.activeCategory = 'all';
        state.detailId = null;
      }
      window.scrollTo(0, 0);
      render();
    } else if (action === 'clear-tag') {
      state.tagFilter = '';
      render();
    } else if (action === 'reset-filters') {
      searchInput.value = '';
      state.query = '';
      state.tagFilter = '';
      state.activeCategory = 'all';
      state.view = 'all';
      render();
    } else if (action === 'start-review' || action === 'review-mode') {
      startReview(el.getAttribute('data-mode') || 'due');
    } else if (action === 'reveal') {
      if (state.review) {
        state.review.revealed = true;
        render();
      }
    } else if (action === 'rate') {
      rateCurrent(el.getAttribute('data-grade'));
    } else if (action === 'go-all') {
      state.view = 'all';
      state.detailId = null;
      window.scrollTo(0, 0);
      render();
    }
  });

  mainEl.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'sortSelect') {
      state.sort = e.target.value;
      render();
    }
  });

  themeBtn.addEventListener('click', function () {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, state.theme); } catch (e) { /* ignore */ }
    applyTheme();
  });

  document.getElementById('exportBtn').addEventListener('click', exportData);
  document.getElementById('importBtn').addEventListener('click', function () {
    document.getElementById('importFile').click();
  });
  document.getElementById('importFile').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (file) importData(file);
    e.target.value = '';
  });

  document.addEventListener('keydown', function (e) {
    if (modalRoot.children.length) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      }
      return;
    }

    var t = e.target;
    var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (typing) return;

    if (e.key === 'Escape') {
      if (state.view === 'detail') {
        state.view = 'all';
        state.detailId = null;
        render();
      }
      return;
    }

    if (e.key === '/') {
      e.preventDefault();
      searchInput.focus();
      return;
    }

    if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      openEditor(null);
      return;
    }

    if (t && t.closest && t.closest('[data-action="open-note"]') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openNote(t.closest('[data-action="open-note"]').getAttribute('data-id'));
      return;
    }

    if (state.view === 'review' && state.review) {
      var rv = state.review;
      if (!rv.queue.length) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (!rv.revealed) {
          e.preventDefault();
          rv.revealed = true;
          render();
        } else if (e.key === ' ') {
          e.preventDefault();
        }
        return;
      }
      if (rv.revealed) {
        if (e.key === '1') {
          e.preventDefault();
          rateCurrent('again');
        } else if (e.key === '2') {
          e.preventDefault();
          rateCurrent('hard');
        } else if (e.key === '3') {
          e.preventDefault();
          rateCurrent('good');
        }
      }
    }
  });

  /* ---------- 启动 ---------- */

  render();
})();
