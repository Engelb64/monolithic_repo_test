import { useEffect, useState } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import PropTypes from "prop-types";

import API from "../../services/rest/api";
import PdfLoadSpin from "./PdfLoadSpin";
import { PdfRenderer } from "./PdfRenderer";
import { useTrackPdfTask } from "./PdfRenderProvider";

GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

const PdfLoaderForPrint = ({ src, firstPageOnly = false, isSmartReceipt }) => {
  const [doc, setDoc] = useState(null);
  const trackPdfTask = useTrackPdfTask();

  useEffect(
    () => {
      let loadingTask = null;
      const abortController = new AbortController();
      const pdfTask = API.downloadFileFromURI(src, "pdf", true, abortController.signal)
        .then((blob) => {
          loadingTask = getDocument(blob);
          return loadingTask.promise;
        })
        .then((pdfDoc) => {
          setDoc(pdfDoc);
        })
        .catch((err) => {
          console.error(err);
        });

      trackPdfTask(pdfTask);

      return async () => {
        abortController.abort();
        await doc?.destroy?.();
        await loadingTask?.destroy?.();
      };
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [src],
  );

  return (
    <PdfLoadSpin spinning={!doc} isSmartReceipt={isSmartReceipt}>
      {doc && <PdfRenderer doc={doc} firstPageOnly={firstPageOnly} isForPrint />}
    </PdfLoadSpin>
  );
};

PdfLoaderForPrint.propTypes = {
  src: PropTypes.string,
  firstPageOnly: PropTypes.bool,
  isSmartReceipt: PropTypes.bool,
};

export default PdfLoaderForPrint;
