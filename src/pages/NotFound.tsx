import { Link } from "react-router-dom";
import { translations } from "../locales/translations";
import "../styles/orderConfirmation.scss";
import "../styles/notFound.scss";

function NotFound({ language }: { language: "en" | "uk" }) {
  const text = translations[language];
  return (
    <section className="not-found">
      <h1>404</h1>
      <h2>{text.notFound.title}</h2>
      <p>{text.notFound.description}</p>
      <Link className="order-confirmation-button" to={"/"}>
        {text.notFound.backHome}
      </Link>
    </section>
  );
}

export default NotFound;
