import React from 'react';
import { Moon, Palette, Sliders, Sparkles, Sun } from 'lucide-react';
import { Button } from '../ui/button';
import { useTheme, type ThemePreference } from '../../contexts/ThemeContext';
import { defineMessages, useIntl } from '../../i18n';
import { patinaThemeIds, themes } from '../../theme/theme-tokens';

const i18n = defineMessages({
  theme: {
    id: 'themeSelector.theme',
    defaultMessage: 'Theme',
  },
  patina: {
    id: 'themeSelector.patina',
    defaultMessage: 'Patina',
  },
  light: {
    id: 'themeSelector.light',
    defaultMessage: 'Light',
  },
  dark: {
    id: 'themeSelector.dark',
    defaultMessage: 'Dark',
  },
  aura: {
    id: 'themeSelector.aura',
    defaultMessage: 'Aura',
  },
  system: {
    id: 'themeSelector.system',
    defaultMessage: 'System',
  },
});

interface ThemeSelectorProps {
  className: string;
  hideTitle: boolean;
  horizontal: boolean;
}

const buttonClass = (selected: boolean) =>
  `flex items-center justify-center gap-1 p-2 rounded-md border transition-colors text-xs ${
    selected
      ? 'bg-background-inverse text-text-inverse border-text-inverse hover:!bg-background-inverse hover:!text-text-inverse'
      : 'border-border-primary hover:!bg-background-secondary text-text-secondary hover:text-text-primary'
  }`;

const ThemeSelector: React.FC<ThemeSelectorProps> = ({ className, hideTitle, horizontal }) => {
  const intl = useIntl();
  const { userThemePreference, setUserThemePreference } = useTheme();

  const builtins: { id: ThemePreference; label: string; icon: React.ReactNode }[] = [
    { id: 'light', label: intl.formatMessage(i18n.light), icon: <Sun className="h-3 w-3" /> },
    { id: 'dark', label: intl.formatMessage(i18n.dark), icon: <Moon className="h-3 w-3" /> },
    { id: 'aura', label: intl.formatMessage(i18n.aura), icon: <Sparkles className="h-3 w-3" /> },
    { id: 'system', label: intl.formatMessage(i18n.system), icon: <Sliders className="h-3 w-3" /> },
  ];

  return (
    <div className={`${!horizontal ? 'px-1 py-2 space-y-2' : ''} ${className}`}>
      {!hideTitle && (
        <div className="text-xs text-text-primary px-3">{intl.formatMessage(i18n.theme)}</div>
      )}

      <div className={`${!horizontal ? 'px-3' : ''} space-y-1`}>
        <div className="flex items-center gap-1 text-xs text-text-secondary">
          <Palette className="h-3 w-3" />
          <span>{intl.formatMessage(i18n.patina)}</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {patinaThemeIds.map((id) => {
            const living = themes[id].living;
            return (
              <Button
                key={id}
                data-testid={`${id}-theme-button`}
                onClick={() => setUserThemePreference(id)}
                className={`${buttonClass(userThemePreference === id)} !justify-start`}
                variant="ghost"
                size="sm"
              >
                <span
                  aria-hidden
                  className="h-3 w-3 shrink-0 rounded-xs border border-border-primary"
                  style={{
                    background: living
                      ? `linear-gradient(135deg, ${living.ground} 50%, ${living.glass} 50%)`
                      : undefined,
                  }}
                />
                <span className="truncate">{themes[id].name?.replace(/^Patina /, '')}</span>
              </Button>
            );
          })}
        </div>
      </div>

      <div
        className={`${horizontal ? 'flex' : 'grid grid-cols-4'} gap-1 ${!horizontal ? 'px-3' : ''}`}
      >
        {builtins.map(({ id, label, icon }) => (
          <Button
            key={id}
            data-testid={`${id === 'system' ? 'system' : id}-mode-button`}
            onClick={() => setUserThemePreference(id)}
            className={buttonClass(userThemePreference === id)}
            variant="ghost"
            size="sm"
          >
            {icon}
            <span>{label}</span>
          </Button>
        ))}
      </div>
    </div>
  );
};

export default ThemeSelector;
