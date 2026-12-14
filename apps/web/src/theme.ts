/** Temas del sistema de diseño (docs/PLANIFICACION.md §14.3). */
export const THEMES = ['noche', 'campo'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_LABELS: Readonly<Record<Theme, string>> = {
  noche: 'Turno noche',
  campo: 'Campo',
};

const STORAGE_KEY = 'sto.tema';

/** La preferencia es solo una comodidad de este navegador: si no se puede leer, se usa la de noche. */
export function readTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'campo' ? 'campo' : 'noche';
  } catch {
    return 'noche';
  }
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Sin almacenamiento disponible: el tema dura lo que dure la página.
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset['theme'] = theme;
}
