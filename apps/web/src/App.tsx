import { useCallback, useEffect, useState } from 'react';
import styles from './App.module.css';
import { THEMES, THEME_LABELS, applyTheme, readTheme, saveTheme, type Theme } from './theme.ts';

/**
 * Pantalla de la fase F0: confirma que el entorno local responde.
 * Sigue la lógica de sala de control: lo que funciona se ve en gris; solo la falla tiene color.
 */

type CheckState = 'comprobando' | 'ok' | 'falla' | 'desconocido';

interface EnvironmentStatus {
  api: CheckState;
  database: CheckState;
}

const CHECKING: EnvironmentStatus = { api: 'comprobando', database: 'comprobando' };

async function fetchStatus(signal: AbortSignal): Promise<EnvironmentStatus> {
  try {
    const response = await fetch('/api/health', {
      signal,
      headers: { accept: 'application/json' },
    });
    if (response.status !== 200 && response.status !== 503) {
      return { api: 'falla', database: 'desconocido' };
    }
    const body = (await response.json()) as { checks?: { database?: string } };
    return { api: 'ok', database: body.checks?.database === 'up' ? 'ok' : 'falla' };
  } catch (error) {
    if (signal.aborted) throw error;
    return { api: 'falla', database: 'desconocido' };
  }
}

const MESSAGES: Readonly<Record<'api' | 'database', Record<CheckState, string>>> = {
  api: {
    comprobando: 'Comprobando…',
    ok: 'En línea',
    falla: 'Sin respuesta. Ejecute pnpm dev y vuelva a comprobar.',
    desconocido: 'Sin datos',
  },
  database: {
    comprobando: 'Comprobando…',
    ok: 'Conectada',
    falla: 'Sin conexión. Ejecute pnpm db:up y vuelva a comprobar.',
    desconocido: 'Sin datos mientras la API no responda.',
  },
};

function StatusRow({
  label,
  state,
  message,
}: {
  label: string;
  state: CheckState;
  message: string;
}) {
  return (
    <div className={styles.row} data-state={state}>
      <dt className={styles.label}>
        <span className={styles.marker} aria-hidden="true" />
        {label}
      </dt>
      <dd className={styles.value}>{message}</dd>
    </div>
  );
}

function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>(readTheme);

  const choose = (next: Theme) => {
    setTheme(next);
    applyTheme(next);
    saveTheme(next);
  };

  return (
    <div className={styles.switch} role="group" aria-label="Tema de la interfaz">
      {THEMES.map((option) => (
        <button
          key={option}
          type="button"
          className={styles.switchOption}
          aria-pressed={theme === option}
          onClick={() => choose(option)}
        >
          {THEME_LABELS[option]}
        </button>
      ))}
    </div>
  );
}

export function App() {
  const [status, setStatus] = useState<EnvironmentStatus>(CHECKING);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchStatus(controller.signal).then(setStatus, () => undefined);
    return () => controller.abort();
  }, [attempt]);

  const checkAgain = useCallback(() => {
    setStatus(CHECKING);
    setAttempt((n) => n + 1);
  }, []);
  const isChecking = status.api === 'comprobando';

  return (
    <div className={styles.shell}>
      <header className={styles.bar}>
        <span className={styles.product}>STO Manager</span>
        <ThemeSwitch />
      </header>

      <main className={styles.main}>
        <h1 className={styles.title}>Fundaciones del proyecto</h1>
        <p className={styles.lead}>
          Esta pantalla confirma que la API y la base de datos responden en su equipo. Las vistas de
          trabajo llegan en las fases siguientes del plan.
        </p>

        <section className={styles.panel} aria-labelledby="estado-entorno">
          <h2 id="estado-entorno" className={styles.panelTitle}>
            Estado del entorno local
          </h2>
          <dl className={styles.list} aria-live="polite" aria-busy={isChecking}>
            <StatusRow label="API" state={status.api} message={MESSAGES.api[status.api]} />
            <StatusRow
              label="Base de datos"
              state={status.database}
              message={MESSAGES.database[status.database]}
            />
          </dl>
          <button
            type="button"
            className={styles.action}
            onClick={checkAgain}
            disabled={isChecking}
          >
            Comprobar de nuevo
          </button>
        </section>
      </main>
    </div>
  );
}
