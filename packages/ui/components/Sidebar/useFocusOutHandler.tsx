import { useCallback, useEffect, useState } from "react";

function handleFocusOut(event: FocusEvent) {
  if (event.relatedTarget && event.relatedTarget instanceof HTMLElement) {
    event.relatedTarget.focus();
  }
}

/*
  This hook is a workaround when `DrawerContent` component is used as a modal.
  The modal sets a focusTrap that in certain cases force users to double click to focus
  some elements and breaks keyboard navigation (a11y) like when react-select is used inside.
*/
const useFocusOutHandler = () => {
  const [drawerContentRef, setDrawerContentRef] = useState<HTMLDivElement | null>(null);

  const getContainerRef = useCallback((node: HTMLDivElement | null) => {
    if (node !== null) {
      setDrawerContentRef(node);
    }
  }, []);

  useEffect(() => {
    if (drawerContentRef) {
      drawerContentRef.addEventListener("focusout", handleFocusOut);
    }

    return () => {
      if (drawerContentRef) {
        drawerContentRef.removeEventListener("focusout", handleFocusOut);
      }
    };
  }, [drawerContentRef]);

  return getContainerRef;
};

export { useFocusOutHandler };
