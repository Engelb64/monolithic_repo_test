import { useEffect, useState } from "react";

export const useOnLoadImage = (ref) => {
  const [status, setStatus] = useState(false);

  const imgLoaded = (img) => img.complete && img.naturalHeight !== 0;

  useEffect(() => {
    if (!ref.current) {
      return;
    }

    const img = ref.current;

    if (imgLoaded(img)) {
      setStatus(true);
      return;
    }

    img.addEventListener(
      "load",
      () => {
        setStatus(imgLoaded(img));
      },
      { once: true },
    );

    img.addEventListener(
      "error",
      () => {
        setStatus(false);
      },
      { once: true },
    );
  }, [ref]);

  return status;
};
