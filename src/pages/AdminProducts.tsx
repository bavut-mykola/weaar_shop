import { Link } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import "../styles/adminDashboard.scss";
import "../styles/adminProducts.scss";
import { API_URL } from "../api";
import { translations } from "../locales/translations";

type Feature = { id: number; en: string; uk: string };

export default function AdminProducts({ language }: { language: "en" | "uk" }) {
  const stockLabels = translations[language].adminStock;
  const messages = translations[language].adminProducts;
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState(false);

  function fieldErrorProps(field: string) {
    return {
      "aria-invalid": Boolean(fieldErrors[field]),
      "aria-describedby": fieldErrors[field] ? `admin-product-error-${field}` : undefined,
      onChangeCapture: () => {
        if (fieldErrors[field]) {
          setFieldErrors((current) => ({ ...current, [field]: "" }));
        }
      },
    };
  }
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
      } catch {
        console.error("Loading admin product data failed");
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
  const [shortDescriptionUk, setShortDescriptionUk] = useState<string>("");
  const [fullDescription, setFullDescription] = useState<string>("");
  const [fullDescriptionUk, setFullDescriptionUk] = useState<string>("");
  const [ukrainianName, setUkrainianName] = useState<string>("");
  const [englishKeywords, setEnglishKeywords] = useState<string>("");
  const [ukrainianKeywords, setUkrainianKeywords] = useState<string>("");
  const [material, setMaterial] = useState<string>("");
  const [materialUk, setMaterialUk] = useState<string>("");
  const [fit, setFit] = useState<string>("");
  const [fitUk, setFitUk] = useState<string>("");
  const [gender, setGender] = useState<string>("");
  const [genderUk, setGenderUk] = useState<string>("");
  const [season, setSeason] = useState<string>("");
  const [seasonUk, setSeasonUk] = useState<string>("");
  const [care, setCare] = useState<string>("");
  const [careUk, setCareUk] = useState<string>("");
  const [country, setCountry] = useState<string>("");
  const [countryUk, setCountryUk] = useState<string>("");
  const [features, setFeatures] = useState<Feature[]>([{ id: 0, en: "", uk: "" }]);
  const nextFeatureId = useRef(1);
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
    setSaveError(false);
    if (!newColor.name.trim() || !newColor.value.trim()) {
      setFieldErrors({
        colorName: newColor.name.trim() ? "" : messages.required,
        colorValue: newColor.value.trim() ? "" : messages.required,
      });
      return;
    }

    if (
      colors.some(
        (color) =>
          color.name.toLocaleLowerCase().trim() ===
          newColor.name.toLocaleLowerCase().trim(),
      )
    ) {
      setFieldErrors({ colorName: messages.duplicateColor });
      return;
    }

    if (!/^#[0-9A-Fa-f]{6}$/.test(newColor.value)) {
      setFieldErrors({ colorValue: messages.invalidHex });
      return;
    }

    if (newColor.front === null || newColor.back === null) {
      setFieldErrors({
        front: newColor.front ? "" : messages.imageRequired,
        back: newColor.back ? "" : messages.imageRequired,
      });
      return;
    }

    const imageLimit = 5 * 1024 * 1024;
    if (newColor.front.size > imageLimit || newColor.back.size > imageLimit) {
      setFieldErrors({
        front: newColor.front.size > imageLimit ? messages.imageTooLarge : "",
        back: newColor.back.size > imageLimit ? messages.imageTooLarge : "",
      });
      return;
    }

    const quantityErrors: Record<string, string> = {};
    colors.forEach((color, index) => {
      for (const size of color.sizes) {
        if (
          Number(size.quantity) < 0 ||
          !Number.isInteger(Number(size.quantity)) ||
          size.quantity.trim() === ""
        ) {
          quantityErrors[`quantity-${index}-${size.size}`] = stockLabels.quantityError;
        }
      }
    });

    setFieldErrors(quantityErrors);
    if (Object.keys(quantityErrors).length) return;

    setColors([...colors, newColor]);
    resetNewColor();
  }

  function resetNewColor() {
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

  const requiredInputs = {
    productName,
    price,
    category,
    subCategory,
    shortDescription,
    shortDescriptionUk,
    fullDescription,
    fullDescriptionUk,
    ukrainianName,
    englishKeywords,
    ukrainianKeywords,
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
    ...Object.fromEntries(features.flatMap(({ id, en, uk }) => [
      [`feature-${id}-en`, en],
      [`feature-${id}-uk`, uk],
    ])),
    tags,
    styles,
  };

  async function addProduct() {
    setSaveError(false);
    const missingFields = Object.entries(requiredInputs)
      .filter(([, value]) => value.trim() === "")
      .map(([field]) => [field, messages.required]);

    if (missingFields.length) {
      setFieldErrors(Object.fromEntries(missingFields));
      return;
    }

    if (Number(price) <= 0) {
      setFieldErrors({ price: messages.invalidPrice });
      return;
    }

    if (oldPrice.trim() && Number(oldPrice) <= Number(price)) {
      setFieldErrors({ oldPrice: messages.invalidOldPrice });
      return;
    }

    if (colors.length < 1) {
      setFieldErrors({ colors: messages.colorRequired });
      return;
    }

    setFieldErrors({});
    const formData = new FormData();

    formData.append("name", productName);
    formData.append("price", price);
    formData.append("oldPrice", oldPrice);
    formData.append("category", category);
    formData.append("subCategory", subCategory);
    formData.append("shortDescription", shortDescription);
    formData.append("shortDescriptionUk", shortDescriptionUk);
    formData.append("description", fullDescription);
    formData.append("descriptionUk", fullDescriptionUk);
    formData.append("ukrainianName", ukrainianName);
    formData.append("englishKeywords", englishKeywords);
    formData.append("ukrainianKeywords", ukrainianKeywords);
    formData.append("colors", JSON.stringify(colors));

    formData.append("material", material);
    formData.append("materialUk", materialUk);
    formData.append("fit", fit);
    formData.append("fitUk", fitUk);
    formData.append("gender", gender);
    formData.append("genderUk", genderUk);
    formData.append("season", season);
    formData.append("seasonUk", seasonUk);
    formData.append("care", care);
    formData.append("careUk", careUk);
    formData.append("country", country);
    formData.append("countryUk", countryUk);
    formData.append("features", JSON.stringify(features.map(({ en, uk }) => ({ en, uk }))));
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

    try {
      const res = await fetch(`${API_URL}/api/admin/products`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (!res.ok) {
        setSaveError(true);
        return;
      }

      setProductName("");
      setPrice("");
      setOldPrice("");
      setCategory("");
      setSubCategory("");
      setShortDescription("");
      setShortDescriptionUk("");
      setFullDescription("");
      setFullDescriptionUk("");
      setUkrainianName("");
      setEnglishKeywords("");
      setUkrainianKeywords("");
      setMaterial("");
      setMaterialUk("");
      setFit("");
      setFitUk("");
      setGender("");
      setGenderUk("");
      setSeason("");
      setSeasonUk("");
      setCare("");
      setCareUk("");
      setCountry("");
      setCountryUk("");
      setFeatures([{ id: 0, en: "", uk: "" }]);
      setTags("");
      setStyles("");
      setColors([]);
      resetNewColor();
    } catch {
      setSaveError(true);
    }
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
                {...fieldErrorProps("productName")}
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
                  {...fieldErrorProps("price")}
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
                  {...fieldErrorProps("oldPrice")}
                  value={oldPrice}
                  onChange={(e) => {
                    setOldPrice(e.target.value);
                  }}
                />
              </label>
              <label>
                Category *
                <select
                  {...fieldErrorProps("category")}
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
                  {...fieldErrorProps("subCategory")}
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
                  {...fieldErrorProps("shortDescription")}
                  value={shortDescription}
                  onChange={(e) => {
                    setShortDescription(e.target.value);
                  }}
                />
              </label>
              <label>
                Ukrainian short description *
                <textarea
                  rows={4}
                  maxLength={160}
                  lang="uk"
                  {...fieldErrorProps("shortDescriptionUk")}
                  value={shortDescriptionUk}
                  onChange={(e) => setShortDescriptionUk(e.target.value)}
                />
              </label>
              <label>
                Full description *
                <textarea
                  rows={5}
                  maxLength={2000}
                  {...fieldErrorProps("fullDescription")}
                  value={fullDescription}
                  onChange={(e) => {
                    setFullDescription(e.target.value);
                  }}
                />
              </label>
              <label>
                Ukrainian full description *
                <textarea
                  rows={5}
                  maxLength={2000}
                  lang="uk"
                  {...fieldErrorProps("fullDescriptionUk")}
                  value={fullDescriptionUk}
                  onChange={(e) => setFullDescriptionUk(e.target.value)}
                />
              </label>
              <label>
                Ukrainian product name *
                <input
                  type="text"
                  name="ukrainianName"
                  {...fieldErrorProps("ukrainianName")}
                  value={ukrainianName}
                  onChange={(e) => setUkrainianName(e.target.value)}
                />
              </label>
              <label>
                English search keywords *
                <input
                  type="text"
                  name="englishKeywords"
                  {...fieldErrorProps("englishKeywords")}
                  value={englishKeywords}
                  onChange={(e) => setEnglishKeywords(e.target.value)}
                />
              </label>
              <label>
                Ukrainian search keywords *
                <input
                  type="text"
                  name="ukrainianKeywords"
                  {...fieldErrorProps("ukrainianKeywords")}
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
                    {...fieldErrorProps("front")}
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
                    {...fieldErrorProps("back")}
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
                    {...fieldErrorProps("colorName")}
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
                    {...fieldErrorProps("colorValue")}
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
                          {...fieldErrorProps(`quantity-${index}-S`)}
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
                          {...fieldErrorProps(`quantity-${index}-M`)}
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
                          {...fieldErrorProps(`quantity-${index}-L`)}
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
                          {...fieldErrorProps(`quantity-${index}-XL`)}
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
                  {...fieldErrorProps("material")}
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                />
                <input
                  type="text"
                  aria-label="Material (Ukrainian)"
                  lang="uk"
                  placeholder="Ukrainian *"
                  {...fieldErrorProps("materialUk")}
                  value={materialUk}
                  onChange={(e) => setMaterialUk(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-fit">Fit</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-fit"
                  {...fieldErrorProps("fit")}
                  value={fit}
                  onChange={(e) => setFit(e.target.value)}
                />
                <input
                  type="text"
                  aria-label="Fit (Ukrainian)"
                  lang="uk"
                  placeholder="Ukrainian *"
                  {...fieldErrorProps("fitUk")}
                  value={fitUk}
                  onChange={(e) => setFitUk(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-gender">Gender</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-gender"
                  {...fieldErrorProps("gender")}
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                />
                <input
                  type="text"
                  aria-label="Gender (Ukrainian)"
                  lang="uk"
                  placeholder="Ukrainian *"
                  {...fieldErrorProps("genderUk")}
                  value={genderUk}
                  onChange={(e) => setGenderUk(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-season">Season</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-season"
                  {...fieldErrorProps("season")}
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                />
                <input
                  type="text"
                  aria-label="Season (Ukrainian)"
                  lang="uk"
                  placeholder="Ukrainian *"
                  {...fieldErrorProps("seasonUk")}
                  value={seasonUk}
                  onChange={(e) => setSeasonUk(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-care">Care</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-care"
                  {...fieldErrorProps("care")}
                  value={care}
                  onChange={(e) => setCare(e.target.value)}
                />
                <input
                  type="text"
                  aria-label="Care (Ukrainian)"
                  lang="uk"
                  placeholder="Ukrainian *"
                  {...fieldErrorProps("careUk")}
                  value={careUk}
                  onChange={(e) => setCareUk(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-country">Country</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-country"
                  {...fieldErrorProps("country")}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
                <input
                  type="text"
                  aria-label="Country (Ukrainian)"
                  lang="uk"
                  placeholder="Ukrainian *"
                  {...fieldErrorProps("countryUk")}
                  value={countryUk}
                  onChange={(e) => setCountryUk(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-features">Features</summary>
                {features.map((feature, index) => (
                  <div key={feature.id}>
                    {(["en", "uk"] as const).map((locale) => (
                      <label key={locale}>
                        {locale === "en" ? "English feature" : "Ukrainian feature"} {index + 1} *
                        <input
                          type="text"
                          lang={locale}
                          {...fieldErrorProps(`feature-${feature.id}-${locale}`)}
                          value={feature[locale]}
                          onChange={(e) => {
                            const value = e.target.value;
                            setFeatures((current) => current.map((item) =>
                              item.id === feature.id ? { ...item, [locale]: value } : item
                            ));
                          }}
                        />
                      </label>
                    ))}
                    <button
                      type="button"
                      disabled={features.length === 1}
                      onClick={() => {
                        setFeatures((current) => current.filter(({ id }) => id !== feature.id));
                        setFieldErrors((current) => ({
                          ...current,
                          [`feature-${feature.id}-en`]: "",
                          [`feature-${feature.id}-uk`]: "",
                        }));
                      }}
                    >
                      Remove feature {index + 1}
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const id = nextFeatureId.current++;
                    setFeatures((current) => [...current, { id, en: "", uk: "" }]);
                  }}
                >
                  Add feature
                </button>
              </details>
              <details>
                <summary id="product-attribute-tags">Tags</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-tags"
                  {...fieldErrorProps("tags")}
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                />
              </details>
              <details>
                <summary id="product-attribute-styles">Styles</summary>
                <input
                  type="text"
                  aria-labelledby="product-attribute-styles"
                  {...fieldErrorProps("styles")}
                  value={styles}
                  onChange={(e) => setStyles(e.target.value)}
                />
              </details>
            </div>
          </div>
        </div>

        <div className="visually-hidden" role="alert" lang={language}>
          {saveError ? messages.saveError : fieldErrors.colors || (
            Object.values(fieldErrors).some(Boolean) ? messages.checkFields : ""
          )}
        </div>
        {Object.entries(fieldErrors).map(([field, message]) => message && (
          <p className="visually-hidden" key={field} id={`admin-product-error-${field}`} lang={language}>
            {message}
          </p>
        ))}
        <footer className="admin-products-actions">
          <button type="button">Cancel</button>
          <button type="button"
            onClick={addProduct}
            aria-describedby={fieldErrors.colors ? "admin-product-error-colors" : undefined}>
            Save product
          </button>
        </footer>
      </section>
    </div>
  );
}
