import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect } from 'storybook/test';
import { PortalSectionCard } from '../src/shared/ui/portal';
import { sectionCards } from '../src/pages/portal-home';
import { withPortalTheme } from './with-portal-theme';

const meta = {
  title: 'UI/Portal section card',
  component: PortalSectionCard,
  tags: ['autodocs'],
  decorators: [withPortalTheme],
  parameters: { layout: 'padded' },
  args: sectionCards[0],
  argTypes: {
    variant: { control: 'select', options: ['analytics', 'tasks', 'employee'] },
  },
} satisfies Meta<typeof PortalSectionCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Analytics: Story = {};
export const Tasks: Story = { args: sectionCards[1] };
export const Employee: Story = { args: sectionCards[2] };
export const LongContent: Story = {
  args: {
    title: 'Пространство сотрудника и рабочие графики команды',
    description:
      'Просмотр смен, отпусков и графика отчётов сотрудника на выбранную неделю.',
  },
};
export const KeyboardFocus: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getByRole('link')).toHaveFocus();
  },
};
export const Hover: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Наведите указатель на карточку, чтобы увидеть исходные тень и смещение.',
      },
    },
  },
};
