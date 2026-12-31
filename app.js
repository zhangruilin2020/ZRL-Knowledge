/* Coding提瓦特（只读展示） */
(function () {
  'use strict';

  var versionMeta = document.querySelector('meta[name="data-version"]');
  var DATA_VERSION = (versionMeta && versionMeta.getAttribute('content')) || 'dev';
  // 本地调试时强制校验缓存，改完笔记刷新即可看到最新内容；线上按版本号走 HTTP 缓存
  var IS_LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(location.hostname);
  var FETCH_OPTIONS = IS_LOCAL ? { cache: 'no-cache' } : undefined;

  /* ---------- 标签定义（来自 tags.json） ---------- */

  var TAG_GROUPS = [];
  var TAG_MAP = {};

  function groupInfo(key) {
    for (var i = 0; i < TAG_GROUPS.length; i++) {
      if (TAG_GROUPS[i].key === key) return TAG_GROUPS[i];
    }
    return { key: key, label: key, color: '#8a8175', tags: [] };
  }

  function noteGroups(note) {
    return note.groups || [];
  }

  var ICONS = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h11l3 3v13H5z"/><path d="M9 10h6M9 14h6"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
  };

  function icon(name) {
    return '<span class="ic">' + (ICONS[name] || '') + '</span>';
  }

  /* ---------- 基础工具 ---------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function freshUrl(url) {
    return url + (url.indexOf('?') === -1 ? '?' : '&') + 'v=' + DATA_VERSION;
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
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
    if (diff < 86400000 * 2) return '昨天';
    if (diff < 86400000 * 30) return Math.floor(diff / 86400000) + ' 天前';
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
    s = s.replace(/!\[([^\]]*)\]\(([^\s)]+)\)/g, function (_, alt, src) {
      src = src.replace(/^\.\.\//, '');
      if (!/^https?:\/\//i.test(src)) src = freshUrl(src);
      return '<img src="' + src + '" alt="' + alt + '" loading="lazy">';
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
    var quote = [];

    function flushPara() {
      if (para.length) {
        out.push('<p>' + para.map(mdInline).join('<br>') + '</p>');
        para = [];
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
      flushQuote();
    }

    function indentWidth(s) {
      var w = 0;
      for (var k = 0; k < s.length; k++) w += s.charAt(k) === '\t' ? 2 : 1;
      return w;
    }

    function parseList(start) {
      var first = lines[start].match(/^([ \t]*)(?:[-*+]|\d+[.)])\s+(.*)$/);
      var baseIndent = indentWidth(first[1]);
      var type = /^\d/.test(lines[start].replace(/^\s+/, '')) ? 'ol' : 'ul';
      var items = [];
      var i = start;
      while (i < lines.length) {
        var m = lines[i].match(/^([ \t]*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!m) break;
        var indent = indentWidth(m[1]);
        var itemType = /^\d/.test(m[2]) ? 'ol' : 'ul';
        if (indent < baseIndent) break;
        if (indent === baseIndent) {
          if (itemType !== type) break;
          items.push({ text: m[3], sub: '' });
          i++;
        } else {
          var nested = parseList(i);
          if (items.length) items[items.length - 1].sub += nested.html;
          else items.push({ text: '', sub: nested.html });
          i = nested.next;
        }
      }
      var html = '<' + type + '>' + items.map(function (it) {
        return '<li>' + mdInline(it.text) + it.sub + '</li>';
      }).join('') + '</' + type + '>';
      return { html: html, next: i };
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
        quote.push(m[1]);
        i++;
        continue;
      }
      if (/^[ \t]*(?:[-*+]|\d+[.)])\s+/.test(line)) {
        flushPara();
        flushQuote();
        var parsed = parseList(i);
        out.push(parsed.html);
        i = parsed.next;
        continue;
      }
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

  /* ---------- 状态 ---------- */

  var notes = [];
  var loading = true;
  var loadError = false;

  var state = {
    view: 'overview',
    activeGroup: '',
    activeTag: '',
    query: '',
    detailId: null
  };

  /* ---------- 数据加载（notes/index.json + notes/*.md） ---------- */

  function toTs(v) {
    if (typeof v === 'number') return v;
    var t = Date.parse(v);
    return isNaN(t) ? 0 : t;
  }

  function stripFrontMatter(raw) {
    return String(raw || '').replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  }

  function normalizeNote(item, content) {
    var tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
    var groups = [];
    tags.forEach(function (t) {
      var info = TAG_MAP[t];
      if (info && groups.indexOf(info.groupKey) === -1) groups.push(info.groupKey);
    });
    return {
      id: String(item.id || ''),
      title: String(item.title || '未命名笔记'),
      tags: tags,
      groups: groups,
      content: stripFrontMatter(content),
      createdAt: toTs(item.createdAt || item.updatedAt),
      updatedAt: toTs(item.updatedAt || item.createdAt)
    };
  }

  function loadTags() {
    return fetch(freshUrl('tags.json'), FETCH_OPTIONS)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        TAG_GROUPS = (data && data.groups) || [];
        TAG_MAP = {};
        TAG_GROUPS.forEach(function (g) {
          (g.tags || []).forEach(function (t) {
            TAG_MAP[t] = { tag: t, groupKey: g.key, label: g.label, color: g.color };
          });
        });
      });
  }

  function loadNotes() {
    loadTags()
      .then(function () {
        return fetch(freshUrl('notes/index.json'), FETCH_OPTIONS);
      })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var list = (data && data.notes) || [];
        return Promise.all(list.map(function (item) {
          var file = item.file || item.id + '.md';
          return fetch(freshUrl('notes/' + encodeURIComponent(file)), FETCH_OPTIONS)
            .then(function (res) {
              if (!res.ok) throw new Error('HTTP ' + res.status);
              return res.text();
            })
            .then(function (text) { return normalizeNote(item, text); })
            .catch(function () { return normalizeNote(item, ''); });
        }));
      })
      .then(function (list) {
        notes = list;
        loading = false;
        render();
      })
      .catch(function () {
        loading = false;
        loadError = true;
        render();
      });
  }

  /* ---------- DOM 引用 ---------- */

  var mainEl = document.getElementById('main');
  var navEl = document.getElementById('nav');
  var searchInput = document.getElementById('searchInput');
  var searchClear = document.getElementById('searchClear');

  /* ---------- 数据筛选 ---------- */

  function findNote(id) {
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) return notes[i];
    }
    return null;
  }

  function tagCount(tag) {
    return notes.filter(function (n) { return n.tags.indexOf(tag) !== -1; }).length;
  }

  function groupNoteCount(groupKey) {
    return notes.filter(function (n) { return noteGroups(n).indexOf(groupKey) !== -1; }).length;
  }

  function visibleNotes() {
    var list = notes.slice();
    if (state.activeGroup) {
      list = list.filter(function (n) { return noteGroups(n).indexOf(state.activeGroup) !== -1; });
      if (state.activeTag) {
        list = list.filter(function (n) { return n.tags.indexOf(state.activeTag) !== -1; });
      }
    }
    var q = state.query.toLowerCase();
    if (q) {
      var words = q.split(/\s+/).filter(Boolean);
      list = list.filter(function (n) {
        var labels = noteGroups(n).map(function (k) { return groupInfo(k).label; }).join(' ');
        var hay = (n.title + ' ' + n.content + ' ' + n.tags.join(' ') + ' ' + labels).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) !== -1; });
      });
    }
    list.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
    return list;
  }

  /* ---------- 小组件 ---------- */

  function tagChips(note, clickable) {
    return note.tags.map(function (t) {
      var info = TAG_MAP[t] || { groupKey: '', color: '#8a8175' };
      var style = ' style="--cat:' + info.color + '"';
      if (clickable) {
        return '<button type="button" class="chip cat-chip" data-action="open-tag" data-group="' + esc(info.groupKey) + '" data-tag="' + esc(t) + '"' + style + '><i class="dot"></i>' + esc(t) + '</button>';
      }
      return '<span class="chip cat-chip"' + style + '><i class="dot"></i>' + esc(t) + '</span>';
    }).join('');
  }

  /* ---------- 侧边导航 ---------- */

  function isNavActive(val) {
    if (val === 'overview') return state.view === 'overview';
    if (val === 'all') return state.view === 'all' && !state.activeGroup && !state.activeTag;
    if (val.indexOf('group:') === 0) {
      return (state.view === 'all' || state.view === 'detail') && state.activeGroup === val.slice(6) && !state.activeTag;
    }
    if (val.indexOf('tag:') === 0) {
      var rest = val.slice(4);
      var idx = rest.indexOf(':');
      var g = rest.slice(0, idx);
      var t = decodeURIComponent(rest.slice(idx + 1));
      return (state.view === 'all' || state.view === 'detail') && state.activeGroup === g && state.activeTag === t;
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
    var count = opts.count != null ? '<span class="nav-count">' + opts.count + '</span>' : '';
    return '<button type="button" class="' + cls + '" data-nav="' + val + '">' + lead +
      '<span class="nav-label">' + esc(label) + '</span>' + count + '</button>';
  }

  function renderNav() {
    var html = '';
    html += navItemHTML('overview', '概览', { icon: 'home' });
    html += navItemHTML('all', '全部笔记', { icon: 'book', count: notes.length });
    TAG_GROUPS.forEach(function (g) {
      var total = groupNoteCount(g.key);
      html += '<div class="nav-group">';
      html += navItemHTML('group:' + g.key, g.label, { icon: 'folder', count: total, group: true });
      (g.tags || []).forEach(function (tag) {
        html += navItemHTML('tag:' + g.key + ':' + encodeURIComponent(tag), tag, { child: true, dot: g.color, count: tagCount(tag) });
      });
      html += '</div>';
    });
    navEl.innerHTML = html;
  }

  /* ---------- 列表视图 ---------- */

  function noteCard(note) {
    var accent = (TAG_MAP[note.tags[0]] || { color: '#8a8175' }).color;
    var ex = excerpt(note.content);
    return '<article class="note-card" data-action="open-note" data-id="' + esc(note.id) + '" tabindex="0" role="button" style="--cat:' + accent + '">' +
      '<div class="note-card-top" title="标签：' + esc(note.tags.join('、')) + '">' + tagChips(note) + '</div>' +
      '<h3>' + esc(note.title) + '</h3>' +
      '<p class="note-excerpt">' + esc(ex || '暂无内容') + '</p>' +
      '<div class="note-card-foot">' +
        '<time>' + timeAgo(note.updatedAt) + '</time>' +
      '</div>' +
    '</article>';
  }

  function emptyStateHTML() {
    if (!notes.length) {
      return '<div class="empty">' +
        '<div class="empty-mark">知</div>' +
        '<h3>知识库还是空的</h3>' +
        '<p>在 notes/ 目录中添加 .md 笔记后再发布。</p>' +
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
    var sub = '共 ' + notes.length + ' 条笔记';

    if (state.query) {
      title = '搜索结果';
      sub = '关键词「' + state.query + '」· 找到 ' + list.length + ' 条笔记';
    } else if (state.activeGroup) {
      var groupLabel = groupInfo(state.activeGroup).label;
      if (state.activeTag) {
        title = state.activeTag;
        sub = groupLabel + ' · 共 ' + list.length + ' 条笔记';
      } else {
        title = groupLabel;
        sub = '共 ' + list.length + ' 条笔记';
      }
    }

    var body = list.length
      ? '<div class="note-grid">' + list.map(noteCard).join('') + '</div>'
      : emptyStateHTML();

    return '<div class="view-head">' +
        '<div>' +
          '<h1 class="view-title">' + esc(title) + '</h1>' +
          '<p class="view-sub">' + esc(sub) + '</p>' +
        '</div>' +
      '</div>' +
      body;
  }

  /* ---------- 概览视图 ---------- */

  function renderOverview() {
    var total = notes.length;
    var distGroups = TAG_GROUPS.map(function (g) {
      return {
        key: g.key,
        label: g.label,
        color: g.color,
        total: groupNoteCount(g.key),
        tags: (g.tags || []).map(function (t) { return { tag: t, count: tagCount(t) }; })
      };
    });
    var maxCount = 1;
    var techTags = 0;
    var bizTags = 0;
    distGroups.forEach(function (g) {
      if (g.key === 'tech') techTags = g.tags.length;
      if (g.key === 'biz') bizTags = g.tags.length;
      g.tags.forEach(function (item) { if (item.count > maxCount) maxCount = item.count; });
    });

    var stats = '<div class="stat-row">' +
      '<div class="stat-card"><span class="stat-label">笔记总数</span><strong class="stat-num">' + total + '</strong><span class="stat-hint">支持一篇文章挂多个标签</span></div>' +
      '<div class="stat-card"><span class="stat-label">标签总数</span><strong class="stat-num">' + (techTags + bizTags) + '</strong><span class="stat-hint">技术 ' + techTags + ' 个 · 业务 ' + bizTags + ' 个</span></div>' +
    '</div>';

    var dist = distGroups.map(function (g) {
      var rows = g.tags.length
        ? g.tags.map(function (item) {
            var width = item.count ? Math.max(6, Math.round(item.count / maxCount * 100)) : 0;
            return '<button type="button" class="dist-row" data-action="open-tag" data-group="' + g.key + '" data-tag="' + esc(item.tag) + '">' +
              '<span class="dist-name"><i class="dot" style="background:' + g.color + '"></i><span class="dist-text">' + esc(item.tag) + '</span></span>' +
              '<span class="dist-bar"><span class="dist-fill" style="width:' + width + '%;background:' + g.color + '"></span></span>' +
              '<span class="dist-count">' + item.count + '</span>' +
            '</button>';
          }).join('')
        : '<p class="panel-empty">暂无标签</p>';
      return '<div class="dist-group">' +
        '<div class="dist-group-head"><span>' + esc(g.label) + '</span><span>' + g.total + ' 条</span></div>' +
        rows +
      '</div>';
    }).join('');

    var recent = notes.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; }).slice(0, 6);
    var recentHtml = recent.length
      ? '<div class="recent-list">' + recent.map(function (n) {
          var color = (TAG_MAP[n.tags[0]] || { color: '#8a8175' }).color;
          var labels = noteGroups(n).map(function (k) { return groupInfo(k).label; }).join(' / ');
          return '<button type="button" class="recent-item" data-action="open-note" data-id="' + esc(n.id) + '">' +
            '<i class="dot" style="background:' + color + '"></i>' +
            '<span class="recent-text">' +
              '<span class="recent-title">' + esc(n.title) + '</span>' +
              '<span class="recent-sub">' + esc(labels) + ' · ' + timeAgo(n.updatedAt) + '</span>' +
            '</span>' +
            icon('arrow') +
          '</button>';
        }).join('') + '</div>'
      : '<p class="panel-empty">还没有笔记。</p>';

    return '<div class="view-head">' +
        '<div>' +
          '<h1 class="view-title">概览</h1>' +
          '<p class="view-sub">' + esc(todayLabel()) + '</p>' +
        '</div>' +
      '</div>' +
      stats +
      '<div class="overview-grid">' +
        '<section class="panel"><h2 class="panel-title">标签分布</h2>' + dist + '</section>' +
        '<section class="panel"><h2 class="panel-title">最近更新</h2>' + recentHtml + '</section>' +
      '</div>';
  }

  /* ---------- 详情视图 ---------- */

  function renderDetail(note) {
    return '<div class="detail-head">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="back-list">' + icon('back') + ' 返回列表</button>' +
      '</div>' +
      '<article class="detail-card">' +
        '<div class="detail-meta">' +
          tagChips(note, true) +
          '<span class="meta-dot">·</span>' +
          '<span class="meta-text">更新于 ' + timeAgo(note.updatedAt) + '</span>' +
        '</div>' +
        '<h1 class="detail-title">' + esc(note.title) + '</h1>' +
        '<div class="markdown">' + renderMarkdown(note.content) + '</div>' +
        '<footer class="detail-foot">' +
          '<span>创建于 ' + fmtDate(note.createdAt) + '</span>' +
          '<span>更新于 ' + fmtDate(note.updatedAt) + '</span>' +
        '</footer>' +
      '</article>';
  }

  /* ---------- 主渲染 ---------- */

  function updateSearchClear() {
    searchClear.hidden = !state.query;
  }

  function renderMain() {
    if (loading) {
      mainEl.innerHTML = '<div class="empty"><h3>正在加载知识内容…</h3></div>';
      return;
    }
    if (loadError) {
      mainEl.innerHTML = '<div class="empty"><div class="empty-mark">!</div><h3>知识内容加载失败</h3><p>请确认 tags.json、notes/index.json 存在（执行 node scripts/build-notes.mjs 生成）。</p></div>';
      return;
    }
    if (state.view === 'overview') {
      mainEl.innerHTML = renderOverview();
      return;
    }
    if (state.view === 'detail') {
      var note = findNote(state.detailId);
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
    updateSearchClear();
  }

  /* ---------- 动作 ---------- */

  function openNote(id) {
    if (!findNote(id)) return;
    if (state.view === 'overview') {
      state.activeGroup = '';
      state.activeTag = '';
    }
    state.view = 'detail';
    state.detailId = id;
    window.scrollTo(0, 0);
    render();
  }

  /* ---------- 事件绑定 ---------- */

  searchInput.addEventListener('input', function () {
    state.query = searchInput.value.trim();
    if (state.query) {
      state.view = 'all';
      state.activeGroup = '';
      state.activeTag = '';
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
    state.detailId = null;
    if (val === 'overview') {
      state.view = 'overview';
      state.activeGroup = '';
      state.activeTag = '';
    } else if (val === 'all') {
      state.view = 'all';
      state.activeGroup = '';
      state.activeTag = '';
    } else if (val.indexOf('group:') === 0) {
      state.view = 'all';
      state.activeGroup = val.slice(6);
      state.activeTag = '';
    } else if (val.indexOf('tag:') === 0) {
      var rest = val.slice(4);
      var idx = rest.indexOf(':');
      state.view = 'all';
      state.activeGroup = rest.slice(0, idx);
      state.activeTag = decodeURIComponent(rest.slice(idx + 1));
    }
    window.scrollTo(0, 0);
    render();
  });

  mainEl.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');
    if (action === 'open-note') {
      openNote(el.getAttribute('data-id'));
    } else if (action === 'open-tag') {
      searchInput.value = '';
      state.query = '';
      state.view = 'all';
      state.activeGroup = el.getAttribute('data-group');
      state.activeTag = el.getAttribute('data-tag');
      state.detailId = null;
      window.scrollTo(0, 0);
      render();
    } else if (action === 'back-list') {
      state.view = 'all';
      state.detailId = null;
      window.scrollTo(0, 0);
      render();
    } else if (action === 'reset-filters') {
      searchInput.value = '';
      state.query = '';
      state.activeGroup = '';
      state.activeTag = '';
      state.view = 'all';
      render();
    }
  });

  document.addEventListener('keydown', function (e) {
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

    if (t && t.closest && t.closest('[data-action="open-note"]') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openNote(t.closest('[data-action="open-note"]').getAttribute('data-id'));
      return;
    }
  });

  /* ---------- 启动 ---------- */

  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    document.documentElement.dataset.theme = 'dark';
  }

  render();
  loadNotes();
})();
