import { defineStore } from 'pinia';

export const useFoundationStore = defineStore('foundation', {
  state: () => ({ confirmed: false }),
  actions: {
    confirm() {
      this.confirmed = true;
    },
  },
});
