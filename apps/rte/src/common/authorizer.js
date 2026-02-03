/* eslint-disable react/no-unused-prop-types */
/* eslint-disable react/destructuring-assignment */
/* eslint-disable react/function-component-definition */
/* eslint-disable no-restricted-syntax */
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

const specialSanctionRoutes = new Set([
  Routes.SANCTION_LOCK_INFO_REQUEST,
  Routes.SANCTION_LOCK_INFO_COLLECTED,
  Routes.SANCTION_LOCK_REGION_BLOCKED,
  Routes.SANCTION_LOCK_REJECTED,
  Routes.SANCTION_LOCK_INCREMENTAL_INFO_COLLECTED,
  Routes.SANCTION_LOCK_VALIDATION_ERROR,
]);

const specialRouteSanctionStatuses = new Set([
  SanctionStatus.IncrementalInfoRequested,
  SanctionStatus.IncrementalInfoCollected,
  SanctionStatus.RegionBlocked,
  SanctionStatus.Rejected,
  SanctionStatus.ValidationError,
]);

export const AuthRoute = function AuthRoute(_ref) {
  const Component = _ref.component;
  const { authenticated } = _ref;
  let { redirectTo } = _ref;
  const { search } = _ref;
  const { path } = _ref;
  const { sanctionStatus, userScreenedTimestamp, DOB, homeAddress } = _ref;
  const rest = objectWithoutProperties(_ref, [
    "component",
    "authenticated",
    "redirectTo",
    "search",
    "sanctionStatus",
    "userScreenedTimestamp",
    "DOB",
    "homeAddress",
  ]);
  const isIncrementalInfoRequired =
    sanctionStatus === SanctionStatus.IncrementalInfoRequested ||
    (sanctionStatus === SanctionStatus.Screened && userScreenedTimestamp && (!DOB || !homeAddress));

  return createElement(Route, {
    ...rest,
    render: function render(props) {
      if (isIncrementalInfoRequired && path !== Routes.SANCTION_LOCK_INFO_REQUEST) {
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
        !specialRouteSanctionStatuses.has(sanctionStatus) &&
        !isIncrementalInfoRequired &&
        specialSanctionRoutes.has(path)
      ) {
        // Current sanction status does not assume special handling, redirect to home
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
        sanctionStatus === SanctionStatus.IncrementalInfoCollected &&
        userScreenedTimestamp &&
        path !== Routes.SANCTION_LOCK_INCREMENTAL_INFO_COLLECTED
      ) {
        redirectTo = Routes.SANCTION_LOCK_INCREMENTAL_INFO_COLLECTED;
        return createElement(Redirect, {
          to: {
            pathname: redirectTo,
            search,
            state: { from: props.location },
          },
        });
      }
      if (
        sanctionStatus === SanctionStatus.RegionBlocked &&
        path !== Routes.SANCTION_LOCK_REGION_BLOCKED
      ) {
        redirectTo = Routes.SANCTION_LOCK_REGION_BLOCKED;
        return createElement(Redirect, {
          to: {
            pathname: redirectTo,
            search,
            state: { from: props.location },
          },
        });
      }
      if (sanctionStatus === SanctionStatus.Rejected && path !== Routes.SANCTION_LOCK_REJECTED) {
        redirectTo = Routes.SANCTION_LOCK_REJECTED;
        return createElement(Redirect, {
          to: {
            pathname: redirectTo,
            search,
            state: { from: props.location },
          },
        });
      }
      if (
        sanctionStatus === SanctionStatus.ValidationError &&
        path !== Routes.SANCTION_LOCK_VALIDATION_ERROR
      ) {
        redirectTo = Routes.SANCTION_LOCK_VALIDATION_ERROR;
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
