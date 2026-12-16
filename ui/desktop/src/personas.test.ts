import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  mergePersonas,
  parsePersona,
  personaInitials,
  personaRecipe,
  uniquePersonaId,
} from './personas';
import { deleteUserPersona, listPersonas, saveUserPersona } from './personaStore';

const valid = {
  id: 'writer',
  name: ' Writer ',
  role: 'Writes',
  instructions: 'Be clear.',
  starters: ['Draft this', 42, ''],
  color: '#123456',
};

describe('parsePersona', () => {
  it('normalises a valid persona and drops bad starters', () => {
    expect(parsePersona(valid)).toEqual({
      id: 'writer',
      name: 'Writer',
      role: 'Writes',
      instructions: 'Be clear.',
      starters: ['Draft this'],
      color: '#123456',
    });
  });

  it('rejects missing instructions, bad ids and non objects', () => {
    expect(parsePersona({ ...valid, instructions: '  ' })).toBeNull();
    expect(parsePersona({ ...valid, id: '../etc' })).toBeNull();
    expect(parsePersona('writer')).toBeNull();
  });

  it('ignores a malformed colour', () => {
    expect(parsePersona({ ...valid, color: 'red' })?.color).toBeUndefined();
  });
});

describe('persona helpers', () => {
  it('makes unique ids from names', () => {
    expect(uniquePersonaId('Policy Writer!', [])).toBe('policy-writer');
    expect(uniquePersonaId('Policy Writer', ['policy-writer', 'policy-writer-2'])).toBe(
      'policy-writer-3'
    );
  });

  it('keeps shared personas when a user one has the same id', () => {
    const shared = parsePersona(valid)!;
    const merged = mergePersonas([shared], [{ ...shared, name: 'Mine' }]);
    expect(merged).toHaveLength(1);
    expect(merged[0].source).toBe('shared');
  });

  it('turns a persona into a recipe with starters as activities', () => {
    expect(personaRecipe(parsePersona(valid)!)).toMatchObject({
      title: 'Writer',
      instructions: 'Be clear.',
      activities: ['Draft this'],
    });
    expect(personaInitials('policy writer team')).toBe('PW');
  });
});

describe('persona store', () => {
  it('saves, lists and deletes user personas without touching shared ones', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'personas-'));
    const flavorDir = path.join(root, 'flavor');
    fs.mkdirSync(path.join(flavorDir, 'personas'), { recursive: true });
    fs.writeFileSync(path.join(flavorDir, 'personas', 'writer.json'), JSON.stringify(valid));
    const userFile = path.join(root, 'user', 'personas.json');

    expect(() => saveUserPersona(flavorDir, userFile, valid)).toThrow(/administrator/);

    const mine = { ...valid, id: 'mine', name: 'Mine' };
    expect(saveUserPersona(flavorDir, userFile, mine).map((p) => [p.id, p.source])).toEqual([
      ['writer', 'shared'],
      ['mine', 'user'],
    ]);
    expect(deleteUserPersona(flavorDir, userFile, 'mine').map((p) => p.id)).toEqual(['writer']);
    expect(listPersonas(null, userFile)).toEqual([]);
  });

  it('ships valid example personas in the Office flavour', () => {
    const dir = path.join(__dirname, 'flavors', 'office');
    const personas = listPersonas(dir, path.join(os.tmpdir(), 'none', 'personas.json'));
    expect(personas.length).toBeGreaterThanOrEqual(2);
  });
});
