import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';
import './design-v2.css';
import './features/groups/groups.css';
import './mobile.css';
import './member.css';
import './features/map/map.css';
import './hover.css'; // 마지막에 둬서 마우스 올림 모양이 앞의 규칙보다 우선

createRoot(document.getElementById('root')).render(<App />);
