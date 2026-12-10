import { Link } from "react-router-dom";
import { translations } from "../locales/translations";
import "../styles/notFound.scss";

function NotFound({ language }: { language: "en" | "uk" }) {
  const text = translations[language];
  return (
    <section className="not-found">
      <div className="not-found__content">
        <h1>404</h1>
        <h2>{text.notFound.title}</h2>
        <p>{text.notFound.description}</p>
        <div className="not-found__actions">
          <Link to="/catalog">{text.notFound.exploreCollection}</Link>
          <Link to="/">{text.notFound.backHome}</Link>
        </div>
      </div>
    </section>
  );
}

export default NotFound;
