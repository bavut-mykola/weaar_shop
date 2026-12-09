import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL } from "../api";
import { translations } from "../locales/translations";
import "../styles/adminDashboard.scss";
import "../styles/adminOrders.scss";
import "../styles/adminReviews.scss";

type Review = {
  id: number;
  product_id: number;
  author_name: string;
  review_text: string;
  rating: number;
  created_at: string;
};

type ReviewPage = {
  reviews: Review[];
  totalReviews: number;
  totalPages: number;
};

const pageSize = 10;
const dateFormat = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "short",
  timeStyle: "short",
});
const adminLinks = [
  ["Dashboard", "/adminDashboard"],
  ["Products", "/adminProducts"],
  ["Inventory", "/adminInventory"],
  ["Orders", "/adminOrders"],
  ["Customers", "/adminCustomers"],
];

function AdminReviews({ language }: { language: "en" | "uk" }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ReviewPage>({
    reviews: [],
    totalReviews: 0,
    totalPages: 0,
  });
  const [status, setStatus] = useState("Loading reviews…");
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [showDeleteButtons, setShowDeleteButtons] = useState(false);

  async function loadReviews(page: number) {
    try {
      const response = await fetch(
        `${API_URL}/api/admin/reviews?page=${page}&limit=${pageSize}`,
        { credentials: "include" },
      );

      if (response.status === 404) {
        setData({ reviews: [], totalReviews: 0, totalPages: 0 });
        setStatus("No reviews found.");
        return;
      }

      if (response.status === 401 || response.status === 403) {
        setStatus("Access denied.");
        return;
      }

      if (!response.ok) throw new Error();

      const result: ReviewPage = await response.json();
      setData(result);
      setStatus(result.reviews.length ? "" : "No reviews found.");
    } catch {
      setStatus("Failed to load reviews.");
    }
  }

  useEffect(() => {
    loadReviews(page);
  }, [page]);

  function changePage(nextPage: number) {
    if (nextPage === page || status === "Loading reviews…") return;

    setPage(nextPage);
    setStatus("Loading reviews…");
    setSelectedReview(null);
    setShowDeleteButtons(false);
  }

  const { reviews, totalReviews, totalPages } = data;
  const firstReview = (page - 1) * pageSize + 1;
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

  async function deleteReview(reviewId: number) {
    try {
      const res = await fetch(
        `${API_URL}/api/admin/reviews?reviewId=${reviewId}`,
        {
          credentials: "include",
          method: "DELETE",
        },
      );

      if (!res.ok) {
        throw new Error("could not delete a review");
      }

      if (data.reviews.length === 1 && page > 1) {
        changePage(page - 1);
      } else {
        await loadReviews(page);
      }

      setSelectedReview(null);
    } catch {
      console.error("Deleting the review failed");
    }
  }

  return (
    <div className="admin-page admin-orders admin-reviews">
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
            <li aria-current="page">Reviews</li>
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

      <section className="admin-dashboard" aria-labelledby="reviews-heading">
        <header className="admin-dashboard-header">
          <h1 id="reviews-heading">Reviews</h1>
          <p>Manage product reviews</p>
        </header>

        <div className="admin-orders__layout">
          <div className="admin-orders__table">
            <table aria-label="Product reviews">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Rating</th>
                  <th scope="col">Date</th>
                </tr>
              </thead>
              <tbody>
                {!status &&
                  reviews.map((review) => (
                    <tr
                      key={review.id}
                      className={
                        selectedReview?.id === review.id
                          ? "active-order"
                          : undefined
                      }
                      onClick={() => {
                        setSelectedReview(review);
                        setShowDeleteButtons(false);
                      }}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          className="admin-reviews__select"
                          aria-controls="review-details"
                          aria-pressed={selectedReview?.id === review.id}
                        >
                          {review.author_name}
                        </button>
                      </th>
                      <td>{review.rating}/5</td>
                      <td>{dateFormat.format(new Date(review.created_at))}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {status && <p role="status">{status}</p>}

            {totalPages > 0 && (
              <nav
                className="admin-orders__pagination"
                aria-label="Review pages"
              >
                {!status && (
                  <span>
                    Showing {firstReview}–{firstReview + reviews.length - 1} of{" "}
                    {totalReviews}
                  </span>
                )}
                <div className="admin-orders__pagination-buttons">
                  <button
                    type="button"
                    lang={language}
                    aria-label={translations[language].pagination.previousPage}
                    disabled={page === 1 || status === "Loading reviews…"}
                    onClick={() => changePage(page - 1)}
                  >
                    <span
                      className="admin-orders__chevron"
                      aria-hidden="true"
                    />
                  </button>
                  {pageNumbers.map((pageNumber, index) => (
                    <span key={pageNumber} className="admin-reviews__page">
                      {index > 0 && pageNumber - pageNumbers[index - 1] > 1 && (
                        <span aria-hidden="true">…</span>
                      )}
                      <button
                        type="button"
                        disabled={status === "Loading reviews…"}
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
                    disabled={
                      page >= totalPages || status === "Loading reviews…"
                    }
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
            id="review-details"
            aria-labelledby="review-details-heading"
          >
            <h2 id="review-details-heading">Review Details</h2>
            {selectedReview ? (
              <>
                <h3>{selectedReview.author_name}</h3>
                <p>Rating: {selectedReview.rating}/5</p>
                <p>
                  Product ID: #
                  {String(selectedReview.product_id).padStart(4, "0")}
                </p>
                <dl className="admin-reviews__info">
                  <dt>Review Text:</dt>
                  <dd>{selectedReview.review_text}</dd>
                  <dt>Created At:</dt>
                  <dd>
                    {dateFormat.format(new Date(selectedReview.created_at))}
                  </dd>
                </dl>
                <section
                  className="admin-reviews__actions"
                  aria-label="Review actions"
                >
                  <button
                    type="button"
                    aria-expanded={showDeleteButtons}
                    aria-controls={showDeleteButtons ? "review-delete-actions" : undefined}
                    onClick={() => setShowDeleteButtons(true)}
                  >
                    Delete Review
                  </button>
                  {showDeleteButtons && (
                    <div id="review-delete-actions">
                      <button
                        type="button"
                        onClick={() => setShowDeleteButtons(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteReview(selectedReview.id)}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </section>
              </>
            ) : (
              <div>
                <p>Select a review to view its details.</p>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}

export default AdminReviews;
