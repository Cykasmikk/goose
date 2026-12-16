import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyFlavor, listFlavors } from './flavors';

let tmp: string;
let bundle: string;
let data: string;

const write = (file: string, content: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

const makeFlavor = (id: string, extra: Record<string, unknown> = {}) =>
  write(
    path.join(bundle, id, 'flavor.json'),
    JSON.stringify({ id, name: id, version: '1.0.0', ...extra })
  );

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flavors-'));
  bundle = path.join(tmp, 'bundle');
  data = path.join(tmp, 'data');
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('applyFlavor', () => {
  it('does nothing when no flavor is selected', () => {
    makeFlavor('office');
    expect(applyFlavor(bundle, data, {})).toBeNull();
  });

  it('isolates each flavor under its own path root and sets env defaults', () => {
    makeFlavor('office', { env: { GOOSE_PROVIDER: 'gateway', GOOSE_MODEL: 'kept' } });
    const env: Record<string, string | undefined> = { GOOSE_FLAVOR: 'office', GOOSE_MODEL: 'mine' };
    const applied = applyFlavor(bundle, data, env);
    expect(applied?.pathRoot).toBe(path.join(data, 'flavors', 'office'));
    expect(env.GOOSE_PATH_ROOT).toBe(applied?.pathRoot);
    expect(env.GOOSE_PROVIDER).toBe('gateway');
    expect(env.GOOSE_MODEL).toBe('mine');
  });

  it('reads the active file when GOOSE_FLAVOR is unset', () => {
    makeFlavor('office');
    write(path.join(bundle, 'active'), 'office\n');
    expect(applyFlavor(bundle, data, {})?.flavor.id).toBe('office');
  });

  it('rejects ids that could escape the bundle folder', () => {
    expect(() => applyFlavor(bundle, data, { GOOSE_FLAVOR: '../evil' })).toThrow();
  });

  it('syncs shipped skills, removes retired ones and keeps user skills', () => {
    makeFlavor('office');
    write(path.join(bundle, 'office', 'skills', 'notes', 'SKILL.md'), 'v1');
    write(path.join(bundle, 'office', 'skills', 'old', 'SKILL.md'), 'old');
    const env = { GOOSE_FLAVOR: 'office' };
    applyFlavor(bundle, data, { ...env });

    const skills = path.join(data, 'flavors', 'office', 'config', 'skills');
    write(path.join(skills, 'mine', 'SKILL.md'), 'user skill');
    write(path.join(bundle, 'office', 'skills', 'notes', 'SKILL.md'), 'v2');
    fs.rmSync(path.join(bundle, 'office', 'skills', 'old'), { recursive: true });
    applyFlavor(bundle, data, { ...env });

    expect(fs.readFileSync(path.join(skills, 'notes', 'SKILL.md'), 'utf8')).toBe('v2');
    expect(fs.existsSync(path.join(skills, 'old'))).toBe(false);
    expect(fs.readFileSync(path.join(skills, 'mine', 'SKILL.md'), 'utf8')).toBe('user skill');
  });

  it('installs the system prompt but never overwrites one the user wrote', () => {
    makeFlavor('office');
    write(path.join(bundle, 'office', 'system.md'), 'flavor prompt');
    const prompt = path.join(data, 'flavors', 'office', 'config', 'prompts', 'system.md');

    applyFlavor(bundle, data, { GOOSE_FLAVOR: 'office' });
    expect(fs.readFileSync(prompt, 'utf8')).toBe('flavor prompt');

    fs.rmSync(`${prompt}.flavor-managed`);
    fs.writeFileSync(prompt, 'user prompt');
    applyFlavor(bundle, data, { GOOSE_FLAVOR: 'office' });
    expect(fs.readFileSync(prompt, 'utf8')).toBe('user prompt');
  });

  it('seeds extension defaults on first run only', () => {
    makeFlavor('office', { extensions: { developer: { enabled: false } } });
    applyFlavor(bundle, data, { GOOSE_FLAVOR: 'office' });
    const config = path.join(data, 'flavors', 'office', 'config', 'config.yaml');
    expect(JSON.parse(fs.readFileSync(config, 'utf8')).extensions.developer).toMatchObject({
      name: 'developer',
      type: 'builtin',
      enabled: false,
    });

    fs.writeFileSync(config, 'edited: true\n');
    applyFlavor(bundle, data, { GOOSE_FLAVOR: 'office' });
    expect(fs.readFileSync(config, 'utf8')).toBe('edited: true\n');
  });
});

describe('listFlavors', () => {
  it('lists every bundled flavor', () => {
    makeFlavor('office');
    makeFlavor('developer');
    expect(
      listFlavors(bundle)
        .map((flavor) => flavor.id)
        .sort()
    ).toEqual(['developer', 'office']);
  });
});

describe('shipped bundles', () => {
  it('are valid and the active flavor exists', () => {
    const shipped = path.join(__dirname, 'flavors');
    const ids = listFlavors(shipped).map((flavor) => flavor.id);
    expect(ids).toContain(fs.readFileSync(path.join(shipped, 'active'), 'utf8').trim());
  });
});
