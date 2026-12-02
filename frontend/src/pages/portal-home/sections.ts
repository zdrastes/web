import type { PortalSectionCard } from '../../shared/ui/portal';

export const sectionCards = [
  {
    variant: 'analytics',
    href: '/portal/analytics.html',
    title: 'Аналитика продуктов',
    description: 'Сводка по обращениям, динамика по продуктам и разбор причин.',
    action: 'Открыть аналитику',
  },
  {
    variant: 'tasks',
    href: '/portal/tasks.html',
    title: 'Задачи',
    description:
      'Задачи проекта, открытые задачи на сегодня и личные задачи команды.',
    action: 'Открыть задачи',
  },
  {
    variant: 'employee',
    href: '/portal/employee.html',
    title: 'Пространство сотрудника',
    description: 'Смены, отпуска и график отчётов.',
    action: 'Перейти в пространство',
  },
] as const satisfies readonly InstanceType<
  typeof PortalSectionCard
>['$props'][];
