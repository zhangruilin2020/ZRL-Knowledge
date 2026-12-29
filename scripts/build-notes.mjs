#!/usr/bin/env node
// 扫描 notes/*.md，解析 front matter，生成 notes/index.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const notesDir = path.join(root, 'notes');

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

if (!fs.existsSync(notesDir)) {
  console.error('未找到 notes 目录');
  process.exit(1);
}

const notes = [];
for (const file of fs.readdirSync(notesDir).filter((f) => f.endsWith('.md')).sort()) {
  const { meta } = parseFrontMatter(fs.readFileSync(path.join(notesDir, file), 'utf8'));
  const id = file.replace(/\.md$/, '');
  notes.push({
    id,
    title: meta.title || id,
    category: meta.category || 'tech.other',
    tags: meta.tags || [],
    mastery: Number(meta.mastery) || 0,
    createdAt: meta.createdAt || meta.updatedAt || '',
    updatedAt: meta.updatedAt || meta.createdAt || '',
    file
  });
}

fs.writeFileSync(path.join(notesDir, 'index.json'), JSON.stringify({ notes }, null, 2) + '\n');
console.log(`已生成 notes/index.json（${notes.length} 条笔记）`);
