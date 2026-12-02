import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { PortalHome } from '../src/pages/portal-home';

const meta = {
  title: 'Layout/Portal home',
  component: PortalHome,
} satisfies Meta<typeof PortalHome>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LegacyParity: Story = {};
