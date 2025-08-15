import { useCallback, useContext, useState, type ReactNode } from "react";
import { useMergeLink } from "@mergeapi/react-merge-link";
import { useQuery } from "@tanstack/react-query";

import { Button, type CenterButtonProps } from "@core/ui-legacy";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { getLinkToken, linkTokenQueryKey, useHasHRIS } from "../../services/rest/hris";
import type { IAuthUser } from "../UserInfoPage/types";

type LinkComponentProps = {
  children: ReactNode;
  onSuccess: Parameters<typeof useMergeLink>[0]["onSuccess"];
  disabled?: boolean;
  icon?: CenterButtonProps["icon"];
  type?: CenterButtonProps["type"];
};

const STALE_TIME_MS = 100;

export const LinkComponent = ({
  type,
  icon,
  disabled,
  children,
  onSuccess,
}: LinkComponentProps) => {
  const {
    organization: { name: orgName, ID: orgId },
    loginID: userEmail,
  }: IAuthUser = useContext(AuthUserContext);

  const [isOpen, setIsOpen] = useState(false);

  const hasHRIS = useHasHRIS();
  const { data, refetch } = useQuery({
    queryKey: linkTokenQueryKey({ orgId }),
    enabled: hasHRIS && !!orgId && !isOpen,
    queryFn: () => getLinkToken({ orgName, userEmail }),
    staleTime: STALE_TIME_MS,
  });

  const handleOnExit = useCallback(() => {
    setIsOpen(false);
    void refetch();
  }, [refetch]);

  const { open, isReady } = useMergeLink({
    linkToken: data?.linkToken,
    onExit: handleOnExit,
    onSuccess,
  });

  const handleClick = useCallback(() => {
    setIsOpen(true);
    open();
  }, [open]);

  return (
    <Button type={type} icon={icon} disabled={disabled || !isReady} onClick={handleClick}>
      {children}
    </Button>
  );
};
