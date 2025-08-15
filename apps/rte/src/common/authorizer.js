import { createElement } from "react";
import PropTypes from "prop-types";
import { Redirect, Route } from "react-router-dom";

import { SanctionStatus } from "@core/common/src/interfaces/User";

import * as Routes from "../utils/routes";

const objectWithoutProperties = (obj, keys) => {
  const target = {};

  for (const i in obj) {
    if (keys.includes(i)) continue;
    if (!Object.prototype.hasOwnProperty.call(obj, i)) continue;
    target[i] = obj[i];
  }

  return target;
};

export const AuthRoute = function AuthRoute(_ref) {
  const Component = _ref.component;
  const { authenticated } = _ref;
  let { redirectTo } = _ref;
  const { search } = _ref;
  const { path } = _ref;
  const { sanctionStatus } = _ref;
  const rest = objectWithoutProperties(_ref, [
    "component",
    "authenticated",
    "redirectTo",
    "search",
    "sanctionStatus",
  ]);

  return createElement(Route, {
    ...rest,
    render: function render(props) {
      if (
        sanctionStatus !== SanctionStatus.IncrementalInfoRequested &&
        sanctionStatus !== SanctionStatus.IncrementalInfoCollected &&
        (path === Routes.SANCTION_LOCK_INFO_REQUEST || path === Routes.SANCTION_LOCK_INFO_COLLECTED)
      ) {
        redirectTo = Routes.HOME;
        return createElement(Redirect, {
          to: {
            pathname: redirectTo,
            search,
            state: { from: props.location },
          },
        });
      }
      if (
        sanctionStatus === SanctionStatus.IncrementalInfoRequested &&
        path !== Routes.SANCTION_LOCK_INFO_REQUEST
      ) {
        redirectTo = Routes.SANCTION_LOCK_INFO_REQUEST;
        return createElement(Redirect, {
          to: {
            pathname: redirectTo,
            search,
            state: { from: props.location },
          },
        });
      }
      if (
        sanctionStatus === SanctionStatus.IncrementalInfoCollected &&
        path !== Routes.SANCTION_LOCK_INFO_COLLECTED
      ) {
        redirectTo = Routes.SANCTION_LOCK_INFO_COLLECTED;
        return createElement(Redirect, {
          to: {
            pathname: redirectTo,
            search,
            state: { from: props.location },
          },
        });
      }
      return authenticated
        ? createElement(Component, { ...props, ...rest })
        : createElement(Redirect, {
            to: {
              pathname: redirectTo,
              search,
              state: { from: props.location },
            },
          });
    },
  });
};

AuthRoute.propTypes = {
  authenticated: PropTypes.bool,
  redirectTo: PropTypes.string.isRequired,
  component: PropTypes.func.isRequired,
};

AuthRoute.defaultProps = {
  authenticated: false,
};

export const UnauthRoute = function UnauthRoute(_ref) {
  const Component = _ref.component;
  const { authenticated } = _ref;
  const { redirectTo } = _ref;
  const rest = objectWithoutProperties(_ref, ["component", "authenticated", "redirectTo"]);

  return createElement(Route, {
    ...rest,
    render: function render(props) {
      return authenticated
        ? createElement(Redirect, {
            to: {
              pathname: redirectTo,
              state: { from: props.location },
            },
          })
        : createElement(Component, { ...props, ...rest });
    },
  });
};

UnauthRoute.propTypes = {
  authenticated: PropTypes.bool,
  redirectTo: PropTypes.string.isRequired,
  component: PropTypes.func.isRequired,
};

UnauthRoute.defaultProps = {
  authenticated: false,
};
