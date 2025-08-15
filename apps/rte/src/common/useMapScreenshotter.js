import { useCallback } from "react";
import { toBlob } from "html-to-image";

import { browserDetection } from "../utils/index";

export const useMapScreenshotter = () => {
  const makeScreenshot = useCallback(async () => {
    // Safari bug: https://github.com/bubkoo/html-to-image/issues/461
    const rerenderCount = browserDetection() === "Safari" ? 5 : 1;

    let blob;
    for (let i = 0; i < rerenderCount; i++) {
      // eslint-disable-next-line no-await-in-loop
      blob = await toBlob(document.querySelector('[class="gm-style"]'), {
        includeQueryParams: true,
        filter: (element) => {
          // Tooltip text
          if (element.className === "gm-style-iw-d") {
            // eslint-disable-next-line no-param-reassign
            element.style.boxShadow = "none";
            // eslint-disable-next-line no-param-reassign
            element.style.overflow = "visible";
            // eslint-disable-next-line no-param-reassign
            element.style.margin = "10px";
            // eslint-disable-next-line no-param-reassign
            element.style.whiteSpace = "nowrap";
          }

          // Tooltip container
          if (element.className === "gm-style-iw gm-style-iw-c") {
            // eslint-disable-next-line no-param-reassign
            element.style.padding = "0";
            // eslint-disable-next-line no-param-reassign
            element.style.maxHeight = "none";
            // eslint-disable-next-line no-param-reassign
            element.style.maxWidth = "none";
            // eslint-disable-next-line no-param-reassign
            element.style.minWidth = "fit-content";
          }

          return true;
        },
      });
    }

    blob.mapscreenshot = true;

    return blob;
  }, []);

  return { makeScreenshot };
};
