#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const core = require('../core');

const ROOT = process.env.NORDIC_VAULT || path.join(process.env.HOME || '', 'nordic');
const BASE = process.env.NORDIC_API || 'https://www.nordiclab.app';
const TOKEN = process.env.NORDIC_TOKEN || '';

function writeFile(relative, content) {
  const full = path.join(ROOT, relative);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  return full;
}

function readFile(relative) {
  const full = path.join(ROOT, relative);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
}

function projects() {
  const dir = core.projectPath(ROOT, '');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'manifest.json')))
    .map((entry) => entry.name);
}

async function api(method, endpoint, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (TOKEN) headers.Authorization = 'Bearer ' + TOKEN;
  const response = await fetch(core.apiUrl(BASE, endpoint), {
    method, headers, body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  const text = await response.text();
  try { return JSON.parse(text); } catch (e) { return { error: text.slice(0, 300) }; }
}

function requireToken() {
  if (!TOKEN) {
    console.error('Set NORDIC_TOKEN to a nk_live_* token from nordiclab.app');
    process.exit(2);
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  switch (command) {
    case 'new': {
      const slug = core.slugify(args[0] || 'study');
      const title = args.slice(1).join(' ') || slug;
      for (const [file, content] of Object.entries(core.initialFiles(slug, title))) {
        writeFile(file, content);
      }
      console.log('Created ' + core.projectPath(ROOT, slug));
      return;
    }
    case 'list': {
      const list = projects();
      console.log(list.length ? list.join('\n') : 'No studies yet');
      return;
    }
    case 'search': {
      requireToken();
      const query = args.join(' ').trim();
      if (!query) { console.error('Usage: nordic search <query>'); process.exit(2); }
      const response = await api('POST', '/api/parser/search', { q: query, limit: 10 });
      if (!response || !response.results) throw new Error(response && response.error || 'search failed');
      const slug = projects()[0];
      for (const item of response.results) {
        const key = core.cacheKey(item.doi || item.title || item.id || 'source');
        if (slug) {
          writeFile(path.join('projects', slug, 'sources', key + '.json'), JSON.stringify(item, null, 2));
          const bibPath = path.join('projects', slug, 'library.bib');
          writeFile(bibPath, readFile(bibPath) + core.bibtexFor(item));
        }
      }
      console.log(`${response.results.length} result(s)${response.cached ? ' from cache' : ''}`);
      for (const item of response.results) console.log(`- ${item.title || item.doi}`);
      return;
    }
    case 'publish': {
      requireToken();
      const slug = args[0] || projects()[0];
      if (!slug) { console.error('No study found; run nordic new first'); process.exit(2); }
      const root = path.join('projects', slug);
      const manifest = core.parseManifest(readFile(path.join(root, 'manifest.json')));
      if (core.isConfidential(manifest)) throw new Error('Study is confidential; cloud publication blocked');
      const format = (args[1] || 'tex').replace(/^--/, '');
      const response = await api('POST', '/api/jobs', core.buildJobPayload({
        slug, title: manifest.title,
        draft: readFile(path.join(root, 'draft', 'manuscript.md')),
        bibtex: readFile(path.join(root, 'library.bib')), format,
      }));
      if (!response || !response.job_id) throw new Error(response && response.error || 'job failed');
      console.log('Job ' + response.job_id + ' queued');
      for (let attempt = 0; attempt < 24; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        const status = await api('GET', '/api/jobs/' + encodeURIComponent(response.job_id));
        if (status.status === 'done') {
          const file = writeFile(path.join(root, 'draft', core.resultFileName(response.job_id, status.format)), status.result || '');
          console.log('Ready: ' + file);
          return;
        }
        if (status.status === 'failed') throw new Error(status.error || 'job failed');
      }
      console.log('Still running; check later with the job id above');
      return;
    }
    case 'template': {
      const action = args[0] || 'list';
      const free = core.freeTemplates();
      const premium = core.premiumTemplates();
      if (action === 'list') {
        console.log('FREE (bundled, no updates):');
        for (const t of free) console.log(`  ${t.id}  ${t.name}`);
        console.log('PREMIUM (1 credit, updated):');
        for (const t of premium) console.log(`  ${t.id}  ${t.name}`);
        return;
      }
      const id = args[1];
      if (!id) { console.error('Usage: nordic template new|buy <id>'); process.exit(2); }
      const target = path.join(ROOT, 'projects', 'notes', `${core.cacheKey(id)}.md`);
      if (action === 'new') {
        const template = free.find((t) => t.id === id || t.name === id);
        if (!template) { console.error('Unknown free template: ' + id); process.exit(1); }
        writeFile(path.join('projects', 'notes', `${core.cacheKey(id)}.md`), template.body);
        console.log('Created ' + target);
        return;
      }
      if (action === 'buy') {
        requireToken();
        const response = await api('GET', `/api/template-store/${encodeURIComponent(id)}/download`);
        if (!response || !response.body) { console.error('Purchase failed: ' + (response && response.error || 'no response')); process.exit(1); }
        writeFile(path.join('projects', 'notes', `${core.cacheKey(id)}.md`), response.body);
        console.log('Imported ' + target + (response.charged ? ' (1 credit)' : ' (already owned)'));
        return;
      }
      console.error('Unknown action: ' + action);
      process.exit(2);
    }
    case 'buy': {
      requireToken();
      const pack = args[0] || 'articles-20';
      const response = await api('POST', '/api/create-topup-session', { packId: pack });
      if (!response || !response.url) {
        console.error('Nordic: checkout failed - ' + (response && response.error || 'no response'));
        process.exit(1);
      }
      console.log('Open this URL to pay:', response.url);
      return;
    }
    case 'cache': {
      const slug = args[0] || projects()[0];
      const dir = core.sourcesFolder(ROOT, slug || 'study');
      console.log(fs.existsSync(dir) ? fs.readdirSync(dir).join('\n') : 'No cached sources');
      return;
    }
    default:
      console.log(`Nordic local notebook CLI

Usage:
  nordic new <slug> "<title>"   Create a study in NORDIC_VAULT
  nordic list                   List studies
  nordic search "<query>"       Paid literature search (needs NORDIC_TOKEN)
  nordic publish [slug] [fmt]   Submit a publication job (tex|docx|pptx)
  nordic cache [slug]           List cached sources
  nordic template list|new|buy  Free bundled templates and paid imports
  nordic buy [articles-20]      Stripe Checkout for an article pack

Env: NORDIC_VAULT, NORDIC_API, NORDIC_TOKEN`);
  }
}

main().catch((error) => { console.error('Nordic: ' + error.message); process.exit(1); });
