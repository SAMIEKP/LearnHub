export const SETTINGS_STORAGE_KEY = 'learnhub-settings-preferences';

export const DEFAULT_SETTINGS = {
  theme: 'light',
  'larger-text': false,
  'high-contrast-colors': false,
  'reduced-motion': false,
  'dyslexia-friendly-font': false,
  'prefer-captions': true,
  'prefer-transcripts': true,
  'my-department': true,
  'my-class-form': true,
  'my-school': true,
  'my-reading-history': true,
  'my-likes-and-saved-items': true,
  'popular-resources': true,
  'default-library-view': 'grid',
  'default-sorting': 'recent',
  visibility: 'school',
};

export function settingKeyFromLabel(label) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
