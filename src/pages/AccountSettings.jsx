import "../styles/accountSettings.scss";

import { Link, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";

import userIcon from "../assets/icons/user.svg";

import { API_URL } from "../api";

import { translations } from "../locales/translations";
import { useModalFocus } from "../utils/useModalFocus";

function AccountSettings({
  userEmail,
  setIsAuthenticated,
  setUserEmail,
  refreshCart,
  language,
}) {
  const text = translations[language];

  const [isNameClicked, setIsNameClicked] = useState(false);
  const [isPhoneClicked, setIsPhoneClicked] = useState(false);
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] =
    useState(false);

  const navigate = useNavigate();

  const [isInvalidPhone, setIsInvalidPhone] = useState(false);
  const [profileError, setProfileError] = useState("");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const phoneInputRef = useRef(null);
  const nameInputRef = useRef();
  const deleteDialogRef = useRef(null);
  const deleteTriggerRef = useRef(null);
  const closeDeleteConfirmation = () => setIsDeleteConfirmationOpen(false);
  useModalFocus(
    isDeleteConfirmationOpen,
    deleteDialogRef,
    deleteTriggerRef,
    closeDeleteConfirmation,
  );

  useEffect(() => {
    if (isPhoneClicked) phoneInputRef.current?.focus();
  }, [isPhoneClicked]);

  useEffect(() => {
    if (isNameClicked) nameInputRef.current?.focus();
  }, [isNameClicked]);

  async function loadProfileData() {
    try {
      const res = await fetch(`${API_URL}/api/accounts/profile`, {
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error(`Failed to load profile: ${res.status}`);
      }

      const result = await res.json();

      setName(result.name ?? "");
      setPhone(
        (result.phone ?? "").replace(/\D/g, "").replace(/^380/, "").slice(0, 9),
      );
    } catch {
      console.error("Loading the profile failed");
      setProfileError("loadError");
    }
  }

  useEffect(() => {
    loadProfileData();
  }, []);

  const [isLoading, setIsLoading] = useState(false);

  async function changeProfileData() {
    setProfileError("");
    if (phone && phone.length !== 9) {
      setIsInvalidPhone(true);
      return;
    } else {
      setIsInvalidPhone(false);
    }

    try {
      setIsLoading(true);

      const res = await fetch(`${API_URL}/api/accounts/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: phone ? `+380${phone}` : "" }),
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error(`Failed to save profile: ${res.status}`);
      }

      const result = await res.json();

      setName(result.name ?? "");
      setPhone(
        (result.phone ?? "").replace(/\D/g, "").replace(/^380/, "").slice(0, 9),
      );

    } catch {
      console.error("Saving the profile failed");
      setProfileError("saveError");
    } finally {
      setIsLoading(false);
    }
  }

  async function deleteAccount() {
    setProfileError("");
    try {
      const res = await fetch(`${API_URL}/api/accounts/me`, {
        method: "DELETE",
        credentials: "include",
      });

      if (res.ok) {
        setIsAuthenticated(false);
        setUserEmail("");
        localStorage.removeItem("isAuthenticated");
        localStorage.removeItem("userEmail");
        refreshCart();
        navigate("/", { state: { accountDeleted: true } });
      } else {
        const result = await res.json().catch(() => null);
        throw new Error(result?.message || "Failed to delete account");
      }
    } catch {
      console.error("Deleting the account failed");
      setProfileError("deleteError");
    }
  }

  return (
    <section className="account-settings-page" aria-label={text.accountSettings.title}>
      <h1 className="visually-hidden">{text.accountSettings.title}</h1>
      <div className="account-settings-card">
        <div className="account-settings-header">
          <div className="account-settings-avatar">
            <img src={userIcon} alt="" />
          </div>

          <div className="account-settings-identity">
            <p>{name.length >= 1 ? name : <span>{text.accountSettings.yourName}</span>}</p>
            <p>{userEmail}</p>
          </div>

          <Link
            to="/account"
            className="account-settings-close-link account-settings-close"
            aria-label={text.accountSettings.close}
          >
            ×
          </Link>
        </div>

        <div className="account-settings-fields">
          <div className="account-settings-field">
            {isNameClicked ? (
              <label htmlFor="account-profile-name">{text.accountSettings.name}</label>
            ) : (
              <span>{text.accountSettings.name}</span>
            )}

            {isNameClicked ? (
              <div className="account-settings-input-wrap">
                <input
                  type="text"
                  className="name-edit-input"
                  id="account-profile-name"
                  autoComplete="name"
                  ref={nameInputRef}
                  value={name}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    setName(e.target.value);
                  }}
                />
                <button
                  type="button"
                  className="account-settings-input-clear"
                  aria-label={text.accountSettings.cancelName}
                  onClick={() => setIsNameClicked(false)}
                >
                  ×
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-label={`${name || text.accountSettings.namePlaceholder} — ${text.accountSettings.editName}`}
                className="account-settings-value"
                data-tooltip={text.accountSettings.editName}
                onClick={() => {
                  setIsNameClicked(true);
                  setIsPhoneClicked(false);
                }}
              >
                {name.length >= 1 ? name : <span>{text.accountSettings.namePlaceholder}</span>}
              </button>
            )}
          </div>

          <div className="account-settings-field">
            {isPhoneClicked ? (
              <label htmlFor="account-profile-phone">{text.accountSettings.mobileNumber}</label>
            ) : (
              <span>{text.accountSettings.mobileNumber}</span>
            )}

            {isPhoneClicked ? (
              <div className="account-settings-input-wrap">
                <span className="phone-prefix" id="account-profile-phone-prefix">+380</span>
                <input
                  type="text"
                  ref={phoneInputRef}
                  className="phone-edit-input"
                  id="account-profile-phone"
                  autoComplete="tel-national"
                  aria-invalid={isInvalidPhone}
                  aria-describedby={isInvalidPhone
                    ? "account-profile-phone-prefix account-profile-phone-error"
                    : "account-profile-phone-prefix"}
                  style={isInvalidPhone ? { border: "1px solid #fe0505" } : {}}
                  value={phone}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const digitsOnly = e.target.value
                      .replace(/\D/g, "")
                      .slice(0, 9);
                    setPhone(digitsOnly);
                  }}
                />
                <button
                  type="button"
                  className="account-settings-input-clear"
                  aria-label={text.accountSettings.cancelMobileNumber}
                  onClick={() => setIsPhoneClicked(false)}
                >
                  ×
                </button>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  aria-label={`${phone || text.accountSettings.addNumber} — ${text.accountSettings.editMobileNumber}`}
                  className="account-settings-value"
                  data-tooltip={text.accountSettings.editMobileNumber}
                  onClick={() => {
                    setIsPhoneClicked(true);
                    setIsNameClicked(false);
                  }}
                >
                  {phone.length >= 1 ? phone : <span>{text.accountSettings.addNumber}</span>}
                </button>
              </div>
            )}
          </div>

          <div className="account-settings-field account-settings-danger">
            <span>{text.accountSettings.deleteAccount}</span>
            <button
              type="button"
              className="account-settings-delete"
              ref={deleteTriggerRef}
              onClick={() => setIsDeleteConfirmationOpen(true)}
            >
              {text.accountSettings.deleteAccountButton}
            </button>
          </div>
        </div>

        {isDeleteConfirmationOpen && (
          <div
            className="account-settings-confirmation"
            ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-delete-title"
            tabIndex={-1}
          >
            <p id="account-delete-title">{text.accountSettings.confirmDelete}</p>
            <div className="account-settings-confirmation-actions">
              <button
                type="button"
                className="account-settings-confirmation-button"
                onClick={closeDeleteConfirmation}
              >
                {text.common.cancel}
              </button>
              <button
                type="button"
                className="account-settings-confirmation-button account-settings-confirmation-button--yes"
                onClick={() => {
                  setIsDeleteConfirmationOpen(false);
                  deleteAccount();
                }}
              >
                {text.common.delete}
              </button>
            </div>
          </div>
        )}

        <p className="account-settings-error" id="account-profile-phone-error" role="alert">
          {isInvalidPhone ? text.accountSettings.phoneError : ""}
        </p>
        <p className="account-settings-error" role="alert">
          {profileError ? text.accountSettings[profileError] : ""}
        </p>

        <button
          type="button"
          className="account-settings-save"
          onClick={changeProfileData}
          disabled={isLoading}
        >
          {text.accountSettings.saveChanges}
        </button>
      </div>
    </section>
  );
}

export default AccountSettings;
