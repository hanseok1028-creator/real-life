import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerServiceWorker } from './services/pwa';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/home.css';
import './styles/screens.css';
import './styles/game.css';
import './styles/hangout.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root not found');
}

// 프로덕션 빌드에서만 서비스 워커 등록 (로컬 dev 서버 캐시 방지)
if (import.meta.env.PROD) {
  registerServiceWorker();
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
