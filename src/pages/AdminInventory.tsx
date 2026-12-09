import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL } from "../api";
import { translations } from "../locales/translations";
import "../styles/adminDashboard.scss";
import "../styles/adminInventory.scss";

type Product = {
  id: number;
  name: string;
  image_url: string | null;
  colors: {
    id: number;
    name: string;
    value: string;
    sizes: { size: string; quantity: number; id: number }[];
  }[];
};

type InventoryChange = {
  colorId: number;
  sizeId: number;
  oldQuantity: number;
  quantity: number;
};

function AdminInventory({ language }: { language: "en" | "uk" }) {
  const stockLabels = translations[language].adminStock;
  const [products, setProducts] = useState<Product[]>([]);
  const [originalProducts, setOriginalProducts] = useState<Product[]>([]);

  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState<{
    productId: number;
    invalidQuantities: Pick<InventoryChange, "colorId" | "sizeId">[];
  } | null>(null);

  const [isSending, setIsSending] = useState<boolean>(false);

  async function loadProducts() {
    try {
      const response = await fetch(`${API_URL}/api/admin/inventory`, {
        credentials: "include",
      });
      if (response.status === 401 || response.status === 403) {
        setError("Access denied");
        return;
      }
      if (!response.ok) throw new Error();
      const catalog: Product[] = await response.json();

      setProducts(catalog);
      setOriginalProducts(catalog);
    } catch {
      setError("Failed to load inventory");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  if (isLoading) return <p role="status">Loading inventory…</p>;
  if (error) return <p role="alert">{error}</p>;

  const query = search.trim().toLowerCase();
  const visibleProducts = products.filter(
    ({ name, id }) =>
      name.toLowerCase().includes(query) || id.toString().includes(query),
  );

  function updateQuantity(
    productId: number,
    colorId: number,
    sizeId: number,
    quantity: number,
  ) {
    const updatedProducts = products.map((product) => {
      if (product.id !== productId) {
        return product;
      }

      return {
        ...product,
        colors: product.colors.map((color) => {
          if (color.id !== colorId) {
            return color;
          }

          return {
            ...color,
            sizes: color.sizes.map((size) => {
              if (size.id !== sizeId) {
                return size;
              }

              return {
                ...size,
                quantity: quantity,
              };
            }),
          };
        }),
      };
    });

    setProducts(updatedProducts);
    setSaveError((current) => {
      if (current?.productId !== productId) return current;

      return {
        ...current,
        invalidQuantities: current.invalidQuantities.filter(
          (entry) => entry.colorId !== colorId || entry.sizeId !== sizeId,
        ),
      };
    });
  }

  async function saveChanges(productId: number) {
    const currentProduct = products.find((p) => p.id === productId);
    const originalProduct = originalProducts.find((p) => p.id === productId);

    if (!currentProduct || !originalProduct) return;

    const changes: InventoryChange[] = [];

    for (const c of currentProduct.colors) {
      const originalColor = originalProduct.colors.find(
        (color) => color.id === c.id,
      );

      if (!originalColor) return;

      for (const s of c.sizes) {
        const originalSize = originalColor.sizes.find(
          (size) => size.id === s.id,
        );

        if (!originalSize) return;

        if (s.quantity !== originalSize.quantity) {
          changes.push({
            colorId: c.id,
            sizeId: s.id,
            oldQuantity: originalSize.quantity,
            quantity: s.quantity,
          });
        }
      }
    }

    if (changes.length === 0) return;

    try {
      setSaveError(null);
      setIsSending(true);

      const res = await fetch(`${API_URL}/api/admin/inventory/${productId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes }),
      });

      if (res.status === 409) {
        alert(
          "Stock has changed since you opened this page. Please refresh and try again.",
        );
        return;
      }

      if (!res.ok) {
        setSaveError({
          productId,
          invalidQuantities: res.status === 400
            ? changes.filter(({ quantity }) => !Number.isInteger(quantity) || quantity < 0)
            : [],
        });
        return;
      }

      setOriginalProducts(
        originalProducts.map((p) => {
          if (p.id === productId) {
            return currentProduct;
          } else {
            return p;
          }
        }),
      );
    } catch {
      console.error("Saving inventory failed");
      setSaveError({ productId, invalidQuantities: [] });
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="admin-page admin-inventory">
      <aside className="admin-sidebar" aria-label="Admin panel">
        <header className="admin-brand">
          <div className="admin-brand-name">
            <Link to="/">WEAR</Link>
          </div>
          <p>Admin Panel</p>
        </header>
        <section>
          <p className="admin-section-label">Page</p>
          <ul className="admin-menu">
            <li aria-current="page">Inventory</li>
          </ul>
        </section>
        <section>
          <p className="admin-section-label">Functionality</p>
          <ul className="admin-menu">
            <li>
              <Link to="/adminDashboard">Dashboard</Link>
            </li>
            <li>
              <Link to="/adminProducts">Products</Link>
            </li>
            <li>
              <Link to="/adminOrders">Orders</Link>
            </li>
            <li>
              <Link to="/adminCustomers">Customers</Link>
            </li>
            <li>
              <Link to="/adminReviews">Reviews</Link>
            </li>
          </ul>
        </section>
      </aside>

      <section
        className="admin-inventory__content"
        aria-labelledby="inventory-heading"
      >
        <p className="visually-hidden" role="alert" lang={language}>
          {saveError && stockLabels.saveError}
          {Boolean(saveError?.invalidQuantities.length) && ` ${stockLabels.quantityError}`}
        </p>
        <header className="admin-inventory__heading">
          <h1 id="inventory-heading">Inventory</h1>
          <p>Manage product stock and availability</p>
        </header>

        <div className="admin-inventory__toolbar">
          <h2>All products ({products.length})</h2>
          <label className="admin-inventory__search">
            <input
              type="search"
              aria-label={stockLabels.search}
              lang={language}
              placeholder="Search by name"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="admin-inventory__list">
          {visibleProducts.length === 0 && <p>No products found.</p>}
          {visibleProducts.map((product) => {
            const sizes = [
              ...new Set(
                product.colors.flatMap((color) =>
                  color.sizes.map(({ size }) => size),
                ),
              ),
            ];

            return (
              <article className="admin-inventory__card" key={product.id}>
                <div className="admin-inventory__image">
                  {product.image_url && (
                    <img src={product.image_url} alt="" loading="lazy" />
                  )}
                </div>
                <div className="admin-inventory__product">
                  <strong>ID: {product.id}</strong>
                  <h3>{product.name}</h3>
                </div>
                <div className="admin-inventory__stock">
                  <table role="table">
                    <caption className="visually-hidden" lang={language}>
                      {stockLabels.table(product.name)}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Color</th>
                        {sizes.map((size) => (
                          <th key={size} scope="col">
                            {size}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody role="rowgroup">
                      {product.colors.map((color) => (
                        <tr key={color.id} role="row">
                          <th scope="row" role="rowheader">
                            <span className="admin-inventory__color">
                              <span
                                aria-hidden="true"
                                style={{ backgroundColor: color.value }}
                              />
                              {color.name}
                            </span>
                          </th>
                          {sizes.map((size) => {
                            const stock = color.sizes.find((entry) => entry.size === size);
                            const invalid = Boolean(
                              stock && saveError?.productId === product.id &&
                              saveError.invalidQuantities.some(
                                (entry) => entry.colorId === color.id && entry.sizeId === stock.id,
                              ),
                            );
                            const errorId = `inventory-quantity-error-${product.id}-${color.id}-${stock?.id}`;

                            return (
                              <td key={size} role="cell">
                                <span
                                  className="admin-inventory__size"
                                  aria-hidden="true"
                                >
                                  {size}
                                </span>
                                <input
                                  className="admin-inventory__quantity"
                                  type="number"
                                  lang={language}
                                  aria-label={stockLabels.quantity(color.name, size, product.name)}
                                  aria-invalid={invalid}
                                  aria-describedby={invalid ? errorId : undefined}
                                  defaultValue={stock?.quantity}
                                  placeholder="—"
                                  onChange={(e) => {
                                    if (!stock?.id) return;
                                    updateQuantity(
                                      product.id,
                                      color.id,
                                      stock.id,
                                      Number(e.target.value),
                                    );
                                  }}
                                />
                                {invalid && (
                                  <span id={errorId} className="visually-hidden" lang={language}>
                                    {stockLabels.quantityError}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="admin-inventory__actions">
                  <button
                    type="button"
                    onClick={() => saveChanges(product.id)}
                    disabled={isSending}
                  >
                    Save changes
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default AdminInventory;
