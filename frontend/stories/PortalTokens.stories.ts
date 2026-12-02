import type { Meta, StoryObj } from '@storybook/vue3-vite';
import PortalTokensExample from './PortalTokensExample.vue';
import { withPortalTheme } from './with-portal-theme';

const meta = {
  title: 'Foundation/Portal tokens',
  component: PortalTokensExample,
  decorators: [withPortalTheme],
  parameters: { layout: 'padded' },
} satisfies Meta<typeof PortalTokensExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Colors: Story = {};
