import { useContext, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { Badge, Drawer } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { getMenuDataWithChildren } from "../../common/menu";
import API from "../../services/rest/api";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import { ACCOUNT_INFO_SETTINGS } from "../../utils/routes";
import Storage from "../../utils/storage";
import showTravelyMenu from "../../utils/travel";
import AppNotificationsIndicator from "../AppNotificationsIndicator";
import CenterLogo from "../CenterLogo";
import NavMenu from "../NavMenu";
import SandboxIndicator from "../SandboxIndicator";

const DrawerStyled = styled(Drawer)`
  .ant-drawer-body {
    padding: 0 !important;
  }
`;

const CenterMenuStyled = styled(NavMenu)`
  .ant-menu-submenu-title,
  > .ant-menu-item {
    margin: 0 !important;
    box-shadow: inset 0 -1px 0 #f0f0f0;
    padding: 0.5rem 0 0 1.5rem !important;
    font-size: 1.125rem !important;
    outline: none;
    border-radius: 4px;

    &:focus:not(:focus-visible) {
      outline: none !important;
    }

    &:focus-visible {
      outline: 2px solid #1890ff !important;
      outline-offset: 1px !important;
    }

    ::after {
      border-right: none !important;
    }
  }

  .ant-menu-item {
    height: 3.625rem;

    i {
      font-size: 1.5rem;
    }

    span {
      font-size: 1rem !important;
      font-weight: 600 !important;
    }
  }

  .ant-menu-item:first-child {
    background-color: ${Colors.bg_gray} !important;
  }

  a {
    outline: none;
    border-radius: 4px;
    display: block;

    &:focus:not(:focus-visible) {
      outline: none !important;
    }

    &:focus-visible {
      outline: 2px solid #1890ff !important;
      outline-offset: 1px !important;
    }
  }
`;

const NavMenuStyled = styled(NavMenu)`
  .ant-menu-submenu-title,
  > .ant-menu-item {
    padding-left: 1.5rem !important;
    font-size: 1.125rem !important;
    outline: none;
    border-radius: 4px;

    &:focus:not(:focus-visible) {
      outline: none !important;
    }

    &:focus-visible {
      outline: 2px solid #1890ff !important;
      outline-offset: 1px !important;
    }

    ::after {
      border-right: none !important;
    }
  }

  .ant-menu-item {
    ::after {
      border-right: none !important;
    }
  }

  .ant-menu-item:not(:last-child) {
    margin-bottom: 4px !important;
  }

  a {
    outline: none;
    border-radius: 4px;
    display: block;

    &:focus:not(:focus-visible) {
      outline: none !important;
    }

    &:focus-visible {
      outline: 2px solid #1890ff !important;
      outline-offset: 1px !important;
    }
  }
`;

const CenterLogoStyled = styled(CenterLogo)`
  path {
    fill: ${Colors.midnight} !important;
  }
`;

const CenterLogoStyledWithotTravelMenu = styled(CenterLogo)`
  margin: 0 0 10px 24px;
`;

const BadgeStyled = styled(Badge)`
  sup {
    margin-top: 0.313rem;
  }
`;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const DrawerMenu = ({ userFullname, location, visible, onClose, sandbox }) => {
  const authUser = useContext(AuthUserContext);
  const shouldShowTravelMenu = showTravelyMenu(authUser);
  const useMFA = useFlag("release-mfa");
  const useFrontegg = useFlag("release-frontegg-integration");
  const drawerBodyRef = useRef(null);
  const previousActiveElementRef = useRef(null);

  const showBadge =
    !authUser?.fraudEnrolled && authUser?.cardItems?.some((item) => item?.statusCode === "Open");

  useEffect(() => {
    if (!visible) {
      if (previousActiveElementRef.current instanceof HTMLElement) {
        setTimeout(() => {
          if (previousActiveElementRef.current instanceof HTMLElement) {
            previousActiveElementRef.current.focus();
          }
        }, 100);
      }

      const mainContent = document.querySelector("#root > div:not(.ant-drawer-content-wrapper)");
      if (mainContent instanceof HTMLElement) {
        mainContent.removeAttribute("aria-hidden");
      }

      drawerBodyRef.current = null;
      return undefined;
    }

    previousActiveElementRef.current = document.activeElement;

    const hideMainContent = () => {
      const drawerWrapper = document.querySelector(".ant-drawer-content-wrapper");
      const mainContent = document.querySelector("#root > div:not(.ant-drawer-content-wrapper)");

      if (mainContent instanceof HTMLElement && drawerWrapper) {
        mainContent.setAttribute("aria-hidden", "true");
      }
    };

    const findDrawerElements = () => {
      const drawerContent = document.querySelector(
        '.ant-drawer-content-wrapper:not([aria-hidden="true"])',
      );
      const drawerBody = document.querySelector('.ant-drawer-body:not([aria-hidden="true"])');

      if (drawerContent instanceof HTMLElement) {
        drawerContent.setAttribute("role", "dialog");
        drawerContent.setAttribute("aria-modal", "true");
        drawerContent.setAttribute("aria-label", "Menu de navegação");
      }

      if (drawerBody instanceof HTMLElement) {
        drawerBodyRef.current = drawerBody;

        const focusableElements = drawerBody.querySelectorAll(FOCUSABLE_SELECTOR);
        const firstFocusable = focusableElements[0];
        if (firstFocusable instanceof HTMLElement) {
          firstFocusable.focus();
        }
      }

      hideMainContent();
    };

    findDrawerElements();
    const timeoutId = setTimeout(findDrawerElements, 100);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      return undefined;
    }

    const getDrawerBody = () => {
      return (
        drawerBodyRef.current ||
        document.querySelector('.ant-drawer-body:not([aria-hidden="true"])')
      );
    };

    const handleKeyDown = (e) => {
      if (e.key !== "Tab") {
        return undefined;
      }

      const drawerContent = getDrawerBody();
      if (!drawerContent) {
        return undefined;
      }

      const getFocusableElements = () => {
        return [...drawerContent.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
          (el) => el instanceof HTMLElement && !el.closest('[aria-hidden="true"]'),
        );
      };

      const focusableElements = getFocusableElements();
      if (!focusableElements.length) {
        e.preventDefault();
        return undefined;
      }

      const firstFocusable = focusableElements[0];
      const lastFocusable = focusableElements.at(-1);
      const { activeElement } = document;

      if (e.shiftKey) {
        if (activeElement === firstFocusable || !focusableElements.includes(activeElement)) {
          e.preventDefault();
          lastFocusable.focus();
        }
      } else if (activeElement === lastFocusable || !focusableElements.includes(activeElement)) {
        e.preventDefault();
        firstFocusable.focus();
      }

      return undefined;
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [visible]);

  const handleClose = () => {
    if (onClose) onClose();
  };

  const getCenterMenuData = () => {
    const menus = [
      {
        id: "center-link-item",
        name: <CenterLogoStyled isSmall size={2} mr={1.5} color={Colors.midnight} />,
        icon: null,
        path: null,
        enableForFeatureFlags: [featureFlags.TRAVELER],
      },
    ];
    return menus;
  };

  const getMenuData = () => {
    const menuData = getMenuDataWithChildren();
    menuData.push(
      {
        id: "inbox-link-panel",
        name: <AppNotificationsIndicator onClick={handleClose} />,
        icon: null,
        path: null,
      },
      {
        id: "user-link-drawer",
        name: userFullname,
        icon: null,
        path: null,
        children: [
          {
            id: "settings-reimbursements-link",
            name: (
              <>
                Settings <BadgeStyled data-testid="fraud-badge-menu" dot={showBadge} />
              </>
            ),
            icon: null,
            path: ACCOUNT_INFO_SETTINGS,
          },
          {
            id: "help-link",
            name: "Help",
            icon: null,
            path: Routes.CONTACT_SUPPORT,
            target: "_blank",
          },
          {
            id: "logout-link",
            name: "Sign out",
            icon: null,
            path: null,
            onClick: API.logout,
          },
        ],
      },
    );

    if (Storage.getItem("wasUserSignedInWithSSO") !== "true" && !useMFA && !useFrontegg) {
      menuData.at(-1).children.splice(1, 0, {
        id: "change-password-link",
        name: "Change Password",
        icon: null,
        path: `${Routes.CHANGE_PASSWORD}?origin=${location.pathname}`,
      });
    }

    return menuData;
  };

  return shouldShowTravelMenu ? (
    <DrawerStyled
      placement="left"
      width={320}
      closable
      onClose={handleClose}
      visible={visible}
      getContainer={() => document.body}
      maskClosable
      keyboard
    >
      <CenterMenuStyled
        mode="inline"
        menuData={getCenterMenuData()}
        location={location}
        onLinkClick={handleClose}
      />
      <NavMenuStyled
        mode="inline"
        menuData={getMenuData()}
        location={location}
        onLinkClick={handleClose}
      />
    </DrawerStyled>
  ) : (
    <Drawer
      placement="left"
      width={320}
      closable
      onClose={handleClose}
      visible={visible}
      getContainer={() => document.body}
      maskClosable
      keyboard
    >
      <CenterLogoStyledWithotTravelMenu isSmall size={2} />
      <SandboxIndicator sandbox={sandbox} drawer />
      <NavMenuStyled
        mode="inline"
        menuData={getMenuData()}
        location={location}
        onLinkClick={handleClose}
      />
    </Drawer>
  );
};

DrawerMenu.propTypes = {
  userFullname: PropTypes.string,
  location: PropTypes.object,
  visible: PropTypes.bool,
  onClose: PropTypes.func,
  sandbox: PropTypes.bool,
};

export default DrawerMenu;
