import { useEffect, useState } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import PropTypes from "prop-types";

import { useIsMounted } from "../../common/useIsMounted";
import API from "../../services/rest/api";
import PdfLoadSpin from "./PdfLoadSpin";
import { PdfRenderer } from "./PdfRenderer";
import { PdfRenderProvider } from "./PdfRenderProvider";

GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

const PdfLoader = ({ src, onClick, firstPageOnly = false, isSmartReceipt, isFullScreen }) => {
  const [doc, setDoc] = useState(null);
  const isMounted = useIsMounted();

  useEffect(
    () => {
      let loadingTask = null;
      const abortController = new AbortController();
      API.downloadFileFromURI(src, "pdf", true, abortController.signal)
        .then((blob) => {
          loadingTask = getDocument({ data: blob, wasmUrl: "/wasm/" });
          return loadingTask.promise;
        })
        .then((pdfDoc) => {
          if (isMounted()) {
            setDoc(pdfDoc);
          }
        })
        .catch((err) => {
          console.error(err);
        });

      return async () => {
        abortController.abort();
        await doc?.destroy?.();
        await loadingTask?.destroy?.();
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [src],
  );

  return (
    <PdfRenderProvider>
      <PdfLoadSpin spinning={!doc} isSmartReceipt={isSmartReceipt}>
        {doc && (
          <PdfRenderer
            doc={doc}
            firstPageOnly={firstPageOnly}
            onClick={onClick}
            isFullScreen={isFullScreen}
          />
        )}
      </PdfLoadSpin>
    </PdfRenderProvider>
  );
};

PdfLoader.propTypes = {
  src: PropTypes.string,
  onClick: PropTypes.func,
  firstPageOnly: PropTypes.bool,
  isSmartReceipt: PropTypes.bool,
  isFullScreen: PropTypes.bool,
};

export default PdfLoader;
