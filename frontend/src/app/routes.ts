import type { RouteRecordRaw } from 'vue-router';
import FoundationProbe from './FoundationProbe.vue';

export const foundationRoutes: RouteRecordRaw[] = [
  { path: '/', name: 'foundation', component: FoundationProbe },
];
