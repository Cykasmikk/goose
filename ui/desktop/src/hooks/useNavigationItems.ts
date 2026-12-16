import {
  AppWindow,
  Clock,
  FileText,
  History,
  MessageSquarePlus,
  NotebookPen,
  Puzzle,
  Settings,
  UsersRound,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { IntlShape, MessageDescriptor } from 'react-intl';
import { defineMessages } from '../i18n';
import { getFlavorUi, navLabelOverride } from '../flavorUi';

export interface NavItem {
  id: string;
  path: string;
  label: string;
  icon: LucideIcon;
}

/** Top-level nav items (excluding Settings which is pinned to the bottom). */
export const NAV_ITEMS: NavItem[] = [
  { id: 'home', path: '/', label: 'New Chat', icon: MessageSquarePlus },
  { id: 'personas', path: '/personas', label: 'Personas', icon: UsersRound },
  { id: 'reports', path: '/reports', label: 'Reports', icon: NotebookPen },
  { id: 'recipes', path: '/recipes', label: 'Recipes', icon: FileText },
  { id: 'skills', path: '/skills', label: 'Skills', icon: Zap },
  { id: 'apps', path: '/apps', label: 'Apps', icon: AppWindow },
  { id: 'scheduler', path: '/schedules', label: 'Scheduler', icon: Clock },
  { id: 'extensions', path: '/extensions', label: 'Extensions', icon: Puzzle },
  { id: 'sessions', path: '/sessions', label: 'Session History', icon: History },
];

/** Items shown when the active flavour does not choose its own sidebar. */
export const DEFAULT_NAV_ITEM_IDS = [
  'home',
  'recipes',
  'skills',
  'apps',
  'scheduler',
  'extensions',
  'sessions',
];

/** Settings is rendered separately, pinned to the bottom of the sidebar. */
export const SETTINGS_NAV_ITEM: NavItem = {
  id: 'settings',
  path: '/settings',
  label: 'Settings',
  icon: Settings,
};

// Translation descriptors for nav labels. Kept here next to NAV_ITEMS so the two
// stay in sync.
const navItemMessages = defineMessages({
  home: {
    id: 'navigation.itemHome',
    defaultMessage: 'New Chat',
  },
  personas: {
    id: 'navigation.itemPersonas',
    defaultMessage: 'Personas',
  },
  reports: {
    id: 'navigation.itemReports',
    defaultMessage: 'Reports',
  },
  recipes: {
    id: 'navigation.itemRecipes',
    defaultMessage: 'Recipes',
  },
  skills: {
    id: 'navigation.itemSkills',
    defaultMessage: 'Skills',
  },
  apps: {
    id: 'navigation.itemApps',
    defaultMessage: 'Apps',
  },
  scheduler: {
    id: 'navigation.itemScheduler',
    defaultMessage: 'Scheduler',
  },
  extensions: {
    id: 'navigation.itemExtensions',
    defaultMessage: 'Extensions',
  },
  sessions: {
    id: 'navigation.itemSessions',
    defaultMessage: 'Session History',
  },
  settings: {
    id: 'navigation.itemSettings',
    defaultMessage: 'Settings',
  },
});

const NAV_ITEM_MESSAGES: Record<string, MessageDescriptor> = navItemMessages;

/** Format a NavItem's label using the provided intl instance, falling back to `item.label`. */
export function getNavItemLabel(item: NavItem, intl: IntlShape): string {
  const override = navLabelOverride(item.id, getFlavorUi());
  if (override) return override;
  const descriptor = NAV_ITEM_MESSAGES[item.id];
  return descriptor ? intl.formatMessage(descriptor) : item.label;
}
