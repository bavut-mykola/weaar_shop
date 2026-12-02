import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL } from "../api";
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
const adminLinks = [
  ["Dashboard", "/adminDashboard"],
  ["Products", "/adminProducts"],
  ["Inventory", "/adminInventory"],
  ["Orders", "/adminOrders"],
];

function formatRole(role: string) {
  return role === "admin" ? "Admin" : "Customer";
}

async function fetchCustomerPage(page: number): Promise<CustomerPage | null> {
  const response = await fetch(
    `${API_URL}/api/admin/customers?page=${page}&limit=${pageSize}`,
    { credentials: "include" },
  );

  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Failed to load customers.");

  return response.json();
}

function AdminCustomers() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CustomerPage>({
    accounts: [],
    totalAccounts: 0,
    totalPages: 0,
  });
  const [status, setStatus] = useState("Loading customers…");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const requestId = useRef(0);

  const loadCustomers = useCallback(() => {
    const id = ++requestId.current;

    fetchCustomerPage(page).then(
      (result) => {
        if (id !== requestId.current) return;

        if (!result) {
          setStatus("Access denied.");
          return;
        }

        setData(result);
        setStatus(result.accounts.length ? "" : "No customers found.");
      },
      () => {
        if (id === requestId.current) setStatus("Failed to load customers.");
      },
    );
  }, [page]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  function changePage(nextPage: number) {
    if (nextPage === page) return;

    requestId.current += 1;
    setPage(nextPage);
    setStatus("Loading customers…");
    setSelectedCustomer(null);
  }

  const { accounts, totalAccounts, totalPages } = data;
  const firstCustomer = (page - 1) * pageSize + 1;

  return (
    <div className="admin-page admin-orders admin-customers">
      <aside className="admin-sidebar" aria-label="Admin panel">
        <header className="admin-brand">
          <h1><Link to="/">WEAR</Link></h1>
          <p>Admin Panel</p>
        </header>
        <section>
          <h2 className="admin-section-label">Page</h2>
          <ul className="admin-menu">
            <li aria-current="page">Customers</li>
          </ul>
        </section>
        <section>
          <h2 className="admin-section-label">Functionality</h2>
          <ul className="admin-menu">
            {adminLinks.map(([label, path]) => (
              <li key={path}><Link to={path}>{label}</Link></li>
            ))}
            <li>Reviews</li>
          </ul>
        </section>
      </aside>

      <section className="admin-dashboard" aria-labelledby="customers-heading">
        <header className="admin-dashboard-header">
          <h2 id="customers-heading">Customers</h2>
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
                {!status && accounts.map((customer) => (
                  <tr
                    key={customer.id}
                    className={selectedCustomer?.id === customer.id ? "active-order" : undefined}
                    onClick={() => setSelectedCustomer(customer)}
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
                      <span className="admin-orders__mobile-items-label">Orders: </span>
                      {customer.total_orders}
                    </td>
                    <td>{priceFormat.format(Number(customer.total_spent))}</td>
                    <td>{dateFormat.format(new Date(customer.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {status && <p role="status">{status}</p>}

            {totalPages > 0 && (
              <nav className="admin-orders__pagination" aria-label="Customer pages">
                {!status && (
                  <span>
                    Showing {firstCustomer}–{firstCustomer + accounts.length - 1} of {totalAccounts}
                  </span>
                )}
                <div className="admin-orders__pagination-buttons">
                  <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => changePage(page - 1)}>
                    <span className="admin-orders__chevron" aria-hidden="true" />
                  </button>
                  {Array.from({ length: totalPages }, (_, index) => {
                    const pageNumber = index + 1;
                    return (
                      <button
                        key={pageNumber}
                        type="button"
                        aria-current={pageNumber === page ? "page" : undefined}
                        onClick={() => changePage(pageNumber)}
                      >
                        {pageNumber}
                      </button>
                    );
                  })}
                  <button type="button" aria-label="Next page" disabled={page >= totalPages} onClick={() => changePage(page + 1)}>
                    <span className="admin-orders__chevron" aria-hidden="true" />
                  </button>
                </div>
              </nav>
            )}
          </div>

          <aside className="admin-orders__details" id="customer-details" aria-labelledby="customer-details-heading">
            <h3 id="customer-details-heading">Customer Details</h3>
            {selectedCustomer ? (
              <section className="admin-customers__selected" aria-label="Selected customer">
                <h4>{selectedCustomer.email}</h4>
                <p>ID: #{String(selectedCustomer.id).padStart(4, "0")}</p>
                <dl>
                  <dt>Role:</dt>
                  <dd>{formatRole(selectedCustomer.role)}</dd>
                  <dt>Orders:</dt>
                  <dd>{selectedCustomer.total_orders}</dd>
                  <dt>Total Spent:</dt>
                  <dd>{priceFormat.format(Number(selectedCustomer.total_spent))}</dd>
                  <dt>Registered:</dt>
                  <dd>{dateFormat.format(new Date(selectedCustomer.created_at))}</dd>
                </dl>
              </section>
            ) : (
              <div>
                <h4>Select a customer</h4>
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
