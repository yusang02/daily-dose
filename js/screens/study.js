import { sessionHome } from './common.js';

// Stub until its task: the run routes fall back to the home list.
export const render = (root) => sessionHome(root, { mode: 'study' });
