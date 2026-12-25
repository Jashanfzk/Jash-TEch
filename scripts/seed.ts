// Fills an EMPTY database with demo products and services so the shop has something to show.
// Usage: npm run seed   (does nothing if products or services already exist)
const mongoose = require('mongoose');
const env = require('../src/config/env');
const Product = require('../src/models/product');
const Service = require('../src/models/service');

// Images live in client/public/products and are served by the app at /products/...
const img = (name) => `/products/${name}.svg`;

// Listed oldest -> newest, so the last ones show first under "New arrivals"
const products = [
  { name: 'Braided USB-C Cable (2 m)', category: 'Chargers & Cables', price: 14.99, stock: 120, imageUrl: img('usb-c-cable'), description: 'Durable nylon-braided cable with reinforced connectors. Supports 100W fast charging and 480 Mbps data.' },
  { name: 'Tempered Glass Screen Protector (2-pack)', category: 'Phone Cases', price: 19.99, stock: 80, imageUrl: img('screen-protector'), description: '9H-hardness glass with an oleophobic coating. Includes an alignment frame for a bubble-free install.' },
  { name: '10,000 mAh Power Bank', category: 'Chargers & Cables', price: 34.99, stock: 0, imageUrl: img('power-bank'), description: 'Slim power bank with 20W USB-C in/out. Charges most phones twice and fits in a jacket pocket.' },
  { name: 'Smart LED Bulb', category: 'Smart Home', price: 16.99, stock: 26, imageUrl: img('smart-bulb'), description: '16 million colours and tunable white. Schedules, scenes and voice control with Alexa and Google Home.' },
  { name: 'Rugged Armor Case', category: 'Phone Cases', price: 24.99, stock: 4, imageUrl: img('rugged-armor-case'), description: 'Military-grade drop protection with air-cushioned corners and a raised camera lip.' },
  { name: '65W USB-C Fast Charger', category: 'Chargers & Cables', price: 39.99, stock: 40, imageUrl: img('usb-c-charger'), description: 'Compact GaN charger that powers phones, tablets and most laptops from a single port.' },
  { name: 'Smart Wi-Fi Plug (2-pack)', category: 'Smart Home', price: 27.99, stock: 18, imageUrl: img('smart-plug'), description: 'Turn lamps and appliances on from anywhere, set timers and track energy use. No hub needed.' },
  { name: 'Clear MagSafe Phone Case', category: 'Phone Cases', price: 29.99, stock: 35, imageUrl: img('clear-magsafe-case'), description: 'Crystal-clear, anti-yellowing case with built-in magnets for MagSafe chargers and wallets.' },
  { name: '15W Wireless Charging Pad', category: 'Chargers & Cables', price: 29.99, stock: 25, imageUrl: img('wireless-charging-pad'), description: 'Drop your phone on and go. Works through most cases, with a soft status light that won\'t keep you up.' },
  { name: 'Wireless Ergonomic Mouse', category: 'Computer Accessories', price: 34.99, stock: 30, imageUrl: img('ergonomic-mouse'), description: 'Quiet clicks, a sculpted grip and Bluetooth + USB receiver. Up to 70 days per charge.' },
  { name: 'Portable Bluetooth Speaker', category: 'Audio', price: 59.99, stock: 22, imageUrl: img('bluetooth-speaker'), description: 'Waterproof (IP67) speaker with deep bass, 360° sound and 12 hours of playtime.' },
  { name: '7-in-1 USB-C Hub', category: 'Computer Accessories', price: 44.99, stock: 2, imageUrl: img('usb-c-hub'), description: '4K HDMI, two USB-A, SD and microSD readers, plus 100W pass-through charging for your laptop.' },
  { name: 'Indoor Security Camera', category: 'Smart Home', price: 49.99, stock: 9, imageUrl: img('security-camera'), description: '2K video, night vision and two-way audio. Get motion alerts on your phone.' },
  { name: 'Wireless Game Controller', category: 'Gaming', price: 64.99, stock: 16, imageUrl: img('game-controller'), description: 'Low-latency controller for PC, Android and iOS with textured grips and a 40-hour battery.' },
  { name: 'Fitness Tracker Watch', category: 'Wearables', price: 99.99, stock: 7, imageUrl: img('fitness-watch'), description: 'Heart rate, sleep and step tracking, built-in GPS and a 7-day battery.' },
  { name: 'Compact Mechanical Keyboard', category: 'Computer Accessories', price: 89.99, stock: 12, imageUrl: img('mechanical-keyboard'), description: '75% layout with hot-swappable tactile switches, white backlight and USB-C or Bluetooth.' },
  { name: 'True Wireless Earbuds', category: 'Audio', price: 79.99, stock: 3, imageUrl: img('true-wireless-earbuds'), description: 'Active noise cancelling earbuds with a pocket-size charging case and 24 hours total battery.' },
  { name: 'Wireless Noise-Cancelling Headphones', category: 'Audio', price: 189.99, stock: 14, imageUrl: img('wireless-headphones'), description: 'Over-ear headphones with adaptive noise cancelling, plush memory-foam cushions and 30-hour battery life.' },
].map((product, index) => ({ ...product, createdAt: new Date(Date.now() - (17 - index) * 60 * 60 * 1000) }));

const services = [
  { title: 'Screen Replacement', duration: 60, price: 129, details: 'Cracked or unresponsive screen replaced with a high-quality part. 90-day warranty.' },
  { title: 'Battery Replacement', duration: 45, price: 89, details: 'Restore all-day battery life for phones and tablets.' },
  { title: 'Charging Port Repair', duration: 60, price: 79, details: 'Fix loose or non-charging ports.' },
  { title: 'Water Damage Diagnostic', duration: 30, price: 49, details: 'Full inspection and cleaning; cost credited toward any repair.' },
  { title: 'Data Transfer & Setup', duration: 30, price: 39, details: 'Move photos, contacts and apps to your new device.' },
  { title: 'Laptop Tune-Up', duration: 90, price: 99, details: 'Clean install of updates, malware scan, fan cleaning and a battery health check.' },
];

async function main() {
  await mongoose.connect(env.MONGO_URI);
  const [productCount, serviceCount] = await Promise.all([Product.estimatedDocumentCount(), Service.estimatedDocumentCount()]);

  if (productCount === 0) {
    await Product.insertMany(products);
    console.log(`Added ${products.length} demo products.`);
  } else {
    console.log(`Skipped products: ${productCount} already exist.`);
  }
  if (serviceCount === 0) {
    await Service.insertMany(services);
    console.log(`Added ${services.length} demo services.`);
  } else {
    console.log(`Skipped services: ${serviceCount} already exist.`);
  }

  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
