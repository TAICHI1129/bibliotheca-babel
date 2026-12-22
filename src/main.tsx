import { createRoot } from 'react-dom/client';
import World from './World';
import UI from './UI';
import './style.css';

createRoot(document.getElementById('root')!).render(<><World /><UI /></>);
