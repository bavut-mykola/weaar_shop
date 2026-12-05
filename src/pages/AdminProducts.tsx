import { Link } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import "../styles/adminDashboard.scss";
import "../styles/adminProducts.scss";
import { API_URL } from "../api";
import { translations } from "../locales/translations";

export default function AdminProducts({ language }: { language: "en" | "uk" }) {
  const stockLabels = translations[language].adminStock;
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    async function checkAdmin() {
      try {
        const res = await fetch(`${API_URL}/api/admin/check`, {
          credentials: "include",
        });

        if (res.ok) {
          const data = await res.json();
          setIsAdmin(data.isAdmin === true);
        }
      } catch (error) {
        console.error(error);
      } finally {
        setIsLoading(false);
      }
    }

    checkAdmin();
  }, []);

  const [productName, setProductName] = useState<string>("");
  const [price, setPrice] = useState<string>("");
  const [oldPrice, setOldPrice] = useState<string>("");
  const [category, setCategory] = useState<string>("");
  const [subCategory, setSubCategory] = useState<string>("");
  const [shortDescription, setShortDescription] = useState<string>("");
  const [fullDescription, setFullDescription] = useState<string>("");
  const [ukrainianName, setUkrainianName] = useState<string>("");
  const [englishKeywords, setEnglishKeywords] = useState<string>("");
  const [ukrainianKeywords, setUkrainianKeywords] = useState<string>("");
  const [material, setMaterial] = useState<string>("");
  const [fit, setFit] = useState<string>("");
  const [gender, setGender] = useState<string>("");
  const [season, setSeason] = useState<string>("");
  const [care, setCare] = useState<string>("");
  const [country, setCountry] = useState<string>("");
  const [features, setFeatures] = useState<string>("");
  const [tags, setTags] = useState<string>("");
  const [styles, setStyles] = useState<string>("");

  const frontRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLInputElement>(null);

  type Size = {
    size: string;
    quantity: string;
  };

  type Color = {
    name: string;
    value: string;
    front: File | null;
    back: File | null;
    sizes: Size[];
  };
  const [newColor, setNewColor] = useState<Color>({
    name: "",
    value: "",
    front: null,
    back: null,
    sizes: [
      {
        size: "S",
        quantity: "",
      },
      {
        size: "M",
        quantity: "",
      },
      {
        size: "L",
        quantity: "",
      },
      {
        size: "XL",
        quantity: "",
      },
    ],
  });

  const [colors, setColors] = useState<Color[]>([]);

  function addColor() {
    if (!newColor.name.trim() || !newColor.value.trim()) {
      for (let i = 0; i <= 10; i++) {
        alert("пішов ти нахуй сучара");
      }
      return;
    }

    if (
      colors.some(
        (color) =>
          color.name.toLocaleLowerCase().trim() ===
          newColor.name.toLocaleLowerCase().trim(),
      )
    ) {
      return;
    }

    if (!/^#[0-9A-Fa-f]{6}$/.test(newColor.value)) {
      return;
    }

    if (newColor.front === null || newColor.back === null) {
      return;
    }

    if (
      newColor.front.size > 5 * 1024 * 1024 ||
      newColor.back.size > 5 * 1024 * 1024
    ) {
      return;
    }

    for (const color of colors) {
      for (const size of color.sizes) {
        if (
          Number(size.quantity) < 0 ||
          !Number.isInteger(Number(size.quantity)) ||
          size.quantity.trim() === ""
        ) {
          return;
        }
      }
    }

    setColors([...colors, newColor]);

    setNewColor({
      name: "",
      value: "",
      front: null,
      back: null,
      sizes: [
        {
          size: "S",
          quantity: "",
        },
        {
          size: "M",
          quantity: "",
        },
        {
          size: "L",
          quantity: "",
        },
        {
          size: "XL",
          quantity: "",
        },
      ],
    });

    if (frontRef.current) {
      frontRef.current.value = "";
    }

    if (backRef.current) {
      backRef.current.value = "";
    }
  }

  function updateQuantity(
    colorIndex: number,
    sizeIndex: number,
    quantity: string,
  ) {
    const updatedColors = colors.map((color, index) => {
      if (index !== colorIndex) {
        return color;
      }

      const updatedSizes = color.sizes.map((size, index) => {
        if (index !== sizeIndex) {
          return size;
        }

        return {
          ...size,
          quantity: quantity,
        };
      });

      return {
        ...color,
        sizes: updatedSizes,
      };
    });

    setColors(updatedColors);
  }

  const requiredInputs = [
    productName,
    price,
    category,
    subCategory,
    shortDescription,
    fullDescription,
    ukrainianName,
    englishKeywords,
    ukrainianKeywords,
    material,
    fit,
    gender,
    season,
    care,
    country,
    features,
    tags,
    styles,
  ];

  async function addProduct() {
    if (requiredInputs.some((input) => input.trim() === "")) {
      return;
    }

    if (Number(price) <= 0) {
      return;
    }

    if (Number(oldPrice) <= Number(price)) {
      return;
    }

    if (colors.length < 1) {
      return;
    }

    const formData = new FormData();

    formData.append("name", productName);
    formData.append("price", price);
    formData.append("oldPrice", oldPrice);
    formData.append("category", category);
    formData.append("subCategory", subCategory);
    formData.append("shortDescription", shortDescription);
    formData.append("description", fullDescription);
    formData.append("ukrainianName", ukrainianName);
    formData.append("englishKeywords", englishKeywords);
    formData.append("ukrainianKeywords", ukrainianKeywords);
    formData.append("colors", JSON.stringify(colors));

    formData.append("material", material);
    formData.append("fit", fit);
    formData.append("gender", gender);
    formData.append("season", season);
    formData.append("care", care);
    formData.append("country", country);
    formData.append("features", features);
    formData.append("tags", tags);
    formData.append("styles", styles);

    for (const color of colors) {
      if (color.front) {
        formData.append(`${color.name}_front`, color.front);
      }
      if (color.back) {
        formData.append(`${color.name}_back`, color.back);
      }
    }

    console.log(Array.from(formData.entries()));

    try {
      const res = await fetch(`${API_URL}/api/admin/products`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
    } catch (error) {}
  }

  if (isLoading) {
    return <p>loading</p>;
  }

  if (!isAdmin) {
    return <p>Acces denied</p>;
  }

  return (
    <div className="admin-products">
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
            <li aria-current="page">
              <img src="" alt="" />
              Products
            </li>
          </ul>
        </section>

        <section>
          <p className="admin-section-label">Functionality</p>
          <ul className="admin-menu">
            <li>
              <Link
                to="/adminDashboard"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "inherit",
                  flex: 1,
                  alignSelf: "stretch",
                  color: "inherit",
                  textDecoration: "none",
                }}
              >
                <img src="" alt="" />
                Dashboard
              </Link>
            </li>
            <li>
              <Link
                to="/adminInventory"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "inherit",
                  flex: 1,
                  alignSelf: "stretch",
                  color: "inherit",
                  textDecoration: "none",
                }}
              >
                <img src="" alt="" />
                Inventory
              </Link>
            </li>
            <li>
              <Link
                to="/adminOrders"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "inherit",
                  flex: 1,
                  alignSelf: "stretch",
                  color: "inherit",
                  textDecoration: "none",
                }}
              >
                <img src="" alt="" />
                Orders
              </Link>
            </li>
            <li>
              <Link
                to="/adminCustomers"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "inherit",
                  flex: 1,
                  alignSelf: "stretch",
                  color: "inherit",
                  textDecoration: "none",
                }}
              >
                <img src="" alt="" />
                Customers
              </Link>
            </li>
            <li>
              <Link
                to="/adminReviews"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "inherit",
                  flex: 1,
                  alignSelf: "stretch",
                  color: "inherit",
                  textDecoration: "none",
                }}
              >
                <img src="" alt="" />
                Reviews
              </Link>
            </li>
          </ul>
        </section>
      </aside>

      <section className="admin-products-content" aria-labelledby="admin-products-title">
        <header className="admin-products-heading">
          <h1 id="admin-products-title">Add product</h1>
          <p>Create a new product in the store</p>
        </header>

        <div className="admin-products-columns">
          <section
            className="admin-products-basic"
            aria-labelledby="product-basic-heading"
          >
            <h2 id="product-basic-heading">Basic information</h2>
            <label>
              Product name *
              <input
                value={productName}
                onChange={(e) => {
                  setProductName(e.target.value);
                }}
              />
            </label>
            <div className="admin-products-fields">
              <label>
                Price *
                <input
                  type="number"
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                  }}
                />
              </label>
              <label>
                Old price
                <input
                  type="number"
                  value={oldPrice}
                  onChange={(e) => {
                    setOldPrice(e.target.value);
                  }}
                />
              </label>
              <label>
                Category *
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                  }}
                >
                  <option value="" />
                  <option value="pants">Pants</option>
                  <option value="t-shirts">T-Shirts</option>
                  <option value="jeans">Jeans</option>
                  <option value="hoodies">Hoodies</option>
                  <option value="outerwear">Outerwear</option>
                </select>
              </label>
              <label>
                Subcategory
                <select
                  value={subCategory}
                  onChange={(e) => {
                    setSubCategory(e.target.value);
                  }}
                >
                  <option value="" />
                  {category === "pants" && (
                    <optgroup label="Pants">
                      <option value="sweatpants">Sweatpants</option>
                      <option value="cargo">Cargo</option>
                      <option value="trousers">Trousers</option>
                    </optgroup>
                  )}
                  {category === "t-shirts" && (
                    <optgroup label="T-Shirts">
                      <option value="crop-top">Crop Top</option>
                      <option value="basic">Basic</option>
                      <option value="graphic">Graphic</option>
                      <option value="shirts">Shirts</option>
                    </optgroup>
                  )}
                  {category === "jeans" && (
                    <optgroup label="Jeans">
                      <option value="baggy">Baggy</option>
                      <option value="flare">Flare</option>
                      <option value="bootcut">Bootcut</option>
                    </optgroup>
                  )}
                  {category === "hoodies" && (
                    <optgroup label="Hoodies">
                      <option value="zip-up">Zip Up</option>
                      <option value="pullover">Pullover</option>
                    </optgroup>
                  )}
                  {category === "outerwear" && (
                    <optgroup label="Outerwear">
                      <option value="bombers">Bombers</option>
                      <option value="windbreakers">Windbreakers</option>
                      <option value="puffer-jackets">Puffer Jackets</option>
                    </optgroup>
                  )}
                </select>
              </label>
            </div>

            <div className="admin-products-descriptions">
              <label>
                Short description *
                <textarea
                  rows={4}
                  maxLength={160}
                  value={shortDescription}
                  onChange={(e) => {
                    setShortDescription(e.target.value);
                  }}
                />
              </label>
              <label>
                Full description *
                <textarea
                  rows={5}
                  maxLength={2000}
                  value={fullDescription}
                  onChange={(e) => {
                    setFullDescription(e.target.value);
                  }}
                />
              </label>
              <label>
                Ukrainian product name *
                <input
                  type="text"
                  name="ukrainianName"
                  value={ukrainianName}
                  onChange={(e) => setUkrainianName(e.target.value)}
                />
              </label>
              <label>
                English search keywords *
                <input
                  type="text"
                  name="englishKeywords"
                  value={englishKeywords}
                  onChange={(e) => setEnglishKeywords(e.target.value)}
                />
              </label>
              <label>
                Ukrainian search keywords *
                <input
                  type="text"
                  name="ukrainianKeywords"
                  value={ukrainianKeywords}
                  onChange={(e) => setUkrainianKeywords(e.target.value)}
                />
              </label>
            </div>
          </section>

          <div className="admin-products-details">
            <section aria-labelledby="product-images-heading">
              <h2 id="product-images-heading">Product images</h2>
              <div className="admin-products-images">
                <label>
                  <span>Front image</span>
                  <input
                    type="file"
                    accept="image/*"
                    ref={frontRef}
                    onChange={(e) => {
                      const file = e.target.files?.[0];

                      if (file) {
                        setNewColor({
                          ...newColor,
                          front: file,
                        });
                      }
                    }}
                  />
                </label>
                <label>
                  <span>Back image</span>
                  <input
                    type="file"
                    accept="image/*"
                    ref={backRef}
                    onChange={(e) => {
                      const file = e.target.files?.[0];

                      if (file) {
                        setNewColor({
                          ...newColor,
                          back: file,
                        });
                      }
                    }}
                  />
                </label>
              </div>
            </section>

            <section
              className="admin-products-colors"
              aria-labelledby="product-colors-heading"
            >
              <h2 className="admin-products-detail-heading" id="product-colors-heading">Colors</h2>
              <div className="admin-products-color">
                <label>
                  Color name
                  <input
                    type="text"
                    value={newColor.name}
                    onChange={(e) => {
                      setNewColor({
                        ...newColor,
                        name: e.target.value,
                      });
                    }}
                  />
                </label>
                <label>
                  Hex code
                  <input
                    type="text"
                    value={newColor.value}
                    onChange={(e) => {
                      setNewColor({
                        ...newColor,
                        value: e.target.value,
                      });
                    }}
                  />
                </label>
              </div>
              <button type="button" onClick={addColor}>
                <span aria-hidden="true">+</span> Add color
              </button>
            </section>

            <section aria-labelledby="product-sizes-heading">
              <h2 className="admin-products-detail-heading" id="product-sizes-heading">Sizes</h2>
            </section>

            <section aria-labelledby="product-inventory-heading">
              <h2 className="admin-products-detail-heading" id="product-inventory-heading">Inventory (quantity)</h2>
              <table
                className="admin-products-inventory"
                aria-labelledby="product-inventory-heading"
              >
                <thead>
                  <tr>
                    <th scope="col">Size</th>
                    <th scope="col">S</th>
                    <th scope="col">M</th>
                    <th scope="col">L</th>
                    <th scope="col">XL</th>
                  </tr>
                </thead>
                <tbody>
                  {colors.map((q, index) => (
                    <tr key={index}>
                      <th scope="row">{q.name}</th>

                      <td>
                        <input
                          type="number"
                          min="0"
                          lang={language}
                          aria-label={stockLabels.quantity(q.name, "S")}
                          value={q.sizes[0].quantity}
                          onChange={(e) => {
                            updateQuantity(index, 0, e.target.value);
                          }}
                        />
                      </td>

                      <td>
                        <input
                          type="number"
                          min="0"
                          lang={language}
                          aria-label={stockLabels.quantity(q.name, "M")}
                          value={q.sizes[1].quantity}
                          onChange={(e) => {
                            updateQuantity(index, 1, e.target.value);
                          }}
                        />
                      </td>

                      <td>
                        <input
                          type="number"
                          min="0"
                          lang={language}
                          aria-label={stockLabels.quantity(q.name, "L")}
                          value={q.sizes[2].quantity}
                          onChange={(e) => {
                            updateQuantity(index, 2, e.target.value);
                          }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          lang={language}
                          aria-label={stockLabels.quantity(q.name, "XL")}
                          value={q.sizes[3].quantity}
                          onChange={(e) => {
                            updateQuantity(index, 3, e.target.value);
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <div className="admin-products-attributes">
              <details>
                <summary id="product-attribute-material">Material</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-material"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-fit">Fit</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-fit"
                  value={fit}
                  onChange={(e) => setFit(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-gender">Gender</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-season">Season</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-season"
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-care">Care</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-care"
                  value={care}
                  onChange={(e) => setCare(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-country">Country</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-features">Features</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-features"
                  value={features}
                  onChange={(e) => setFeatures(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-tags">Tags</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-tags"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-styles">Styles</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-styles"
                  value={styles}
                  onChange={(e) => setStyles(e.target.value)}
                />
              </details>
            </div>
          </div>
        </div>

        <footer className="admin-products-actions">
          <button type="button">Cancel</button>
          <button type="button" onClick={addProduct}>
            Save product
          </button>
        </footer>
      </section>
    </div>
  );
}
