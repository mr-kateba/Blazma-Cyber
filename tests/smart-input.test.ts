import { describe, expect, it } from 'vitest';
import { classifyInput, refang } from '../src/core/smart-input';

const pages = (s: string) => classifyInput(s)?.actions.map((a) => a.page);

describe('smart search input', () => {
  it('recognises public and local IP addresses', () => {
    expect(classifyInput(' 8.8.8.8 ')).toMatchObject({ kind: 'ip', value: '8.8.8.8' });
    expect(pages('8.8.8.8')).toEqual(['ip-intel']);
    expect(pages('192.168.1.20')).toEqual(['ip-intel']);
    expect(classifyInput('2001:db8::1')?.kind).toBe('ip');
  });

  it('recognises hashes, lowercases them and offers the online hash check', () => {
    const sha = 'E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855';
    expect(classifyInput(sha)).toMatchObject({ kind: 'hash', value: sha.toLowerCase(), actions: [{ page: 'file-analyzer', mode: 'hash' }] });
    expect(classifyInput('a'.repeat(128))).toBeNull();
    expect(classifyInput('abc123')).toBeNull();
  });

  it('recognises domains, links and e-mail addresses', () => {
    expect(classifyInput('Example.COM.')).toMatchObject({ kind: 'domain', value: 'example.com' });
    expect(pages('example.com')).toEqual(['domain-intel']);
    expect(classifyInput('https://example.com/login?x=1#top')).toMatchObject({ kind: 'url', value: 'https://example.com/login?x=1' });
    expect(classifyInput('https://user:pw@example.com/')).toBeNull();
    expect(classifyInput('someone@Example.org')).toMatchObject({ kind: 'email', value: 'someone@example.org', actions: [{ page: 'domain-intel', value: 'example.org' }] });
    expect(classifyInput('@octocat')).toBeNull();
  });

  it('undoes common defanging', () => {
    expect(refang('hxxps://evil[.]example/a')).toBe('https://evil.example/a');
    expect(classifyInput('evil[.]example')).toMatchObject({ kind: 'domain', value: 'evil.example' });
    expect(classifyInput('1.2.3[.]4')).toMatchObject({ kind: 'ip', value: '1.2.3.4' });
    expect(classifyInput('bad[@]example[.]org')).toMatchObject({ kind: 'email', value: 'bad@example.org' });
  });

  it('recognises file paths (to analyze, never run)', () => {
    expect(classifyInput('C:\\Users\\me\\Downloads\\setup.exe')).toMatchObject({ kind: 'path', actions: [{ page: 'file-analyzer' }] });
    expect(classifyInput('"C:\\Program Files\\App\\app.exe"')?.value).toBe('C:\\Program Files\\App\\app.exe');
    expect(classifyInput('\\\\server\\share\\file.docx')?.kind).toBe('path');
  });

  it('ignores ordinary words and tool names', () => {
    for (const s of ['', '   ', 'hash lab', 'wifi', 'settings', 'نطاق', 'a b.com', 'x'.repeat(3000)]) expect(classifyInput(s)).toBeNull();
  });
});
