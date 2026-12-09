import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL } from "../api";
import { translations } from "../locales/translations";
import "../styles/adminDashboard.scss";
import "../styles/adminOrders.scss";
import "../styles/adminCustomers.scss";

type Customer = {
  id: number;
  email: string;
  role: string;
  total_orders: number | string;
  total_spent: number | string;
  created_at: string;
};

type CustomerPage = {
  accounts: Customer[];
  totalAccounts: number;
  totalPages: number;
};

type UserOrder = {
  id: number;
  total_price: number;
  created_at: string;
};

const pageSize = 5;
const priceFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
});
const dateFormat = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "short",
  timeStyle: "short",
});
const orderDateFormat = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "short",
});
const adminLinks = [
  ["Dashboard", "/adminDashboard"],
  ["Products", "/adminProducts"],
  ["Inventory", "/adminInventory"],
  ["Orders", "/adminOrders"],
  ["Reviews", "/adminReviews"],
];

function formatRole(role: string) {
  return role === "admin" ? "Admin" : "Customer";
}

function AdminCustomers({ language }: { language: "en" | "uk" }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CustomerPage>({
    accounts: [],
    totalAccounts: 0,
    totalPages: 0,
  });
  const [status, setStatus] = useState("Loading customers…");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [showDeleteButtons, setShowDeleteButtons] = useState(false);

  async function loadCustomers(page: number) {
    try {
      const response = await fetch(
        `${API_URL}/api/admin/customers?page=${page}&limit=${pageSize}`,
        { credentials: "include" },
      );

      if (response.status === 401 || response.status === 403) {
        setStatus("Access denied.");
        return;
      }
      if (!response.ok) throw new Error();

      const result: CustomerPage = await response.json();
      setData(result);
      setStatus(result.accounts.length ? "" : "No customers found.");
    } catch {
      setStatus("Failed to load customers.");
    }
  }

  useEffect(() => {
    loadCustomers(page);
  }, [page]);

  function changePage(nextPage: number) {
    if (nextPage === page) return;

    setPage(nextPage);
    setStatus("Loading customers…");
    setSelectedCustomer(null);
  }

  const [userOrders, setUserOrders] = useState<UserOrder[]>([]);

  async function loadUserOrders(userId: number) {
    try {
      const res = await fetch(
        `${API_URL}/api/admin/customer_orders?accountId=${userId}`,
        {
          credentials: "include",
        },
      );

      if (!res.ok) {
        throw new Error("could not load user orders");
      }

      const result = await res.json();

      setUserOrders(result.userOrders);
    } catch {
      console.error("Loading customer orders failed");
    }
  }

  async function deleteAccount(accountId: number) {
    try {
      const res = await fetch(
        `${API_URL}/api/admin/customers?accountId=${accountId}`,
        {
          credentials: "include",
          method: "DELETE",
        },
      );

      if (!res.ok) {
        throw new Error("Could not delete account.");
      }

      setSelectedCustomer(null);
      setShowDeleteButtons(false);

      if (data.accounts.length === 1 && page > 1) {
        changePage(page - 1);
      } else {
        await loadCustomers(page);
      }
    } catch {
      console.error("Deleting the customer failed");
    }
  }

  const { accounts, totalAccounts, totalPages } = data;
  const firstCustomer = (page - 1) * pageSize + 1;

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
    <div className="admin-page admin-orders admin-customers">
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
            <li aria-current="page">Customers</li>
          </ul>
        </section>
        <section>
          <p className="admin-section-label">Functionality</p>
          <ul className="admin-menu">
            {adminLinks.map(([label, path]) => (
              <li key={path}>
                <Link to={path}>{label}</Link>
              </li>
            ))}
          </ul>
        </section>
      </aside>

      <section className="admin-dashboard" aria-labelledby="customers-heading">
        <header className="admin-dashboard-header">
          <h1 id="customers-heading">Customers</h1>
          <p>Manage store customers</p>
        </header>

        <div className="admin-orders__layout">
          <div className="admin-orders__table">
            <table aria-label="Store customers">
              <thead>
                <tr>
                  <th scope="col">Email</th>
                  <th scope="col">Role</th>
                  <th scope="col">Orders</th>
                  <th scope="col">Total Spent</th>
                  <th scope="col">Registered</th>
                </tr>
              </thead>
              <tbody>
                {!status &&
                  accounts.map((customer) => (
                    <tr
                      key={customer.id}
                      className={
                        selectedCustomer?.id === customer.id
                          ? "active-order"
                          : undefined
                      }
                      onClick={() => {
                        setShowDeleteButtons(false);
                        setUserOrders([]);
                        setSelectedCustomer(customer);
                        loadUserOrders(customer.id);
                      }}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          className="admin-customers__select"
                          aria-controls="customer-details"
                          aria-pressed={selectedCustomer?.id === customer.id}
                        >
                          {customer.email}
                        </button>
                      </th>
                      <td>{formatRole(customer.role)}</td>
                      <td>
                        <span className="admin-orders__mobile-items-label">
                          Orders:{" "}
                        </span>
                        {customer.total_orders}
                      </td>
                      <td>
                        {priceFormat.format(Number(customer.total_spent))}
                      </td>
                      <td>
                        {dateFormat.format(new Date(customer.created_at))}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {status && <p role="status">{status}</p>}

            {totalPages > 0 && (
              <nav
                className="admin-orders__pagination"
                aria-label="Customer pages"
              >
                {!status && (
                  <span>
                    Showing {firstCustomer}–
                    {firstCustomer + accounts.length - 1} of {totalAccounts}
                  </span>
                )}
                <div className="admin-orders__pagination-buttons">
                  <button
                    type="button"
                    lang={language}
                    aria-label={translations[language].pagination.previousPage}
                    disabled={page === 1}
                    onClick={() => changePage(page - 1)}
                  >
                    <span
                      className="admin-orders__chevron"
                      aria-hidden="true"
                    />
                  </button>
                  {pageNumbers.map((pageNumber, index) => (
                    <span key={pageNumber}>
                      {index > 0 && pageNumber - pageNumbers[index - 1] > 1 && (
                        <span aria-hidden="true">…</span>
                      )}
                      <button
                        type="button"
                        aria-current={pageNumber === page ? "page" : undefined}
                        onClick={() => changePage(pageNumber)}
                      >
                        {pageNumber}
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    lang={language}
                    aria-label={translations[language].pagination.nextPage}
                    disabled={page >= totalPages}
                    onClick={() => changePage(page + 1)}
                  >
                    <span
                      className="admin-orders__chevron"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </nav>
            )}
          </div>

          <aside
            className="admin-orders__details"
            id="customer-details"
            aria-labelledby="customer-details-heading"
          >
            <h2 id="customer-details-heading">Customer Details</h2>
            {selectedCustomer ? (
              <section
                className="admin-customers__selected"
                aria-label="Selected customer"
              >
                <h3>{selectedCustomer.email}</h3>
                <p>ID: #{String(selectedCustomer.id).padStart(4, "0")}</p>
                <dl>
                  <dt>Role:</dt>
                  <dd>{formatRole(selectedCustomer.role)}</dd>
                  <dt>Orders:</dt>
                  <dd>{selectedCustomer.total_orders}</dd>
                  <dt>Total Spent:</dt>
                  <dd>
                    {priceFormat.format(Number(selectedCustomer.total_spent))}
                  </dd>
                  <dt>Registered:</dt>
                  <dd>
                    {dateFormat.format(new Date(selectedCustomer.created_at))}
                  </dd>
                </dl>

                {userOrders.length > 0 && (
                  <section className="admin-customers__recent-orders">
                    <h4>Recent Orders</h4>
                    <ul>
                      {userOrders.map((order) => (
                        <li key={order.id}>
                          <span>#{String(order.id).padStart(4, "0")}</span>
                          <span>
                            {priceFormat.format(Number(order.total_price))}
                          </span>
                          <span>
                            {orderDateFormat.format(new Date(order.created_at))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <button
                  type="button"
                  className="admin-customers__delete-account"
                  aria-expanded={showDeleteButtons}
                  aria-controls={showDeleteButtons ? "customer-delete-actions" : undefined}
                  onClick={() => setShowDeleteButtons(true)}
                >
                  Delete Account
                </button>
                {showDeleteButtons && (
                  <div id="customer-delete-actions" className="admin-customers__delete-actions">
                    <button
                      type="button"
                      onClick={() => setShowDeleteButtons(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAccount(selectedCustomer.id)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </section>
            ) : (
              <div>
                <h3>Select a customer</h3>
                <p>Choose a customer from the list to view their details.</p>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}

export default AdminCustomers;
