import instagramIcon from "../assets/icons/instagram.svg";
import facebookIcon from "../assets/icons/facebook.svg";
import { Link, NavLink } from "react-router-dom";
import { contactInfo } from "../data/contactInfo";

import "../styles/footer.scss";

import { translations } from "../locales/translations";

const Footer = ({ language }) => {
  const text = translations[language];
  return (
    <footer className="footer">
      <div className="footer__content">
        <div className="footer__brand">
          <img src="/the_main_logo.svg" alt="WEA.R" className="footer__logo" />

          <p className="footer__description">
            {text.footer.description[0]}
            <br />
            {text.footer.description[1]}
            <br />
            {text.footer.description[2]}
          </p>

          <div className="footer__socials">
            <img
              src={instagramIcon}
              alt="Instagram"
              className="footer__social"
            />
            <img src={facebookIcon} alt="Facebook" className="footer__social" />
          </div>
        </div>

        <div className="footer__column">
          <h2 className="footer__title" id="footer-catalog-heading">
            <NavLink className="footer__catalog-link" to="/catalog" end>
              {text.footer.catalog}
            </NavLink>
          </h2>

          <nav className="footer__links" aria-labelledby="footer-catalog-heading">
            <Link to="/catalog?category=pants">{text.categories.pants}</Link>
            <Link to="/catalog?category=hoodies">{text.categories.hoodies}</Link>
            <Link to="/catalog?category=jeans">{text.categories.jeans}</Link>
            <Link to="/catalog?category=t-shirts">{text.categories["t-shirts"]}</Link>
            <Link to="/catalog?category=outerwear">{text.categories.outerwear}</Link>
          </nav>
        </div>

        <div className="footer__column">
          <h2 className="footer__title" id="footer-services-heading">{text.footer.services}</h2>

          <nav className="footer__links" aria-labelledby="footer-services-heading">
            <NavLink to="/about" end>{text.footer.about}</NavLink>
            <NavLink to="/support" end>{text.footer.support}</NavLink>
            <NavLink to="/delivery-payment" end>{text.footer.deliveryPayment}</NavLink>
            <NavLink to="/returns-exchanges" end>{text.footer.returnsExchanges}</NavLink>
            <NavLink to="/size-guide" end>{text.footer.sizeGuide}</NavLink>
          </nav>
        </div>

        <div className="footer__column footer__contacts">
          <h2 className="footer__title">{text.footer.contacts}</h2>

          <div className="footer__contact">
            {contactInfo.phoneNumbers.map((phoneNumber, index) => (
              <a
                href={phoneNumber.href}
                key={`${phoneNumber.href}-${phoneNumber.label}-${index}`}
              >
                {phoneNumber.label}
              </a>
            ))}
            <p>{text.contactMenu.address}</p>
            <p>{text.contactMenu.workHours}</p>
          </div>
        </div>
      </div>

      <div className="footer__statement">
        <p className="footer__tagline">{text.home.tagline}</p>
        <p className="footer__statement-copy">
          {text.footer.statement[0]}
          <br />
          {text.footer.statement[1]}
        </p>
      </div>

      <div className="footer__bottom">
        <div className="footer__copyright">
          <span className="footer__copyright-icon" aria-hidden="true">
            ©
          </span>
          <img
            src="/the_main_logo.svg"
            alt=""
            className="footer__bottom-logo"
          />
          <span className="footer__divider"></span>
          <span>{text.footer.rights}</span>
        </div>

        <NavLink to="/privacy-policy" className="footer__privacy" end>
          {text.footer.privacyPolicy}
        </NavLink>
      </div>
    </footer>
  );
};

export default Footer;
