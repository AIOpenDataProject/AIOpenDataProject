import './tokens.css';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';
import './design-v2.css';
import './features/groups/groups.css';
import './mobile.css';
import './member.css';
import './features/map/map.css';
import './mintlify.css';

// iOS Safari는 user-scalable=no 를 무시하고 두 손가락으로 페이지를 확대한다.
// 페이지가 확대되면 고정 화면이라 되돌릴 수 없으므로 페이지 확대만 막는다 (카카오맵 자체 확대는 그대로 동작).
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

createRoot(document.getElementById('root')).render(<App />);
