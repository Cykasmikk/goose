// What a flavour changes in the interface: which sidebar items appear and in what
// order, what they are called, which settings sections are reachable, and which
// models users may pick along with what each model can do. Admins edit this in
// the flavour's flavor.json under "ui"; it reaches the renderer through appConfig.

export interface ModelCapability {
  provider: string;
  model: string;
  label?: string;
  tools?: boolean;
  vision?: boolean;
  browser?: boolean;
}

export interface FlavorUi {
  navigation?: {
    items?: string[];
    labels?: Record<string, string>;
  };
  settings?: {
    hiddenSections?: string[];
  };
  lockModel?: boolean;
  models?: ModelCapability[];
}

export const SETTINGS_SECTIONS = [
  'models',
  'local-inference',
  'chat',
  'sharing',
  'prompts',
  'keyboard',
  'auth',
  'app',
] as const;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

const isStringRecord = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((entry) => typeof entry === 'string');

const parseModel = (value: unknown): ModelCapability | null => {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.provider !== 'string' || typeof candidate.model !== 'string') return null;
  return {
    provider: candidate.provider,
    model: candidate.model,
    label: typeof candidate.label === 'string' ? candidate.label : undefined,
    tools: candidate.tools === true,
    vision: candidate.vision === true,
    browser: candidate.browser === true,
  };
};

// flavor.json is admin authored but still untrusted input to the renderer, so
// anything malformed is dropped instead of breaking the sidebar.
export const parseFlavorUi = (value: unknown): FlavorUi => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const ui: FlavorUi = {};

  const navigation = raw.navigation as Record<string, unknown> | undefined;
  if (navigation && typeof navigation === 'object') {
    ui.navigation = {
      items: isStringArray(navigation.items) ? navigation.items : undefined,
      labels: isStringRecord(navigation.labels) ? navigation.labels : undefined,
    };
  }

  const settings = raw.settings as Record<string, unknown> | undefined;
  if (settings && typeof settings === 'object' && isStringArray(settings.hiddenSections)) {
    ui.settings = { hiddenSections: settings.hiddenSections };
  }

  if (raw.lockModel === true) ui.lockModel = true;

  if (Array.isArray(raw.models)) {
    ui.models = raw.models.map(parseModel).filter((model): model is ModelCapability => !!model);
  }

  return ui;
};

export const getFlavorUi = (): FlavorUi =>
  typeof window === 'undefined' || !window.appConfig
    ? {}
    : parseFlavorUi(window.appConfig.get('GOOSE_FLAVOR_UI'));

export const arrangeNavItems = <T extends { id: string }>(
  items: T[],
  defaultIds: string[],
  ui: FlavorUi
): T[] => {
  const order = ui.navigation?.items ?? defaultIds;
  return order
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is T => !!item);
};

export const navLabelOverride = (id: string, ui: FlavorUi): string | undefined =>
  ui.navigation?.labels?.[id];

export const isSettingsSectionVisible = (section: string, ui: FlavorUi): boolean =>
  !ui.settings?.hiddenSections?.includes(section);

export const modelCapability = (
  provider: string | null | undefined,
  model: string | null | undefined,
  ui: FlavorUi
): ModelCapability | undefined =>
  ui.models?.find((entry) => entry.provider === provider && entry.model === model);

// Browser driving needs a model that can call tools and read screenshots. When a
// flavour lists its models, only those marked browser-capable get it; without a
// list, the decision is left to the provider as upstream does.
export const canDriveBrowser = (
  provider: string | null | undefined,
  model: string | null | undefined,
  ui: FlavorUi
): boolean => {
  if (!ui.models || ui.models.length === 0) return true;
  return modelCapability(provider, model, ui)?.browser === true;
};
