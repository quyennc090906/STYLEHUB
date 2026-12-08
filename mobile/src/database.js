
import * as SQLite from 'expo-sqlite';
import { PRODUCTS } from './products';

let databasePromise = null;
let writeQueue = Promise.resolve();

// ==================================================
// HÀM HỖ TRỢ
// ==================================================

function parseJSON(value, fallback = []) {
  try {
    if (value === null || value === undefined || value === '') {
      return fallback;
    }

    return JSON.parse(value);
  } catch (error) {
    console.warn('Không thể đọc JSON:', error);
    return fallback;
  }
}

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function runSerializedWrite(task) {
  const operation = writeQueue.then(task, task);

  writeQueue = operation.catch((error) => {
    console.warn('SQLite write queue:', error);
  });

  return operation;
}

async function ensureColumn(db, table, column, definition) {
  const columns = await db.getAllAsync(`PRAGMA table_info(${table})`);

  const exists = columns.some((item) => item.name === column);

  if (!exists) {
    await db.execAsync(
      `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`
    );
  }
}

// ==================================================
// KHỞI TẠO DATABASE
// ==================================================

export function getDatabase() {
  if (!databasePromise) {
    databasePromise = initializeDatabase().catch((error) => {
      databasePromise = null;
      console.error('Lỗi khởi tạo database:', error);
      throw error;
    });
  }

  return databasePromise;
}

async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync('stylehub.db');

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      old_price REAL,
      rating REAL,
      sold INTEGER DEFAULT 0,
      image TEXT DEFAULT '',
      description TEXT DEFAULT '',
      sizes_json TEXT NOT NULL DEFAULT '[]',
      colors_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      product_id INTEGER NOT NULL,
      size TEXT NOT NULL,
      color TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      product_json TEXT NOT NULL DEFAULT '{}',
      PRIMARY KEY (product_id, size, color)
    );

    CREATE TABLE IF NOT EXISTS favorites (
      product_id INTEGER PRIMARY KEY NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY NOT NULL,
      items_json TEXT NOT NULL DEFAULT '[]',
      total REAL NOT NULL DEFAULT 0,
      shipping REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Chờ xác nhận',
      payment TEXT NOT NULL DEFAULT 'COD',
      receiver TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      subtotal REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS customer_profile (
      id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
      name TEXT NOT NULL DEFAULT 'Khách hàng',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      address TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      full_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'customer'
        CHECK (role IN ('admin', 'customer', 'seller')),
      created_at TEXT NOT NULL DEFAULT ''
    );
  `);

  // ==================================================
  // NÂNG CẤP DATABASE CŨ
  // ==================================================

  const usersTable = await db.getFirstAsync(
    `SELECT sql FROM sqlite_master
     WHERE type = 'table' AND name = 'users'`
  );

  if (
    usersTable &&
    !String(usersTable.sql || '').includes("'seller'")
  ) {
    console.log('Đang nâng cấp bảng users...');

    await db.execAsync('PRAGMA foreign_keys = OFF');

    try {
      await db.execAsync(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL UNIQUE,
          password TEXT NOT NULL,
          full_name TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL DEFAULT 'customer'
            CHECK (role IN ('admin', 'customer', 'seller')),
          created_at TEXT NOT NULL DEFAULT ''
        );

        INSERT INTO users_new (
          id,
          username,
          password,
          full_name,
          role,
          created_at
        )
        SELECT
          id,
          username,
          password,
          full_name,
          role,
          created_at
        FROM users;

        DROP TABLE users;

        ALTER TABLE users_new RENAME TO users;
      `);
    } finally {
      await db.execAsync('PRAGMA foreign_keys = ON');
    }
  }

  // ==================================================
  // TẠO BẢNG CỬA HÀNG SELLER
  // ==================================================

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS seller_stores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      store_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      description TEXT DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // ==================================================
  // KIỂM TRA VÀ BỔ SUNG CỘT CÒN THIẾU
  // ==================================================

  // Products
  await ensureColumn(db, 'products', 'name', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'products', 'category', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'products', 'gender', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'products', 'price', 'REAL NOT NULL DEFAULT 0');
  await ensureColumn(db, 'products', 'old_price', 'REAL');
  await ensureColumn(db, 'products', 'rating', 'REAL');
  await ensureColumn(db, 'products', 'sold', 'INTEGER DEFAULT 0');
  await ensureColumn(db, 'products', 'image', "TEXT DEFAULT ''");
  await ensureColumn(db, 'products', 'description', "TEXT DEFAULT ''");
  await ensureColumn(db, 'products', 'sizes_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(db, 'products', 'colors_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(db, 'products', 'seller_id', 'INTEGER');

  // Orders
  await ensureColumn(db, 'orders', 'items_json', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumn(db, 'orders', 'total', 'REAL NOT NULL DEFAULT 0');
  await ensureColumn(db, 'orders', 'shipping', 'REAL NOT NULL DEFAULT 0');
  await ensureColumn(db, 'orders', 'status', "TEXT NOT NULL DEFAULT 'Chờ xác nhận'");
  await ensureColumn(db, 'orders', 'payment', "TEXT NOT NULL DEFAULT 'COD'");
  await ensureColumn(db, 'orders', 'receiver', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'orders', 'phone', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'orders', 'address', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'orders', 'note', "TEXT DEFAULT ''");
  await ensureColumn(db, 'orders', 'created_at', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn(db, 'orders', 'subtotal', 'REAL NOT NULL DEFAULT 0');

  // Cart
  await ensureColumn(db, 'cart_items', 'quantity', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn(db, 'cart_items', 'product_json', "TEXT NOT NULL DEFAULT '{}'");

  // Customer profile
  await ensureColumn(db, 'customer_profile', 'name', "TEXT NOT NULL DEFAULT 'Khách hàng'");
  await ensureColumn(db, 'customer_profile', 'email', "TEXT DEFAULT ''");
  await ensureColumn(db, 'customer_profile', 'phone', "TEXT DEFAULT ''");
  await ensureColumn(db, 'customer_profile', 'address', "TEXT DEFAULT ''");

  // Cập nhật subtotal cho đơn hàng cũ
  await db.runAsync(`
    UPDATE orders
    SET subtotal = total - shipping
    WHERE subtotal = 0 AND total > 0
  `);

  // ==================================================
  // ĐỒNG BỘ SẢN PHẨM MẪU
  // ==================================================

  for (const product of PRODUCTS) {
    if (!product || product.id == null) {
      continue;
    }

    await db.runAsync(
      `INSERT OR IGNORE INTO products (
        id,
        name,
        category,
        gender,
        price,
        old_price,
        rating,
        sold,
        image,
        description,
        sizes_json,
        colors_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      product.id,
      product.name || '',
      product.category || '',
      product.gender || '',
      toNumber(product.price),
      product.oldPrice == null ? null : toNumber(product.oldPrice),
      product.rating == null ? null : toNumber(product.rating),
      toNumber(product.sold),
      product.image || '',
      product.description || '',
      JSON.stringify(Array.isArray(product.sizes) ? product.sizes : []),
      JSON.stringify(Array.isArray(product.colors) ? product.colors : [])
    );
  }

  // ==================================================
  // TẠO HỒ SƠ MẶC ĐỊNH
  // ==================================================

  await db.runAsync(
    `INSERT OR IGNORE INTO customer_profile (
      id, name, email, phone, address
    )
    VALUES (1, 'Khách hàng', '', '', '')`
  );

  // ==================================================
  // TẠO TÀI KHOẢN ADMIN MẶC ĐỊNH
  // ==================================================

  await db.runAsync(
    `INSERT OR IGNORE INTO users (
      username,
      password,
      full_name,
      role,
      created_at
    )
    VALUES (?, ?, ?, ?, ?)`,
    'admin',
    'admin123',
    'Quản trị viên',
    'admin',
    new Date().toISOString()
  );

  console.log('StyleHub SQLite initialized successfully.');

  return db;
}

// ==================================================
// TẢI TOÀN BỘ DỮ LIỆU
// ==================================================

export async function loadAppData(db) {
  // Sản phẩm
  const productRows = await db.getAllAsync(
    'SELECT * FROM products ORDER BY id ASC'
  );

  const products = productRows.map((product) => ({
    id: product.id,
    sellerId: product.seller_id ?? null,
    name: product.name || '',
    category: product.category || '',
    gender: product.gender || '',
    price: toNumber(product.price),
    oldPrice:
      product.old_price == null ? null : toNumber(product.old_price),
    rating: toNumber(product.rating),
    sold: toNumber(product.sold),
    image: product.image || '',
    description: product.description || '',
    sizes: parseJSON(product.sizes_json, []),
    colors: parseJSON(product.colors_json, []),
  }));

  // Giỏ hàng
  const cartRows = await db.getAllAsync(
    'SELECT * FROM cart_items ORDER BY product_id ASC'
  );

  const cart = cartRows.map((item) => {
    const product = parseJSON(item.product_json, {});

    return {
      ...product,
      id: item.product_id,
      size: item.size || 'M',
      color: item.color || 'Đen',
      qty: Math.max(1, toNumber(item.quantity, 1)),
    };
  });

  // Yêu thích
  const favoriteRows = await db.getAllAsync(
    'SELECT product_id FROM favorites ORDER BY product_id ASC'
  );

  const favs = favoriteRows.map((item) => item.product_id);

  // Đơn hàng
  const orderRows = await db.getAllAsync(
    'SELECT * FROM orders ORDER BY created_at DESC'
  );

  const orders = orderRows.map((order) => {
    const total = toNumber(order.total);
    const shipping = toNumber(order.shipping);

    return {
      id: String(order.id),
      items: parseJSON(order.items_json, []),
      subtotal:
        order.subtotal == null
          ? total - shipping
          : toNumber(order.subtotal),
      total,
      shipping,
      status: order.status || 'Chờ xác nhận',
      payment: order.payment || 'COD',
      receiver: order.receiver || '',
      phone: order.phone || '',
      address: order.address || '',
      note: order.note || '',
      createdAt: order.created_at || '',
    };
  });

  // Hồ sơ
  const profileRow = await db.getFirstAsync(
    `SELECT name, email, phone, address
     FROM customer_profile
     WHERE id = 1`
  );

  const profile = profileRow
    ? {
        name: profileRow.name || 'Khách hàng',
        email: profileRow.email || '',
        phone: profileRow.phone || '',
        address: profileRow.address || '',
      }
    : {
        name: 'Khách hàng',
        email: '',
        phone: '',
        address: '',
      };

  return {
    products,
    cart,
    favs,
    orders,
    profile,
  };
}

// ==================================================
// LƯU GIỎ HÀNG
// ==================================================

export function saveCart(db, cart) {
  return runSerializedWrite(async () => {
    const safeCart = Array.isArray(cart) ? cart : [];

    await db.runAsync('DELETE FROM cart_items');

    for (const item of safeCart) {
      if (!item || item.id == null) {
        continue;
      }

      const { size, color, qty, ...product } = item;

      await db.runAsync(
        `INSERT INTO cart_items (
          product_id,
          size,
          color,
          quantity,
          product_json
        )
        VALUES (?, ?, ?, ?, ?)`,
        item.id,
        size || 'M',
        color || 'Đen',
        Math.max(1, toNumber(qty, 1)),
        JSON.stringify(product)
      );
    }
  });
}

// ==================================================
// LƯU SẢN PHẨM YÊU THÍCH
// ==================================================

export function saveFavorites(db, favs) {
  return runSerializedWrite(async () => {
    const safeFavs = Array.isArray(favs) ? favs : [];

    await db.runAsync('DELETE FROM favorites');

    for (const id of safeFavs) {
      if (id == null) {
        continue;
      }

      await db.runAsync(
        `INSERT OR IGNORE INTO favorites (product_id)
         VALUES (?)`,
        id
      );
    }
  });
}

// ==================================================
// LƯU ĐƠN HÀNG
// ==================================================

export function saveOrders(db, orders) {
  return runSerializedWrite(async () => {
    const safeOrders = Array.isArray(orders) ? orders : [];

    await db.runAsync('DELETE FROM orders');

    for (const order of safeOrders) {
      if (!order || order.id == null) {
        continue;
      }

      const items = Array.isArray(order.items) ? order.items : [];
      const total = toNumber(order.total);
      const shipping = toNumber(order.shipping);

      const subtotal =
        order.subtotal == null
          ? total - shipping
          : toNumber(order.subtotal);

      await db.runAsync(
        `INSERT INTO orders (
          id,
          items_json,
          total,
          shipping,
          status,
          payment,
          receiver,
          phone,
          address,
          note,
          created_at,
          subtotal
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        String(order.id),
        JSON.stringify(items),
        total,
        shipping,
        order.status || 'Chờ xác nhận',
        order.payment || 'COD',
        order.receiver || '',
        order.phone || '',
        order.address || '',
        order.note || '',
        order.createdAt || new Date().toISOString(),
        subtotal
      );
    }
  });
}

// ==================================================
// LƯU HỒ SƠ KHÁCH HÀNG
// ==================================================

export function saveProfile(db, profile) {
  return runSerializedWrite(async () => {
    const safeProfile = profile || {};

    await db.runAsync(
      `INSERT INTO customer_profile (
        id,
        name,
        email,
        phone,
        address
      )
      VALUES (1, ?, ?, ?, ?)

      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        email = excluded.email,
        phone = excluded.phone,
        address = excluded.address`,
      safeProfile.name || 'Khách hàng',
      safeProfile.email || '',
      safeProfile.phone || '',
      safeProfile.address || ''
    );
  });
}

// ==================================================
// QUẢN LÝ SẢN PHẨM
// ==================================================

export function addProduct(db, product, currentUser) {
  return runSerializedWrite(async () => {
    if (!['admin', 'seller'].includes(currentUser?.role)) {
      throw new Error('Bạn không có quyền đăng sản phẩm.');
    }

    if (!product || !product.name || !product.name.trim()) {
      throw new Error('Vui lòng nhập tên sản phẩm.');
    }

    const sellerId =
      currentUser.role === 'seller' ? currentUser.id : null;

    const result = await db.runAsync(
      `INSERT INTO products (
        name,
        category,
        gender,
        price,
        old_price,
        rating,
        sold,
        image,
        description,
        sizes_json,
        colors_json,
        seller_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      product.name.trim(),
      product.category || '',
      product.gender || '',
      toNumber(product.price),
      product.oldPrice == null ? null : toNumber(product.oldPrice),
      product.rating == null ? null : toNumber(product.rating),
      toNumber(product.sold),
      product.image || '',
      product.description || '',
      JSON.stringify(Array.isArray(product.sizes) ? product.sizes : []),
      JSON.stringify(Array.isArray(product.colors) ? product.colors : []),
      sellerId
    );

    return result.lastInsertRowId;
  });
}

export function updateProduct(db, product, currentUser) {
  return runSerializedWrite(async () => {
    if (!['admin', 'seller'].includes(currentUser?.role)) {
      throw new Error('Bạn không có quyền sửa sản phẩm.');
    }

    if (!product || product.id == null) {
      throw new Error('Không tìm thấy sản phẩm cần cập nhật.');
    }

    if (!product.name || !product.name.trim()) {
      throw new Error('Vui lòng nhập tên sản phẩm.');
    }

    let result;

    if (currentUser.role === 'admin') {
      result = await db.runAsync(
        `UPDATE products SET
          name = ?,
          category = ?,
          gender = ?,
          price = ?,
          old_price = ?,
          rating = ?,
          sold = ?,
          image = ?,
          description = ?,
          sizes_json = ?,
          colors_json = ?
        WHERE id = ?`,
        product.name.trim(),
        product.category || '',
        product.gender || '',
        toNumber(product.price),
        product.oldPrice == null ? null : toNumber(product.oldPrice),
        product.rating == null ? null : toNumber(product.rating),
        toNumber(product.sold),
        product.image || '',
        product.description || '',
        JSON.stringify(Array.isArray(product.sizes) ? product.sizes : []),
        JSON.stringify(Array.isArray(product.colors) ? product.colors : []),
        product.id
      );
    } else {
      result = await db.runAsync(
        `UPDATE products SET
          name = ?,
          category = ?,
          gender = ?,
          price = ?,
          old_price = ?,
          rating = ?,
          sold = ?,
          image = ?,
          description = ?,
          sizes_json = ?,
          colors_json = ?
        WHERE id = ? AND seller_id = ?`,
        product.name.trim(),
        product.category || '',
        product.gender || '',
        toNumber(product.price),
        product.oldPrice == null ? null : toNumber(product.oldPrice),
        product.rating == null ? null : toNumber(product.rating),
        toNumber(product.sold),
        product.image || '',
        product.description || '',
        JSON.stringify(Array.isArray(product.sizes) ? product.sizes : []),
        JSON.stringify(Array.isArray(product.colors) ? product.colors : []),
        product.id,
        currentUser.id
      );
    }

    if (result.changes === 0) {
      throw new Error(
        'Không tìm thấy sản phẩm hoặc bạn không có quyền sửa sản phẩm này.'
      );
    }

    return true;
  });
}

export function deleteProduct(db, productId, currentUser) {
  return runSerializedWrite(async () => {
    if (!['admin', 'seller'].includes(currentUser?.role)) {
      throw new Error('Bạn không có quyền xóa sản phẩm.');
    }

    if (productId == null) {
      throw new Error('ID sản phẩm không hợp lệ.');
    }

    let result;

    if (currentUser.role === 'admin') {
      result = await db.runAsync(
        'DELETE FROM products WHERE id = ?',
        productId
      );
    } else {
      result = await db.runAsync(
        'DELETE FROM products WHERE id = ? AND seller_id = ?',
        productId,
        currentUser.id
      );
    }

    if (result.changes === 0) {
      throw new Error(
        'Không tìm thấy sản phẩm hoặc bạn không có quyền xóa sản phẩm này.'
      );
    }

    await db.runAsync(
      'DELETE FROM cart_items WHERE product_id = ?',
      productId
    );

    await db.runAsync(
      'DELETE FROM favorites WHERE product_id = ?',
      productId
    );

    return true;
  });
}

// ==================================================
// QUẢN LÝ TÀI KHOẢN
// ==================================================

// ĐĂNG NHẬP
export async function loginUser(db, username, password) {
  const safeUsername = String(username || '').trim().toLowerCase();
  const safePassword = String(password || '');

  if (!safeUsername || !safePassword) {
    throw new Error('Vui lòng nhập tên đăng nhập và mật khẩu.');
  }

  const user = await db.getFirstAsync(
    `SELECT
       u.id,
       u.username,
       u.full_name,
       u.role,
       s.store_name,
       s.phone AS store_phone,
       s.address AS store_address,
       s.description AS store_description
     FROM users u
     LEFT JOIN seller_stores s
       ON s.user_id = u.id
     WHERE u.username = ?
       AND u.password = ?`,
    safeUsername,
    safePassword
  );

  if (!user) {
    throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
  }

  return {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    role: user.role,
    store: user.role === 'seller'
      ? {
          name: user.store_name || '',
          phone: user.store_phone || '',
          address: user.store_address || '',
          description: user.store_description || '',
        }
      : null,
  };
}

// ==================================================
// ĐĂNG KÝ KHÁCH HÀNG
// ==================================================

export async function registerUser(
  db,
  username,
  password,
  fullName
) {
  const safeUsername = String(username || '').trim().toLowerCase();
  const safePassword = String(password || '');
  const safeFullName = String(fullName || '').trim();

  if (!safeFullName || !safeUsername || !safePassword) {
    throw new Error('Vui lòng nhập đầy đủ thông tin.');
  }

  if (safeUsername.length < 4) {
    throw new Error('Tên đăng nhập phải có ít nhất 4 ký tự.');
  }

  if (safePassword.length < 6) {
    throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
  }

  try {
    const result = await db.runAsync(
      `INSERT INTO users (
        username,
        password,
        full_name,
        role,
        created_at
      )
      VALUES (?, ?, ?, 'customer', ?)`,
      safeUsername,
      safePassword,
      safeFullName,
      new Date().toISOString()
    );

    return {
      id: result.lastInsertRowId,
      username: safeUsername,
      fullName: safeFullName,
      role: 'customer',
      store: null,
    };
  } catch (error) {
    if (
      String(error.message || '')
        .toLowerCase()
        .includes('unique')
    ) {
      throw new Error('Tên đăng nhập đã tồn tại.');
    }

    throw error;
  }
}

// ==================================================
// ĐĂNG KÝ NGƯỜI BÁN
// ==================================================

export async function registerSeller(
  db,
  username,
  password,
  fullName,
  storeName,
  phone,
  address,
  description = ''
) {
  const safeUsername = String(username || '').trim().toLowerCase();
  const safePassword = String(password || '');
  const safeFullName = String(fullName || '').trim();
  const safeStoreName = String(storeName || '').trim();
  const safePhone = String(phone || '').trim();
  const safeAddress = String(address || '').trim();
  const safeDescription = String(description || '').trim();

  if (
    !safeUsername ||
    !safePassword ||
    !safeFullName ||
    !safeStoreName ||
    !safePhone ||
    !safeAddress
  ) {
    throw new Error(
      'Vui lòng nhập đầy đủ thông tin đăng ký bán hàng.'
    );
  }

  if (safeUsername.length < 4) {
    throw new Error('Tên đăng nhập phải có ít nhất 4 ký tự.');
  }

  if (safePassword.length < 6) {
    throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
  }

  try {
    let newUser;

    await db.withTransactionAsync(async () => {
      const result = await db.runAsync(
        `INSERT INTO users (
          username,
          password,
          full_name,
          role,
          created_at
        )
        VALUES (?, ?, ?, 'seller', ?)`,
        safeUsername,
        safePassword,
        safeFullName,
        new Date().toISOString()
      );

      const userId = result.lastInsertRowId;

      await db.runAsync(
        `INSERT INTO seller_stores (
          user_id,
          store_name,
          phone,
          address,
          description
        )
        VALUES (?, ?, ?, ?, ?)`,
        userId,
        safeStoreName,
        safePhone,
        safeAddress,
        safeDescription
      );

      newUser = {
        id: userId,
        username: safeUsername,
        fullName: safeFullName,
        role: 'seller',
        store: {
          name: safeStoreName,
          phone: safePhone,
          address: safeAddress,
          description: safeDescription,
        },
      };
    });

    return newUser;
  } catch (error) {
    console.error('Lỗi đăng ký seller:', error);

    if (
      String(error.message || '')
        .toLowerCase()
        .includes('unique')
    ) {
      throw new Error('Tên đăng nhập đã tồn tại.');
    }

    throw error;
  }
}

// ==================================================
// LẤY THÔNG TIN TÀI KHOẢN THEO ID
// ==================================================

export async function getUserById(db, userId) {
  const user = await db.getFirstAsync(
    `SELECT
       u.id,
       u.username,
       u.full_name,
       u.role,
       s.store_name,
       s.phone AS store_phone,
       s.address AS store_address,
       s.description AS store_description
     FROM users u
     LEFT JOIN seller_stores s
       ON s.user_id = u.id
     WHERE u.id = ?`,
    userId
  );

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    role: user.role,
    store: user.role === 'seller'
      ? {
          name: user.store_name || '',
          phone: user.store_phone || '',
          address: user.store_address || '',
          description: user.store_description || '',
        }
      : null,
  };
}
