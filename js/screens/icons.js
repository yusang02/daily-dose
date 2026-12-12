// Icons from Lucide (lucide-static 1.90.0), ISC License, Copyright (c) 2026 Lucide Icons and Contributors. https://lucide.dev
// Only the shapes are copied here so the app works offline with no dependency.
// To add one: copy the inner elements of node_modules/lucide-static/icons/<name>.svg.

export const ICON = {
  settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" /> <circle cx="12" cy="12" r="3" />', // settings
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z" />', // star
  speaker: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" /> <path d="M16 9a5 5 0 0 1 0 6" /> <path d="M19.364 18.364a9 9 0 0 0 0-12.728" />', // volume-2
  chevronLeft: '<path d="m15 18-6-6 6-6" />', // chevron-left
  chevronRight: '<path d="m9 18 6-6-6-6" />', // chevron-right
  chevronDown: '<path d="m6 9 6 6 6-6" />', // chevron-down
  study: '<path d="M12 5v16" /> <path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z" />', // book-open
  quiz: '<circle cx="12" cy="12" r="10" /> <path d="m16 9-5.5 5.5L8 12" />', // circle-check
  decks: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" /> <path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12" /> <path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17" />', // layers
  more: '<circle cx="12" cy="12" r="1" /> <circle cx="19" cy="12" r="1" /> <circle cx="5" cy="12" r="1" />', // ellipsis
  minus: '<path d="M5 12h14" />', // minus
  plus: '<path d="M5 12h14" /> <path d="M12 5v14" />', // plus
  // drawn for this app (not Lucide): soft, round O and X for the quiz grade buttons; stroke width comes from --grade-stroke
  gradeO: '<circle cx="12" cy="12" r="7.25" />',
  gradeX: '<path d="M7.25 7.25 16.75 16.75" /> <path d="M16.75 7.25 7.25 16.75" />',
  // drawn for this app: round, thick question mark for the quiz home badge
  ask: '<path d="M8.75 9.25a3.25 3.25 0 1 1 4.6 2.95c-.8.37-1.35 1.1-1.35 1.95v.35" /> <path d="M12 18.25h.01" />',
};

// Decorative by default: the button that holds the icon carries the accessible name.
export function icon(name, { filled = false } = {}) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON[name]}</svg>`;
}
