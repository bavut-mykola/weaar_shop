import { translations } from "./locales/translations";
import { useState, useEffect } from "react";

import Navbar from "./components/Navbar";
import Footer from "./components/footer";
import Home from "./pages/Home";
import About from "./pages/About";
import Support from "./pages/Support";
import DeliveryPayment from "./pages/DeliveryPayment";
import ReturnsExchanges from "./pages/ReturnsExchanges";
import SizeGuide from "./pages/SizeGuide";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import Catalog from "./pages/Catalog";
import SearchResult from "./components/SearchResult";
import ProductPage from "./pages/ProductPage";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import OrderConfirmation from "./pages/OrderConfirmation";
import OrderHistory from "./pages/OrderHistory";
import Auth from "./components/Auth";
import Account from "./pages/Account";
import AccountSettings from "./pages/AccountSettings";
import ContactMenu from "./components/ContactMenu";
import Spotlight from "./pages/Spotlight";
import AdminDashboard from "./pages/AdminDashboard";
import AdminProducts from "./pages/AdminProducts";
import AdminInventory from "./pages/AdminInventory";
import AdminOrders from "./pages/AdminOrders";
import AdminCustomers from "./pages/AdminCustomers";
import AdminReviews from "./pages/AdminReviews";
import { contactInfo } from "./data/contactInfo";
import NotFound from "./pages/NotFound";

import {
  matchPath,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
  Navigate,
} from "react-router-dom";
import "./App.css";

import { API_URL } from "./api";

import { getGuestId } from "./utils/guestCart";

function App() {
  const [language, setLanguage] = useState(() =>
    localStorage.getItem("language") === "uk" ? "uk" : "en",
  );
  const text = translations[language];
  useEffect(() => {
    localStorage.setItem("language", language);
    document.documentElement.lang = language;
  }, [language]);

  const [cartCount, setCartCount] = useState(null);
  const [isContactMenuOpen, setIsContactMenuOpen] = useState(false);
  const [accountDeletedNotice, setAccountDeletedNotice] = useState(null);
  const [isDemoNoticeOpen, setIsDemoNoticeOpen] = useState(
    () => localStorage.getItem("demoNoticeDismissed") !== "true",
  );

  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const location = useLocation();
  const isAdminDashboard = useMatch("/adminDashboard");
  const isAdminProducts = useMatch("/adminProducts");
  const isAdminInventory = useMatch("/adminInventory");
  const isAdminOrders = useMatch("/adminOrders");
  const isAdminCustomers = useMatch("/adminCustomers");
  const isAdminReviews = useMatch("/adminReviews");
  const isAdminPage =
    isAdminDashboard ||
    isAdminProducts ||
    isAdminInventory ||
    isAdminOrders ||
    isAdminCustomers ||
    isAdminReviews;

  const pathname = location.pathname.replace(/\/+$/, "").toLowerCase() || "/";
  const searchQuery = new URLSearchParams(location.search).get("query")?.trim();
  const pageTitles = {
    "/": text.home.title,
    "/about": text.footer.about,
    "/support": text.footer.support,
    "/delivery-payment": text.footer.deliveryPayment,
    "/returns-exchanges": text.footer.returnsExchanges,
    "/size-guide": text.sizeGuide.title,
    "/privacy-policy": text.privacyPolicy.title,
    "/catalog": text.common.catalog,
    "/search": searchQuery
      ? text.search.resultsFor(searchQuery)
      : text.navbar.search,
    "/cart": text.cart.title,
    "/checkout": text.checkout.title,
    "/auth": text.app.pageTitles.auth,
    "/account": text.navbar.account,
    "/account-settings": text.accountSettings.title,
    "/order-history": text.orderHistory.title,
    "/spotlight": text.spotlight.title,
    "/admindashboard": text.app.pageTitles.adminDashboard,
    "/adminproducts": text.app.pageTitles.adminProducts,
    "/admininventory": text.app.pageTitles.adminInventory,
    "/adminorders": text.app.pageTitles.adminOrders,
    "/admincustomers": text.app.pageTitles.adminCustomers,
    "/adminreviews": text.app.pageTitles.adminReviews,
  };
  let pageTitle = pageTitles[pathname] ?? text.common.home;
  if (matchPath("/catalog/product/:id", pathname))
    pageTitle = text.app.pageTitles.product;
  if (matchPath("/order-confirmation/:orderId?", pathname)) {
    pageTitle = text.app.pageTitles.orderConfirmation;
  }

  useEffect(() => {
    document.title = `${pageTitle} | W.EAR`;
  }, [pageTitle]);

  const navigate = useNavigate();

  function handleContactOpen() {
    setIsContactMenuOpen(true);
  }

  function handleContactClose() {
    setIsContactMenuOpen(false);
  }

  function closeDemoNotice() {
    localStorage.setItem("demoNoticeDismissed", "true");
    setIsDemoNoticeOpen(false);
  }

  useEffect(() => {
    if (!isDemoNoticeOpen || location.pathname !== "/") return;

    const timeoutId = window.setTimeout(() => {
      localStorage.setItem("demoNoticeDismissed", "true");
      setIsDemoNoticeOpen(false);
    }, 5000);

    return () => window.clearTimeout(timeoutId);
  }, [isDemoNoticeOpen, location.pathname]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);

  useEffect(() => {
    if (!location.state?.accountDeleted) return;

    setAccountDeletedNotice("open");
    navigate("/", { replace: true, state: null });
  }, [location.state, navigate]);

  useEffect(() => {
    if (!accountDeletedNotice) return;

    const timeoutId = window.setTimeout(
      () => {
        setAccountDeletedNotice((currentState) =>
          currentState === "open" ? "closing" : null,
        );
      },
      accountDeletedNotice === "open" ? 3000 : 260,
    );

    return () => window.clearTimeout(timeoutId);
  }, [accountDeletedNotice]);

  async function refreshCart() {
    try {
      const guestId = getGuestId();

      const res = await fetch(`${API_URL}/api/cart`, {
        headers: { "X-Guest-ID": guestId },
        credentials: "include",
      });
      const data = await res.json();
      const total = data.reduce((sum, item) => sum + item.quantity, 0);
      setCartCount(total);
    } catch {
      console.error("Refreshing the cart count failed");
    }
  }

  useEffect(() => {
    refreshCart();
  }, []);

  const [isAuthenticated, setIsAuthenticated] = useState(
    () => localStorage.getItem("isAuthenticated") === "true",
  );

  const [isSessionLoading, setIsSessionLoading] = useState(true);

  const [userEmail, setUserEmail] = useState(
    () => localStorage.getItem("userEmail") || "",
  );

  useEffect(() => {
    localStorage.setItem("isAuthenticated", isAuthenticated);
  }, [isAuthenticated]);

  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch(`${API_URL}/api/accounts/me`, {
          credentials: "include",
        });

        if (!response.ok) {
          setIsAuthenticated(false);
          setUserEmail("");
          localStorage.removeItem("userEmail");
          return;
        }

        const data = await response.json();

        setIsAuthenticated(true);
        setUserEmail(data.account.email);
        localStorage.setItem("userEmail", data.account.email);
        await refreshCart();
      } catch {
        console.error("Checking the session failed");
        setIsAuthenticated(false);
        setUserEmail("");
        localStorage.removeItem("userEmail");
      } finally {
        setIsSessionLoading(false);
      }
    }

    checkSession();
  }, [setIsAuthenticated, setUserEmail]);

  if (pathname === "/auth") {
    return (
      <Auth
        language={language}
        setIsAuthenticated={setIsAuthenticated}
        setUserEmail={setUserEmail}
        refreshCart={refreshCart}
      />
    );
  }

  return (
    <div className={isAdminPage ? "app-shell app-shell--admin" : "app-shell"}>
      {!isAdminPage && (
        <Navbar
          cartCount={cartCount}
          isAuthenticated={isAuthenticated}
          isContactMenuOpen={isContactMenuOpen}
          onContactClick={handleContactOpen}
          language={language}
          setLanguage={setLanguage}
          isFilterOpen={isFilterOpen}
        />
      )}
      <ContactMenu
        isOpen={isContactMenuOpen}
        onClose={handleContactClose}
        contactInfo={contactInfo}
        language={language}
      />
      {accountDeletedNotice && (
        <div
          className={`account-deleted-notice${
            accountDeletedNotice === "closing" ? " is-closing" : ""
          }`}
          role="status"
          aria-live="polite"
        >
          <span>{text.app.accountDeleted}</span>
          <button
            type="button"
            className="account-deleted-notice__close"
            aria-label={text.app.closeAccountDeleted}
            onClick={() => setAccountDeletedNotice("closing")}
          >
            ×
          </button>
        </div>
      )}
      {location.pathname === "/" && isDemoNoticeOpen && (
        <aside className="demo-site-notice" role="note">
          <span>{text.app.demoNotice}</span>
          <button
            type="button"
            className="demo-site-notice__close"
            aria-label={text.app.closeDemoNotice}
            onClick={closeDemoNotice}
          >
            ×
          </button>
        </aside>
      )}
      <main
        className="app-content"
        lang={isAdminPage ? "en" : undefined}
        aria-label={isAdminPage ? undefined : text.app.mainContent}
        aria-labelledby={isAdminPage ? "admin-main-label" : undefined}
      >
        {isAdminPage && (
          <span
            className="visually-hidden"
            id="admin-main-label"
            lang={language}
          >
            {text.app.mainContent}
          </span>
        )}
        <Routes>
          <Route path="/adminDashboard" element={<AdminDashboard />} />
          <Route
            path="/adminProducts"
            element={<AdminProducts language={language} />}
          />
          <Route
            path="/adminInventory"
            element={<AdminInventory language={language} />}
          />
          <Route
            path="/adminOrders"
            element={<AdminOrders language={language} />}
          />
          <Route
            path="/adminCustomers"
            element={<AdminCustomers language={language} />}
          />
          <Route
            path="/adminReviews"
            element={<AdminReviews language={language} />}
          />
          <Route path="/" element={<Home language={language} />} />
          <Route path="/about" element={<About language={language} />} />
          <Route path="/support" element={<Support language={language} />} />
          <Route
            path="/delivery-payment"
            element={<DeliveryPayment language={language} />}
          />
          <Route
            path="/returns-exchanges"
            element={<ReturnsExchanges language={language} />}
          />
          <Route
            path="/size-guide"
            element={<SizeGuide language={language} />}
          />
          <Route
            path="/privacy-policy"
            element={<PrivacyPolicy language={language} />}
          />
          <Route
            path="/catalog"
            element={
              <Catalog
                key={location.search}
                language={language}
                setIsFilterOpen={setIsFilterOpen}
                isFilterOpen={isFilterOpen}
              />
            }
          />
          <Route
            path="/search"
            element={
              <SearchResult
                language={language}
                setIsFilterOpen={setIsFilterOpen}
                isFilterOpen={isFilterOpen}
              />
            }
          />
          <Route
            path="/catalog/product/:id"
            element={
              <ProductPage refreshCart={refreshCart} language={language} />
            }
          />
          <Route
            path="/cart"
            element={<Cart refreshCart={refreshCart} language={language} />}
          />
          <Route
            path="/order-confirmation/:orderId?"
            element={<OrderConfirmation language={language} />}
          />
          <Route
            path="/checkout"
            element={
              <Checkout
                isAuthenticated={isAuthenticated}
                userEmail={userEmail}
                refreshCart={refreshCart}
                language={language}
              />
            }
          />
          <Route
            path="/account"
            element={
              isSessionLoading ? null : isAuthenticated ? (
                <Account
                  setIsAuthenticated={setIsAuthenticated}
                  userEmail={userEmail}
                  setUserEmail={setUserEmail}
                  refreshCart={refreshCart}
                  language={language}
                />
              ) : (
                <Navigate to="/auth" replace />
              )
            }
          />
          <Route
            path="/account-settings"
            element={
              isSessionLoading ? null : isAuthenticated ? (
                <AccountSettings
                  userEmail={userEmail}
                  setIsAuthenticated={setIsAuthenticated}
                  setUserEmail={setUserEmail}
                  refreshCart={refreshCart}
                  language={language}
                />
              ) : (
                <Navigate to="/auth" replace />
              )
            }
          />
          <Route
            path="/order-history"
            element={
              isSessionLoading ? null : isAuthenticated ? (
                <OrderHistory language={language} />
              ) : (
                <Navigate to="/auth" replace />
              )
            }
          />
          <Route
            path="/spotlight"
            element={<Spotlight language={language} />}
          />
          <Route path="*" element={<NotFound language={language} />} />
        </Routes>
      </main>
      {!isAdminPage && <Footer language={language} />}
    </div>
  );
}

export default App;
