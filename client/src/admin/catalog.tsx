// Everything that differs between Products and Services, so one Manager page can show both
import { money } from '../format';

const dash = (value) => value || '—';

export const catalog = {
  products: {
    label: 'product',
    title: 'Products',
    nameKey: 'name',
    empty: { name: '', price: '', stock: '', lowStockThreshold: 5, category: '', imageUrl: '', description: '' },
    fields: [
      { key: 'name', label: 'Name', required: true },
      { key: 'price', label: 'Price ($)', type: 'number', step: '0.01', required: true },
      { key: 'stock', label: 'Units in stock', type: 'number', step: '1', required: true },
      { key: 'lowStockThreshold', label: 'Low stock alert at', type: 'number', step: '1' },
      { key: 'category', label: 'Category' },
      { key: 'imageUrl', label: 'Image URL (https://… or /products/…)', placeholder: 'Optional' },
      { key: 'description', label: 'Description', wide: true },
    ],
    columns: [
      { label: 'Name', render: (p) => <strong>{p.name}</strong> },
      { label: 'Category', render: (p) => dash(p.category) },
      { label: 'Price', render: (p) => money(p.price) },
      { label: 'Stock', render: (p) => p.stock ?? 0 },
    ],
    status: (p) => {
      const stock = p.stock ?? 0;
      if (stock <= 0) return ['Out of stock', ''];
      if (stock <= (p.lowStockThreshold ?? 5)) return ['Low stock', 'warn'];
      return ['In stock', 'good'];
    },
    filter: { key: 'stock', label: 'Stock', options: [['', 'All stock levels'], ['in', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock']] },
    sorts: [['-createdAt', 'Newest'], ['createdAt', 'Oldest'], ['name', 'Name A–Z'], ['-name', 'Name Z–A'], ['price', 'Price: low to high'], ['-price', 'Price: high to low'], ['stock', 'Stock: lowest first'], ['-stock', 'Stock: highest first']],
  },
  services: {
    label: 'service',
    title: 'Services',
    nameKey: 'title',
    empty: { title: '', details: '', duration: '', price: '', active: true },
    fields: [
      { key: 'title', label: 'Title', required: true },
      { key: 'price', label: 'Price ($)', type: 'number', step: '0.01', required: true },
      { key: 'duration', label: 'Duration (minutes)', type: 'number', step: '1', nullable: true },
      { key: 'details', label: 'Details', wide: true },
    ],
    columns: [
      { label: 'Title', render: (s) => <strong>{s.title}</strong> },
      { label: 'Details', render: (s) => dash(s.details) },
      { label: 'Duration', render: (s) => (s.duration ? `${s.duration} min` : '—') },
      { label: 'Price', render: (s) => money(s.price) },
    ],
    status: (s) => (s.active !== false ? ['Active', 'good'] : ['Inactive', '']),
    toggle: { key: 'active', label: 'Active (shown in the store)' },
    filter: { key: 'active', label: 'Status', options: [['', 'All statuses'], ['true', 'Active'], ['false', 'Inactive']] },
    sorts: [['-createdAt', 'Newest'], ['createdAt', 'Oldest'], ['title', 'Title A–Z'], ['-title', 'Title Z–A'], ['price', 'Price: low to high'], ['-price', 'Price: high to low'], ['duration', 'Shortest'], ['-duration', 'Longest']],
  },
};

// Form strings -> API types. Empty optional numbers are left out, or sent as null
// for fields that can be cleared (like a service's duration).
export function toPayload(config, form) {
  const payload = { ...form };
  for (const field of config.fields) {
    if (field.type !== 'number') continue;
    if (form[field.key] === '' || form[field.key] === null) {
      if (field.nullable) payload[field.key] = null;
      else delete payload[field.key];
    } else {
      payload[field.key] = Number(form[field.key]);
    }
  }
  return payload;
}
