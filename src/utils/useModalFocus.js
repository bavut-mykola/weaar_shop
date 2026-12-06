import { useEffectEvent, useLayoutEffect, useRef } from "react";

const focusableSelector = "a[href], button, input, select, textarea, [tabindex]";

export function useModalFocus(
  isOpen,
  dialogRef,
  returnFocusRef,
  onClose,
  backdropRef,
) {
  const close = useEffectEvent(onClose);
  const pendingReturnFocus = useRef(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) {
      const returnFocus = pendingReturnFocus.current;
      if (returnFocus?.isConnected && returnFocus.getClientRects().length > 0) {
        returnFocus.focus({ preventScroll: true });
      }
      pendingReturnFocus.current = null;
      return;
    }

    pendingReturnFocus.current = null;
    const returnFocus = returnFocusRef.current;
    const backdrop = backdropRef?.current;
    const inertSiblings = [];
    for (
      let element = dialog;
      element !== document.body;
      element = element.parentElement
    ) {
      for (const sibling of element.parentElement.children) {
        if (sibling !== element && sibling !== backdrop && !sibling.hasAttribute("inert")) {
          sibling.setAttribute("inert", "");
          inertSiblings.push(sibling);
        }
      }
    }

    function focusableElements() {
      return Array.from(dialog.querySelectorAll(focusableSelector)).filter(
        (element) =>
          element.tabIndex >= 0 &&
          !element.matches(":disabled") &&
          element.getClientRects().length > 0 &&
          getComputedStyle(element).visibility === "visible",
      );
    }

    (focusableElements()[0] ?? dialog).focus({ preventScroll: true });

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;

      const elements = focusableElements();
      const activeIndex = elements.indexOf(document.activeElement);
      const lastIndex = elements.length - 1;
      if (activeIndex < 0 || activeIndex === (event.shiftKey ? 0 : lastIndex)) {
        event.preventDefault();
        (elements[event.shiftKey ? lastIndex : 0] ?? dialog).focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      for (const element of inertSiblings) element.removeAttribute("inert");
      pendingReturnFocus.current = returnFocus;
    };
  }, [isOpen, dialogRef, returnFocusRef, backdropRef]);
}
