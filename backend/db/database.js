const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'zetstore.db');
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(dbPath);

// Production pragmas for concurrency and relational integrity
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL CHECK(price >= 0),
    stock INTEGER NOT NULL CHECK(stock >= 0),
    image TEXT NOT NULL,
    description TEXT NOT NULL,
    specs TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS cart_items (
    session_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id, product_id),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    order_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    status TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    postal_code TEXT NOT NULL,
    notes TEXT DEFAULT '',
    subtotal REAL NOT NULL,
    tax REAL NOT NULL,
    shipping REAL NOT NULL,
    total REAL NOT NULL,
    payment_status TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    unit_price REAL NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    line_total REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
  );
`);

const userColumns = new Set(
  db.prepare('PRAGMA table_info(users)').all().map((column) => column.name)
);
for (const [column, definition] of Object.entries({
  phone: "TEXT NOT NULL DEFAULT ''",
  address: "TEXT NOT NULL DEFAULT ''",
  city: "TEXT NOT NULL DEFAULT ''",
  state: "TEXT NOT NULL DEFAULT ''",
  postal_code: "TEXT NOT NULL DEFAULT ''",
})) {
  if (!userColumns.has(column)) {
    db.exec(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
  }
}

// Seed missing catalog entries so existing databases receive new products too.
const seedProducts = [
  {
    id: 'prod-001',
    name: 'Precision CNC Aluminum Enclosure',
    category: 'Enclosures',
    price: 4199,
    stock: 25,
    image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    description:
      'Anodized 6061-T6 aluminum enclosure engineered for IoT and embedded electronics. IP65 rated with CNC-machined mounting tolerances.',
    specs: {
      Material: '6061-T6 Aluminum',
      Finish: 'Matte Black Anodized',
      Rating: 'IP65 Weather Resistant',
      Dimensions: '150 x 100 x 50 mm',
    },
  },
  {
    id: 'prod-002',
    name: 'Digital Vernier Caliper (150mm)',
    category: 'Metrology',
    price: 2499,
    stock: 40,
    image: 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=800&q=80',
    description:
      'Hardened stainless steel digital caliper with high-contrast LCD display, zero-setting at any position, and instant mm/inch conversion.',
    specs: {
      Range: '0 - 150 mm (0 - 6 in)',
      Accuracy: '±0.02 mm',
      Material: 'Stainless Steel',
      Battery: 'LR44 Included',
    },
  },
  {
    id: 'prod-003',
    name: 'Industrial USB-C Soldering Station',
    category: 'Tools',
    price: 6199,
    stock: 15,
    image: 'https://images.unsplash.com/photo-1597733336794-12d05021d510?auto=format&fit=crop&w=800&q=80',
    description:
      'Compact 65W PD smart soldering iron station with rapid 8-second heat-up, PID temperature control, and OLED status readout.',
    specs: {
      Power: '65W USB-C PD',
      TempRange: '100°C - 450°C',
      Display: '0.91" OLED',
      Weight: '380g',
    },
  },
  {
    id: 'prod-004',
    name: 'Brushless DC Motor Controller (24V)',
    category: 'Electronics',
    price: 3199,
    stock: 30,
    image: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80',
    description:
      'High-efficiency BLDC motor driver supporting PWM speed control, over-current protection, and Hall sensor feedback.',
    specs: {
      Voltage: '12V - 36V DC',
      MaxCurrent: '15A Continuous',
      Control: 'PWM / Analog 0-5V',
      Protection: 'OCP, OTP, UVLO',
    },
  },
  {
    id: 'prod-005',
    name: 'Heavy-Duty Modular Tool Organizer',
    category: 'Storage',
    price: 2099,
    stock: 50,
    image: 'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?auto=format&fit=crop&w=800&q=80',
    description:
      'Impact-resistant polycarbonate case with 12 removable bins for fasteners, SMD components, and calibration tools.',
    specs: {
      Compartments: '12 Removable Bins',
      Material: 'Polycarbonate Lid',
      Latch: 'Heavy-Duty Metal',
      Dimensions: '380 x 300 x 85 mm',
    },
  },
  {
    id: 'prod-006',
    name: 'ESD-Safe Silicone Soldering Mat',
    category: 'Accessories',
    price: 1599,
    stock: 60,
    image: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=800&q=80',
    description:
      'Heat-resistant (up to 500°C) anti-static workbench mat with magnetic screw zones and integrated component trays.',
    specs: {
      HeatResistance: 'Up to 500°C',
      Size: '450 x 300 mm',
      Feature: 'Magnetic Screw Grid',
      Standard: 'ESD-Safe',
    },
  },
  {
    id: 'prod-007',
    name: 'Digital Bench Multimeter (6000 Counts)',
    category: 'Metrology',
    price: 3499,
    stock: 22,
    image: 'https://images.unsplash.com/photo-1581092160562-40aa08e78837?auto=format&fit=crop&w=800&q=80',
    description:
      'True-RMS digital multimeter for dependable voltage, current, resistance, and continuity measurements on the bench or in the field.',
    specs: {
      Display: '6000 Counts',
      Accuracy: 'True RMS',
      Functions: 'Voltage, Current, Resistance, Continuity',
      Safety: 'Overload Protection',
    },
  },
  {
    id: 'prod-008',
    name: 'Adjustable DC Bench Power Supply (30V, 10A)',
    category: 'Electronics',
    price: 8999,
    stock: 12,
    image: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80',
    description:
      'Reliable variable bench supply with constant-voltage and constant-current modes, clear output readouts, and short-circuit protection.',
    specs: {
      Output: '0 - 30V DC',
      Current: '0 - 10A',
      Modes: 'CV / CC',
      Protection: 'Overload and Short-Circuit',
    },
  },
  {
    id: 'prod-009',
    name: 'Precision Torque Screwdriver Set',
    category: 'Tools',
    price: 2799,
    stock: 28,
    image: 'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?auto=format&fit=crop&w=800&q=80',
    description:
      'Calibrated adjustable torque driver with interchangeable bits for repeatable assembly of delicate electronics and instrument panels.',
    specs: {
      Range: '0.1 - 1.2 Nm',
      Accuracy: '±6%',
      Bits: '10 Precision Bits',
      Case: 'Protective Carry Case',
    },
  },
  {
    id: 'prod-010',
    name: 'Compact PCB Inspection Microscope',
    category: 'Metrology',
    price: 12499,
    stock: 8,
    image: 'https://images.unsplash.com/photo-1581093458791-9d42e3c3a6e2?auto=format&fit=crop&w=800&q=80',
    description:
      'Adjustable LED-lit inspection microscope for close-up PCB rework, solder-joint checks, and detailed component inspection.',
    specs: {
      Magnification: 'Up to 100×',
      Lighting: 'Adjustable LED Ring',
      Focus: 'Manual Fine Focus',
      Use: 'PCB and Component Inspection',
    },
  },
  {
    id: 'prod-011',
    name: 'IP65 Polycarbonate Junction Box',
    category: 'Enclosures',
    price: 899,
    stock: 45,
    image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    description:
      'Durable weather-resistant enclosure for protecting sensors, wiring, and control modules in demanding workshop installations.',
    specs: {
      Material: 'UV-Stabilized Polycarbonate',
      Rating: 'IP65',
      Dimensions: '200 x 120 x 75 mm',
      Mounting: 'Wall-Mount Ready',
    },
  },
  {
    id: 'prod-012',
    name: 'Modular Soldering Fume Extractor',
    category: 'Accessories',
    price: 5299,
    stock: 14,
    image: 'https://images.unsplash.com/photo-1597733336794-12d05021d510?auto=format&fit=crop&w=800&q=80',
    description:
      'Compact bench-top extraction unit with replaceable activated-carbon filtration to help keep soldering workspaces comfortable.',
    specs: {
      Filter: 'Activated Carbon',
      Fan: 'Variable Speed',
      Use: 'Bench-Top Soldering',
      Power: '100 - 240V AC',
    },
  },
];

const TAX_RATE = 0.18;
const FREE_SHIPPING_THRESHOLD = 2500;
const FLAT_SHIPPING_FEE = 99;

const legacySeedPrices = {
  'prod-001': [49.99, 4199],
  'prod-002': [29.5, 2499],
  'prod-003': [74, 6199],
  'prod-004': [38.25, 3199],
  'prod-005': [24.99, 2099],
  'prod-006': [18.75, 1599],
};
const migrateLegacyCurrency = db.transaction(() => {
  const migrateProductPrice = db.prepare(
    'UPDATE products SET price = ? WHERE id = ? AND price = ?'
  );
  const migrateOrderItemPrice = db.prepare(`
    UPDATE order_items
    SET unit_price = ?, line_total = ROUND(? * quantity, 2)
    WHERE product_id = ? AND unit_price = ?
  `);

  for (const [productId, [legacyPrice, inrPrice]] of Object.entries(legacySeedPrices)) {
    migrateProductPrice.run(inrPrice, productId, legacyPrice);
    migrateOrderItemPrice.run(inrPrice, inrPrice, productId, legacyPrice);
  }

  const productIds = Object.keys(legacySeedPrices);
  const placeholders = productIds.map(() => '?').join(', ');
  const orderIds = db
    .prepare(
      `SELECT DISTINCT order_id FROM order_items WHERE product_id IN (${placeholders})`
    )
    .all(...productIds);
  const getSubtotal = db.prepare(
    'SELECT ROUND(SUM(line_total), 2) AS subtotal FROM order_items WHERE order_id = ?'
  );
  const updateOrderTotals = db.prepare(`
    UPDATE orders SET subtotal = ?, tax = ?, shipping = ?, total = ?
    WHERE order_id = ?
  `);

  for (const { order_id: orderId } of orderIds) {
    const subtotal = getSubtotal.get(orderId).subtotal || 0;
    const tax = Number((subtotal * TAX_RATE).toFixed(2));
    const shipping =
      subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
    updateOrderTotals.run(
      subtotal,
      tax,
      shipping,
      Number((subtotal + tax + shipping).toFixed(2)),
      orderId
    );
  }
});
migrateLegacyCurrency();

const insertProduct = db.prepare(`
  INSERT OR IGNORE INTO products (id, name, category, price, stock, image, description, specs)
  VALUES (@id, @name, @category, @price, @stock, @image, @description, @specs)
`);
const seedTx = db.transaction((items) => {
  for (const item of items) {
    insertProduct.run({ ...item, specs: JSON.stringify(item.specs) });
  }
});
seedTx(seedProducts);

function getCartDetails(sessionId) {
  const rows = db
    .prepare(
      `
      SELECT c.product_id as productId, c.quantity,
             p.name, p.price, p.image, p.stock
      FROM cart_items c
      JOIN products p ON p.id = c.product_id
      WHERE c.session_id = ?
      ORDER BY c.updated_at ASC
    `
    )
    .all(sessionId);

  const items = rows.map((row) => ({
    ...row,
    lineTotal: Number((row.price * row.quantity).toFixed(2)),
  }));

  const subtotal = Number(
    items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2)
  );
  const tax = Number((subtotal * TAX_RATE).toFixed(2));
  const shipping =
    subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
  const total = Number((subtotal + tax + shipping).toFixed(2));
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    items,
    totalItems,
    subtotal,
    tax,
    shipping,
    total,
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
  };
}

module.exports = {
  db,
  dbPath,
  getCartDetails,
};
