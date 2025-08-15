import { useEffect, useRef } from "react";
import { range } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { useTrackPdfTask } from "./PdfRenderProvider";

const ScaledCanvas = styled.canvas`
  @media print {
    width: 100%;

    #printContainer div {
      page-break-before: always;
      page-break-after: always;
      page-break-inside: avoid;
      clear: both;
    }
  }
`;

const Wrapper = styled.span`
  width: 100%;
  min-height: 100%;
`;

const Page = styled.div`
  width: 100%;

  @media print {
    padding: 1.875rem;
    height: 100%;
  }
`;

const getPDFPageSize = (page) => {
  const { view, rotate } = page;
  const [x1, y1, x2, y2] = view;

  // check if we need to rotate the pdf page
  const unrotated = rotate % 180 === 0;

  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);

  return {
    pdfWidth: unrotated ? dx : dy,
    pdfHeight: unrotated ? dy : dx,
  };
};

const renderPageToCanvas = (page, canvas, container, isFullScreen, isForPrint) => {
  const { pdfWidth, pdfHeight } = getPDFPageSize(page);

  const maxScale = window.devicePixelRatio ?? 1.5;
  let scale = 1;
  if (pdfWidth > pdfHeight) {
    const widthToUse = container.clientWidth || pdfWidth * maxScale;
    const preferredScale = widthToUse / pdfWidth;
    scale = Math.min(preferredScale, maxScale);
  }

  const pxRatio = isForPrint ? Math.min(window.devicePixelRatio * 3, 3) : window.devicePixelRatio;
  const viewport = page.getViewport({ scale: isFullScreen ? 2 : scale });
  // eslint-disable-next-line no-param-reassign
  canvas.width = viewport.width * pxRatio;
  // eslint-disable-next-line no-param-reassign
  canvas.height = viewport.height * pxRatio;
  // eslint-disable-next-line no-param-reassign
  canvas.style.width = `${viewport.width}px`;
  // eslint-disable-next-line no-param-reassign
  canvas.style.height = `${viewport.height}px`;

  const canvasContext = canvas.getContext("2d");
  canvasContext.imageSmoothingEnabled = true;

  const renderContext = {
    canvasContext,
    viewport,
    intent: "print",
    transform: [pxRatio, 0, 0, pxRatio, 0, 0],
  };
  return page.render(renderContext);
};

const PdfPage = ({
  doc,
  pageNumber = 1,
  onClick = () => {},
  isFullScreen = false,
  isForPrint = false,
}) => {
  const canvasRef = useRef();
  const containerRef = useRef();
  const trackPdfTask = useTrackPdfTask();

  useEffect(() => {
    let renderTask = null;
    const pdfTask = doc
      .getPage(pageNumber)
      .then((page) => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) {
          return Promise.resolve();
        }

        renderTask = renderPageToCanvas(page, canvas, container, isFullScreen, isForPrint);

        return renderTask.promise;
      })
      .catch((error) => {
        if (error?.name !== "RenderingCancelledException") {
          console.error(error);
        }
      })
      .finally(() => {
        renderTask = null;
      });

    trackPdfTask(pdfTask);

    return () => renderTask?.cancel?.();
  }, [doc, isForPrint, isFullScreen, pageNumber, trackPdfTask]);

  return (
    <Page ref={containerRef}>
      <ScaledCanvas ref={canvasRef} onClick={onClick} />
    </Page>
  );
};

PdfPage.propTypes = {
  doc: PropTypes.object.isRequired, // PDFDocumentProxy
  pageNumber: PropTypes.number,
  onClick: PropTypes.func,
};

const PdfAllPages = ({ doc, onClick = () => {}, isFullScreen = false, isForPrint = false }) => {
  const { numPages } = doc;

  const pageNumbers = range(1, numPages + 1);

  return (
    <Wrapper onClick={onClick}>
      {pageNumbers.map((number) => (
        <PdfPage
          key={`pdf-${number}`}
          doc={doc}
          pageNumber={number}
          isFullScreen={isFullScreen}
          isForPrint={isForPrint}
        />
      ))}
    </Wrapper>
  );
};

PdfAllPages.propTypes = {
  doc: PropTypes.object.isRequired, // PDFDocumentProxy
  onClick: PropTypes.func,
};

export const PdfRenderer = ({
  doc,
  onClick,
  firstPageOnly = false,
  isFullScreen = false,
  isForPrint = false,
}) => {
  if (firstPageOnly || doc.numPages === 1) {
    return (
      <PdfPage doc={doc} onClick={onClick} isFullScreen={isFullScreen} isForPrint={isForPrint} />
    );
  }

  return (
    <PdfAllPages doc={doc} onClick={onClick} isFullScreen={isFullScreen} isForPrint={isForPrint} />
  );
};

PdfRenderer.propTypes = {
  doc: PropTypes.object.isRequired, // PDFDocumentProxy
  onClick: PropTypes.func,
  firstPageOnly: PropTypes.bool,
};
