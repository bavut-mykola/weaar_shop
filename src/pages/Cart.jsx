import { translateProductText } from "../locales/productTranslations";
import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";

import "../styles/cart.scss";

import { API_URL } from "../api";

import { getGuestId } from "../utils/guestCart";

import { translations } from "../locales/translations";

import arrowIcon from "../assets/icons/arrow.svg";

function Cart({ refreshCart, language }) {
  const text = translations[language];

  const [products, setProducts] = useState([]);

  const [isLoading, setIsLoading] = useState(false);

  async function loadProducts() {
    const guestId = getGuestId();
    setIsLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/cart`, {
        credentials: "include",
        headers: {
          "X-Guest-ID": guestId,
        },
      });

      if (!res.ok) {
        throw new Error(res.status);
      }

      const data = await res.json();
      setProducts(data);
    } catch {
      console.error("Loading the cart failed");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  async function clearCart() {
    try {
      const result = await fetch(`${API_URL}/api/cart`, {
        method: "DELETE",
        headers: { "X-Guest-ID": getGuestId() },
        credentials: "include",
      });

      if (refreshCart) {
        refreshCart();
      }
      loadProducts();
    } catch {
      console.error("Clearing the cart failed");
    }
  }

  const sizesVariables = {
    S: "Small",
    M: "Medium",
    L: "Large",
    XL: "X-Large",
  };

  const subTotal = products.reduce(
    (t, p) => t + Number(p.price) * Number(p.quantity),
    0,
  );
  const deliveryFee =
    products.length <= 3 ? 30 : products.length <= 6 ? 50 : 75;

  const discount =
    subTotal >= 30000 ? 15 : subTotal >= 2100 ? 10 : subTotal >= 1600 ? 5 : 0;

  const priceafterDiscount = (subTotal * discount) / 100;

  const total = subTotal - priceafterDiscount + deliveryFee;

  const [error, setError] = useState("");

  const [isMaxStockId, setIsMaxStockId] = useState([]);

  async function increaseQuantity(p) {
    if (p.maxStock <= 0) {
      const idAlreadyIn = isMaxStockId.find((product) => product === p.id);

      if (idAlreadyIn) {
        return;
      } else {
        setIsMaxStockId([...isMaxStockId, p.id]);
      }
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/cart/${p.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Guest-ID": getGuestId(),
        },
        body: JSON.stringify({ quantity: p.quantity + 1 }),
        credentials: "include",
      });

      if (res.ok) {
        const updatedItem = await res.json();
        setProducts((prev) =>
          prev.map((item) => (item.id === p.id ? updatedItem : item)),
        );
        if (refreshCart) {
          refreshCart();
        } else if (res.status === 500) {
          setError("Unable to update cart quantity. Please try again later.");
        }
      } else {
        setIsMaxStockId([...isMaxStockId, p.id]);
      }
    } catch {
      console.error("Updating the cart failed");
    }
  }

  const [isMinQuantityId, setIsMinQuantityId] = useState(null);

  async function decreaseQuantity(p) {
    if (isMaxStockId === p.id) {
      setIsMaxStockId(isMaxStockId.filter((product) => product !== p.id));
    }

    if (p.quantity === 1) {
      deleteFromCart(p);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/cart/${p.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Guest-ID": getGuestId(),
        },
        body: JSON.stringify({ quantity: p.quantity - 1 }),
        credentials: "include",
      });

      if (res.ok) {
        const updatedItem = await res.json();
        setProducts((prev) =>
          prev.map((item) => (item.id === p.id ? updatedItem : item)),
        );

        if (refreshCart) {
          refreshCart();
        }
      }
    } catch {
      console.error("Updating the cart failed");
    }
  }

  async function deleteFromCart(p) {
    try {
      const res = await fetch(`${API_URL}/api/cart/${p.id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "X-Guest-ID": getGuestId(),
        },
        body: "",
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Failed to delete item from cart");
      }

      setProducts((prev) => prev.filter((item) => item.id !== p.id));

      if (refreshCart) {
        refreshCart();
      }
    } catch {
      console.error("Removing the cart item failed");
    }
  }

  const [recomendedProducts, setRecomendedProducts] = useState([]);

  useEffect(() => {
    const controller = new AbortController();

    async function getSimilarProducts() {
      try {
        const res = await fetch(`${API_URL}/api/cart/recommendations`, {
          credentials: "include",
          headers: { "X-Guest-ID": getGuestId() },
          signal: controller.signal,
        });

        const result = await res.json();

        if (!res.ok) {
          throw new Error(result.error);
        }

        setRecomendedProducts(result);
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Loading cart recommendations failed");
          setRecomendedProducts([]);
        }
      }
    }

    getSimilarProducts();
    return () => controller.abort();
  }, [products]);

  const [rightCarouselDisabled, setRightCarouselDisabled] = useState(false);
  const [leftCarouselDisabled, setLeftCarouselDisabled] = useState(true);
  const carouselRef = useRef(null);

  function updateCarouselButtons(event) {
    const { scrollLeft, scrollWidth, clientWidth } = event.currentTarget;
    setLeftCarouselDisabled(scrollLeft <= 1);
    setRightCarouselDisabled(scrollWidth - clientWidth - scrollLeft <= 1);
  }

  function scrollCarousel(direction) {
    const carousel = carouselRef.current;
    if (!carousel || carousel.children.length < 2) return;

    const [firstCard, secondCard] = carousel.children;
    const cardStep =
      secondCard.getBoundingClientRect().left -
      firstCard.getBoundingClientRect().left;

    carousel.scrollBy({
      left: direction * cardStep,
      behavior: "smooth",
    });
  }

  return (
    <>
      {isLoading ? (
        <div className="cart-skeleton">
          <div className="skeleton-cart-title"></div>
          <div className="skeleton-cart-content">
            <div className="skeleton-cart-products"></div>
            <div className="skeleton-cart-summary"></div>
          </div>
        </div>
      ) : (
        <>
          {products.length >= 1 && (
            <h1 className="cart-title">{text.cart.title}</h1>
          )}
          {products.length >= 1 ? (
            <div className="cart-main-box">
              <div className="cart-products-column">
                <div className="cart-products-container">
                  {products.map((p) => (
                    <div className="cart-product-box" key={p.id}>
                      <div className="cart-image-box">
                        {p.image && (
                          <img
                            src={p.image}
                            alt=""
                            className="product-cart-image"
                          />
                        )}
                      </div>
                      <div className="product-cart-info-box">
                        <div className="product-cart-info-top">
                          <h2 className="product-cart-name">
                            {translateProductText(p.name, language)}
                          </h2>
                          <p className="product-cart-size">
                            <span>{text.cart.size}</span>{" "}
                            {sizesVariables[p.size]}
                          </p>
                          <p className="product-cart-color">
                            <span>{text.cart.color}</span>{" "}
                            {translateProductText(p.color, language)}
                          </p>
                        </div>
                        <div className="product-cart-info-bottom">
                          {p.oldPrice ? (
                            <h3 className="product-cart-price" translate="no">
                              ${p.price} <span>${p.oldPrice}</span>
                            </h3>
                          ) : (
                            <h3 className="product-cart-price" translate="no">
                              ${p.price}
                            </h3>
                          )}
                        </div>
                      </div>

                      <div className="product-cart-actions-box">
                        <div className="product-cart-actions-top">
                          <button
                            type="button"
                            className="product-cart-delete-btn"
                            aria-label={text.cart.removeProduct(
                              translateProductText(p.name, language),
                            )}
                            onClick={() => deleteFromCart(p)}
                          >
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 40 40"
                              fill="none"
                            >
                              <path
                                d="M5 10H8.33333M8.33333 10H35M8.33333 10L8.33333 33.3334C8.33333 34.2174 8.68452 35.0653 9.30964 35.6904C9.93477 36.3155 10.7826 36.6667 11.6667 36.6667H28.3333C29.2174 36.6667 30.0652 36.3155 30.6904 35.6904C31.3155 35.0653 31.6667 34.2174 31.6667 33.3334V10M13.3333 10V6.66671C13.3333 5.78265 13.6845 4.93481 14.3096 4.30968C14.9348 3.68456 15.7826 3.33337 16.6667 3.33337H23.3333C24.2174 3.33337 25.0652 3.68456 25.6904 4.30968C26.3155 4.93481 26.6667 5.78265 26.6667 6.66671V10M16.6667 18.3334V28.3334M23.3333 18.3334V28.3334"
                                stroke="currentColor"
                                strokeWidth="3.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </button>
                        </div>
                        <div className="product-cart-quantity-box">
                          <div className="product-cart-actions-bottom">
                            <button
                              type="button"
                              className="product-cart-arithmetic-btn"
                              aria-label={text.cart.decreaseQuantity(
                                translateProductText(p.name, language),
                                translateProductText(p.color, language),
                                p.size,
                              )}
                              onClick={() => decreaseQuantity(p)}
                            >
                              -
                            </button>
                            <span className="product-cart-quantity">
                              {p.quantity}
                            </span>
                            <button
                              type="button"
                              className="product-cart-arithmetic-btn"
                              aria-label={text.cart.increaseQuantity(
                                translateProductText(p.name, language),
                                translateProductText(p.color, language),
                                p.size,
                              )}
                              disabled={isMaxStockId === p.id}
                              onClick={() => increaseQuantity(p)}
                            >
                              +
                            </button>
                          </div>
                          {isMaxStockId.includes(p.id) && (
                            <p className="cart-stock-message" role="status">
                              {text.cart.noMoreStock}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  <div className="cart-clear-btn-box">
                    <button type="button" onClick={clearCart}>
                      {text.cart.clear}
                    </button>
                  </div>
                </div>

                <div className="cart-continue-shopping-box">
                  <Link to="/catalog" className="cart-continue-shopping-button">
                    {text.common.continueShopping}
                  </Link>
                </div>
              </div>

              <div className="summary-main-container">
                <div className="summary-title">
                  <h2>{text.common.orderSummary}</h2>
                </div>

                <div className="summary-price-info-boxe">
                  <div className="summary-info">
                    <p className="summ-info-text">{text.common.subtotal}</p>
                    <p className="summ-info-text">
                      {text.common.discountWithPercent(discount)}
                    </p>
                    <p className="summ-info-text">{text.common.deliveryFee}</p>
                  </div>

                  <div className="summary-prices" translate="no">
                    <p className="price-text">${subTotal}</p>
                    <p className="discount-text">-${priceafterDiscount}</p>
                    <p className="price-text">${deliveryFee}</p>
                  </div>
                </div>

                <div className="total-box">
                  <p>{text.common.total}</p>
                  <p translate="no">${total}</p>
                </div>

                <div className="checkout-btn-box">
                  <Link to="/checkout">
                    {text.cart.checkout} <span>&gt;</span>
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="cart-empty-state">
              <h1 className="cart-empty-title">{text.cart.empty}</h1>
              <p className="cart-empty-text">{text.cart.emptyText}</p>
              <Link className="cart-empty-button" to="/catalog">
                {text.common.startShoping}
              </Link>
            </div>
          )}
          <section
            className="cart-information"
            aria-label={text.cart.information}
          >
            <div>
              <h2>{text.cart.deliveryTitle}</h2>
              <p>{text.cart.deliveryText}</p>
            </div>
            <div>
              <h2>{text.cart.beforeOrderTitle}</h2>
              <p>{text.cart.beforeOrderText}</p>
            </div>
            <div>
              <h2>{text.cart.helpTitle}</h2>
              <p>{text.cart.helpText}</p>
            </div>
          </section>
          {recomendedProducts.length > 0 && (
            <section
              className="cart-recommendations"
              aria-labelledby="cart-recommendations-title"
            >
              <div className="cart-recommendations-header">
                <div>
                  <h2
                    id="cart-recommendations-title"
                    className="cart-recommendations-title"
                  >
                    {text.cart.recommendations}
                  </h2>
                  <p className="cart-recommendations-subtitle">
                    {text.cart.recommendationsText}
                  </p>
                </div>
                <div className="carousel-buttons">
                  <button
                    className="left-carousel-btn"
                    aria-label={text.common.previousProduct}
                    disabled={
                      leftCarouselDisabled || recomendedProducts.length <= 4
                    }
                    onClick={() => scrollCarousel(-1)}
                  >
                    <img src={arrowIcon} alt="" />
                  </button>
                  <button
                    className="right-carousel-btn"
                    aria-label={text.common.nextProduct}
                    disabled={
                      rightCarouselDisabled || recomendedProducts.length <= 4
                    }
                    onClick={() => scrollCarousel(1)}
                  >
                    <img src={arrowIcon} alt="" />
                  </button>
                </div>
              </div>
              <div
                className="cart-recommendations-grid"
                ref={carouselRef}
                onScroll={updateCarouselButtons}
              >
                {recomendedProducts.map((product) => (
                  <article key={product.id} className="cart-recommendation">
                    <Link
                      to={`/catalog/product/${product.id}`}
                      className="cart-recommendation-image-link"
                    >
                      <img
                        src={product.images?.front}
                        alt={translateProductText(product.name, language)}
                        loading="lazy"
                        className="cart-recommendation-image"
                      />
                    </Link>
                    <h3>{translateProductText(product.name, language)}</h3>
                    <div
                      className="cart-recommendation-rating"
                      role="img"
                      aria-label={text.common.rating(product.rating)}
                    >
                      <span
                        className="cart-recommendation-stars"
                        aria-hidden="true"
                      >
                        {[0, 1, 2, 3, 4].map((index) => (
                          <span
                            key={index}
                            style={{
                              "--fill": `${Math.min(Math.max(Number(product.rating) - index, 0), 1) * 100}%`,
                            }}
                          >
                            ★
                          </span>
                        ))}
                      </span>
                      <span>{product.rating} / 5</span>
                    </div>
                    <p className="cart-recommendation-price" translate="no">
                      ${Number(product.price).toFixed(2)}
                    </p>
                    <Link
                      to={`/catalog/product/${product.id}`}
                      className="cart-recommendation-button"
                    >
                      {text.common.seeProduct}
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}

export default Cart;
