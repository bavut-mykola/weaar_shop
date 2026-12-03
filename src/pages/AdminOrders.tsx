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
  items: {
    quantity: number;
    image_url: string;
    product_name: string;
    unit_price: string;
    size: string;
    color: string;
  }[];
  address: string;
  city: string;
  phone: string;
};

const priceFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
});

const dateFormat = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "short",
  timeStyle: "short",
});

const orderDetailsDateFormat = new Intl.DateTimeFormat("uk-UA", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function AdminOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [status, setStatus] = useState("Loading orders…");

  const [page, setPage] = useState<number>(1);

  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);

  const [selectedOrder, setSelectedOrder] = useState<null | Order>(null);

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

  const pageNumbers = [
    ...new Set([
      1,
      Math.max(2, page - 1),
      Math.max(3, page),
      Math.max(4, page + 1),
      totalPages,
    ]),
  ]
    .filter((pageNumber) => pageNumber <= totalPages)
    .sort((a, b) => a - b);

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
            <li>
              <Link to="/adminCustomers">Customers</Link>
            </li>
            <li>
              <Link to="/adminReviews">Reviews</Link>
            </li>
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
            <table role="table" aria-label="Store orders">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col">Order ID</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Total</th>
                  <th scope="col">Items</th>
                  <th scope="col">Date</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    role="row"
                    onClick={() => setSelectedOrder(order)}
                    className={
                      selectedOrder?.id === order.id ? "active-order" : undefined
                    }
                  >
                    <th scope="row" role="rowheader">
                      #{String(order.id).padStart(4, "0")}
                    </th>
                    <td role="cell">{order.email}</td>
                    <td role="cell">
                      {priceFormat.format(Number(order.total_price))}
                    </td>
                    <td role="cell">
                      <span
                        className="admin-orders__mobile-items-label"
                        aria-hidden="true"
                      >
                        Items:{" "}
                      </span>
                      {order.items.reduce(
                        (total, item) => total + item.quantity,
                        0,
                      )}
                    </td>
                    <td role="cell">
                      {dateFormat.format(new Date(order.created_at))}
                    </td>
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
                {pageNumbers.map((pageNumber, index) => (
                  <span key={pageNumber}>
                    {index > 0 && pageNumber - pageNumbers[index - 1] > 1 && (
                      <span aria-hidden="true">…</span>
                    )}
                    <button
                      type="button"
                      aria-current={pageNumber === page ? "page" : undefined}
                      onClick={() => setPage(pageNumber)}
                    >
                      {pageNumber}
                    </button>
                  </span>
                ))}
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
            <h3 id={selectedOrder ? undefined : "order-details-heading"}>
              Order Details
            </h3>
            {!selectedOrder ? (
              <div>
                <img src={packageIcon} alt="" />
                <h4>Select an order</h4>
                <p>
                  Choose an order from the list to view details, items and
                  customer information.
                </p>
              </div>
            ) : (
              <>
                <div className="admin-orders__selected-order">
                  <header className="admin-orders__order-header">
                    <div>
                      <h3 id="order-details-heading">
                        Order #{String(selectedOrder.id).padStart(4, "0")}
                      </h3>
                      <p>
                        Placed on{" "}
                        {orderDetailsDateFormat
                          .format(new Date(selectedOrder.created_at))
                          .replace(", ", " at ")}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="admin-orders__close"
                      aria-label="Close order details"
                      onClick={() => setSelectedOrder(null)}
                    >
                      ×
                    </button>
                  </header>

                  <section className="admin-orders__customer">
                    <h4>Customer information</h4>

                    {selectedOrder.email && (
                      <div className="admin-orders__customer-field">
                        <span>Email</span>
                        <p>{selectedOrder.email}</p>
                      </div>
                    )}

                    {selectedOrder.phone && (
                      <div className="admin-orders__customer-field">
                        <span>Phone number</span>
                        <p>{selectedOrder.phone}</p>
                      </div>
                    )}

                    {(selectedOrder.address || selectedOrder.city) && (
                      <div className="admin-orders__customer-field">
                        <span>Delivery address</span>
                        <p>
                          {[selectedOrder.address, selectedOrder.city]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      </div>
                    )}
                  </section>

                  <section className="admin-orders__items">
                    <h4>Order items ({selectedOrder.items.length})</h4>

                    {selectedOrder.items.map((item, index) => (
                      <div className="admin-orders__item" key={index}>
                        <img
                          src={item.image_url ?? undefined}
                          alt={item.product_name}
                        />

                        <div className="admin-orders__item-info">
                          <h5>{item.product_name}</h5>
                          <p>
                            {item.color} / {item.size}
                          </p>
                          <p>Quantity: {item.quantity}</p>
                        </div>

                        <span className="admin-orders__item-price">
                          {priceFormat.format(Number(item.unit_price))}
                        </span>
                      </div>
                    ))}
                  </section>

                  <section className="admin-orders__summary">
                    <h4>Order summary</h4>

                    <div className="admin-orders__summary-row">
                      <span>Total items</span>
                      <span>
                        {selectedOrder.items.reduce(
                          (total, item) => total + item.quantity,
                          0,
                        )}
                      </span>
                    </div>

                    <div className="admin-orders__summary-row">
                      <span>Total amount</span>
                      <span>
                        {priceFormat.format(Number(selectedOrder.total_price))}
                      </span>
                    </div>
                  </section>
                </div>
              </>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}

export default AdminOrders;
