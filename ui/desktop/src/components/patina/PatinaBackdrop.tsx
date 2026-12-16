import { useEffect, useState } from 'react';
import { useTheme } from '../../contexts/ThemeContext';
import { themes } from '../../theme/theme-tokens';
import { PatinaLiving } from './PatinaLiving';

export const WORKING_EVENT = 'goose:working';

export const announceWorking = (working: boolean) =>
  window.dispatchEvent(new CustomEvent<boolean>(WORKING_EVENT, { detail: working }));

export function PatinaBackdrop() {
  const { resolvedThemeId } = useTheme();
  const theme = themes[resolvedThemeId];
  const [working, setWorking] = useState(false);

  useEffect(() => {
    const onWorking = (event: Event) => setWorking((event as CustomEvent<boolean>).detail);
    window.addEventListener(WORKING_EVENT, onWorking);
    return () => window.removeEventListener(WORKING_EVENT, onWorking);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme.living) root.dataset.living = '';
    else delete root.dataset.living;
    return () => {
      delete root.dataset.living;
    };
  }, [theme.living]);

  if (!theme.living) return null;
  return <PatinaLiving colors={theme.living} paper={theme.variant === 'light'} working={working} />;
}
