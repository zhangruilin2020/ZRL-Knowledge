#!/usr/bin/env node
// 读取 tags.json，扫描 notes/*.md，校验标签并生成 notes/index.json
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const notesDir = path.join(root, 'notes');
const tagsFile = path.join(root, 'tags.json');

function parseFrontMatter(raw) {
  const text = raw.replace(/\r\n?/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, content: text };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const mm = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!mm) continue;
    const key = mm[1];
    const val = mm[2].trim();
    if (key === 'tags') {
      meta.tags = val
        .replace(/^\[|\]$/g, '')
        .split(/[,，]/)
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    } else {
      meta[key] = val.replace(/^['"]|['"]$/g, '');
    }
  }
  return { meta, content: text.slice(m[0].length) };
}

if (!fs.existsSync(tagsFile)) {
  console.error('未找到 tags.json');
  process.exit(1);
}
if (!fs.existsSync(notesDir)) {
  console.error('未找到 notes 目录');
  process.exit(1);
}

const tagConfig = JSON.parse(fs.readFileSync(tagsFile, 'utf8'));
const groups = Array.isArray(tagConfig.groups) ? tagConfig.groups : [];
const tagToGroup = new Map();
for (const g of groups) {
  for (const t of g.tags || []) {
    if (tagToGroup.has(t)) {
      console.error(`tags.json 中标签重复：${t}`);
      process.exit(1);
    }
    tagToGroup.set(t, g);
  }
}

const errors = [];
const notes = [];
for (const file of fs.readdirSync(notesDir).filter((f) => f.endsWith('.md')).sort()) {
  const { meta } = parseFrontMatter(fs.readFileSync(path.join(notesDir, file), 'utf8'));
  const id = file.replace(/\.md$/, '');
  const tags = meta.tags || [];
  if (!tags.length) {
    errors.push(`${file}：缺少 tags`);
    continue;
  }
  const unknown = tags.filter((t) => !tagToGroup.has(t));
  if (unknown.length) {
    errors.push(`${file}：标签未在 tags.json 中定义：${unknown.join('、')}`);
    continue;
  }
  notes.push({
    id,
    title: meta.title || id,
    tags,
    createdAt: meta.createdAt || meta.updatedAt || '',
    updatedAt: meta.updatedAt || meta.createdAt || '',
    file
  });
}

if (errors.length) {
  console.error('笔记校验失败：');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}

fs.writeFileSync(path.join(notesDir, 'index.json'), JSON.stringify({ notes }, null, 2) + '\n');
console.log(`已生成 notes/index.json（${notes.length} 条笔记）`);

function shortHash(file) {
  if (!fs.existsSync(file)) return '';
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
}

function stampAssetRefs() {
  const indexPath = path.join(root, 'index.html');
  if (!fs.existsSync(indexPath)) return false;
  const cssHash = shortHash(path.join(root, 'styles.css'));
  const jsHash = shortHash(path.join(root, 'app.js'));
  if (!cssHash || !jsHash) return false;
  const before = fs.readFileSync(indexPath, 'utf8');
  const html = before
    .replace(/(href=")(?:\.\/)?styles\.css(?:\?v=[^"]*)?"/g, `$1styles.css?v=${cssHash}"`)
    .replace(/(src=")(?:\.\/)?app\.js(?:\?v=[^"]*)?"/g, `$1app.js?v=${jsHash}"`);
  if (html === before) return false;
  fs.writeFileSync(indexPath, html);
  return true;
}

if (stampAssetRefs()) console.log('已刷新 index.html 中的资源版本号');
