// Placeholder until the looks are built: nothing is offered, so the shops don't show it.
import { LOOKS_FOR_SALE } from './custom-options.js';
export function dressUp() {}
export const unavailable = () => Object.fromEntries(Object.entries(LOOKS_FOR_SALE).map(([slot, { options }]) => [slot, options.map(o => o.id)]));
