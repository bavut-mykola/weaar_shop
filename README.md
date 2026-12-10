# Wear Shop

Wear Shop is a full-stack e-commerce web application
focused on modern clothing, minimalist design, and
a seamless shopping experience.

The project includes a responsive storefront, product
catalog, advanced filtering, multilingual search,
user authentication, shopping cart, checkout, and
a dedicated admin dashboard.

Built from scratch using React, Express.js, and PostgreSQL.

## Live Demo

[Visit Wear Shop](https://weaar-shop.vercel.app)

### Home Page

![Home Page](./screenshots/home.png)

### Catalog

![Catalog](./screenshots/catalog.png)

### Admin Dashboard

![Admin Dashboard](./screenshots/admin.png)

## Features

### Storefront

- Responsive design for desktop and mobile devices
- Product catalog with filtering, sorting, and pagination
- Product variants with color and size selection
- Multilingual product search
- User registration and authentication
- Google OAuth authentication
- Account management and order history
- Shopping cart for guests and authenticated users
- Real-time stock availability
- Automatic cart reservation expiration
- Checkout and order confirmation
- Product reviews and ratings
- Product recommendations
- Dedicated Spotlight collection
- English and Ukrainian language support

### Admin Panel

- Role-based access control
- Dashboard with sales analytics and statistics
- Product creation and inventory management
- Inventory management by color and size
- Order management
- Customer and account management
- Review management
- Multilingual product creation

## Tech Stack

### Frontend

- React
- JavaScript (ES6+)
- TypeScript
- SCSS / CSS
- Vite
- React Router
- Fuse.js
- Recharts

### Backend

- Node.js
- Express.js
- Passport.js
- Google OAuth 2.0
- REST API

### Database

- PostgreSQL

### Deployment

- Vercel — Frontend
- Render — Backend
- Neon — PostgreSQL Database

## Architecture

Wear Shop follows a three-tier architecture, separating
the presentation, application, and data layers.

- **Frontend:** A React-based single-page application
  responsible for the user interface, navigation,
  and client-side state management.

- **Backend:** An Express.js REST API responsible for
  business logic, authentication, authorization,
  request validation, and database operations.

- **Database:** A relational PostgreSQL database
  responsible for persistent data storage,
  relationships, and data integrity.

```mermaid
flowchart TD
    A[Client - React] <-->|HTTP / REST API| B[Server - Express.js]
    B <-->|SQL Queries| C[(PostgreSQL)]
```

## Database Design

Wear Shop uses a relational PostgreSQL database
with structured relationships between products,
customers, inventory, and orders.

### Core Data Models

- **Products** — product information, categories,
  descriptions, and pricing.
- **Product Variants** — colors, sizes, and images.
- **Inventory** — stock quantities for each color
  and size combination.
- **Accounts** — user information and access roles.
- **Cart** — shopping cart items and stock reservations.
- **Orders** — order information and purchased items.
- **Reviews** — customer feedback and product ratings.
- **Translations** — multilingual product information
  and search keywords.

### Data Integrity

- Relational tables with foreign key constraints.
- Database transactions for inventory operations.
- Automatic expiration of cart reservations after 72 hours.
- Automatic stock restoration when reservations expire.
- Inventory validation to prevent overselling.

## Security

- Session-based authentication.
- Google OAuth 2.0 authentication.
- Password hashing.
- Role-based access control (RBAC).
- Server-side authorization for protected API endpoints.
- Parameterized SQL queries to prevent SQL injection.
- Server-side input validation.
- Rate limiting for sensitive API endpoints.
- Trusted origin validation.
- CORS configuration.
- Environment variables for sensitive credentials.
- Dependency vulnerability auditing.

## Accessibility

Wear Shop includes accessibility improvements
focused on usability and inclusive navigation.

- Semantic HTML structure.
- Keyboard navigation improvements.
- Accessible form labels and interactive controls.
- ARIA attributes for dynamic interface elements.
- Focus management for dialogs and mobile filter drawers.
- Focus restoration after closing dialogs.
- Accessibility improvements for product filters and pagination.
- Accessibility testing using Lighthouse.
