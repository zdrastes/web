import type { Decorator } from '@storybook/vue3-vite';

export const withPortalTheme: Decorator = () => ({
  template: '<div class="portal-theme" lang="ru"><story /></div>',
});
