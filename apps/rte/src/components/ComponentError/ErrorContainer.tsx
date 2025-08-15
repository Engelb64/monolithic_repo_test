import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
} from "react";

import { Button, Text } from "@core/ui";
import { Spin } from "@core/ui-legacy";

import errorPage from "../../assets/imgs/error_page.svg";
import errorSection from "../../assets/imgs/error_section.svg";
import { CONTACT_SUPPORT } from "../../utils/routes";
import CenteredPageTemplate from "../CenteredPageTemplate";

export type ErrorContainerProps = {
  error?: unknown;
  onRefresh?: () => Promise<unknown>;
  variant?: "page" | "section";
  wrapper?: (content: ReactElement) => ReactElement;
} & HTMLAttributes<HTMLDivElement>;

const SupportLink = () => (
  <Button
    variant="link"
    rel="noopener noreferrer"
    href={CONTACT_SUPPORT}
    text="our support team"
    aria-label="Contact support"
  />
);

export const ErrorContainer = ({
  error,
  onRefresh,
  variant = "page",
  wrapper,
}: ErrorContainerProps) => {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isMounted = useRef(false);
  const isPage = variant === "page";
  const isSection = variant === "section";
  const errorImage = isPage ? errorPage : errorSection;
  const mainErrorMessage = "Sorry, the page couldn't load.";
  const secondaryMessage = isPage
    ? "Please try again. If the issue persists, please contact"
    : "Could not load section, please try again. If the issue persists, please contact";

  if (error && !isRefreshing) {
    window.console.error(error);
  }

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await (onRefresh ? onRefresh() : Promise.resolve(window.location.reload()));
    } finally {
      // This is done to avoid the React error that occurs when attempting to set state on an unmounted component.
      if (isMounted.current) setIsRefreshing(false);
    }
  }, [onRefresh]);

  useEffect(() => {
    isMounted.current = true;

    return () => {
      isMounted.current = false;
    };
  }, []);

  const ErrorContent = (
    <Spin spinning={onRefresh ? isRefreshing : false} blur={isSection}>
      <div className="w-full p-4 text-center">
        <img alt="Error page" src={errorImage} />
        {isPage ? (
          <Text variant="h1" weight="bold" color="text-500">
            {mainErrorMessage}
          </Text>
        ) : null}
        <Text variant="body" weight="light" className="mb-4" color="text-400">
          {secondaryMessage} <SupportLink />
        </Text>
        <Button
          iconName="RotateCcw"
          iconPosition="left"
          onClick={handleRefresh}
          shape="rectangular"
          size={isPage ? "large" : "medium"}
          text="Refresh"
          variant="secondary"
          aria-label="Refresh page"
        />
      </div>
    </Spin>
  );

  const WrappedContent = typeof wrapper === "function" ? wrapper(ErrorContent) : ErrorContent;

  return isPage ? <CenteredPageTemplate>{WrappedContent}</CenteredPageTemplate> : WrappedContent;
};
