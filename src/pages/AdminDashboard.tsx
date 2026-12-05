import { Link } from "react-router-dom";
import { useState, useEffect } from "react";
import "../styles/adminDashboard.scss";
import { API_URL } from "../api";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

export default function AdminDashboard() {
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  async function getadmin() {
    console.log("fuckin function is running");

    try {
      setIsLoading(true);
      console.log(`${API_URL}/api/admin/check`);

      const res = await fetch(`${API_URL}/api/admin/check`, {
        credentials: "include",
      });

      console.log(res.status);

      if (!res.ok) {
        throw new Error("fuck u");
      }

      const data = await res.json();
      console.log(data);

      if (data.isAdmin) {
        setIsAdmin(data.isAdmin);
      }
    } catch (error) {
      console.log(error);
      setIsAdmin(false);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    getadmin();
  }, []);

  const [orders, setOrders] = useState<number>(0);
  const [accounts, setAccounts] = useState<number>(0);
  const [products, setProducts] = useState<number>(0);
  const [reviews, setReviews] = useState<number>(0);

  type Sale = {
    date: string;
    revenue: number;
  };

  type RecentOrders = {
    id: number;
    customer_type: "Guest" | "User";
    total_price: number | string;
    status: string;
    created_at: string;
  };

  type LowStock = {
    product_id: number;
    product_name: string;
    color: string;
    size: string;
    quantity: number;
  };

  const [sales, setSales] = useState<Sale[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrders[]>([]);
  const [lowStock, setLowStock] = useState<LowStock[]>([]);

  async function getInformation() {
    try {
      const res = await fetch(`${API_URL}/api/admin/dashboard`, {
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("suck dick");
      }

      const data = await res.json();

      console.log(data);

      setSales(data.sales);
      setRecentOrders(data.recentOrders);
      setLowStock(data.lowStock);

      setOrders(data.ordersCount);
      setAccounts(data.accountsCount);
      setProducts(data.productsCount);
      setReviews(data.reviewsCount);
    } catch (error) {
      console.log(error);
    }
  }

  useEffect(() => {
    getInformation();
  }, []);
  return (
    <>
      {isLoading ? (
        <p>loading</p>
      ) : !isAdmin ? (
        <p>Acces denied</p>
      ) : (
        <>
          <div className="admin-page">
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
                  <li aria-current="page">
                    <img src="" alt="" />
                    Dashboard
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="admin-section-label">Functionality</h2>
                <ul className="admin-menu">
                  <li>
                    <Link
                      to="/adminProducts"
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
                      Products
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

            <main
              className="admin-dashboard"
              aria-labelledby="admin-dashboard-title"
            >
              <header className="admin-dashboard-header">
                <h2 id="admin-dashboard-title">Dashboard</h2>
                <p>General store statistics</p>
              </header>

              <div className="admin-summary">
                <section>
                  <span className="admin-summary-icon">
                    <img src="" alt="" />
                  </span>
                  <div>
                    <h3>Total Orders</h3>
                    <p className="admin-summary-total">{orders}</p>
                  </div>
                </section>
                <section>
                  <span className="admin-summary-icon">
                    <img src="" alt="" />
                  </span>
                  <div>
                    <h3>Customers</h3>
                    <p className="admin-summary-total">{accounts}</p>
                  </div>
                </section>
                <section>
                  <span className="admin-summary-icon">
                    <img src="" alt="" />
                  </span>
                  <div>
                    <h3>Products</h3>
                    <p className="admin-summary-total">{products}</p>
                  </div>
                </section>
                <section>
                  <span className="admin-summary-icon">
                    <img src="" alt="" />
                  </span>
                  <div>
                    <h3>Reviews</h3>
                    <p className="admin-summary-total">{reviews}</p>
                  </div>
                </section>
              </div>

              <div className="admin-overview">
                <section
                  className="admin-dashboard-panel admin-sales"
                  aria-labelledby="admin-sales-title"
                >
                  <h3 id="admin-sales-title">Sales Overview</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={sales}>
                      <CartesianGrid vertical={false} stroke="light-dark(#E5E5E5, var(--color-divider-dark))" />
                      <XAxis
                        dataKey="date"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 12, fill: "light-dark(#777777, var(--color-gray-text))" }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 12, fill: "light-dark(#777777, var(--color-gray-text))" }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--color-surface)",
                          borderColor: "light-dark(#ccc, var(--color-gray-line))",
                        }}
                        itemStyle={{ color: "var(--color-black)" }}
                      />
                      <Line
                        dataKey="revenue"
                        stroke="light-dark(#222222, var(--color-black))"
                        strokeWidth={2}
                        type="monotone"
                        dot={false}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </section>

                <section
                  className="admin-dashboard-panel admin-quick-actions"
                  aria-labelledby="admin-quick-actions-title"
                >
                  <h3 id="admin-quick-actions-title">Quick Actions</h3>
                  <Link to="/adminProducts">
                    <img src="" alt="" />
                    Add New Product
                  </Link>
                  <Link to="/adminOrders">
                    <img src="" alt="" />
                    View Orders
                  </Link>
                  <Link to="/adminInventory">
                    <img src="" alt="" />
                    Manage Inventory
                  </Link>
                  <Link to="/adminCustomers">
                    <img src="" alt="" />
                    View Customers
                  </Link>
                </section>
              </div>

              <div className="admin-details">
                <section
                  className="admin-dashboard-panel"
                  aria-labelledby="admin-recent-orders-title"
                >
                  <h3 id="admin-recent-orders-title">Recent Orders</h3>
                  <table aria-labelledby="admin-recent-orders-title">
                    <thead>
                      <tr>
                        <th scope="col">Order #</th>
                        <th scope="col">Customer</th>
                        <th scope="col">Total</th>
                        <th scope="col">Status</th>
                        <th scope="col">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentOrders.map((order) => (
                        <tr key={order.id}>
                          <td>#{order.id}</td>
                          <td>{order.customer_type}</td>
                          <td>${Number(order.total_price).toFixed(2)}</td>
                          <td>{order.status}</td>
                          <td>
                            {new Date(order.created_at).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                <section
                  className="admin-dashboard-panel"
                  aria-labelledby="admin-low-stock-title"
                >
                  <h3 id="admin-low-stock-title">Low Stock</h3>
                  <table aria-labelledby="admin-low-stock-title">
                    <thead>
                      <tr>
                        <th scope="col">Product</th>
                        <th scope="col">Color</th>
                        <th scope="col">Size</th>
                        <th scope="col">Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lowStock.map((item) => (
                        <tr key={JSON.stringify([item.product_id, item.color, item.size])}>
                          <td>{item.product_name}</td>
                          <td>{item.color}</td>
                          <td>{item.size}</td>
                          <td>{item.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </div>
            </main>
          </div>
        </>
      )}
    </>
  );
}
