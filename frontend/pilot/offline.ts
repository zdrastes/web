import { createApp } from 'vue';
import { ProductAnalytics } from '../src/pages/product-analytics';
import '../../app/static/css/dashboard.css';
import '../../docs/css/supporthub.css';

const source = document.querySelector<HTMLElement>('#ld-source-data');
if (!source?.textContent) throw new Error('В HTML нет данных отчёта');

createApp(ProductAnalytics, {
  offline: {
    data: JSON.parse(source.textContent),
    sourceName: source.dataset.sourceName || '',
    sourceSheet: source.dataset.sourceSheet || '',
  },
}).mount('#app');
