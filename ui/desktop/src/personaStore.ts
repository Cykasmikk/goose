import fs from 'node:fs';
import path from 'node:path';
import { mergePersonas, parsePersona, type Persona, type PersonaEntry } from './personas';

export const loadSharedPersonas = (flavorDir: string | null): Persona[] => {
  if (!flavorDir) return [];
  const dir = path.join(flavorDir, 'personas');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .flatMap((name) => {
      try {
        const persona = parsePersona(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
        return persona ? [persona] : [];
      } catch {
        return [];
      }
    });
};

export const loadUserPersonas = (file: string): Persona[] => {
  if (!fs.existsSync(file)) return [];
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(raw)
      ? raw.map(parsePersona).filter((persona): persona is Persona => !!persona)
      : [];
  } catch {
    return [];
  }
};

const writeUserPersonas = (file: string, personas: Persona[]) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(personas, null, 2));
  fs.renameSync(temp, file);
};

export const listPersonas = (flavorDir: string | null, userFile: string): PersonaEntry[] =>
  mergePersonas(loadSharedPersonas(flavorDir), loadUserPersonas(userFile));

export const saveUserPersona = (
  flavorDir: string | null,
  userFile: string,
  candidate: unknown
): PersonaEntry[] => {
  const persona = parsePersona(candidate);
  if (!persona) throw new Error('Invalid persona');
  if (loadSharedPersonas(flavorDir).some((shared) => shared.id === persona.id)) {
    throw new Error('Shared personas can only be changed by an administrator');
  }
  const others = loadUserPersonas(userFile).filter((existing) => existing.id !== persona.id);
  writeUserPersonas(userFile, [...others, persona]);
  return listPersonas(flavorDir, userFile);
};

export const deleteUserPersona = (
  flavorDir: string | null,
  userFile: string,
  id: string
): PersonaEntry[] => {
  writeUserPersonas(
    userFile,
    loadUserPersonas(userFile).filter((persona) => persona.id !== id)
  );
  return listPersonas(flavorDir, userFile);
};
