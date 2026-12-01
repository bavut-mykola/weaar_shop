import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL } from "../api";
import packageIcon from "../assets/icons/package.svg";
import "../styles/adminDashboard.scss";
import "../styles/adminOrders.scss";

type Order = {
  id: number;
  email: string;
  total_price: number | string;
  created_at: string;
  items: { quantity: number }[];
};

const priceFormat = new Intl.NumberFormat("en-UA", {
  style: "currency",
  currency: "UAH",
  minimumFractionDigits: 0,
});

const dateFormat = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "short",
  timeStyle: "short",
});

function AdminOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [status, setStatus] = useState("Loading orders…");

  const [page, setPage] = useState<number>(1);

  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);

  async function loadOrders() {
    try {
      const response = await fetch(
        `${API_URL}/api/admin/orders?page=${page}&limit=5`,
        {
          credentials: "include",
        },
      );

      if (response.status === 404) {
        setStatus("No orders found.");
        return;
      }
      if (response.status === 401 || response.status === 403) {
        setStatus("Access denied.");
        return;
      }
      if (!response.ok) throw new Error();

      const {
        orders,
        totalOrders,
        totalPages,
      }: { orders: Order[]; totalOrders: number; totalPages: number } =
        await response.json();
      setOrders(orders);
      setTotalOrders(totalOrders);
      setTotalPages(totalPages);
      setStatus(orders.length ? "" : "No orders found.");
    } catch {
      setStatus("Failed to load orders.");
    }
  }

  useEffect(() => {
    loadOrders();
  }, [page]);

  return (
    <div className="admin-page admin-orders">
      <aside className="admin-sidebar" aria-label="Admin panel">
        <header className="admin-brand">
          <h1>
            <Link to="/">WEAR</Link>
          </h1>
          <p>Admin Panel</p>
        </header>
        <section>
          <h2 className="admin-section-label">Page</h2>
          <ul className="admin-menu">
            <li aria-current="page">Orders</li>
          </ul>
        </section>
        <section>
          <h2 className="admin-section-label">Functionality</h2>
          <ul className="admin-menu">
            <li>
              <Link to="/adminDashboard">Dashboard</Link>
            </li>
            <li>
              <Link to="/adminProducts">Products</Link>
            </li>
            <li>
              <Link to="/adminInventory">Inventory</Link>
            </li>
            <li>Customers</li>
            <li>Reviews</li>
          </ul>
        </section>
      </aside>

      <section className="admin-dashboard" aria-labelledby="orders-heading">
        <header className="admin-dashboard-header">
          <h2 id="orders-heading">Orders</h2>
          <p>Manage store orders</p>
        </header>

        <div className="admin-orders__layout">
          <div className="admin-orders__table">
            <table aria-label="Store orders">
              <thead>
                <tr>
                  <th scope="col">Order ID</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Total</th>
                  <th scope="col">Items</th>
                  <th scope="col">Date</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <th scope="row">#{String(order.id).padStart(4, "0")}</th>
                    <td>{order.email}</td>
                    <td>{priceFormat.format(Number(order.total_price))}</td>
                    <td>
                      {order.items.reduce(
                        (total, item) => total + item.quantity,
                        0,
                      )}
                    </td>
                    <td>{dateFormat.format(new Date(order.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {status && <p role="status">{status}</p>}

            <div className="admin-orders__pagination">
              <div>
                Showing {(page - 1) * 5 + 1}-{Math.min(page * 5, totalOrders)}{" "}
                of {totalOrders}
              </div>
              <div className="admin-orders__pagination-buttons">
                <button
                  type="button"
                  aria-label="Previous page"
                  onClick={() => {
                    if (page === 1) return;

                    setPage(page - 1);
                  }}
                  disabled={page === 1}
                >
                  <span className="admin-orders__chevron" aria-hidden="true" />
                </button>
                {Array.from({ length: totalPages }, (_, index) => {
                  const pageNumber = index + 1;

                  return (
                    <button
                      key={pageNumber}
                      type="button"
                      aria-current={pageNumber === page ? "page" : undefined}
                      onClick={() => setPage(pageNumber)}
                    >
                      {pageNumber}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label="Next page"
                  onClick={() => {
                    if (page === totalPages) return;
                    setPage(page + 1);
                  }}
                  disabled={page === totalPages}
                >
                  <span className="admin-orders__chevron" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <aside
            className="admin-orders__details"
            aria-labelledby="order-details-heading"
          >
            <h3 id="order-details-heading">Order Details</h3>
            <div>
              <img src={packageIcon} alt="" />
              <h4>Select an order</h4>
              <p>
                Choose an order from the list to view details, items and
                customer information.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}

export default AdminOrders;
