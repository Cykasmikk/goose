import fs from 'node:fs';
import path from 'node:path';

// A flavour is a packaged Goose setup for one kind of job: its own skills,
// system prompt, extension defaults, environment and theme. Each flavour gets an
// isolated GOOSE_PATH_ROOT, so config, sessions and skills never leak between
// flavours installed on the same machine.
//
// Layout of a bundle (ui/desktop/src/flavors/<id>/):
//   flavor.json      metadata, theme, env and extension defaults
//   system.md        optional system prompt override
//   skills/<name>/   SKILL.md folders, kept in sync on every launch
//
// The active flavour comes from GOOSE_FLAVOR, then the bundle's `active` file.

export interface FlavorExtension {
  enabled: boolean;
  type?: string;
  name?: string;
  timeout?: number;
  [key: string]: unknown;
}

export interface Flavor {
  id: string;
  name: string;
  description?: string;
  version: string;
  theme?: string;
  env?: Record<string, string>;
  extensions?: Record<string, FlavorExtension>;
  ui?: unknown;
}

export interface AppliedFlavor {
  flavor: Flavor;
  pathRoot: string;
}

const MANAGED_MARKER = '.flavor-managed';
const FLAVOR_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;

export const resolveFlavorId = (
  bundleDir: string,
  env: Record<string, string | undefined>
): string | null => {
  const fromEnv = env.GOOSE_FLAVOR?.trim();
  if (fromEnv) return fromEnv;
  const activeFile = path.join(bundleDir, 'active');
  if (fs.existsSync(activeFile)) {
    const fromFile = fs.readFileSync(activeFile, 'utf8').trim();
    if (fromFile) return fromFile;
  }
  return null;
};

export const listFlavors = (bundleDir: string): Flavor[] =>
  fs.existsSync(bundleDir)
    ? fs
        .readdirSync(bundleDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => readFlavor(path.join(bundleDir, entry.name)))
        .filter((flavor): flavor is Flavor => flavor !== null)
    : [];

export const readFlavor = (flavorDir: string): Flavor | null => {
  const manifest = path.join(flavorDir, 'flavor.json');
  if (!fs.existsSync(manifest)) return null;
  const flavor = JSON.parse(fs.readFileSync(manifest, 'utf8')) as Flavor;
  if (!FLAVOR_ID.test(flavor.id) || flavor.id !== path.basename(flavorDir)) {
    throw new Error(`Flavor in ${flavorDir} must have an id matching its folder name`);
  }
  return flavor;
};

const copyDir = (from: string, to: string) => {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(source, target);
    else fs.copyFileSync(source, target);
  }
};

// Skills shipped with the flavour are replaced on every launch so updates roll
// out; skills the user created themselves (no marker file) are left alone.
const syncSkills = (bundleSkills: string, targetSkills: string) => {
  fs.mkdirSync(targetSkills, { recursive: true });
  const shipped = fs.existsSync(bundleSkills)
    ? fs
        .readdirSync(bundleSkills, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [];

  for (const entry of fs.readdirSync(targetSkills, { withFileTypes: true })) {
    const dir = path.join(targetSkills, entry.name);
    if (
      entry.isDirectory() &&
      fs.existsSync(path.join(dir, MANAGED_MARKER)) &&
      !shipped.includes(entry.name)
    ) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  for (const name of shipped) {
    const target = path.join(targetSkills, name);
    const existing = fs.existsSync(target);
    if (existing && !fs.existsSync(path.join(target, MANAGED_MARKER))) continue;
    fs.rmSync(target, { recursive: true, force: true });
    copyDir(path.join(bundleSkills, name), target);
    fs.writeFileSync(path.join(target, MANAGED_MARKER), '');
  }
};

// config.yaml is only written on first run, as JSON (valid YAML), so settings
// the user changes later are never overwritten.
const seedConfig = (flavor: Flavor, configDir: string) => {
  const configFile = path.join(configDir, 'config.yaml');
  if (fs.existsSync(configFile)) return;
  const extensions = Object.fromEntries(
    Object.entries(flavor.extensions ?? {}).map(([id, extension]) => [
      id,
      { name: id, type: 'builtin', bundled: true, timeout: 300, ...extension },
    ])
  );
  fs.writeFileSync(configFile, JSON.stringify({ extensions }, null, 2) + '\n');
};

const syncPrompt = (flavorDir: string, configDir: string) => {
  const source = path.join(flavorDir, 'system.md');
  const promptsDir = path.join(configDir, 'prompts');
  const target = path.join(promptsDir, 'system.md');
  const marker = path.join(promptsDir, `system.md${MANAGED_MARKER}`);
  if (!fs.existsSync(source)) {
    if (fs.existsSync(marker)) {
      fs.rmSync(target, { force: true });
      fs.rmSync(marker, { force: true });
    }
    return;
  }
  if (fs.existsSync(target) && !fs.existsSync(marker)) return;
  fs.mkdirSync(promptsDir, { recursive: true });
  fs.copyFileSync(source, target);
  fs.writeFileSync(marker, '');
};

export const applyFlavor = (
  bundleDir: string,
  dataRoot: string,
  env: Record<string, string | undefined>
): AppliedFlavor | null => {
  const id = resolveFlavorId(bundleDir, env);
  if (!id) return null;
  if (!FLAVOR_ID.test(id)) throw new Error(`Invalid flavor id "${id}"`);

  const flavorDir = path.join(bundleDir, id);
  const flavor = readFlavor(flavorDir);
  if (!flavor) throw new Error(`Flavor "${id}" not found in ${bundleDir}`);

  const pathRoot = env.GOOSE_PATH_ROOT || path.join(dataRoot, 'flavors', flavor.id);
  const configDir = path.join(pathRoot, 'config');
  fs.mkdirSync(configDir, { recursive: true });

  syncSkills(path.join(flavorDir, 'skills'), path.join(configDir, 'skills'));
  syncPrompt(flavorDir, configDir);
  seedConfig(flavor, configDir);

  env.GOOSE_PATH_ROOT = pathRoot;
  for (const [key, value] of Object.entries(flavor.env ?? {})) {
    if (env[key] === undefined) env[key] = value;
  }

  return { flavor, pathRoot };
};
