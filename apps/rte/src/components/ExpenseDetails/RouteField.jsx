import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import _ from "lodash";
import PropTypes from "prop-types";
import ReactDOM from "react-dom";
import styled from "styled-components";

import { RoleCode } from "@core/access-checker";
import { Button, Form, ListDraggable, Map, Tooltip } from "@core/ui-legacy";
import { WrapDragHandler } from "@core/ui-legacy/components/ListDraggable/ListItemDraggable";

import Union from "../../assets/imgs/Union.svg?react";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import useDraggableList from "../../common/useDraggableList";
import useExpenseReceipts from "../../common/useExpenseReceipts";
import { useMapLocation } from "../../common/useMapLocation";
import useMapRoute from "../../common/useMapRoute";
import { useMapScreenshotter } from "../../common/useMapScreenshotter";
import { MILEAGE_MODES } from "../../utils/constants";
import { ExpenseStatuses } from "../../utils/expense";
import { parseIfJSON } from "../../utils/rules";
import BaseReadOnlyField from "../ReadOnlyField";
import GooglePlacesInput from "./GooglePlacesInput";
import MapScreenshot from "./MapScreenshot";

const { Field } = Form;

const Plus = styled.span`
  display: flex !important;
  margin-right: 5px;
`;

const AddButton = styled(Button)`
  margin: 0.4rem 0 0.6rem !important;
  display: flex;
  align-items: center;
`;

const ListItemDraggableStyled = styled(ListDraggable.Item)`
  background: repeat;
  padding-bottom: 0.5rem !important;
  ${WrapDragHandler} {
    padding-top: 1.875rem;
  }
`;

const RouteStatusBar = styled.div`
  padding-top: 0.5rem;
  font-size: 1.125rem;
  font-weight: 700;
`;

const TitleWrapper = styled.p`
  font-size: 12px !important;
  font-weight: 350 !important;
  margin: 0;
`;

const ReadOnlyFieldStyled = styled(BaseReadOnlyField)`
  line-height: 22px;
`;

const emptyRoute = [
  { label: "", location: null },
  { label: "", location: null },
];

export const Route = ({ value, onChange: onRouteChange, loading }) => {
  const points = useMemo(() => (_.isEmpty(value) ? emptyRoute : value), [value]);

  const isCountPointsExceeded = useMemo(() => points.length >= 10, [points.length]);

  const onReorderWaypoints = useCallback(
    (newList) => {
      onRouteChange(newList);
    },
    [onRouteChange],
  );

  const { setList, handleReorder } = useDraggableList(points, onReorderWaypoints);

  const addDestination = () => {
    if (isCountPointsExceeded) return;
    const newDestination = { label: "", location: null };
    points.splice(-1, 0, newDestination);
    onRouteChange([...points]);
    setList([...points]);
  };

  const deleteDestination = (index) => {
    const newPoints = points.filter((point, i) => i !== index);
    onRouteChange(newPoints);
    setList(newPoints);
  };

  const handlePointChange = (place, key) => {
    const newValue = points.map((point, index) => (index === key ? place : point));
    onRouteChange(newValue);
    setList(newValue);
  };

  const renderPoint = ({ label, point, index }) => (
    <ListItemDraggableStyled key={`${point.ID}${index}`} index={index}>
      <GooglePlacesInput
        label={label}
        point={point}
        key={`${point.ID}${index}`}
        index={`${point.ID}${index}`}
        onChange={(place) => handlePointChange(place, index)}
        onDelete={() => deleteDestination(index)}
        allowDeleteAction={points.length > 2}
      />
    </ListItemDraggableStyled>
  );

  const addButton = () => (
    <AddButton
      id="add-destination"
      size="large"
      type="quaternary"
      onClick={addDestination}
      disabled={isCountPointsExceeded}
    >
      <Plus>
        <Union />
      </Plus>{" "}
      Add stop
    </AddButton>
  );

  const handleDragEnd = ({ source, destination }) => {
    handleReorder(source, destination);
  };

  // renderPoint is called three times because we need different ones for starting point, intermediate points and destination
  return (
    <div data-testid="route-field">
      <ListDraggable onDragEnd={handleDragEnd} isDropDisabled={loading}>
        {[
          renderPoint({ label: "Starting point", point: points[0], index: 0 }),
          ...points
            .slice(1, -1)
            .map((point, index) => renderPoint({ label: "Stop", point, index: index + 1 })),
          renderPoint({
            label: "Destination",
            point: points.at(-1),
            index: points.length - 1,
          }),
        ]}
      </ListDraggable>
      {isCountPointsExceeded ? (
        <Tooltip
          title={<TitleWrapper>The maximum number of 10 waypoints have been reached</TitleWrapper>}
          overlayClassName="styled-popup"
          placement="topLeft"
          destroyTooltipOnHide
          arrowPointAtCenter
        >
          {addButton()}
        </Tooltip>
      ) : (
        addButton()
      )}
    </div>
  );
};

const RouteField = ({ expense, field, isFieldUpdating }) => {
  const authUser = useContext(AuthUserContext);
  const {
    form,
    rightColumnRef,
    rightColumnHeaderRef,
    updateExpense,
    priorityRole,
    delegateOf,
    canEdit,
  } = useContext(ExpenseDetailsContext);

  const unitSystem = _.get(expense, "fields.mileage.distanceUnits", "mi");

  const { isMileage, ID, mileage, status } = expense;
  const { property, isRequired, isEnabled } = field;
  const route = parseIfJSON(_.get(expense, property) ?? []);
  const isRouteFilled = route.filter((stop) => !_.isNil(stop.label)).length >= 2;
  const usePrioritizeLocation = priorityRole !== RoleCode.FM && priorityRole !== RoleCode.EA;
  const distanceMode = mileage?.mode;
  const unsubmitted =
    status === ExpenseStatuses.Unsubmitted || status === ExpenseStatuses.ReadyToSubmit;

  // state for updated route
  const [currentRoute, setCurrentRoute] = useState(route);
  const [newDistance, setNewDistance] = useState();

  const [error, setError] = useState(false);
  const mapRef = useRef(null);

  const { makeScreenshot } = useMapScreenshotter(ID, delegateOf);

  const { addReceipt } = useExpenseReceipts({
    expenseId: ID,
    getMapScreenshot: true,
    delegateOf,
  });

  const { getReceipts, getReceiptsCalled, receipts } = useExpenseReceipts({
    expenseId: ID,
    getMapScreenshot: true,
    delegateOf,
  });

  const { defaultLocation, onGoogleApiLoaded } = useMapLocation(
    authUser,
    isMileage,
    usePrioritizeLocation,
    isRouteFilled,
    distanceMode === MILEAGE_MODES.byRoute,
  );

  if (!getReceiptsCalled && !unsubmitted) {
    getReceipts();
  }

  const {
    currentRouteForMap: { origin, waypoints, destination },
    isRouteChanged, // it means that either origin or/and destination changed or non-empty waypoints changed
  } = useMapRoute(currentRoute);

  const validateRoute = (routeData) => {
    const routeWaypoints = routeData?.slice(1, -1) ?? [];
    return {
      isOriginValid: !_.isEmpty(_.first(routeData)?.location),
      isDestinationValid: !_.isEmpty(routeData.at(-1)?.location),
      hasFilledWaypoints: routeWaypoints.some((waypoint) => waypoint?.location),
      hasEmptyWaypoints: routeWaypoints.some((waypoint) => !waypoint?.location),
    };
  };

  const zeroDistanceRoute = useMemo(() => {
    const { hasFilledWaypoints, isDestinationValid, isOriginValid } = validateRoute(currentRoute);
    return (
      isOriginValid && isDestinationValid && _.isEqual(origin, destination) && !hasFilledWaypoints
    );
  }, [currentRoute, destination, origin]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const updateExpenseRouteData = useCallback(
    _.debounce(async (expenseUpdates) => {
      const { hasFilledWaypoints, isDestinationValid, isOriginValid } = validateRoute(currentRoute);
      // this is called in case if origin or/and destination point is empty
      // still need to save updated route to the expense and reset distance to 0 due to invalid route
      if ((!isOriginValid || !isDestinationValid) && hasFilledWaypoints) {
        // eslint-disable-next-line no-param-reassign
        expenseUpdates["fields.mileage.distance"] = 0;
      }
      if (!_.isNil(newDistance)) {
        // eslint-disable-next-line no-param-reassign
        expenseUpdates["fields.mileage.distance"] = Math.round(newDistance * 100);
      }
      // update the expense with new route and distance, and then reset newDistance state
      const updateExpenseFunc = async () => {
        await updateExpense(field, ID, expenseUpdates);
        setNewDistance(null);
      };
      const promisesToWait = [updateExpenseFunc()];

      if (
        !_.isNil(newDistance) && // if new distance value is received that it means origin, dest and waypoints all are valid
        // and Map is able to build route by them and provide us this distance
        mapRef.current
      ) {
        const uploadNewScreenshot = async () => {
          // for every valid route it's needed to take screenshot
          const map = mapRef.current;
          // render only main/selected route on the map
          await map.renderSpecifiedRoutesOnly((routes) => [_.first(routes)], {
            waitForTilesLoaded: zeroDistanceRoute,
          });
          // take screenshot
          const screenshotFile = await makeScreenshot();
          // unzreeze the map
          map.freezeMap(false);
          // restore all routes on the map
          await map.addAllDataToMap();
          // add the screenshot to receipts of the expense
          await addReceipt(screenshotFile);
        };
        promisesToWait.push(uploadNewScreenshot());
      }
      await Promise.all(promisesToWait);
    }, 500),
    [
      ID,
      addReceipt,
      currentRoute,
      field,
      makeScreenshot,
      newDistance,
      updateExpense,
      zeroDistanceRoute,
    ],
  );

  useEffect(
    () => {
      if (!_.isEqual(currentRoute, route)) {
        updateExpenseRouteData({ [property]: currentRoute });
      }
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentRoute],
  );

  useEffect(
    () => {
      if (newDistance) {
        // update route data on the expense anyway
        updateExpenseRouteData({ [property]: currentRoute });
      }
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [newDistance],
  );

  return (
    <>
      {!canEdit || !isEnabled ? (
        <>
          {route.map((stop, i) => {
            let label;
            if (i === 0) {
              label = "Starting point";
            } else if (i === route.length - 1) {
              label = "Destination";
            } else label = "Stop";
            return (
              <ReadOnlyFieldStyled
                {...{
                  required: isRequired,
                  label,
                }}
                text={stop.label}
                key={stop.ID}
              />
            );
          })}
        </>
      ) : (
        <Field
          as={Route}
          options={{
            id: property,
            onChange: setCurrentRoute,
            initialValue: currentRoute || emptyRoute,
            rules: [
              {
                validator: (rule, value, callback) => {
                  if (!_.isEmpty(value) && value.every((item) => !_.isEmpty(item.location))) {
                    setError(false);
                    callback();
                  } else {
                    setError(true);
                    callback("All stops are required");
                  }
                },
              },
            ],
            validateTrigger: error ? "onChange" : "onSubmit",
          }}
          element={{ loading: isFieldUpdating }}
          item={{
            label: "",
            form,
          }}
        />
      )}
      {rightColumnRef && !unsubmitted && receipts.length
        ? ReactDOM.createPortal(<MapScreenshot {...{ receipts }} />, rightColumnRef)
        : null}
      {rightColumnRef && unsubmitted
        ? ReactDOM.createPortal(
            <Map
              unitSystem={unitSystem}
              origin={origin}
              destination={destination}
              waypoints={waypoints}
              isRouteChanged={isRouteChanged}
              zeroDistanceRoute={zeroDistanceRoute}
              location={
                currentRoute.find((stop) => !_.isEmpty(stop.location))?.location || defaultLocation
              }
              onChange={setNewDistance}
              mapRef={mapRef}
              apiLoadedCallback={onGoogleApiLoaded}
            />,
            rightColumnRef,
          )
        : null}
      {rightColumnHeaderRef
        ? ReactDOM.createPortal(
            <RouteStatusBar as="h4">Route</RouteStatusBar>,
            rightColumnHeaderRef,
          )
        : null}
    </>
  );
};

Route.propTypes = {
  value: PropTypes.array,
  onChange: PropTypes.func,
  loading: PropTypes.bool,
};

RouteField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  isFieldUpdating: PropTypes.bool,
};

export default RouteField;
