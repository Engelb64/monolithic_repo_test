import PropTypes from "prop-types";
import { Route, Switch } from "react-router-dom";

import { getRouterData } from "../common/router";
import ErrorBoundary, { ErrorPage } from "../components/ErrorBoundary";
import * as Routes from "../utils/routes";
import BaseLayout from "./BaseLayout";

const routerData = getRouterData();
const routes = [
  {
    component: routerData[Routes.CHANGE_PASSWORD].component,
    path: Routes.CHANGE_PASSWORD,
    exact: true,
  },
  {
    component: routerData[Routes.SANCTION_LOCK_INFO_REQUEST].component,
    path: Routes.SANCTION_LOCK_INFO_REQUEST,
  },
  {
    component: routerData[Routes.SANCTION_LOCK_REGION_BLOCKED].component,
    path: Routes.SANCTION_LOCK_REGION_BLOCKED,
  },
  {
    component: routerData[Routes.SANCTION_LOCK_REJECTED].component,
    path: Routes.SANCTION_LOCK_REJECTED,
  },
  {
    component: routerData[Routes.SANCTION_LOCK_INFO_COLLECTED].component,
    path: Routes.SANCTION_LOCK_INFO_COLLECTED,
    exact: true,
  },
  {
    component: routerData[Routes.SANCTION_LOCK_INCREMENTAL_INFO_COLLECTED].component,
    path: Routes.SANCTION_LOCK_INCREMENTAL_INFO_COLLECTED,
    exact: true,
  },
  {
    component: routerData[Routes.SANCTION_LOCK_VALIDATION_ERROR].component,
    path: Routes.SANCTION_LOCK_VALIDATION_ERROR,
    exact: true,
  },
];

const BlankLayout = (props) => (
  <BaseLayout {...props}>
    {() => (
      <ErrorBoundary placeHolder={<ErrorPage />}>
        <Switch>
          {routes.map((route) => (
            <Route key={route.path} {...route} />
          ))}
        </Switch>
      </ErrorBoundary>
    )}
  </BaseLayout>
);

BlankLayout.propTypes = {
  component: PropTypes.any,
  location: PropTypes.object,
};

export default BlankLayout;
