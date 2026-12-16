// A persona is a named assistant people start a chat with: its own instructions,
// a short description of what it is for, and a few suggested openers. Admins ship
// shared personas inside a flavour (flavors/<id>/personas/*.json); people can add
// their own, which are stored per user. Starting a persona chat turns it into a
// recipe, so the engine needs nothing new.

export interface Persona {
  id: string;
  name: string;
  role: string;
  instructions: string;
  starters: string[];
  color?: string;
}

export type PersonaSource = 'shared' | 'user';

export interface PersonaEntry extends Persona {
  source: PersonaSource;
}

const PERSONA_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_INSTRUCTIONS = 20_000;

const boundedString = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;

export const parsePersona = (value: unknown): Persona | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || !PERSONA_ID.test(raw.id)) return null;
  if (!boundedString(raw.name, 80)) return null;
  if (!boundedString(raw.instructions, MAX_INSTRUCTIONS)) return null;
  const role = typeof raw.role === 'string' ? raw.role.slice(0, 200) : '';
  const starters = Array.isArray(raw.starters)
    ? raw.starters.filter((starter): starter is string => boundedString(starter, 300)).slice(0, 6)
    : [];
  const color = typeof raw.color === 'string' && COLOR.test(raw.color) ? raw.color : undefined;
  return {
    id: raw.id,
    name: raw.name.trim(),
    role: role.trim(),
    instructions: raw.instructions.trim(),
    starters,
    color,
  };
};

export const slugifyPersonaName = (name: string): string =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'persona';

export const uniquePersonaId = (name: string, taken: Iterable<string>): string => {
  const used = new Set(taken);
  const base = slugifyPersonaName(name);
  if (!used.has(base)) return base;
  for (let suffix = 2; ; suffix++) {
    const candidate = `${base}-${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
};

// User personas override shared ones with the same id only in the user's own
// list; shared personas always stay visible so admins' versions are never lost.
export const mergePersonas = (shared: Persona[], user: Persona[]): PersonaEntry[] => [
  ...shared.map((persona) => ({ ...persona, source: 'shared' as const })),
  ...user
    .filter((persona) => !shared.some((entry) => entry.id === persona.id))
    .map((persona) => ({ ...persona, source: 'user' as const })),
];

export const personaRecipe = (persona: Persona) => ({
  version: '1.0.0',
  title: persona.name,
  description: persona.role || persona.name,
  instructions: persona.instructions,
  activities: persona.starters,
});

export const personaInitials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('') || '?';
