import { describe, expect, it } from 'vitest';
import {
  arrangeNavItems,
  canDriveBrowser,
  isSettingsSectionVisible,
  navLabelOverride,
  parseFlavorUi,
} from './flavorUi';
import office from './flavors/office/flavor.json';

const items = [{ id: 'home' }, { id: 'recipes' }, { id: 'skills' }, { id: 'personas' }];

describe('parseFlavorUi', () => {
  it('drops malformed sections instead of failing', () => {
    expect(parseFlavorUi(null)).toEqual({});
    expect(
      parseFlavorUi({
        navigation: { items: ['home', 3], labels: { recipes: 'Tasks' } },
        settings: { hiddenSections: 'models' },
        lockModel: 'yes',
        models: [{ provider: 'gw', model: 'm', browser: true }, { provider: 1 }],
      })
    ).toEqual({
      navigation: { items: undefined, labels: { recipes: 'Tasks' } },
      models: [
        {
          provider: 'gw',
          model: 'm',
          label: undefined,
          tools: false,
          vision: false,
          browser: true,
        },
      ],
    });
  });

  it('accepts the shipped Office flavour', () => {
    const ui = parseFlavorUi(office.ui);
    expect(ui.lockModel).toBe(true);
    expect(ui.navigation?.items).toContain('personas');
    expect(isSettingsSectionVisible('models', ui)).toBe(false);
    expect(isSettingsSectionVisible('auth', ui)).toBe(true);
  });
});

describe('arrangeNavItems', () => {
  it('uses the default order without a flavour choice', () => {
    expect(arrangeNavItems(items, ['home', 'recipes', 'skills'], {}).map((i) => i.id)).toEqual([
      'home',
      'recipes',
      'skills',
    ]);
  });

  it('follows the flavour order and skips unknown ids', () => {
    const ui = { navigation: { items: ['personas', 'home', 'nope'] } };
    expect(arrangeNavItems(items, ['home'], ui).map((i) => i.id)).toEqual(['personas', 'home']);
  });

  it('renames items', () => {
    expect(navLabelOverride('recipes', { navigation: { labels: { recipes: 'Tasks' } } })).toBe(
      'Tasks'
    );
    expect(navLabelOverride('skills', {})).toBeUndefined();
  });
});

describe('canDriveBrowser', () => {
  const ui = {
    models: [
      { provider: 'gw', model: 'vision-model', browser: true },
      { provider: 'gw', model: 'text-model', browser: false },
    ],
  };

  it('only allows listed browser-capable models when a list exists', () => {
    expect(canDriveBrowser('gw', 'vision-model', ui)).toBe(true);
    expect(canDriveBrowser('gw', 'text-model', ui)).toBe(false);
    expect(canDriveBrowser('gw', 'unlisted', ui)).toBe(false);
  });

  it('leaves the decision to the provider without a list', () => {
    expect(canDriveBrowser('gw', 'anything', {})).toBe(true);
  });
});
