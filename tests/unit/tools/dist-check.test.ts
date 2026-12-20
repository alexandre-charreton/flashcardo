import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY, cspMetaTag } from '../../../src/app/csp';
import { DIST_RULES, checkDist, countJapanese, readDistFiles, type DistFile } from '../../../tools/lib/dist-check';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const file = (path: string, text = 'synthetic'): DistFile => ({ path, bytes: encode(text) });
const sized = (path: string, size: number): DistFile => ({ path, bytes: new Uint8Array(size) });

const cleanBuild: DistFile[] = [
  file('index.html', `<!doctype html><head>${cspMetaTag()}<title>Flashcardo</title></head>`),
  file('assets/index-abc123.js', 'console.log("v0.1.0 \u00B7 2026-01-01 10:00 UTC \u00B7 aaaaaaa")'),
  file('assets/index-abc123.css', 'body{margin:0}'),
  file('manifest.webmanifest', '{"name":"Flashcardo"}'),
  file('favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
  sized('icons/icon-192.png', 2_000),
  file('version.json', '{"commit":"aaaaaaa"}'),
];

function rulesOf(files: readonly DistFile[]): [string, string][] {
  return checkDist(files).map((found) => [found.path, found.rule]);
}

describe('published-app check', () => {
  it('US-1.6.3, R24: a clean build of code, manifest, icons and version.json passes', () => {
    expect(checkDist(cleanBuild)).toEqual([]);
    expect(checkDist([])).toEqual([]);
    expect(DIST_RULES.maxKanji).toBe(50);
    expect(DIST_RULES.maxKana).toBe(1_500);
  });

  // oauth2.googleapis.com: Google's token revoke endpoint, used by Disconnect (ADR-017 §5).
  it('D4: the built app carries the Content-Security-Policy', () => {
    expect(CONTENT_SECURITY_POLICY).toBe(
      "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; " +
        "connect-src 'self' https://www.googleapis.com https://accounts.google.com/gsi/ https://oauth2.googleapis.com; " +
        "frame-src https://accounts.google.com/gsi/; img-src 'self' data:; style-src 'self'; object-src 'none'; " +
        "base-uri 'self'; form-action 'none'",
    );
    const without = cleanBuild.map((f) =>
      f.path === 'index.html' ? file('index.html', '<!doctype html><title>x</title>') : f,
    );
    expect(rulesOf(without)).toEqual([['index.html', 'csp']]);
    const loose = cleanBuild.map((f) =>
      f.path === 'index.html'
        ? file('index.html', `<meta http-equiv="Content-Security-Policy" content="default-src *"><title>x</title>`)
        : f,
    );
    expect(rulesOf(loose)).toEqual([['index.html', 'csp']]);
    const twice = cleanBuild.map((f) =>
      f.path === 'index.html'
        ? file('index.html', `${cspMetaTag()}<meta http-equiv="content-security-policy" content="default-src *">`)
        : f,
    );
    expect(rulesOf(twice)).toEqual([['index.html', 'csp']]);
    // Vite writes the quotes as entities; the browser reads them as quotes, so the check does too.
    const escaped = `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY.replaceAll("'", '&#39;')}">`;
    const built = cleanBuild.map((f) => (f.path === 'index.html' ? file('index.html', escaped) : f));
    expect(rulesOf(built)).toEqual([]);
  });

  it('US-1.6.3: a content pack or deck file in the published app fails', () => {
    const found = checkDist([...cleanBuild, file('content-pack.json', '{}'), sized('x.apkg', 10)]);
    expect(found.map((v) => [v.path, v.rule])).toEqual([
      ['content-pack.json', 'json-file'],
      ['content-pack.json', 'content-path'],
      ['x.apkg', 'extension'],
      ['x.apkg', 'content-path'],
    ]);
    expect(found.find((v) => v.rule === 'content-path' && v.path === 'x.apkg')?.message).toContain('anki-deck');
    expect(rulesOf([file('content-src/notes.html')])).toEqual([['content-src/notes.html', 'content-path']]);
  });

  it('US-1.6.3: a file type that is not app code fails', () => {
    for (const path of ['audio/word.mp3', 'img/word.webp', 'assets/index.js.map', 'notes.txt', 'LICENSE']) {
      expect(rulesOf([...cleanBuild, file(path)]), path).toEqual([[path, 'extension']]);
    }
    expect(checkDist([file('LICENSE')])[0]?.message).toContain('no extension');
    expect(rulesOf([file('ICON.PNG'), file('Index.HTML')])).toEqual([]);
  });

  it('US-1.6.3: a JSON file other than version.json fails', () => {
    expect(rulesOf([file('words.json', '[]')])).toEqual([['words.json', 'json-file']]);
    expect(rulesOf([file('assets/version.json.json', '{}')])).toEqual([['assets/version.json.json', 'json-file']]);
    expect(rulesOf([file('assets/version.json', '{}')])).toEqual([]);
  });

  it('US-1.6.3: more than 50 kanji in the published app fails, 50 passes', () => {
    const kanji = (n: number) => '\u6f22'.repeat(n);
    expect(checkDist([file('a.js', kanji(50))])).toEqual([]);
    expect(rulesOf([file('a.js', kanji(25)), file('b.html', kanji(26))])).toEqual([['*', 'kanji-budget']]);
    expect(checkDist([file('a.js', kanji(51))])[0]?.message).toContain('51 kanji');
    // Every CJK block counts; non-text files are not decoded.
    expect(countJapanese([file('a.css', '\u3400\u4dbf\u4e00\u9fff\uf900\ufaff')]).kanji).toBe(6);
    expect(countJapanese([file('a.png', kanji(100))]).kanji).toBe(0);
  });

  it('US-1.6.3: more than 1,500 kana in the published app fails, 1,500 passes', () => {
    const kana = (n: number) => '\u3042\u30a2'.repeat(n / 2);
    expect(checkDist([file('a.js', kana(1_500))])).toEqual([]);
    expect(rulesOf([file('a.js', kana(1_000)), file('b.svg', kana(502))])).toEqual([['*', 'kana-budget']]);
    expect(countJapanese([file('a.webmanifest', '\u3040\u30ff\u3000\u00b7')]).kana).toBe(2);
  });

  it('US-1.6.3: a file over 1 MiB or a build over 3 MiB fails', () => {
    expect(checkDist([sized('a.js', 1_048_576)])).toEqual([]);
    expect(rulesOf([sized('a.js', 1_048_577)])).toEqual([['a.js', 'file-size']]);
    const fourFiles = [0, 1, 2].map((i) => sized(`a${i}.js`, 1_048_576));
    expect(checkDist(fourFiles)).toEqual([]);
    expect(rulesOf([...fourFiles, sized('b.css', 1)])).toEqual([['*', 'total-size']]);
  });

  describe('files on disk', () => {
    let dir = '';
    afterEach(() => {
      if (dir !== '') rmSync(dir, { recursive: true, force: true });
      dir = '';
    });

    it('US-1.6.3: readDistFiles lists nested files with / separators', () => {
      dir = mkdtempSync(join(tmpdir(), 'flashcardo-dist-'));
      mkdirSync(join(dir, 'assets', 'deep'), { recursive: true });
      writeFileSync(join(dir, 'index.html'), 'synthetic');
      writeFileSync(join(dir, 'assets', 'b.js'), 'bb');
      writeFileSync(join(dir, 'assets', 'deep', 'a.css'), 'a');
      mkdirSync(join(dir, 'empty'));
      const files = readDistFiles(dir);
      expect(files.map((f) => f.path)).toEqual(['assets/b.js', 'assets/deep/a.css', 'index.html']);
      expect(files.map((f) => f.bytes.length)).toEqual([2, 1, 9]);
    });
  });
});
