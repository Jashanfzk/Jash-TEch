const Product = require('../models/product');
const Service = require('../models/service');
const Order = require('../models/order');
const RepairBooking = require('../models/repairBooking');
const { storeNow } = require('../utils/storeTime');
const { createCrudService } = require('./crud.service');

// "Low stock" compares two fields of the same document, so it needs $expr
const LOW_STOCK = { $expr: { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$lowStockThreshold'] }] } };

function stockFilter(stock) {
  if (stock === 'in') return { stock: { $gt: 0 } };
  if (stock === 'out') return { stock: { $lte: 0 } };
  if (stock === 'low') return { ...LOW_STOCK };
  return {};
}

const products = createCrudService(Product, {
  label: 'product',
  searchFields: ['name', 'description', 'category'],
  filterFields: ['category'],
  buildFilter: ({ stock }) => stockFilter(stock),
});

const services = createCrudService(Service, {
  label: 'service',
  searchFields: ['title', 'details'],
  filterFields: ['active'],
});

const startOfToday = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};

// Numbers for the admin Overview page, computed in MongoDB with aggregation pipelines
async function getStats() {
  const today = storeNow().date;
  const [productTotals, serviceTotals, orderTotals, categories, lowStock, recentOrders, repairsToday, repairsUpcoming] = await Promise.all([
    Product.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          inStock: { $sum: { $cond: [{ $gt: ['$stock', 0] }, 1, 0] } },
          lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$lowStockThreshold'] }] }, 1, 0] } },
          units: { $sum: '$stock' },
          inventoryValue: { $sum: { $multiply: ['$price', '$stock'] } },
          averagePrice: { $avg: '$price' },
        },
      },
    ]),
    Service.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ['$active', false] }, 0, 1] } },
          averagePrice: { $avg: '$price' },
        },
      },
    ]),
    Order.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          revenue: { $sum: '$total' },
          revenueToday: { $sum: { $cond: [{ $gte: ['$createdAt', startOfToday()] }, '$total', 0] } },
          ordersToday: { $sum: { $cond: [{ $gte: ['$createdAt', startOfToday()] }, 1, 0] } },
          open: { $sum: { $cond: [{ $in: ['$status', ['paid', 'ready']] }, 1, 0] } },
        },
      },
    ]),
    Product.aggregate([
      { $group: { _id: { $ifNull: ['$category', 'Uncategorized'] }, count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 5 },
      { $project: { _id: 0, category: '$_id', count: 1 } },
    ]),
    Product.find({ $or: [{ stock: { $lte: 0 } }, LOW_STOCK] })
      .sort({ stock: 1, name: 1 }).limit(6).select('name stock lowStockThreshold').lean(),
    Order.find().sort({ createdAt: -1 }).limit(5).select('orderNumber customer.name total status createdAt').lean(),
    RepairBooking.countDocuments({ 'slot.date': today, status: { $ne: 'cancelled' } }),
    RepairBooking.countDocuments({ 'slot.date': { $gte: today }, status: { $nin: ['collected', 'cancelled'] } }),
  ]);

  const p = productTotals[0] ?? { total: 0, inStock: 0, lowStock: 0, units: 0, inventoryValue: 0, averagePrice: 0 };
  const s = serviceTotals[0] ?? { total: 0, active: 0, averagePrice: 0 };
  const o = orderTotals[0] ?? { orders: 0, revenue: 0, revenueToday: 0, ordersToday: 0, open: 0 };
  return {
    products: {
      total: p.total,
      inStock: p.inStock,
      lowStock: p.lowStock,
      outOfStock: p.total - p.inStock,
      units: p.units,
      inventoryValue: p.inventoryValue,
      averagePrice: p.averagePrice ?? 0,
    },
    services: { total: s.total, active: s.active, inactive: s.total - s.active, averagePrice: s.averagePrice ?? 0 },
    orders: { total: o.orders, open: o.open, today: o.ordersToday, revenue: o.revenue, revenueToday: o.revenueToday },
    repairs: { today: repairsToday, upcoming: repairsUpcoming },
    topCategories: categories,
    lowStock,
    recentOrders,
  };
}

module.exports = { products, services, getStats, stockFilter };
