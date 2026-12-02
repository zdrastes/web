import { expect, test } from 'vitest';
import {
  initialView,
  selectTasks,
  type Task,
} from '../src/pages/portal-tasks/tasks';

const task = (executor: string, open: boolean): Task => ({
  executor,
  open,
  id: 'TEST',
  cache_key: executor,
  title: 'Test',
  status: 'Новая',
  labels: [],
  created_at: null,
  executor_name: executor,
});

test('project, today and team use their existing visibility rules', () => {
  const rows = [task('me', true), task('me', false), task('other', true)];
  expect(selectTasks(rows, 'project', 'me')).toEqual(rows);
  expect(selectTasks(rows, 'today', 'me')).toEqual(rows.slice(0, 1));
  expect(selectTasks(rows, 'team', 'me')).toEqual(rows.slice(0, 2));
  expect(initialView('?view=today')).toBe('today');
  expect(initialView('?view=unknown')).toBe('project');
});
