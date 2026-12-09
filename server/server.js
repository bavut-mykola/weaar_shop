const express = require("express");

const cloudinary = require("cloudinary").v2;
const { Client, Pool } = require("pg");
const dotenv = require("dotenv");
const helmet = require("helmet");
const cors = require("cors");
const argon2 = require("argon2");
const session = require("express-session");
const connectPgSimple = require("connect-pg-simple");
const multer = require("multer");
const passport = require("passport");
const { randomBytes } = require("crypto");
const cluster = require("cluster");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const { createAuthLimiter } = require("./auth-rate-limit");

dotenv.config({ path: "../.env", quiet: true });

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const dbConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST,
      port: process.env.DB_PORT,
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    };

const db = new Client(dbConfig);
const sessionPool = new Pool(dbConfig);

db.connect()
  .then(() => {
    console.log("Connected to PostgreSQL");
  })
  .catch(() => {
    console.error("Database connection failed");
  });

const app = express();

const isProduction = process.env.NODE_ENV === "production";
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

const PgSession = connectPgSimple(session);

app.use(
  helmet({
    contentSecurityPolicy: false,
  }),
);

app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

app.use(
  cors({
    origin: frontendUrl,
    credentials: true,
  }),
);
app.use(express.json());

app.use(
  session({
    store: new PgSession({
      pool: sessionPool,
      createTableIfMissing: true,
      errorLog: () => {
        console.error("Session store error");
      },
    }),
    secret: process.env.SESSION_SECRET,
    proxy: isProduction,
    resave: false,
    saveUninitialized: false,
    // Configure session cookies for production and local development.
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 24 * 60 * 60 * 1000,
    },
  }),
);

app.use(passport.initialize());

const googleAuthConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);

if (googleAuthConfigured) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        proxy: isProduction,
        callbackURL:
          process.env.GOOGLE_CALLBACK_URL ||
          "http://localhost:3000/api/auth/google/callback",
        state: true,
        store: true,
      },
      (accessToken, refreshToken, profile, done) => {
        done(null, profile);
      },
    ),
  );
}

function requireAuth(req, res, next) {
  if (req.session.accountId) {
    next();
  } else {
    return res.status(401).json({
      message: "Not authenticated",
    });
  }
}

async function requireAdmin(req, res, next) {
  const accountId = req.session?.accountId;

  if (!accountId) {
    return res.status(401).json({
      message: "Not authenticated",
    });
  }

  try {
    const adminResult = await sessionPool.query(
      `
        SELECT id FROM accounts
        WHERE id = $1 AND role = 'admin'
      `,
      [accountId],
    );

    if (adminResult.rows.length === 0) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    next();
  } catch (error) {
    console.error("Admin authorization check failed");

    return res.status(500).json({
      message: "Internal server error",
    });
  }
}

const productUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 10,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPEG, PNG and WebP are allowed"));
    }
  },
});

function getCartOwner(req) {
  const accountId = req.session?.accountId;
  const guestId = req.get("X-Guest-ID");

  const isLoggedIn = Boolean(accountId);

  const cartOwnerId = isLoggedIn ? accountId : guestId;
  const cartOwnerColumn = isLoggedIn ? "account_id" : "guest_id";

  if (!cartOwnerId) {
    return {
      error: "Cart owner ID is missing",
    };
  }

  if (!isLoggedIn) {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(guestId)) {
      return {
        error: "Invalid guest ID",
      };
    }
  }

  return {
    cartOwnerId,
    cartOwnerColumn,
  };
}

async function mergeGuestCart(guestId, accountId, existingClient = null) {
  if (!guestId) return;

  if (typeof guestId !== "string") {
    throw new Error("Invalid guest ID");
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(guestId)) {
    throw new Error("Invalid guest ID");
  }

  const ownsConnection = existingClient === null;

  const client = existingClient || (await sessionPool.connect());

  try {
    if (ownsConnection) {
      await client.query(`BEGIN`);
    }

    const guestCart = await client.query(
      `
            SELECT * FROM cart
            WHERE guest_id = $1
            FOR UPDATE
      `,
      [guestId],
    );

    if (guestCart.rows.length === 0) {
      await client.query(`COMMIT`);
      return;
    }

    for (const products of guestCart.rows) {
      const result = await client.query(
        `
              SELECT * FROM cart
              WHERE account_id = $1
              AND product_id = $2
              AND size = $3
              AND color = $4
              FOR UPDATE
        `,
        [accountId, products.product_id, products.size, products.color],
      );

      if (result.rows.length > 0) {
        const newQuantity = result.rows[0].quantity + products.quantity;

        const updateResult = await client.query(
          `
              UPDATE cart
              SET quantity = $1
              WHERE id = $2
          `,
          [newQuantity, result.rows[0].id],
        );

        if (updateResult.rowCount !== 1) {
          throw new Error("Failed to update account cart item");
        }

        const deleteResult = await client.query(
          `
            DELETE FROM cart
            WHERE id = $1 AND guest_id = $2
          `,
          [products.id, guestId],
        );

        if (deleteResult.rowCount !== 1) {
          throw new Error("Failed to delete guest cart item");
        }
      } else {
        const transferResult = await client.query(
          `
              UPDATE cart
              SET account_id = $1, guest_id = NULL
              WHERE id = $2 
          `,
          [accountId, products.id],
        );

        if (transferResult.rowCount !== 1) {
          throw new Error("Failed to transfer guest cart item");
        }
      }
    }

    if (ownsConnection) {
      await client.query(`COMMIT`);
    }
  } catch (error) {
    if (ownsConnection) {
      await client.query("ROLLBACK");
    }
    console.error("Cart merge failed");
    throw error;
  } finally {
    if (ownsConnection) {
      client.release();
    }
  }
}

let isRunning = false;

async function removeExpiredCartItems() {
  console.log("Checking expired cart items", isRunning);

  if (isRunning) return;
  isRunning = true;

  let client;

  try {
    client = await sessionPool.connect();

    await client.query("BEGIN");

    const cartItemsResult = await client.query(`
      SELECT
        cart.*,
        c.id AS color_id,
        s.id AS size_id
      FROM cart
      LEFT JOIN product_colors AS c
        ON c.product_id = cart.product_id
        AND c.name = cart.color
      LEFT JOIN product_sizes AS s
        ON s.product_id = cart.product_id
        AND s.size = cart.size
      WHERE cart.expires_at <= NOW()
      FOR UPDATE OF cart
    `);

    for (const item of cartItemsResult.rows) {
      const updatedQuantityResult = await client.query(
        `
          UPDATE product_inventory
          SET quantity = quantity + $1
          WHERE color_id = $2
          AND size_id = $3
        `,
        [item.quantity, item.color_id, item.size_id],
      );

      if (updatedQuantityResult.rowCount !== 1) {
        throw new Error(`Failed to restore stock for cart item ${item.id}`);
      }

      await client.query(
        `
          DELETE FROM cart
          WHERE id = $1
        `,
        [item.id],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
    }

    console.error("Failed to remove expired cart items", error);
  } finally {
    if (client) {
      client.release();
    }

    isRunning = false;
  }
}

setInterval(() => {
  removeExpiredCartItems();
}, 60000);

app.get("/api/products", async (req, res) => {
  const {
    size,
    category,
    minPrice,
    maxPrice,
    style,
    sort,
    page = 1,
    limit = 9,
  } = req.query;

  const pageNumber = Number(page);
  const limitNumber = Number(limit);

  if (
    !Number.isInteger(limitNumber) ||
    !Number.isInteger(pageNumber) ||
    limitNumber < 1 ||
    pageNumber < 1 ||
    limitNumber > 100
  ) {
    return res.status(400).json({ message: "Invalid pagination parameters" });
  }

  const minPriceNumber = Number(minPrice);
  const maxPriceNumber = Number(maxPrice);

  if (
    minPrice !== undefined &&
    (!Number.isFinite(minPriceNumber) || minPriceNumber < 0)
  ) {
    return res.status(400).json({ message: "Invalid minPrice" });
  }

  if (
    maxPrice !== undefined &&
    (!Number.isFinite(maxPriceNumber) || maxPriceNumber < 0)
  ) {
    return res.status(400).json({ message: "Invalid maxPrice" });
  }

  const offset = (pageNumber - 1) * limitNumber;

  const result = await db.query(
    `
    SELECT
      id,
      name,
      price,
      old_price,
      rating,
      is_featured,
      category,
      subcategory,
      (
        SELECT t.name
        FROM product_translations AS t
        WHERE t.product_id = p.id
          AND t.language = 'uk'
      ) AS translated_name,
        (
          SELECT json_object_agg(i.side, i.image_url)
          FROM product_images AS i
          WHERE i.color_id = (
            SELECT c.id
            FROM product_colors AS c
              WHERE c.product_id = p.id
                ORDER BY c.id
              LIMIT 1
            )
        ) AS images
        FROM products AS p
          WHERE
          (
              $1::text IS NULL
              OR EXISTS (
                  SELECT 1
                  FROM product_inventory AS i
                  JOIN product_sizes AS s
                      ON i.size_id = s.id
                  WHERE s.product_id = p.id
                    AND s.size = $1
                    AND i.quantity > 0
              )
          )
          AND ($2::text IS NULL OR p.category = $2)
          AND ($3::numeric IS NULL OR p.price >= $3)
          AND ($4::numeric IS NULL OR p.price <= $4)
          AND (
            $5::text IS NULL
            OR EXISTS (
                SELECT 1
                FROM product_styles AS ps
                JOIN styles AS s
                    ON ps.style_id = s.id
                WHERE ps.product_id = p.id
                  AND s.name = $5
            )
          )
            ORDER BY
              CASE WHEN $6 = 'price_asc' THEN p.price END ASC,
              CASE WHEN $6 = 'price_desc' THEN p.price END DESC,
              CASE WHEN $6 = 'popularity' THEN p.rating END DESC
              LIMIT $7
              OFFSET $8
          `,
    [size, category, minPrice, maxPrice, style, sort, limitNumber, offset],
  );

  const countResult = await db.query(
    `
    SELECT COUNT(*) 
    FROM products AS p
    WHERE
        (
            $1::text IS NULL
            OR EXISTS (
                SELECT 1
                FROM product_inventory AS i
                JOIN product_sizes AS s
                    ON i.size_id = s.id
                WHERE s.product_id = p.id
                  AND s.size = $1
                  AND i.quantity > 0
            )
        )
        AND ($2::text IS NULL OR p.category = $2)
        AND ($3::numeric IS NULL OR p.price >= $3)
        AND ($4::numeric IS NULL OR p.price <= $4)
        AND (
            $5::text IS NULL
            OR EXISTS (
                SELECT 1
                FROM product_styles AS ps
                JOIN styles AS st
                    ON ps.style_id = st.id
                WHERE ps.product_id = p.id
                  AND st.name = $5
            )
        )
    `,
    [size, category, minPrice, maxPrice, style],
  );

  const totalProducts = Number(countResult.rows[0].count);
  const totalPages = Math.ceil(totalProducts / limitNumber);

  res.json({
    products: result.rows,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      totalProducts,
      totalPages,
    },
  });
});

app.get("/api/products/search-data", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        name,
        price,
        old_price,
        rating,
        is_featured,
        category,
        subcategory,
        (
          SELECT json_object_agg(i.side, i.image_url)
          FROM product_images AS i
          WHERE i.color_id = (
            SELECT c.id
            FROM product_colors AS c
            WHERE c.product_id = p.id
            ORDER BY c.id
            LIMIT 1
          )
        ) AS images,
        (
          SELECT json_agg(
            json_build_object(
              'language', t.language,
              'name', t.name,
              'search_keywords', t.search_keywords
            )
          )
          FROM product_translations AS t
          WHERE t.product_id = p.id
        ) AS translations,
        (
          SELECT array_agg(DISTINCT s.size) FROM product_colors AS c
          JOIN product_inventory AS i ON i.color_id = c.id
          JOIN product_sizes AS s ON i.size_id = s.id
          WHERE c.product_id = p.id AND i.quantity > 0
        ) AS sizes,
        (
          SELECT array_agg(DISTINCT s.name)
          FROM product_styles AS ps
          JOIN styles AS s ON ps.style_id = s.id
          WHERE ps.product_id = p.id
        ) AS styles
      FROM products AS p
      ORDER BY p.id
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Error fetching search data");
    res.status(500).json({ error: "Failed to fetch search data" });
  }
});

app.get("/api/products/price-range", async (req, res) => {
  try {
    const result = await db.query(`
            SELECT
                MIN(price) AS min_price,
                MAX(price) AS max_price
            FROM products
        `);

    res.json({
      minPrice: result.rows[0].min_price,
      maxPrice: result.rows[0].max_price,
    });
  } catch (error) {
    console.error("Error fetching price range");
    res.status(500).json({ error: "Failed to fetch price range" });
  }
});

app.get("/api/products/:id", async (req, res) => {
  const { id } = req.params;
  const idNumber = Number(id);

  if (!Number.isInteger(idNumber) || idNumber < 1) {
    return res.status(400).json({ message: "Invalid product id" });
  }

  const result = await db.query(
    `
   SELECT
    p.id,
    p.name,
    (
      SELECT MAX(NULLIF(BTRIM(t.name), ''))
      FROM product_translations AS t
      WHERE t.product_id = p.id AND t.language = 'uk'
    ) AS "nameUk",
    p.rating,
    p.price,
    p.old_price AS "oldPrice",
    p.short_description AS "shortDescription",
    (
      SELECT MAX(NULLIF(BTRIM(t.short_description), ''))
      FROM product_translations AS t
      WHERE t.product_id = p.id AND t.language = 'uk'
    ) AS "shortDescriptionUk",
    p.description,
    (
      SELECT MAX(NULLIF(BTRIM(t.description), ''))
      FROM product_translations AS t
      WHERE t.product_id = p.id AND t.language = 'uk'
    ) AS "descriptionUk",
    (
      SELECT json_agg(s.size)
      FROM product_sizes AS s
      WHERE s.product_id = p.id
    ) AS sizes,
    json_agg(
        json_build_object(
            'name', c.name,
            'value', c.value,
            'images', (
                SELECT json_object_agg(i.side, i.image_url)
                FROM product_images AS i
                WHERE i.color_id = c.id
                )
            )
        ) AS colors,
         (
          SELECT json_agg(
              json_build_object(
                  'color', c.name,
                  'size', s.size,
                  'quantity', i.quantity
              )
          )
          FROM product_inventory AS i
            JOIN product_colors AS c
                ON i.color_id = c.id
            JOIN product_sizes AS s
                ON i.size_id = s.id
            WHERE c.product_id = p.id
          ) AS inventory,
           (
          SELECT json_build_object(
              'material', d.material,
              'materialUk', d.material_uk,
              'fit', d.fit,
              'fitUk', d.fit_uk,
              'gender', d.gender,
              'genderUk', d.gender_uk,
              'season', d.season,
              'seasonUk', d.season_uk,
              'care', d.care,
              'careUk', d.care_uk,
              'country', d.country,
              'countryUk', d.country_uk
              )
              FROM product_details AS d
              WHERE d.product_id = p.id
          ) AS details,
           (
              SELECT json_agg(pf.feature ORDER BY pf.feature_order)
                FROM product_features AS pf
                WHERE pf.product_id = p.id
            ) AS features,
            (
              SELECT json_agg(pf.feature_uk ORDER BY pf.feature_order)
              FROM product_features AS pf
              WHERE pf.product_id = p.id
            ) AS "featuresUk",
             (
              SELECT json_agg(t.name)
                FROM product_tags AS pt
                JOIN tags AS t
                    ON pt.tag_id = t.id
                WHERE pt.product_id = p.id
            ) AS tags,
             (
              SELECT json_agg(s.name)
                FROM product_styles AS ps
                JOIN styles AS s
                    ON ps.style_id = s.id
                WHERE ps.product_id = p.id
            ) AS styles
        FROM products AS p
        JOIN product_colors AS c
            ON p.id = c.product_id
        WHERE p.id = $1
        GROUP BY p.id, p.name
    `,
    [id],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ message: "Product not found" });
  }

  res.json(result.rows[0]);
});

app.post("/api/cart", async (req, res) => {
  const { cartOwnerId, cartOwnerColumn, error } = getCartOwner(req);

  if (error) {
    return res.status(400).json({ error });
  }

  const { product_id, quantity, size, color } = req.body;

  if (!Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: "Invalid quantity" });
  }

  const client = await sessionPool.connect();

  try {
    await client.query(`BEGIN`);

    const inventoryResult = await client.query(
      `
        UPDATE product_inventory pi
        SET quantity = quantity - $1 
        FROM product_colors pc, product_sizes ps
        WHERE pi.color_id = pc.id
          AND pi.size_id = ps.id
          AND pc.product_id = $2
          AND pc.name = $3
          AND ps.size = $4
          AND pi.quantity >= $1
      `,
      [quantity, product_id, color, size],
    );

    if (inventoryResult.rowCount === 0) {
      await client.query(`ROLLBACK`);
      return res.status(400).json({ error: "Недостатньо товару на складі" });
    }

    const existingCartItemResult = await client.query(
      `
        SELECT * FROM cart
        WHERE product_id = $1
          AND size = $2
          AND color = $3
          AND ${cartOwnerColumn} = $4
      `,
      [product_id, size, color, cartOwnerId],
    );

    if (existingCartItemResult.rows.length > 0) {
      const increasedQuantityResult = await client.query(
        `
          UPDATE cart
          SET quantity = quantity + $1
            WHERE product_id = $2
          AND size = $3
          AND color = $4
          AND ${cartOwnerColumn} = $5
        `,
        [quantity, product_id, size, color, cartOwnerId],
      );
    } else {
      await client.query(
        `
        INSERT INTO cart (product_id, quantity, size, color, ${cartOwnerColumn})
        VALUES ($1, $2, $3, $4, $5)
      `,
        [product_id, quantity, size, color, cartOwnerId],
      );
    }

    await client.query(`COMMIT`);

    res.status(201).json({ message: "Товар успішно додано до кошика" });
  } catch (error) {
    await client.query(`ROLLBACK`);
    console.error("Failed to add product to cart");
    res.status(500).json({ error: "Помилка сервера" });
  } finally {
    client.release();
  }
});

app.get("/api/cart", async (req, res) => {
  try {
    const { cartOwnerId, cartOwnerColumn, error } = getCartOwner(req);

    if (error) {
      return res.status(400).json({ error });
    }

    const result = await db.query(
      `
      SELECT
        cart.*,
        p.name,
        p.price,
        p.old_price AS "oldPrice",
        (
          SELECT pi.quantity
          FROM product_colors AS c
          JOIN product_sizes AS s ON s.size = cart.size
          JOIN product_inventory AS pi ON pi.color_id = c.id AND pi.size_id = s.id
          WHERE c.product_id = cart.product_id AND c.name = cart.color
          LIMIT 1
        ) AS "maxStock",
        (
          SELECT i.image_url
          FROM product_colors AS c
          JOIN product_images AS i ON i.color_id = c.id
          WHERE c.product_id = cart.product_id AND c.name = cart.color
          ORDER BY CASE WHEN i.side = 'front' THEN 0 ELSE 1 END
          LIMIT 1
        ) AS image
      FROM cart
      JOIN products AS p ON p.id = cart.product_id
        WHERE cart.${cartOwnerColumn} = $1
    `,
      [cartOwnerId],
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Failed to fetch cart");
    res.status(500).json({ error: "Помилка сервера" });
  }
});

app.delete("/api/cart", async (req, res) => {
  const { cartOwnerId, cartOwnerColumn, error } = getCartOwner(req);

  if (error) {
    return res.status(400).json({ error });
  }

  const client = await sessionPool.connect();

  try {
    await client.query("BEGIN");

    const cartResult = await client.query(
      `SELECT * FROM cart
       WHERE ${cartOwnerColumn} = $1
       FOR UPDATE`,
      [cartOwnerId],
    );

    const items = cartResult.rows;

    if (items.length === 0) {
      await client.query("COMMIT");
      return res.json({ message: "Кошик вже порожній" });
    }

    for (const item of items) {
      const inventoryResult = await client.query(
        `
          UPDATE product_inventory pi
          SET quantity = pi.quantity + $1
          FROM product_colors pc, product_sizes ps
          WHERE pi.color_id = pc.id
            AND pi.size_id = ps.id
            AND pc.product_id = $2
            AND pc.name = $3
            AND ps.size = $4
        `,
        [item.quantity, item.product_id, item.color, item.size],
      );

      if (inventoryResult.rowCount !== 1) {
        throw new Error(`Inventory variant not found for cart item ${item.id}`);
      }
    }

    await client.query(`DELETE FROM cart WHERE ${cartOwnerColumn} = $1`, [
      cartOwnerId,
    ]);

    await client.query("COMMIT");

    return res.json({
      message: "Кошик успішно очищено, залишки повернуто на склад",
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Failed to clear cart");

    return res.status(500).json({ error: "Помилка сервера" });
  } finally {
    client.release();
  }
});

app.patch("/api/cart/:id", async (req, res) => {
  const { id } = req.params;
  const { quantity } = req.body;

  const { cartOwnerId, cartOwnerColumn, error } = getCartOwner(req);

  if (error) {
    return res.status(400).json({ error });
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    return res.status(400).json({ error: "Invalid quantity" });
  }

  const client = await sessionPool.connect();

  try {
    await client.query("BEGIN");

    const cartItemResult = await client.query(
      `SELECT * FROM cart
       WHERE id = $1 AND ${cartOwnerColumn} = $2
       FOR UPDATE`,
      [id, cartOwnerId],
    );

    if (cartItemResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        error: "Product not found in your cart",
      });
    }

    const cartItem = cartItemResult.rows[0];
    const diff = quantity - cartItem.quantity;

    const inventoryResult = await client.query(
      `UPDATE product_inventory pi
       SET quantity = pi.quantity - $1
       FROM product_colors pc, product_sizes ps
       WHERE pi.color_id = pc.id
         AND pi.size_id = ps.id
         AND pc.product_id = $2
         AND pc.name = $3
         AND ps.size = $4
         AND pi.quantity >= $1
       RETURNING pi.quantity`,
      [diff, cartItem.product_id, cartItem.color, cartItem.size],
    );

    if (inventoryResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "Not enough stock available",
      });
    }

    const result = await client.query(
      `WITH updated_cart AS (
         UPDATE cart
         SET quantity = $1
         WHERE id = $2 AND ${cartOwnerColumn} = $3
         RETURNING *
       )
       SELECT
         updated_cart.*,
         p.name,
         p.price,
         p.old_price AS "oldPrice",
         (
           SELECT pi.quantity
           FROM product_colors AS c
           JOIN product_sizes AS s ON s.size = updated_cart.size
           JOIN product_inventory AS pi
             ON pi.color_id = c.id AND pi.size_id = s.id
           WHERE c.product_id = updated_cart.product_id
             AND c.name = updated_cart.color
           LIMIT 1
         ) AS "maxStock",
         (
           SELECT i.image_url
           FROM product_colors AS c
           JOIN product_images AS i ON i.color_id = c.id
           WHERE c.product_id = updated_cart.product_id
             AND c.name = updated_cart.color
           ORDER BY CASE WHEN i.side = 'front' THEN 0 ELSE 1 END
           LIMIT 1
         ) AS image
       FROM updated_cart
       JOIN products AS p ON p.id = updated_cart.product_id`,
      [quantity, id, cartOwnerId],
    );

    await client.query("COMMIT");

    return res.json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error updating cart quantity");

    return res.status(500).json({
      error: "Internal server error",
    });
  } finally {
    client.release();
  }
});

app.delete("/api/cart/:id", async (req, res) => {
  const { id } = req.params;

  const { cartOwnerId, cartOwnerColumn, error } = getCartOwner(req);

  if (error) {
    return res.status(400).json({ error });
  }

  const client = await sessionPool.connect();

  try {
    await client.query("BEGIN");

    const cartItemResult = await client.query(
      `SELECT * FROM cart
       WHERE id = $1 AND ${cartOwnerColumn} = $2
       FOR UPDATE`,
      [id, cartOwnerId],
    );

    if (cartItemResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        error: "Product not found in cart",
      });
    }

    const cartItem = cartItemResult.rows[0];

    const inventoryResult = await client.query(
      `
        UPDATE product_inventory pi
        SET quantity = pi.quantity + $1
        FROM product_colors c, product_sizes s
        WHERE pi.color_id = c.id
          AND pi.size_id = s.id
          AND c.product_id = $2
          AND c.name = $3
          AND s.size = $4
      `,
      [cartItem.quantity, cartItem.product_id, cartItem.color, cartItem.size],
    );

    if (inventoryResult.rowCount !== 1) {
      throw new Error(`Inventory variant not found for cart item ${id}`);
    }

    const deleteResult = await client.query(
      `DELETE FROM cart
       WHERE id = $1 AND ${cartOwnerColumn} = $2`,
      [id, cartOwnerId],
    );

    if (deleteResult.rowCount !== 1) {
      throw new Error(`Failed to delete cart item ${id}`);
    }

    await client.query("COMMIT");

    return res.json({
      message: "Product removed from cart successfully",
      id: Number(id),
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Error deleting product from cart");

    return res.status(500).json({
      error: "Internal server error",
    });
  } finally {
    client.release();
  }
});

// FILTER
app.post("/api/products/filter", async (req, res) => {
  const {
    category,
    size,
    styles,
    minPrice,
    maxPrice,
    page,
    sort,
    limit = 9,
  } = req.body;

  const limitNumber = Number(limit);
  const pageNumber = Number(page) || 1;

  if (
    (typeof limit !== "number" && typeof limit !== "string") ||
    !Number.isInteger(limitNumber) ||
    limitNumber < 1 ||
    limitNumber > 100 ||
    !Number.isInteger(pageNumber) ||
    pageNumber < 1
  ) {
    return res.status(400).json({ message: "Invalid pagination parameters" });
  }

  const offset = (pageNumber - 1) * limitNumber;

  const countQuery = `
    SELECT COUNT(DISTINCT p.id) 
    FROM products AS p
    WHERE
      (
        $1::text[] IS NULL
        OR cardinality($1) = 0
        OR EXISTS (
          SELECT 1
          FROM product_inventory AS i
          JOIN product_sizes AS s ON i.size_id = s.id
          WHERE s.product_id = p.id
            AND s.size = ANY($1)
            AND i.quantity > 0
        )
      )
      AND ($2::text IS NULL OR p.category = $2)
      AND ($3::numeric IS NULL OR p.price >= $3)
      AND ($4::numeric IS NULL OR p.price <= $4)
      AND (
        $5::text IS NULL
        OR EXISTS (
          SELECT 1
          FROM product_styles AS ps
          JOIN styles AS s ON ps.style_id = s.id
          WHERE ps.product_id = p.id
            AND s.name = $5
        )
      )
  `;
  const countResult = await db.query(countQuery, [
    size,
    category,
    minPrice,
    maxPrice,
    styles,
  ]);
  const totalProducts = parseInt(countResult.rows[0].count, 10);
  const totalPages = Math.ceil(totalProducts / limitNumber);

  const dataQuery = `
    SELECT
      p.id,
      p.name,
      p.price,
      p.old_price,
      p.rating,
      p.is_featured,
      p.category,
      p.subcategory,
      (
        SELECT t.name
        FROM product_translations AS t
        WHERE t.product_id = p.id
          AND t.language = 'uk'
      ) AS translated_name,
      (
        SELECT json_object_agg(i.side, i.image_url)
        FROM product_images AS i
        WHERE i.color_id = (
          SELECT c.id
          FROM product_colors AS c
          WHERE c.product_id = p.id
          ORDER BY c.id
          LIMIT 1
        )
      ) AS images
    FROM products AS p
    WHERE
      (
        $1::text[] IS NULL
        OR cardinality($1) = 0
        OR EXISTS (
          SELECT 1
          FROM product_inventory AS i
          JOIN product_sizes AS s ON i.size_id = s.id
          WHERE s.product_id = p.id
            AND s.size = ANY($1)
            AND i.quantity > 0
        )
      )
      AND ($2::text IS NULL OR p.category = $2)
      AND ($3::numeric IS NULL OR p.price >= $3)
      AND ($4::numeric IS NULL OR p.price <= $4)
      AND (
        $5::text IS NULL
        OR EXISTS (
          SELECT 1
          FROM product_styles AS ps
          JOIN styles AS s ON ps.style_id = s.id
          WHERE ps.product_id = p.id
            AND s.name = $5
        )
      )
    ORDER BY
      CASE WHEN $6 = 'price_asc' THEN p.price END ASC,
      CASE WHEN $6 = 'price_desc' THEN p.price END DESC,
      CASE WHEN $6 = 'popularity' THEN p.rating END DESC
    LIMIT $7
    OFFSET $8
  `;

  const result = await db.query(dataQuery, [
    size,
    category,
    minPrice,
    maxPrice,
    styles,
    sort,
    limitNumber,
    offset,
  ]);

  res.json({
    products: result.rows,
    pagination: {
      totalProducts,
      totalPages,
      currentPage: pageNumber,
      limit: limitNumber,
    },
  });
});

// ACCOUNTS

const registerLimiter = createAuthLimiter({
  path: "/api/accounts/register",
  windowMs: 60 * 60 * 1000,
  pool: sessionPool,
  isProduction,
  secret: process.env.AUTH_RATE_LIMIT_PROXY_SECRET,
});
// REGISTRATION
app.post(
  "/api/accounts/register",
  requireTrustedOrigin,
  registerLimiter,
  async (req, res) => {
    const client = await sessionPool.connect();

    let transactionActive = false;

    try {
      const { email, password } = req.body;

      if (typeof email !== "string" || typeof password !== "string") {
        return res.status(400).json({
          message: "Введіть email і пароль",
        });
      }

      const normalizedEmail = email.trim().toLowerCase();

      if (
        normalizedEmail.length > 255 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
      ) {
        return res.status(400).json({
          message: "Введіть коректний email",
        });
      }

      if (password.length < 8 || password.length > 128) {
        return res.status(400).json({
          message: "Пароль має містити від 8 до 128 символів",
        });
      }

      const existingAccount = await db.query(
        "SELECT id FROM accounts WHERE email = $1",
        [normalizedEmail],
      );

      if (existingAccount.rows.length > 0) {
        return res.status(409).json({
          message: "An account with this email already exists.",
        });
      }

      const passwordHash = await argon2.hash(password, {
        type: argon2.argon2id,
      });

      await client.query(`BEGIN`);
      transactionActive = true;

      const result = await client.query(
        `INSERT INTO accounts (email, password_hash)
       VALUES ($1, $2)
       RETURNING id, email, created_at`,
        [normalizedEmail, passwordHash],
      );

      const account = result.rows[0];
      const guestId = req.get("X-Guest-ID");

      await mergeGuestCart(guestId, account.id, client);

      await client.query(`COMMIT`);
      transactionActive = false;

      try {
        await new Promise((resolve, reject) => {
          req.session.regenerate((error) => {
            if (error) return reject(error);
            resolve();
          });
        });

        req.session.accountId = account.id;

        await new Promise((resolve, reject) => {
          req.session.save((error) => {
            if (error) return reject(error);
            resolve();
          });
        });
      } catch (error) {
        console.error("Session save failed");

        return res.status(500).json({
          message:
            "Account created successfully, but automatic login failed. Please log in manually.",
        });
      }

      return res.status(201).json({
        message: "Акаунт успішно створено",
        account: result.rows[0],
      });
    } catch (error) {
      if (transactionActive) {
        await client.query(`ROLLBACK`);
      }
      if (error.code === "23505") {
        return res.status(409).json({
          message: "Акаунт із таким email уже існує",
        });
      }

      console.error("Registration error");

      return res.status(500).json({
        message: "Помилка сервера. Спробуйте пізніше",
      });
    } finally {
      client.release();
    }
  },
);

const loginLimiter = createAuthLimiter({
  path: "/api/accounts/login",
  windowMs: 15 * 60 * 1000,
  pool: sessionPool,
  isProduction,
  secret: process.env.AUTH_RATE_LIMIT_PROXY_SECRET,
});

// LOG IN
app.post(
  "/api/accounts/login",
  requireTrustedOrigin,
  loginLimiter,
  async (req, res) => {
    try {
      const { email, password } = req.body;

      if (typeof email !== "string" || typeof password !== "string") {
        return res.status(400).json({
          message: "Enter your email and password",
        });
      }

      const normalizedEmail = email.trim().toLowerCase();

      const result = await db.query(
        "SELECT id, email, password_hash FROM accounts WHERE email = $1",
        [normalizedEmail],
      );

      if (result.rows.length === 0) {
        return res.status(401).json({
          message: "Invalid email or password",
        });
      }

      const account = result.rows[0];

      if (!account.password_hash) {
        return res.status(401).json({
          message: "Invalid email or password",
        });
      }

      const passwordIsValid = await argon2.verify(
        account.password_hash,
        password,
      );

      if (!passwordIsValid) {
        return res.status(401).json({
          message: "Invalid email or password",
        });
      }

      const guestId = req.get("X-Guest-ID");

      await mergeGuestCart(guestId, account.id);

      return req.session.regenerate((error) => {
        if (error) {
          return res.status(500).json({ message: "Login failed" });
        }

        req.session.accountId = account.id;

        return req.session.save((error) => {
          if (error) {
            console.error("Login session save failed");
            return res.status(500).json({
              message: "Login failed",
            });
          }

          return res.status(200).json({
            message: "Login successful",
            account: {
              id: account.id,
              email: account.email,
            },
          });
        });
      });
    } catch (error) {
      console.error("Login error");

      return res.status(500).json({
        message: "Server error. Please try again later.",
      });
    }
  },
);

app.get("/api/accounts/me", async (req, res) => {
  const accountId = req.session.accountId;

  if (!accountId) {
    return res.status(401).json({
      message: "Not authenticated",
    });
  }

  try {
    const result = await db.query(
      `
            SELECT id, email
            FROM accounts
            WHERE id = $1
      `,
      [accountId],
    );

    if (!result.rows[0]) {
      return res.status(401).json({
        message: "Account not found",
      });
    }

    const account = result.rows[0];

    return res.json({
      account: {
        id: account.id,
        email: account.email,
      },
    });
  } catch (error) {
    console.error("Failed to fetch current account");
    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

app.post("/api/accounts/logout", requireTrustedOrigin, (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        message: "Logout failed",
      });
    }

    return res.status(200).json({
      message: "Logout successful",
    });
  });
});

app.get("/api/accounts/profile", async (req, res) => {
  const accountId = req.session.accountId;

  if (!accountId) {
    return res.status(401).json({
      message: "Not authenticated",
    });
  }

  try {
    const result = await db.query(
      `
            SELECT
              name, phone
            FROM accounts
              WHERE id = $1
      `,
      [accountId],
    );

    if (result.rows.length <= 0) {
      return res.status(404).json({
        message: "no account found",
      });
    } else {
      return res.json(result.rows[0]);
    }
  } catch (error) {
    console.error("Error fetching profile");

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

app.patch("/api/accounts/profile", requireAuth, async (req, res) => {
  const accountId = req.session.accountId;
  const { name, phone } = req.body;

  if (typeof name !== "string" || name.trim().length > 100) {
    return res.status(400).json({
      message: "Invalid name",
    });
  }

  if (
    typeof phone !== "string" ||
    (phone.trim() !== "" && !/^\+?[0-9]{10,15}$/.test(phone.trim()))
  ) {
    return res.status(400).json({
      message: "Invalid phone number",
    });
  }

  try {
    const result = await db.query(
      `
        UPDATE accounts
        SET name = $2,
            phone = $3
        WHERE id = $1
        RETURNING name, phone
      `,
      [accountId, name.trim(), phone.trim()],
      g,
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "No account found",
      });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error("Error updating profile");

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

app.delete("/api/accounts/me", async (req, res) => {
  const accountId = req.session.accountId;

  if (!accountId) {
    return res.status(401).json({
      message: "Not authenticated",
    });
  }

  const client = await sessionPool.connect();

  let transactionActive = false;

  try {
    await client.query(`BEGIN`);
    transactionActive = true;

    const cartItems = await client.query(
      `
          SELECT * FROM cart
          WHERE account_id = $1
          FOR UPDATE
      `,
      [accountId],
    );

    for (const cartItem of cartItems.rows) {
      const inventoryResult = await client.query(
        `
      UPDATE product_inventory pi
      SET quantity = pi.quantity + $1
      FROM product_colors c, product_sizes s
      WHERE pi.color_id = c.id
        AND pi.size_id = s.id
        AND c.product_id = $2
        AND c.name = $3
        AND s.size = $4
    `,
        [cartItem.quantity, cartItem.product_id, cartItem.color, cartItem.size],
      );

      if (inventoryResult.rowCount !== 1) {
        throw new Error(
          `Inventory variant not found for cart item ${cartItem.id}`,
        );
      }
    }

    await client.query(
      `
          DELETE FROM cart
          WHERE account_id = $1
      `,
      [accountId],
    );

    const result = await client.query(
      `
        DELETE FROM accounts
        WHERE id = $1
      `,
      [accountId],
    );

    if (result.rowCount === 0) {
      await client.query(`ROLLBACK`);
      transactionActive = false;
      return res.status(404).json({
        message: "Account not found",
      });
    }

    await client.query(`COMMIT`);
    transactionActive = false;

    req.session.destroy((error) => {
      if (error) {
        console.error("Failed to destroy session");
        return res.status(500).json({
          error: "Account deleted, but session destruction failed",
        });
      }

      return res.status(200).json({
        message: "Account deleted successfully",
      });
    });
  } catch (error) {
    if (transactionActive) {
      await client.query("ROLLBACK");
    }
    console.error("Failed to delete account");
    return res.status(500).json({
      error: "Failed to delete account",
    });
  } finally {
    client.release();
  }
});

function requireGoogleAuth(req, res, next) {
  if (!googleAuthConfigured) {
    return res.redirect(`${frontendUrl}/auth?error=google_unavailable`);
  }
  next();
}

async function completeGoogleLogin(req, res, accountId) {
  // Passport exposes this context only after validating the session-bound state.
  const context = req.authInfo?.state;
  if (
    !context ||
    Date.now() - context.createdAt > 10 * 60 * 1000 ||
    context.accountId !== (req.session.accountId || null)
  ) {
    return res.redirect(`${frontendUrl}/auth?error=google_auth`);
  }

  await mergeGuestCart(context.guestId, accountId);
  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
  req.session.accountId = accountId;
  await new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
  return res.redirect(`${frontendUrl}/`);
}

app.get(
  "/api/auth/google/callback",
  requireGoogleAuth,
  passport.authenticate("google", {
    failureRedirect: `${frontendUrl}/auth?error=google_auth`,
    session: false,
  }),
  async (req, res) => {
    try {
      const googleId = req.user.id;
      const email = req.user.emails?.[0]?.value?.trim().toLowerCase();
      const emailVerified = req.user._json?.email_verified === true;

      if (!email || !emailVerified) {
        return res.redirect(`${frontendUrl}/auth?error=google_email`);
      }

      const googleAccount = await db.query(
        "SELECT id FROM accounts WHERE google_id = $1",
        [googleId],
      );

      if (googleAccount.rows.length > 0) {
        return await completeGoogleLogin(req, res, googleAccount.rows[0].id);
      }

      const existingAccount = await db.query(
        "SELECT id FROM accounts WHERE email = $1",
        [email],
      );

      if (existingAccount.rows.length > 0) {
        return res.redirect(`${frontendUrl}/auth?error=account_exists`);
      }

      const result = await db.query(
        `INSERT INTO accounts (email, google_id, name)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [email, googleId, req.user.displayName || null],
      );

      return await completeGoogleLogin(req, res, result.rows[0].id);
    } catch (error) {
      console.error("Google callback error");
      return res.status(500).send("Google login failed");
    }
  },
);

app.post("/api/auth/google/prepare", (req, res) => {
  if (req.get("Origin") !== new URL(frontendUrl).origin) {
    return res.status(403).json({ message: "Invalid request origin" });
  }
  if (!googleAuthConfigured) {
    return res
      .status(503)
      .json({ message: "Google sign-in is not configured yet." });
  }

  const guestId = req.get("X-Guest-ID");
  const validGuestId =
    typeof guestId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      guestId,
    );
  const token = randomBytes(32).toString("hex");
  req.session.googleCart = {
    token,
    // Authenticated requests must never contribute a cart to another account.
    guestId: !req.session.accountId && validGuestId ? guestId : null,
    accountId: req.session.accountId || null,
    createdAt: Date.now(),
  };
  res.set("Cache-Control", "no-store");
  return req.session.save((error) => {
    if (error) {
      console.error("Google preparation session error");
      return res
        .status(500)
        .json({ message: "Unable to start Google sign-in" });
    }
    return res.json({ token });
  });
});

app.get("/api/auth/google", requireGoogleAuth, (req, res, next) => {
  const pending = req.session.googleCart;
  delete req.session.googleCart;
  if (
    req.query.token &&
    (!pending ||
      typeof req.query.token !== "string" ||
      req.query.token !== pending.token ||
      Date.now() - pending.createdAt > 10 * 60 * 1000 ||
      pending.accountId !== (req.session.accountId || null))
  ) {
    return res.redirect(`${frontendUrl}/auth?error=google_auth`);
  }
  const context = req.query.token
    ? pending
    : {
        guestId: null,
        accountId: req.session.accountId || null,
        createdAt: Date.now(),
      };
  return passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
    state: {
      guestId: context.guestId,
      accountId: context.accountId,
      createdAt: context.createdAt,
    },
  })(req, res, next);
});

const orderLimiter = createAuthLimiter({
  path: "/api/orders",
  windowMs: 15 * 60 * 1000,
  pool: sessionPool,
  isProduction,
  secret: process.env.AUTH_RATE_LIMIT_PROXY_SECRET,
  bucketKey: "orders",
  useAccountId: true,
});

app.post(
  "/api/orders",
  requireTrustedOrigin,
  orderLimiter,
  async (req, res) => {
    const {
      email,
      phone,
      deliveryMethod,
      city,
      branchNumber,
      address,
      paymentMethod,
    } = req.body;

    const { cartOwnerId, cartOwnerColumn, error } = getCartOwner(req);

    if (error) {
      return res.status(400).json({ error });
    }

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({ message: "Email is required" });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res
        .status(400)
        .json({ message: "Please enter a valid email address" });
    }

    if (phone !== undefined && phone !== null && phone !== "") {
      if (typeof phone !== "string" || !/^\+380\d{9}$/.test(phone)) {
        return res
          .status(400)
          .json({ message: "Please enter a valid phone number" });
      }
    }

    if (
      deliveryMethod !== "post_office" &&
      deliveryMethod !== "home_delivery"
    ) {
      return res.status(400).json({ message: "Invalid delivery method" });
    }

    if (typeof city !== "string" || !city.trim()) {
      return res.status(400).json({ message: "City is required" });
    }

    if (deliveryMethod === "post_office") {
      if (typeof branchNumber !== "string" || !branchNumber.trim()) {
        return res.status(400).json({ message: "Branch number is required" });
      }
    }

    if (deliveryMethod === "home_delivery") {
      if (typeof address !== "string" || !address.trim()) {
        return res.status(400).json({ message: "address is required" });
      }
    }

    if (paymentMethod !== "card" && paymentMethod !== "cash") {
      return res.status(400).json({
        message: "Invalid payment method",
      });
    }

    let client = null;

    try {
      client = await sessionPool.connect();

      await client.query(`BEGIN`);

      const cartResult = await client.query(
        `
          SELECT cart.*, products.name, products.price FROM cart
          JOIN products ON cart.product_id = products.id
          WHERE cart.${cartOwnerColumn} = $1
          FOR UPDATE OF cart
      `,
        [cartOwnerId],
      );

      if (cartResult.rows.length === 0) {
        await client.query(`ROLLBACK`);
        return res.status(400).json({ message: "Your cart is empty" });
      }

      const hasExpiredItems = cartResult.rows.some(
        (p) => new Date(p.expires_at).getTime() <= Date.now(),
      );

      if (hasExpiredItems) {
        await client.query(`ROLLBACK`);
        return res
          .status(409)
          .json({ message: "Cart reservation has expired" });
      }

      let subtotal = 0;

      for (const item of cartResult.rows) {
        const price = Number(item.price);
        const totalProductPrice = price * item.quantity;
        subtotal += totalProductPrice;
      }

      const cartLineCount = cartResult.rows.length;
      const deliveryFee =
        cartLineCount <= 3 ? 30 : cartLineCount <= 6 ? 50 : 75;
      const discountPercent =
        subtotal >= 30000
          ? 15
          : subtotal >= 2100
            ? 10
            : subtotal >= 1600
              ? 5
              : 0;
      const discount = (subtotal * discountPercent) / 100;
      const totalPrice = subtotal - discount + deliveryFee;

      const userId = cartOwnerColumn === "account_id" ? cartOwnerId : null;
      const guestId = cartOwnerColumn === "guest_id" ? cartOwnerId : null;

      const orderResult = await client.query(
        `
          INSERT INTO orders
           (user_id,
            email, 
            phone, 
            delivery_method, 
            city, 
            branch_number, 
            address, 
            payment_method, 
            total_price,
            guest_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING id
      `,
        [
          userId,
          email,
          phone,
          deliveryMethod,
          city,
          deliveryMethod === "post_office" ? branchNumber : null,
          deliveryMethod === "home_delivery" ? address : null,
          paymentMethod,
          totalPrice,
          guestId,
        ],
      );

      const orderId = orderResult.rows[0].id;

      for (const item of cartResult.rows) {
        await client.query(
          `
            INSERT INTO order_items
             (order_id,
              product_id, 
              product_name, 
              color, 
              size,
              quantity, 
              unit_price)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        `,
          [
            orderId,
            item.product_id,
            item.name,
            item.color,
            item.size,
            item.quantity,
            item.price,
          ],
        );
      }

      const cartIds = cartResult.rows.map((item) => item.id);

      await client.query(
        `
          DELETE FROM cart
          WHERE cart.${cartOwnerColumn} = $1
          AND id = ANY($2)
      `,
        [cartOwnerId, cartIds],
      );

      await client.query(`COMMIT`);

      return res
        .status(201)
        .json({ message: "Order placed successfully", orderId });
    } catch (error) {
      if (client !== null) {
        await client.query(`ROLLBACK`);
      }
      console.error("Failed to place order");
      return res.status(500).json({ message: "Failed to place order" });
    } finally {
      if (client !== null) {
        client.release();
      }
    }
  },
);

app.get("/api/orders/:id", async (req, res) => {
  const orderId = Number(req.params.id);

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ message: "Invalid order ID" });
  }

  const { cartOwnerId, cartOwnerColumn, error } = getCartOwner(req);

  if (error) {
    return res.status(400).json({ error });
  }

  const orderOwnerColumn =
    cartOwnerColumn === "account_id" ? "user_id" : "guest_id";

  try {
    const orderResult = await sessionPool.query(
      `
          SELECT * FROM orders
          WHERE id = $1
          AND ${orderOwnerColumn} = $2
        `,
      [orderId, cartOwnerId],
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const orderItemsResult = await sessionPool.query(
      `
          SELECT * FROM order_items
          WHERE order_id = $1
      `,
      [orderId],
    );

    return res
      .status(200)
      .json({ order: orderResult.rows[0], items: orderItemsResult.rows });
  } catch (error) {
    console.error("Failed to retrieve order");
    return res.status(500).json({ message: "Failed to retrieve order" });
  }
});

app.get("/api/order/history", async (req, res) => {
  const accountId = req.session.accountId;

  if (!accountId) {
    return res.status(401).json({ message: "No account found" });
  }

  try {
    const orderHistoryResult = await sessionPool.query(
      `
          SELECT
              o.id,
              o.created_at,
              o.total_price,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'quantity', item.quantity,
                  'image', (
                    SELECT i.image_url
                    FROM product_colors AS c
                    JOIN product_images AS i ON i.color_id = c.id
                    WHERE c.product_id = item.product_id
                      AND c.name = item.color
                    ORDER BY CASE WHEN i.side = 'front' THEN 0 ELSE 1 END
                    LIMIT 1
                  )
                ))
                FROM order_items AS item
                WHERE item.order_id = o.id
              ), '[]'::json) AS items
          FROM orders AS o
          WHERE o.user_id = $1
          ORDER BY o.created_at DESC
      `,
      [accountId],
    );

    return res.json(orderHistoryResult.rows);
  } catch (error) {
    console.error("Error retrieving order history");
    return res
      .status(500)
      .json({ message: "Failed to retrieve order history" });
  }
});

app.get("/api/cart/recommendations", async (req, res) => {
  const { cartOwnerId, cartOwnerColumn, error } = getCartOwner(req);

  if (error) {
    return res.status(400).json({ error });
  }
  try {
    const tagsResult = await sessionPool.query(
      `
          SELECT DISTINCT product_tags.tag_id
          FROM product_tags
          JOIN cart ON product_tags.product_id = cart.product_id
          WHERE cart.${cartOwnerColumn} = $1
      `,
      [cartOwnerId],
    );

    const tagIds = tagsResult.rows.map((tag) => tag.tag_id);

    const recommendationsResult = await sessionPool.query(
      `
          SELECT product_id, COUNT(tag_id) AS matching_tags
          FROM product_tags
          WHERE tag_id = ANY($1)
          AND product_id NOT IN (
            SELECT product_id
            FROM cart
            WHERE cart.${cartOwnerColumn} = $2
          )
            AND EXISTS (
              SELECT 1
              FROM product_colors
              JOIN product_inventory
                ON product_inventory.color_id = product_colors.id
              WHERE product_colors.product_id = product_tags.product_id
              AND product_inventory.quantity > 0
          )
          GROUP BY product_id
          ORDER BY matching_tags DESC, product_id ASC
          LIMIT 8
      `,
      [tagIds, cartOwnerId],
    );

    const recommendedIds = recommendationsResult.rows.map(
      (product) => product.product_id,
    );

    const productsResult = await sessionPool.query(
      `
          SELECT
            id,
            name,
            price,
            old_price,
            rating,
            is_featured,
            category,
            subcategory,
            (
              SELECT json_object_agg(i.side, i.image_url)
              FROM product_images AS i
              WHERE i.color_id = (
                SELECT c.id
                FROM product_colors AS c
                WHERE c.product_id = p.id
                ORDER BY c.id
                LIMIT 1
              )
            ) AS images
          FROM products AS p
          WHERE p.id = ANY($1)
          ORDER BY array_position($1, p.id)
      `,
      [recommendedIds],
    );

    return res.status(200).json(productsResult.rows);
  } catch (error) {
    console.error("Error fetching recommendations");

    return res.status(500).json({
      error: "Failed to fetch recommendations",
    });
  }
});

app.get("/api/products/:id/recommendations", async (req, res) => {
  const productId = req.params.id;

  try {
    const tagsResult = await sessionPool.query(
      `
          SELECT product_tags.tag_id
          FROM product_tags
          WHERE product_tags.product_id = $1
      `,
      [productId],
    );

    const tagsId = tagsResult.rows.map((t) => t.tag_id);

    const recommendationsResult = await sessionPool.query(
      `
          SELECT product_id, COUNT(tag_id)
          FROM product_tags
          WHERE tag_id = ANY($1)
          AND product_id != $2
          GROUP BY product_id
          ORDER BY COUNT(tag_id) DESC
          LIMIT 8
      `,
      [tagsId, productId],
    );

    const recommendedIds = recommendationsResult.rows.map(
      (product) => product.product_id,
    );

    const productsResult = await sessionPool.query(
      `
          SELECT
            id,
            name,
            price,
            old_price,
            rating,
            is_featured,
            category,
            subcategory,
            (
              SELECT json_object_agg(i.side, i.image_url)
              FROM product_images AS i
              WHERE i.color_id = (
                SELECT c.id
                FROM product_colors AS c
                WHERE c.product_id = p.id
                ORDER BY c.id
                LIMIT 1
              )
            ) AS images
          FROM products AS p
          WHERE p.id = ANY($1)
          ORDER BY array_position($1, p.id)
      `,
      [recommendedIds],
    );

    return res.status(200).json(productsResult.rows);
  } catch (error) {
    console.error("Error fetching recommendations");

    return res.status(500).json({
      error: "Failed to fetch recommendations",
    });
  }
});

app.get("/api/products/:id/reviews", async (req, res) => {
  const { id } = req.params;
  let { page, sort } = req.query;
  const limit = 4;

  if (!page) {
    page = 1;
  }
  if (!sort) {
    sort = "newest";
  }

  const productId = Number(id);
  const pageNumber = Number(page);

  if (productId <= 0 || !Number.isInteger(productId)) {
    return res.status(400).json({ message: "Invalid id" });
  }
  if (pageNumber < 1 || !Number.isInteger(pageNumber)) {
    return res.status(400).json({ message: "Invalid page" });
  }

  if (sort !== "newest" && sort !== "highest" && sort !== "lowest") {
    return res.status(400).json({ message: "Invalid sort method" });
  }

  const offset = (pageNumber - 1) * limit;

  const orderBy =
    sort === "newest"
      ? "created_at DESC, id DESC"
      : sort === "highest"
        ? "rating DESC, created_at DESC, id DESC"
        : sort === "lowest"
          ? "rating ASC, created_at DESC, id DESC"
          : "";

  try {
    const reviewsResult = await sessionPool.query(
      `
        SELECT id, author_name, rating, review_text, created_at FROM product_reviews
        WHERE product_id = $1
        ORDER BY ${orderBy}
        LIMIT $2 OFFSET $3
    `,
      [productId, limit, offset],
    );

    const countResult = await sessionPool.query(
      `
          SELECT COUNT(*)
          FROM product_reviews
          WHERE product_id = $1
      `,
      [productId],
    );

    const totalReviews = Number(countResult.rows[0].count);

    const totalPages = Math.ceil(totalReviews / limit);

    const reviews = reviewsResult.rows;

    return res.status(200).json({
      reviews,
      totalReviews,
      totalPages,
      currentPage: pageNumber,
      limit,
    });
  } catch (error) {
    console.error("Failed to fetch reviews");
    return res.status(500).json({ message: "Failed to fetch reviews" });
  }
});

const reviewLimiter = createAuthLimiter({
  path: "/api/products/:id/reviews",
  windowMs: 15 * 60 * 1000,
  pool: sessionPool,
  isProduction,
  secret: process.env.AUTH_RATE_LIMIT_PROXY_SECRET,
  bucketKey: "reviews",
  useAccountId: true,
});

app.post(
  "/api/products/:id/reviews",
  requireTrustedOrigin,
  reviewLimiter,
  async (req, res) => {
    let accountId = req.session?.accountId;
    let guestId = req.get("X-Guest-ID");

    if (accountId) {
      guestId = null;
    }
    if (guestId) {
      accountId = null;
    }

    if (!accountId && !guestId) {
      return res
        .status(400)
        .json({ message: "User or guest identification is missing" });
    }

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (guestId && !uuidRegex.test(guestId)) {
      return res.status(400).json({ message: "Invalid guest ID" });
    }

    const { id } = req.params;

    const { userName, reviewText, rating } = req.body;

    const productId = Number(id);

    if (productId <= 0 || !Number.isInteger(productId)) {
      return res.status(400).json({ message: "Invalid id" });
    }

    if (
      typeof userName !== "string" ||
      !userName.trim() ||
      userName.length > 50
    ) {
      return res.status(400).json({ message: "invalid user name" });
    }

    if (typeof reviewText !== "string" || !reviewText.trim()) {
      return res.status(400).json({ message: "invalid review text" });
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: "invalid rating" });
    }

    let client;
    try {
      client = await sessionPool.connect();

      await client.query(`BEGIN`);

      const productResult = await client.query(
        `
          SELECT * FROM products
          WHERE id = $1
          FOR UPDATE
      `,
        [productId],
      );

      if (productResult.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "no product found" });
      }
      const reviewResult = await client.query(
        `
          INSERT INTO product_reviews (product_id, author_name, review_text, rating, account_id, guest_id)
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING *
      `,
        [productId, userName, reviewText, rating, accountId, guestId],
      );

      const averageReviewResult = await client.query(
        `
          SELECT COUNT(*) AS total_reviews, AVG(rating) AS average_rating
          FROM product_reviews
          WHERE product_id = $1
      `,
        [productId],
      );

      const averageRating = Number(
        Number(averageReviewResult.rows[0].average_rating).toFixed(1),
      );
      const totalReviews = Number(averageReviewResult.rows[0].total_reviews);

      const finallRatingResult = await client.query(
        `
          UPDATE products
          SET rating = $1, reviews_count = $2
          WHERE id = $3
      `,
        [averageRating, totalReviews, productId],
      );

      await client.query(`COMMIT`);

      return res.status(201).json({ review: reviewResult.rows[0] });
    } catch (error) {
      if (client) {
        await client.query(`ROLLBACK`);
      }
      console.error("Failed to submit review");
      if (
        error.code === "23505" &&
        (error.constraint === "unique_account_review" ||
          error.constraint === "unique_guest_review")
      ) {
        return res
          .status(409)
          .json({ message: "You have already reviewed this product" });
      }
      return res.status(500).json({ message: "Failed to leave a review" });
    } finally {
      if (client) {
        client.release();
      }
    }
  },
);

app.get("/api/admin/check", async (req, res) => {
  const accountId = req.session?.accountId;

  if (!accountId)
    return res.status(401).json({ message: "user is not logged in" });

  try {
    const usersResult = await sessionPool.query(
      `
          SELECT id, role FROM accounts
          WHERE id = $1
          AND role = 'admin'
      `,
      [accountId],
    );

    if (usersResult.rows.length === 0) {
      return res.status(403).json({ message: "user dont have permission" });
    }

    return res.status(200).json({ isAdmin: true });
  } catch (error) {
    console.error("Failed to check admin status");
    return res.status(500).json({ message: "пішов нахуй" });
  }
});

app.get("/api/admin/dashboard", async (req, res) => {
  const accountId = req.session?.accountId;

  if (!accountId)
    return res.status(401).json({ message: "user is not logged in" });

  try {
    const usersResult = await sessionPool.query(
      `
          SELECT id, role FROM accounts
          WHERE id = $1
          AND role = 'admin'
      `,
      [accountId],
    );

    if (usersResult.rows.length === 0) {
      return res.status(403).json({ message: "user dont have permission" });
    }

    const orderResult = await sessionPool.query(
      `
          SELECT COUNT(*) FROM orders
      `,
    );
    const accountsResult = await sessionPool.query(
      `
          SELECT COUNT(*) FROM accounts
          WHERE role != 'admin'
      `,
    );
    const productsResult = await sessionPool.query(
      `
          SELECT COUNT(*) FROM products
      `,
    );
    const reviewsResult = await sessionPool.query(
      `
          SELECT COUNT(*) FROM product_reviews
      `,
    );

    const salesResult = await sessionPool.query(`
        SELECT
            TO_CHAR(days.date, 'DD.MM') AS date,
            COALESCE(SUM(orders.total_price), 0)::float8 AS revenue
        FROM generate_series(
            CURRENT_DATE - INTERVAL '29 days',
            CURRENT_DATE,
            INTERVAL '1 day'
        ) AS days(date)
        LEFT JOIN orders
            ON DATE(orders.created_at) = days.date::date
        GROUP BY days.date
        ORDER BY days.date
    `);

    const recentOrdersResult = await sessionPool.query(
      `
          SELECT id, user_id, guest_id, total_price, status, created_at,
           CASE 
            WHEN user_id IS NULL THEN 'Guest'
            ELSE 'User'
          END AS customer_type
          FROM orders
          ORDER BY created_at DESC
          LIMIT 5

      `,
    );

    const lowStockResult = await sessionPool.query(
      `
          SELECT
            products.id AS product_id,
            products.name AS product_name,
            product_colors.name AS color,
            product_sizes.size,
            product_inventory.quantity
          FROM product_inventory
          JOIN product_colors
          ON product_inventory.color_id = product_colors.id
          JOIN product_sizes
          ON product_inventory.size_id = product_sizes.id
          JOIN products
          ON product_colors.product_id = products.id
          WHERE quantity <= 5
          ORDER BY product_inventory.quantity
          LIMIT 5
      `,
    );

    const ordersCount = Number(orderResult.rows[0].count);
    const accountsCount = Number(accountsResult.rows[0].count);
    const productsCount = Number(productsResult.rows[0].count);
    const reviewsCount = Number(reviewsResult.rows[0].count);

    const recentOrders = recentOrdersResult.rows;
    const lowStock = lowStockResult.rows;

    return res.status(200).json({
      ordersCount,
      accountsCount,
      productsCount,
      reviewsCount,
      sales: salesResult.rows,
      recentOrders,
      lowStock,
    });
  } catch (error) {
    console.error("Failed to fetch admin dashboard");
    return res.status(500).json({ message: "fuck u" });
  }
});

function requireTrustedOrigin(req, res, next) {
  const origin = req.get("Origin");

  if (origin !== frontendUrl) {
    return res.status(403).json({
      message: "Forbidden origin",
    });
  }

  next();
}

app.post(
  "/api/admin/products",
  requireAdmin,
  requireTrustedOrigin,
  productUpload.any(),
  async (req, res) => {
    let client;

    try {
      const {
        name,
        price,
        oldPrice,
        shortDescription,
        shortDescriptionUk,
        category,
        subCategory,
        description,
        descriptionUk,

        material,
        materialUk,
        fit,
        fitUk,
        gender,
        genderUk,
        season,
        seasonUk,
        care,
        careUk,
        country,
        countryUk,
        features,
        tags,
        styles,
        ukrainianName,
        englishKeywords,
        ukrainianKeywords,
      } = req.body;

      const colors = JSON.parse(req.body.colors);

      const requiredInputs = [
        name,
        price,
        category,
        subCategory,
        shortDescription,
        shortDescriptionUk,
        description,
        descriptionUk,
        material,
        materialUk,
        fit,
        fitUk,
        gender,
        genderUk,
        season,
        seasonUk,
        care,
        careUk,
        country,
        countryUk,
        tags,
        styles,
        ukrainianName,
        englishKeywords,
        ukrainianKeywords,
      ];

      if (
        requiredInputs.some(
          (input) => typeof input !== "string" || input.trim() === "",
        )
      ) {
        return res.status(400).json({
          message: "Required product fields cannot be blank",
        });
      }

      let featurePairs;
      try {
        featurePairs = JSON.parse(features);
      } catch {
        return res.status(400).json({ message: "Invalid product features" });
      }

      if (
        typeof features !== "string" ||
        !Array.isArray(featurePairs) ||
        featurePairs.length === 0 ||
        featurePairs.some(
          (feature) =>
            typeof feature?.en !== "string" ||
            !feature.en.trim() ||
            typeof feature?.uk !== "string" ||
            !feature.uk.trim(),
        )
      ) {
        return res.status(400).json({
          message: "Each feature requires English and Ukrainian text",
        });
      }

      if (shortDescriptionUk.length > 160) {
        return res.status(400).json({
          message: "Ukrainian short description must be at most 160 characters",
        });
      }

      if (descriptionUk.length > 2000) {
        return res.status(400).json({
          message: "Ukrainian full description must be at most 2000 characters",
        });
      }

      if (Number(price) <= 0) {
        return res.status(400).json({
          message: "Price must be greater than zero",
        });
      }

      const hasOldPrice =
        oldPrice !== undefined &&
        (typeof oldPrice !== "string" || oldPrice.trim() !== "");

      if (
        hasOldPrice &&
        (typeof oldPrice !== "string" ||
          !Number.isFinite(Number(oldPrice)) ||
          Number(oldPrice) <= Number(price))
      ) {
        return res.status(400).json({
          message: "Old price must be greater than the current price",
        });
      }

      if (colors.length < 1) {
        return res.status(400).json({
          message: "At least one product color is required",
        });
      }

      const { fileTypeFromBuffer } = await import("file-type");

      const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

      for (const file of req.files) {
        const fileType = await fileTypeFromBuffer(file.buffer);

        if (!fileType || !allowedTypes.includes(fileType.mime)) {
          return res.status(400).json({
            message: "Invalid image format",
          });
        }
      }

      const uploadedImages = [];

      for (const file of req.files) {
        const uploadResult = await new Promise((resolve, reject) => {
          cloudinary.uploader
            .upload_stream({ folder: "products" }, (error, result) => {
              if (error) {
                reject(error);
              } else {
                resolve(result);
              }
            })
            .end(file.buffer);
        });

        const parts = file.fieldname.split("_");

        uploadedImages.push({
          colorName: parts[0],
          side: parts[1],
          url: uploadResult.secure_url,
        });
      }

      client = await sessionPool.connect();

      await client.query(`BEGIN`);

      const productResult = await client.query(
        `
          INSERT INTO products
          (name, price, old_price, short_description, category, subcategory, rating, reviews_count, description)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING id
      `,
        [
          name,
          price,
          hasOldPrice ? oldPrice : null,
          shortDescription,
          category,
          subCategory,
          0,
          0,
          description,
        ],
      );

      const sizeIds = {};

      for (const size of colors[0].sizes) {
        const sizeResult = await client.query(
          `
            INSERT INTO product_sizes (product_id, size)
            VALUES ($1, $2)
            RETURNING id
        `,
          [productResult.rows[0].id, size.size],
        );

        sizeIds[size.size] = sizeResult.rows[0].id;
      }

      for (const color of colors) {
        const colorsResult = await client.query(
          `
          INSERT INTO product_colors (product_id, name, value)
          VALUES ($1, $2, $3)
          RETURNING id
      `,
          [productResult.rows[0].id, color.name, color.value],
        );

        for (const colorSize of color.sizes) {
          await client.query(
            `
              INSERT INTO product_inventory (color_id, size_id, quantity)
              VALUES ($1, $2, $3)
          `,
            [
              colorsResult.rows[0].id,
              sizeIds[colorSize.size],
              Number(colorSize.quantity),
            ],
          );
        }

        const colorImages = uploadedImages.filter(
          (image) => image.colorName === color.name,
        );

        for (const image of colorImages) {
          await client.query(
            `
              INSERT INTO product_images (color_id, side, image_url)
              VALUES ($1, $2, $3)
          `,
            [colorsResult.rows[0].id, image.side, image.url],
          );
        }
      }

      await client.query(
        `
          INSERT INTO product_details
          (product_id, material, fit, gender, season, care, country,
           material_uk, fit_uk, gender_uk, season_uk, care_uk, country_uk)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      `,
        [
          productResult.rows[0].id,
          material,
          fit,
          gender,
          season,
          care,
          country,
          materialUk.trim(),
          fitUk.trim(),
          genderUk.trim(),
          seasonUk.trim(),
          careUk.trim(),
          countryUk.trim(),
        ],
      );

      for (const [index, feature] of featurePairs.entries()) {
        await client.query(
          `
            INSERT INTO product_features (product_id, feature, feature_order, feature_uk)
            VALUES ($1, $2, $3, $4)
          `,
          [
            productResult.rows[0].id,
            feature.en.trim(),
            index + 1,
            feature.uk.trim(),
          ],
        );
      }

      const tagParts = tags.split(",");
      const formattedTags = tagParts.map((t) => t.trim());

      for (const tag of formattedTags) {
        const tagsResult = await client.query(
          `
          SELECT id FROM tags
          WHERE name = $1
      `,
          [tag],
        );

        let tagId;

        if (tagsResult.rows.length > 0) {
          tagId = tagsResult.rows[0].id;
        } else {
          const tagIdResult = await client.query(
            `
              INSERT INTO tags (name)
              VALUES ($1)
              RETURNING id
          `,
            [tag],
          );

          tagId = tagIdResult.rows[0].id;
        }

        await client.query(
          `
            INSERT INTO product_tags (product_id, tag_id)
            VALUES ($1, $2)
        `,
          [productResult.rows[0].id, tagId],
        );
      }

      const stylesParts = styles.split(",");
      const foramttedStyles = stylesParts.map((s) => s.trim());

      for (const style of foramttedStyles) {
        const styleResult = await client.query(
          `
            SELECT id FROM styles
            WHERE name = $1
        `,
          [style],
        );

        let styleId;

        if (styleResult.rows.length > 0) {
          styleId = styleResult.rows[0].id;
        } else {
          const styleIdResult = await client.query(
            `
            INSERT INTO styles (name)
            VALUES ($1)
            RETURNING id
        `,
            [style],
          );

          styleId = styleIdResult.rows[0].id;
        }

        await client.query(
          `
            INSERT INTO product_styles (product_id, style_id)
            VALUES ($1, $2)
        `,
          [productResult.rows[0].id, styleId],
        );
      }

      const formattedEnKeys = englishKeywords.split(",").map((s) => s.trim());

      const formattedUaKeys = ukrainianKeywords.split(",").map((s) => s.trim());

      await client.query(
        `
            INSERT INTO product_translations
            (product_id, language, name, search_keywords)
            VALUES ($1, $2, $3, $4)
        `,
        [productResult.rows[0].id, "en", name, formattedEnKeys],
      );

      await client.query(
        `
            INSERT INTO product_translations
            (product_id, language, name, search_keywords, short_description, description)
            VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [
          productResult.rows[0].id,
          "uk",
          ukrainianName,
          formattedUaKeys,
          shortDescriptionUk.trim(),
          descriptionUk.trim(),
        ],
      );

      await client.query(`COMMIT`);

      const pId = productResult.rows[0].id;

      return res.status(201).json({ message: "succesful", pId });
    } catch (error) {
      if (client) {
        await client.query(`ROLLBACK`);
      }
      console.error("Failed to create product");
      return res.status(500).json({ message: "failed to load product" });
    } finally {
      if (client) {
        client.release();
      }
    }
  },
);

app.get("/api/admin/inventory", async (req, res) => {
  const accountId = req.session?.accountId;

  if (!accountId) return res.status(401).json({ message: "user not found" });

  try {
    const adminResult = await sessionPool.query(
      `
        SELECT id FROM accounts
        WHERE id = $1
        AND role = 'admin' 
    `,
      [accountId],
    );

    if (adminResult.rows.length === 0) {
      return res.status(403).json({ message: "not allowed to add products" });
    }

    const productsResult = await sessionPool.query(
      `
         SELECT products.id, products.name, product_inventory.quantity, product_images.image_url,
         product_colors.name AS color, product_sizes.size, product_colors.value,
         product_colors.id AS color_id, product_sizes.id AS size_id
         FROM products
         JOIN product_colors ON product_colors.product_id = products.id
         JOIN product_sizes ON product_sizes.product_id = products.id
         JOIN product_inventory 
         ON product_inventory.color_id = product_colors.id
         AND product_inventory.size_id = product_sizes.id
         LEFT JOIN product_images
         ON product_images.color_id = product_colors.id
         AND product_images.side = 'front'
         ORDER BY products.id
      `,
    );

    const groupedProducts = [];

    for (const p of productsResult.rows) {
      let existingProduct = groupedProducts.find(
        (product) => product.id === p.id,
      );

      if (!existingProduct) {
        existingProduct = {
          id: p.id,
          name: p.name,
          image_url: p.image_url,
          colors: [],
        };

        groupedProducts.push(existingProduct);
      }

      let existingColor = existingProduct.colors.find(
        (color) => color.id === p.color_id,
      );

      if (!existingColor) {
        existingColor = {
          id: p.color_id,
          name: p.color,
          value: p.value,
          sizes: [],
        };

        existingProduct.colors.push(existingColor);
      }

      existingColor.sizes.push({
        id: p.size_id,
        size: p.size,
        quantity: p.quantity,
      });
    }

    return res.json(groupedProducts);
  } catch (error) {
    console.error("Failed to fetch inventory");
    return res.status(500).json({ message: "Failed to fetch inventory" });
  }
});

app.patch("/api/admin/inventory/:productId", async (req, res) => {
  const accountId = req.session?.accountId;

  if (!accountId) {
    return res.status(401).json({ message: "no user" });
  }

  let client;

  try {
    const adminResult = await sessionPool.query(
      `
        SELECT id FROM accounts
        WHERE id = $1
        AND role = 'admin' 
    `,
      [accountId],
    );

    if (adminResult.rows.length === 0) {
      return res
        .status(403)
        .json({ message: "You do not have permission to update inventory" });
    }

    const { changes } = req.body;
    if (!Array.isArray(changes) || changes.length === 0) {
      return res.status(400).json({ message: "bad request" });
    }

    for (const c of changes) {
      if (
        c === null ||
        typeof c !== "object" ||
        !Number.isInteger(c.colorId) ||
        c.colorId <= 0 ||
        !Number.isInteger(c.sizeId) ||
        c.sizeId <= 0 ||
        !Number.isInteger(c.oldQuantity) ||
        c.oldQuantity < 0 ||
        !Number.isInteger(c.quantity) ||
        c.quantity < 0
      ) {
        return res.status(400).json({ message: "invalid data" });
      }
    }

    const productId = Number(req.params.productId);

    if (!Number.isInteger(productId) || !productId || Number(productId) < 0) {
      return res
        .status(400)
        .json({ message: "product nor found or invalid id" });
    }

    client = await sessionPool.connect();

    await client.query(`BEGIN`);

    for (const c of changes) {
      const idsResult = await client.query(
        `
          SELECT i.quantity FROM product_inventory AS i
          JOIN product_colors AS c ON i.color_id = c.id
          JOIN product_sizes AS s ON i.size_id = s.id
          WHERE i.color_id = $1
          AND i.size_id = $2
          AND c.product_id = $3
          AND s.product_id = $3
          FOR UPDATE OF i
      `,
        [c.colorId, c.sizeId, productId],
      );

      if (idsResult.rows.length === 0) {
        await client.query(`ROLLBACK`);
        return res.status(404).json({ message: "not found" });
      }

      if (c.oldQuantity !== idsResult.rows[0].quantity) {
        await client.query("ROLLBACK");
        return res.status(409).json({ message: "conflict with quantity" });
      }

      await client.query(
        `
            UPDATE product_inventory AS i
            SET quantity = $1
            WHERE i.color_id = $2
            AND i.size_id = $3
        `,
        [c.quantity, c.colorId, c.sizeId],
      );
    }

    await client.query(`COMMIT`);

    return res.status(200).json({ message: "Inventory updated successfully" });
  } catch (error) {
    if (client) {
      await client.query(`ROLLBACK`);
    }
    return res.status(500).json({ message: "server error" });
  } finally {
    if (client) {
      client.release();
    }
  }
});

app.get("/api/admin/orders", async (req, res) => {
  const accountId = req.session?.accountId;

  if (!accountId) return res.status(401).json({ message: "no user" });

  try {
    const adminResult = await sessionPool.query(
      `
        SELECT id FROM accounts
        WHERE id = $1
        AND role = 'admin' 
    `,
      [accountId],
    );

    if (adminResult.rows.length === 0) {
      return res
        .status(403)
        .json({ message: "You do not have permission to update inventory" });
    }

    let { limit, page } = req.query;

    if (!limit) limit = 10;
    if (!page) page = 1;

    limit = Number(limit);
    page = Number(page);

    if (
      !Number.isInteger(limit) ||
      !Number.isInteger(page) ||
      limit < 1 ||
      page < 1
    ) {
      return res.status(400).json({ message: "invalid data" });
    }

    const offset = (page - 1) * limit;

    const ordersResult = await sessionPool.query(
      `
          SELECT 
          o.id, o.total_price, o.created_at, item.quantity, o.email, 
          o.phone, o.address, o.city, item.product_name, item.color,
          item.size, item.unit_price, i.image_url, o.delivery_method, o.branch_number
          FROM
          (
            SELECT * FROM orders
            ORDER BY created_at DESC
            LIMIT $1
            OFFSET $2
          ) AS o
          JOIN order_items AS item ON item.order_id = o.id
          LEFT JOIN product_colors AS c 
          ON c.product_id = item.product_id 
          AND c.name = item.color
          LEFT JOIN product_images as i
          ON i.color_id = c.id
          AND i.side = 'front'
          ORDER BY created_at DESC
      `,
      [limit, offset],
    );

    if (ordersResult.rows.length === 0) {
      return res.status(404).json({ message: "no orders found" });
    }

    const orderCountResult = await sessionPool.query(
      `
          SELECT COUNT(*) FROM orders
      `,
    );

    const totalOrders = Number(orderCountResult.rows[0].count);
    const totalPages = Math.ceil(totalOrders / limit);

    const groupedOrders = [];

    for (const o of ordersResult.rows) {
      let existingOrder = groupedOrders.find((order) => order.id === o.id);

      if (!existingOrder) {
        existingOrder = {
          id: o.id,
          total_price: o.total_price,
          created_at: o.created_at,
          email: o.email,
          phone: o.phone,
          address: o.address,
          city: o.city,
          delivery_method: o.delivery_method,
          branch_number: o.branch_number,
          items: [],
        };
        groupedOrders.push(existingOrder);
      }

      existingOrder.items.push({
        product_name: o.product_name,
        color: o.color,
        size: o.size,
        quantity: o.quantity,
        unit_price: o.unit_price,
        image_url: o.image_url,
      });
    }

    return res
      .status(200)
      .json({ orders: groupedOrders, totalOrders, totalPages });
  } catch (error) {
    return res.status(500).json({ message: "failed to load orders" });
  }
});

app.get("/api/admin/customers", async (req, res) => {
  const accountId = req.session?.accountId;

  if (!accountId) return res.status(401).json({ message: "no user" });

  try {
    const adminResult = await sessionPool.query(
      `
        SELECT id FROM accounts
        WHERE id = $1
        AND role = 'admin' 
    `,
      [accountId],
    );

    if (adminResult.rows.length === 0) {
      return res
        .status(403)
        .json({ message: "You do not have permission to update inventory" });
    }

    let { limit, page } = req.query;

    if (!limit) limit = 10;
    if (!page) page = 1;

    limit = Number(limit);
    page = Number(page);

    if (
      !Number.isInteger(limit) ||
      !Number.isInteger(page) ||
      limit < 1 ||
      page < 1
    ) {
      return res.status(400).json({ message: "invalid data" });
    }

    const offset = (page - 1) * limit;

    const customersResult = await sessionPool.query(
      `
          SELECT a.id, a.email, a.role, a.created_at,
          COUNT(o.id) AS total_orders,
          COALESCE(SUM(o.total_price), 0) AS total_spent
          FROM accounts AS a
          LEFT JOIN orders AS o 
          ON a.id = o.user_id
          GROUP BY a.id
          ORDER BY a.created_at DESC
          LIMIT $1 OFFSET $2
      `,
      [limit, offset],
    );

    const accountsResult = await sessionPool.query(
      `
          SELECT COUNT(id) FROM accounts
      `,
    );

    const totalAccounts = Number(accountsResult.rows[0].count);
    const totalPages = Math.ceil(totalAccounts / limit);

    return res
      .status(200)
      .json({ accounts: customersResult.rows, totalAccounts, totalPages });
  } catch (error) {
    return res.status(500).json({ message: "failed to load users" });
  }
});

app.get("/api/admin/customer_orders", async (req, res) => {
  const { accountId } = req.query;
  if (!accountId) return res.status(400).json({ message: "no user found" });

  const userId = req.session?.accountId;
  if (!userId) return res.status(401).json({ message: "no user found" });

  try {
    const adminResult = await sessionPool.query(
      `
          SELECT id FROM accounts
          WHERE id = $1
          AND role = 'admin'
      `,
      [userId],
    );

    if (adminResult.rows.length === 0) {
      return res.status(403).json({ message: "not allowed to view orders" });
    }

    const ordersResult = await sessionPool.query(
      `
          SELECT o.id, o.total_price, o.created_at
          FROM orders AS o
          WHERE o.user_id = $1
      `,
      [accountId],
    );

    if (ordersResult.rows.length === 0) {
      return res.status(404).json({ message: "no orders found" });
    }

    return res.status(200).json({ userOrders: ordersResult.rows });
  } catch (error) {
    return res.status(500).json({ message: "failed to load orders" });
  }
});

app.delete("/api/admin/customers", async (req, res) => {
  const { accountId } = req.query;
  const user_id = req.session.accountId;

  if (!accountId) {
    return res.status(400).json({ message: "No user found" });
  }

  let client;

  try {
    const adminResult = await sessionPool.query(
      `
        SELECT id FROM accounts
        WHERE id = $1
        AND role = 'admin'
      `,
      [user_id],
    );

    if (adminResult.rows.length === 0) {
      return res.status(403).json({
        message: "You do not have permission to delete accounts",
      });
    }

    client = await sessionPool.connect();

    await client.query(`BEGIN`);

    const accountResult = await client.query(
      `
        SELECT id FROM accounts
        WHERE id = $1
        AND role != 'admin'
        FOR UPDATE
      `,
      [accountId],
    );

    if (accountResult.rows.length === 0) {
      await client.query(`ROLLBACK`);
      return res.status(404).json({
        message: "Could not delete account",
      });
    }

    const cartItems = await client.query(
      `
        SELECT * FROM cart
        WHERE account_id = $1
        FOR UPDATE
      `,
      [accountId],
    );

    for (const cartItem of cartItems.rows) {
      const inventoryResult = await client.query(
        `
          UPDATE product_inventory pi
          SET quantity = pi.quantity + $1
          FROM product_colors c, product_sizes s
          WHERE pi.color_id = c.id
            AND pi.size_id = s.id
            AND c.product_id = $2
            AND s.product_id = $2
            AND c.name = $3
            AND s.size = $4
        `,
        [cartItem.quantity, cartItem.product_id, cartItem.color, cartItem.size],
      );

      if (inventoryResult.rowCount !== 1) {
        throw new Error(
          `Inventory variant not found for cart item ${cartItem.id}`,
        );
      }
    }

    await client.query(
      `
        DELETE FROM cart
        WHERE account_id = $1
      `,
      [accountId],
    );

    const deleteResult = await client.query(
      `
        DELETE FROM accounts
        WHERE id = $1
        AND role != 'admin'
        RETURNING id
      `,
      [accountId],
    );

    if (deleteResult.rowCount === 0) {
      await client.query(`ROLLBACK`);
      return res.status(404).json({
        message: "Could not delete account",
      });
    }

    await client.query(
      `
        DELETE FROM session
        WHERE sess->>'accountId' = $1
      `,
      [deleteResult.rows[0].id],
    );

    await client.query(`COMMIT`);

    return res.status(200).json({
      message: "Successfully deleted account",
    });
  } catch (error) {
    console.error("Failed to delete account:", error);

    if (client) {
      try {
        await client.query(`ROLLBACK`);
      } catch {
        client.release(true);
        client = undefined;
      }
    }

    return res.status(500).json({
      message: "Failed to delete account",
    });
  } finally {
    if (client) client.release();
  }
});

app.get("/api/admin/reviews", async (req, res) => {
  const accountId = req.session?.accountId;

  if (!accountId) return res.status(401).json({ message: "no user" });

  try {
    const adminResult = await sessionPool.query(
      `
        SELECT id FROM accounts
        WHERE id = $1
        AND role = 'admin' 
    `,
      [accountId],
    );

    if (adminResult.rows.length === 0) {
      return res
        .status(403)
        .json({ message: "You do not have permission to view reviews" });
    }

    let { limit, page } = req.query;

    if (!limit) limit = 10;
    if (!page) page = 1;

    limit = Number(limit);
    page = Number(page);

    if (
      !Number.isInteger(limit) ||
      !Number.isInteger(page) ||
      limit < 1 ||
      page < 1
    ) {
      return res.status(400).json({ message: "invalid data" });
    }

    const offset = (page - 1) * limit;

    const reviewsResult = await sessionPool.query(
      `
          SELECT 
          id, product_id, author_name,
          review_text, rating, created_at
          FROM product_reviews
          ORDER BY created_at DESC, id DESC
          LIMIT $1 OFFSET $2
      `,
      [limit, offset],
    );

    if (reviewsResult.rows.length === 0) {
      return res.status(404).json({ message: "no reviews found" });
    }

    const reviewsCount = await sessionPool.query(
      `
          SELECT COUNT(*) FROM product_reviews
      `,
    );

    const totalReviews = Number(reviewsCount.rows[0].count);
    const totalPages = Math.ceil(totalReviews / limit);

    return res
      .status(200)
      .json({ reviews: reviewsResult.rows, totalReviews, totalPages });
  } catch {
    return res.status(500).json({ message: "Failed to fetch reviews" });
  }
});

app.delete("/api/admin/reviews", async (req, res) => {
  const accountId = req.session?.accountId;

  const { reviewId } = req.query;

  if (!accountId) return res.status(401).json({ message: "no user found" });

  if (
    typeof reviewId !== "string" ||
    !/^\d+$/.test(reviewId) ||
    Number(reviewId) < 1 ||
    Number(reviewId) > 2147483647
  ) {
    return res.status(400).json({ message: "Invalid review ID" });
  }

  let client;
  try {
    const adminResult = await sessionPool.query(
      `
          SELECT id FROM accounts
          WHERE id = $1
          AND role = 'admin'
      `,
      [accountId],
    );

    if (adminResult.rows.length === 0) {
      return res.status(403).json({ message: "not allowed to delete reviews" });
    }

    client = await sessionPool.connect();

    await client.query(`BEGIN`);

    const productResult = await client.query(
      `
          SELECT products.id
          FROM products
          JOIN product_reviews ON product_reviews.product_id = products.id
          WHERE product_reviews.id = $1
          FOR UPDATE OF products
      `,
      [reviewId],
    );

    if (productResult.rowCount === 0) {
      await client.query(`ROLLBACK`);
      return res.status(404).json({ message: "Review not found" });
    }

    const productId = productResult.rows[0].id;
    const deleteResult = await client.query(
      `
          DELETE FROM product_reviews
          WHERE id = $1 AND product_id = $2
      `,
      [reviewId, productId],
    );

    if (deleteResult.rowCount === 0) {
      await client.query(`ROLLBACK`);

      return res.status(404).json({ message: "Review not found" });
    }

    const averageReviewResult = await client.query(
      `
          SELECT COUNT(*) AS total_reviews, AVG(rating) AS average_rating
          FROM product_reviews
          WHERE product_id = $1
      `,
      [productId],
    );

    const averageRating = Number(
      Number(averageReviewResult.rows[0].average_rating).toFixed(1),
    );
    const totalReviews = Number(averageReviewResult.rows[0].total_reviews);

    const updatedProductRating = await client.query(
      `
          UPDATE products
          SET rating = $1, reviews_count = $2
          WHERE id = $3
      `,
      [averageRating, totalReviews, productId],
    );

    if (updatedProductRating.rowCount !== 1) {
      throw new Error("Failed to update product rating");
    }

    await client.query(`COMMIT`);

    return res.status(204).end();
  } catch (error) {
    if (client) {
      try {
        await client.query(`ROLLBACK`);
      } catch {
        client.release(true);
        client = undefined;
      }
    }

    return res.status(500).json({ message: "Failed to delete review" });
  } finally {
    if (client) {
      client.release();
    }
  }
});

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
