import '@fontsource-variable/saira/standard.css';
import '@fontsource-variable/atkinson-hyperlegible-next/index.css';
import '@sto/ui/tokens.css';
import './styles/base.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { applyTheme, readTheme } from './theme.ts';

applyTheme(readTheme());

const container = document.getElementById('root');
if (!container) throw new Error('Falta el contenedor #root en index.html');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
