import { useState, useRef, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import eyeOffIcon from "../assets/icons/eyeOff.svg";
import eyeIcon from "../assets/icons/eye.svg";
import arrowLeftIcon from "../assets/icons/arrowLeft.svg";
import "../styles/auth.scss";
import { translations, translateDisplay } from "../locales/translations";

import { API_URL } from "../api";
import { getGuestId } from "../utils/guestCart";
import { useModalFocus } from "../utils/useModalFocus";

function Auth({ setIsAuthenticated, setUserEmail, refreshCart, language }) {
  const text = translations[language];
  useEffect(() => {
    const elements = [document.documentElement, document.body];
    const previousOverflow = elements.map((element) => element.style.overflow);
    elements.forEach((element) => {
      element.style.overflow = "hidden";
    });
    window.scrollTo(0, 0);
    return () => {
      elements.forEach((element, index) => {
        element.style.overflow = previousOverflow[index];
      });
    };
  }, []);

  const [isCreatingAccount, setIsCreatingAccount] = useState(true);

  const [isPasswordShowing, setIsPasswordShowing] = useState(false);

  const navigation = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const emailRef = useRef();
  const passwordRef = useRef();

  const [isSubmiting, setIsSubmiting] = useState(false);

  const [isEmptyField, setIsEmptyField] = useState({
    emptyEmail: false,
    emptyPassword: false,
  });

  const [isWrongField, setIsWrongField] = useState({
    wrongEmail: false,
    wrongPassword: false,
  });

  const [isTouchedEmail, setIsTouchedEmail] = useState(false);
  const [isTouchedPassword, setIsTouchedPassword] = useState(false);

  const [serverError, setServerError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();

    if (!email || !password) {
      setIsEmptyField({
        emptyEmail: !email.trim(),
        emptyPassword: !password.trim(),
      });
      return;
    }

    const emailIsWrong = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    const passwordIsWrong = password.length < 8 || password.length > 128;

    setIsWrongField({
      wrongEmail: emailIsWrong,
      wrongPassword: passwordIsWrong,
    });

    if (emailIsWrong || passwordIsWrong) {
      return;
    }

    const registrationData = {
      email: email,
      password: password,
    };

    let response;

    try {
      setIsSubmiting(true);

      if (isCreatingAccount) {
        response = await fetch(`${API_URL}/api/accounts/register`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Guest-ID": getGuestId(),
          },
          body: JSON.stringify(registrationData),
          credentials: "include",
        });
      } else {
        response = await fetch(`${API_URL}/api/accounts/login`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Guest-ID": getGuestId(),
          },
          body: JSON.stringify(registrationData),
          credentials: "include",
        });
      }

      if (response.status === 429) {
        setServerError(text.auth.tooManyAttempts);
        return;
      }

      const result = await response.json();

      console.log("fuckin error:", result);

      if (response.status === 409) {
        setServerError(result.message);
        console.log("Setting serverError:", result.message);
        return;
      }

      if (!response.ok) {
        setServerError(result.message || translations.en.common.genericError);
        return;
      }

      setIsAuthenticated(true);
      setUserEmail(email);
      localStorage.setItem("userEmail", email);

      refreshCart();

      navigation("/");

      setEmail("");
      setPassword("");
    } catch (error) {
      console.log(error);
      setServerError(translations.en.common.genericError);
    } finally {
      setIsSubmiting(false);
    }
  }

  const [isLoadingToGoogle, setIsLoadingToGoogle] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const googleError = searchParams.get("error");
  const googleErrorRef = useRef(null);
  const closeGoogleError = () => setSearchParams({});
  useModalFocus(Boolean(googleError), googleErrorRef, emailRef, closeGoogleError);

  const emailError = isEmptyField.emptyEmail
    ? text.auth.emailEmpty
    : isWrongField.wrongEmail ? text.auth.emailInvalid : "";
  const passwordError = isEmptyField.emptyPassword
    ? text.auth.passwordEmpty
    : isWrongField.wrongPassword ? text.auth.passwordLength : "";
  console.log("Google error:", googleError);

  const handleGoogleLogin = async () => {
    setIsLoadingToGoogle(true);

    setIsEmptyField({
      emptyEmail: false,
      emptyPassword: false,
    });

    setIsWrongField({
      wrongEmail: false,
      wrongPassword: false,
    });

    setServerError("");

    try {
      const response = await fetch(`${API_URL}/api/auth/google/prepare`, {
        method: "POST",
        credentials: "include",
        headers: { "X-Guest-ID": getGuestId() },
      });
      const result = await response.json();
      if (!response.ok) {
        setServerError(result.message || translations.en.auth.googleStartError);
        setIsLoadingToGoogle(false);
        return;
      }
      window.location.href = `${API_URL}/api/auth/google?token=${encodeURIComponent(result.token)}`;
    } catch {
      setServerError(translations.en.auth.googleStartError);
      setIsLoadingToGoogle(false);
    }
  };

  return (
    <>
      <main className="main-form-box">
        {googleError && (
          <div
            className="google-error"
            ref={googleErrorRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="google-error-title"
            aria-describedby="google-error-description"
            tabIndex={-1}
          >
            <div className="google-error-menu">
              <h3 id="google-error-title">{text.auth.signInFailed}</h3>
              <p id="google-error-description" className="google-error-message">
                {googleError === "account_exists"
                  ? text.auth.accountExists
                  : googleError === "google_unavailable"
                    ? text.auth.googleUnavailable
                    : text.auth.googleFailed}
              </p>

              <button
                type="button"
                className="google-error-button"
                onClick={closeGoogleError}
              >
                {text.auth.backToAuth}
              </button>
            </div>
          </div>
        )}
        <div className="auth-brand-panel" aria-hidden="true" />
        <div className="auth-form-panel">
          <form className="form-content-box" onSubmit={(e) => handleSubmit(e)}>
            <div className="form-logo">
              <h1>
                {isCreatingAccount ? text.auth.createAccount : text.auth.logIn}
              </h1>
            </div>
            {[
              {
                id: 1,
                type: "email",
                text: text.auth.email,
              },
              {
                id: 2,
                type: "password",
                text: text.auth.password,
              },
            ].map((a) => (
              <div className="form-inputs-box" key={a.id}>
                <div className="input-box">
                  <label htmlFor={`form-${a.type}`}>{a.text}</label>
                  <input
                    id={`form-${a.type}`}
                    type={
                      a.type === "password" && isPasswordShowing
                        ? "text"
                        : a.type
                    }
                    aria-invalid={
                      a.type === "email"
                        ? isEmptyField.emptyEmail || isWrongField.wrongEmail
                        : isEmptyField.emptyPassword ||
                          isWrongField.wrongPassword
                    }
                    aria-describedby={
                      a.type === "email" ? "email-error" : "password-error"
                    }
                    placeholder={
                      a.type === "email"
                        ? text.auth.emailPlaceholder
                        : isCreatingAccount
                          ? text.auth.createPasswordPlaceholder
                          : text.auth.passwordPlaceholder
                    }
                    autoComplete={
                      a.type === "email"
                        ? "email"
                        : isCreatingAccount
                          ? "new-password"
                          : "current-password"
                    }
                    className="form-input"
                    value={a.type === "email" ? email : password}
                    ref={a.type === "email" ? emailRef : passwordRef}
                    onChange={(e) => {
                      const value = e.target.value;
                      a.type === "email" ? setEmail(value) : setPassword(value);

                      setServerError("");
                    }}
                    onBlur={() => {
                      if (a.type === "email") {
                        setIsTouchedEmail(true);

                        setIsWrongField((prev) => ({
                          ...prev,
                          wrongEmail: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                            email.trim(),
                          ),
                        }));
                      } else {
                        setIsTouchedPassword(true);

                        setIsWrongField((prev) => ({
                          ...prev,
                          wrongPassword:
                            password.length < 8 || password.length > 128,
                        }));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (a.type === "email") {
                        if (e.key === "ArrowDown") {
                          passwordRef.current.focus();
                          passwordRef.current.setSelectionRange(
                            passwordRef.current.value.length,
                            passwordRef.current.value.length,
                          );
                        }
                      } else {
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          requestAnimationFrame(() => {
                            emailRef.current.focus();
                            emailRef.current.setSelectionRange(
                              emailRef.current.value.length,
                              emailRef.current.value.length,
                            );
                          });
                        }
                      }
                    }}
                  />
                  {a.type === "password" && (
                    <button
                      type="button"
                      className="eye-btn-box"
                      aria-label={
                        isPasswordShowing
                          ? text.auth.hidePassword
                          : text.auth.showPassword
                      }
                      onClick={() => setIsPasswordShowing(!isPasswordShowing)}
                    >
                      <img
                        src={isPasswordShowing ? eyeIcon : eyeOffIcon}
                        alt=""
                        className="eye-btn-img"
                      />
                    </button>
                  )}
                </div>
                {a.type === "email" ? (
                  <div className="errors-form-box">
                    <p className="form-error" id="email-error">
                      {emailError}
                    </p>
                  </div>
                ) : (
                  <div className="errors-form-box">
                    <p className="form-error" id="password-error">
                      {passwordError}
                    </p>
                  </div>
                )}
              </div>
            ))}

            <p className="visually-hidden" role="alert">
              {isCreatingAccount && [emailError, passwordError].filter(Boolean).join(" ")}
            </p>

            {serverError && (
              <p className="form-error" role="alert">
                {translateDisplay(serverError, language)}
              </p>
            )}

            <div className="form-buttons-box">
              <button
                className="account-btn"
                disabled={isSubmiting}
                type="submit"
              >
                {isSubmiting
                  ? text.auth.sending
                  : isCreatingAccount
                    ? text.auth.createAccount
                    : text.auth.logIn}
              </button>
              <button
                className="google-btn"
                type="button"
                disabled={isLoadingToGoogle}
                onClick={handleGoogleLogin}
              >
                <svg
                  aria-hidden="true"
                  focusable="false"
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    fill="#4285F4"
                    d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.259h2.908c1.702-1.567 2.684-3.874 2.684-6.617z"
                  />
                  <path
                    fill="#34A853"
                    d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
                  />
                  <path
                    fill="#EA4335"
                    d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
                  />
                </svg>
                <span>
                  {isLoadingToGoogle ? (
                    <span>{text.auth.googleRedirect}</span>
                  ) : (
                    <span>{text.auth.googleContinue}</span>
                  )}
                </span>
              </button>
            </div>

            <div className="form-bottom-box">
              <p className="form-bottom-text">
                {isCreatingAccount ? text.auth.hasAccount : text.auth.noAccount}
                <button
                  type="button"
                  className="auth-mode-toggle"
                  onClick={() => {
                    setIsCreatingAccount(!isCreatingAccount);
                  }}
                >
                  {isCreatingAccount ? text.auth.logIn : text.auth.register}
                </button>
              </p>
            </div>
          </form>
          <Link to="/" className="back-to-home-box">
            <img src={arrowLeftIcon} alt="" />
            <span>{text.common.home}</span>
          </Link>
        </div>
      </main>
    </>
  );
}

export default Auth;
