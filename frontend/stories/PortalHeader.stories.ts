import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { PortalHeader } from '../src/shared/ui/portal';
import { withPortalTheme } from './with-portal-theme';

const meta = {
  title: 'UI/Portal header',
  component: PortalHeader,
  tags: ['autodocs'],
  decorators: [withPortalTheme],
  args: { homeHref: '/portal/', title: 'Главная', subtitle: 'Рабочий портал' },
} satisfies Meta<typeof PortalHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
