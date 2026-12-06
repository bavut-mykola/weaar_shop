import { translations } from "../locales/translations";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import facebookIcon from "../assets/icons/facebook.svg";
import instagramIcon from "../assets/icons/instagram.svg";
import phoneIcon from "../assets/icons/phone.svg";
import ContactCard from "./ContactCard";

import "../styles/contact-menu.scss";

function ContactMenu({ isOpen, onClose, contactInfo, language }) {
  const closeBtnRef = useRef();
  const dialogRef = useRef();

  const text = translations[language];

  useEffect(() => {
    if (!isOpen) return undefined;

    const root = document.getElementById("root");

    const focusableElements =
      dialogRef.current.querySelectorAll("button, a[href]");

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    const previousFocusedElement = document.activeElement;

    closeBtnRef.current?.focus();
    root.inert = true;

    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }

      if (event.key === "Tab") {
        if (lastElement === document.activeElement && !event.shiftKey) {
          event.preventDefault();
          firstElement.focus();
        }

        if (firstElement === document.activeElement && event.shiftKey) {
          event.preventDefault();
          lastElement.focus();
        }
      }
    }

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      window.removeEventListener("keydown", handleKeyDown);
      root.inert = false;
      previousFocusedElement?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="contact-menu__backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        id="contact-menu-dialog"
        className="contact-menu__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-menu-title"
        onMouseDown={(event) => event.stopPropagation()}
        ref={dialogRef}
      >
        <header className="contact-menu__header">
          <div className="contact-menu__title-wrap">
            <span className="contact-menu__title-icon" aria-hidden="true">
              <img src={phoneIcon} alt="" />
            </span>
            <h2 className="contact-menu__title" id="contact-menu-title">
              {text.contactMenu.title}
            </h2>
          </div>

          <button
            className="contact-menu__close"
            type="button"
            aria-label={text.contactMenu.close}
            onClick={onClose}
            ref={closeBtnRef}
          >
            <span className="contact-menu__close-icon" aria-hidden="true" />
          </button>
        </header>

        <div className="contact-menu__grid">
          <ContactCard title={text.contactMenu.phoneNumbers}>
            <ul className="contact-menu__phone-list">
              {contactInfo.phoneNumbers.map((phoneNumber, index) => (
                <li key={`${phoneNumber.href}-${phoneNumber.label}-${index}`}>
                  <a
                    className="contact-menu__phone-link"
                    href={phoneNumber.href}
                  >
                    <img src={phoneIcon} alt="" />
                    <span>{phoneNumber.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </ContactCard>

          <ContactCard title={text.contactMenu.workingHours}>
            <p className="contact-menu__line">{text.contactMenu.workHours}</p>
          </ContactCard>

          <ContactCard title={text.contactMenu.contactInformation}>
            <p className="contact-menu__line">{text.contactMenu.address}</p>
          </ContactCard>

          <ContactCard title={text.contactMenu.socialNetworks}>
            <div
              className="contact-menu__socials"
              role="group"
              aria-label={text.contactMenu.socialNetworks}
            >
              <img src={instagramIcon} alt="Instagram" />
              <img src={facebookIcon} alt="Facebook" />
            </div>
          </ContactCard>
        </div>
      </section>
    </div>,
    document.body,
  );
}

export default ContactMenu;
