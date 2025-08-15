import { createContext, useCallback, useContext, useState } from "react";
import PropTypes from "prop-types";

import { useIsMounted } from "../../common/useIsMounted";

export const IsPdfLoadingContext = createContext(false);
export const TrackPdfTaskContext = createContext(() => {});

export const PdfRenderProvider = (props) => {
  const { children } = props;
  const [taskCount, setTaskCount] = useState(0);
  const isMounted = useIsMounted();

  const trackPdfTask = useCallback(
    (task) => {
      setTaskCount((count) => count + 1);
      Promise.resolve(task).finally(() => {
        if (isMounted()) {
          setTaskCount((count) => count - 1);
        }
      });
    },
    [isMounted],
  );

  return (
    <IsPdfLoadingContext.Provider value={taskCount !== 0}>
      <TrackPdfTaskContext.Provider value={trackPdfTask}>{children}</TrackPdfTaskContext.Provider>
    </IsPdfLoadingContext.Provider>
  );
};

export const useTrackPdfTask = () => useContext(TrackPdfTaskContext);
export const useIsPdfLoading = () => useContext(IsPdfLoadingContext);

PdfRenderProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
