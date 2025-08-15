import { useState } from "react";
import PropTypes from "prop-types";

import { Icon, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { RouteLeavingGuard } from "../../common/RouteLeavingGuard";
import { userHasFeatures } from "../../common/userHasFeatures";
import useTravelInfo from "../../common/useTravelInfo";
import ComponentError from "../../components/ComponentError";
import PageTitle from "../../components/PageTitle";
import featureFlags from "../../utils/featureFlags";
import * as Routes from "../../utils/routes";
import Alerts from "./components/Alerts";
import CancelModal from "./components/CancelModal";
import ContactInformation from "./components/ContactInformation";
import EmergencyContact from "./components/EmergencyContact";
import FlightPreferences from "./components/FlightPreferences";
import Loyalty from "./components/Loyalty";
import TravelDocuments from "./components/TravelDocuments";
import {
  CONTACT,
  CONTACT_INFO,
  DOCUMENTS,
  EMAIL_PREFERENCE,
  FLIGHT_PREFERENCE,
  INFO,
  LOYALTY_PROGRAMS,
} from "./constants";
import { Body, Header, Wrapper } from "./styledComponents";

const TravelInfoPage = ({ history, userID, goBackName, authUser }) => {
  const {
    data,
    error,
    loading,
    userName,
    airlines,
    countries,
    isAPIError,
    preferences,
    preferencesTypes,
    emailPreferences,
    loyaltyPrograms,
  } = useTravelInfo(userID, !!goBackName);

  const renderName = () => {
    if (isAPIError) {
      return userName;
    }
    const parts = ["given", "middle", "family1", "family2"];
    return parts
      .map((part) => data?.name?.[part])
      .filter(Boolean)
      .join(" ");
  };

  const isPrefsSetupAllowed = userHasFeatures(authUser.toggles, [featureFlags.USER_TRAVEL_PREFS]);

  const [editMode, setEditMode] = useState({
    [INFO]: false,
    [CONTACT]: false,
    [DOCUMENTS]: false,
    [CONTACT_INFO]: false,
    [FLIGHT_PREFERENCE]: false,
    [EMAIL_PREFERENCE]: false,
    [LOYALTY_PROGRAMS]: false,
  });

  const [changesCallbacks, setCallbacks] = useState({});

  if (error) return <ComponentError size="large" />;

  const onEdit = (page, state) => {
    setEditMode({
      ...editMode,
      [page]: state,
    });
  };

  const wasChanges = () =>
    Object.values(changesCallbacks)
      .map((callback) => callback())
      .find(Boolean);

  const addChangesCallback = (callback, name) =>
    setCallbacks((prevCallbacks) => {
      const updatedCallbacks = {
        ...prevCallbacks,
        [name]: callback,
      };
      return updatedCallbacks;
    });

  return (
    <Wrapper>
      {goBackName ? (
        <Wrapper.GoBack>
          <PageTitle
            {...{
              goBack: () =>
                history.replace(history?.location?.state?.goBackRoute ?? Routes.TRAVELER_PROFILES),
              goBackTitle: history?.location?.state?.goBackTitle ?? goBackName,
            }}
          />
        </Wrapper.GoBack>
      ) : (
        <Wrapper.Header>
          <Header.Title>Traveler info</Header.Title>
          <Header.Text>Manage your travel preferences</Header.Text>
        </Wrapper.Header>
      )}
      <Spin spinning={loading}>
        <PageTitle>{renderName()}</PageTitle>
        <Wrapper.Body isLoading={loading}>
          {isAPIError ? (
            <Body.ApiErrorMessage>
              <Icon
                type="exclamation-circle"
                theme="filled"
                style={{
                  color: Colors.danger_red,
                  marginRight: "0.375rem",
                  fontSize: "1.125rem",
                }}
              />
              An error connecting to Spotnana has occurred
            </Body.ApiErrorMessage>
          ) : (
            <>
              <Body.InfoBlock>
                <ContactInformation
                  data={{
                    ...data,
                    email: data?.email,
                    addresses: data?.addresses,
                    phoneNumbers: data?.phoneNumbers,
                  }}
                  isEditMode={editMode[CONTACT_INFO]}
                  setEditMode={(state) => onEdit(CONTACT_INFO, state)}
                  userID={goBackName ? userID : null}
                  addChangesCallback={addChangesCallback}
                />
              </Body.InfoBlock>
              <Body.TravelDocuments>
                <TravelDocuments
                  data={data?.identityDocs}
                  isEditMode={editMode[DOCUMENTS]}
                  setEditMode={(state) => onEdit(DOCUMENTS, state)}
                  countries={countries}
                  userID={goBackName ? userID : null}
                  addChangesCallback={addChangesCallback}
                />
              </Body.TravelDocuments>
              <Body.EmergencyContact>
                <EmergencyContact
                  data={data?.emergencyContactInfo}
                  isEditMode={editMode[CONTACT]}
                  setEditMode={(state) => onEdit(CONTACT, state)}
                  userID={goBackName ? userID : null}
                  addChangesCallback={addChangesCallback}
                />
              </Body.EmergencyContact>
              {isPrefsSetupAllowed && (
                <Body.InfoBlock>
                  <FlightPreferences
                    data={preferences}
                    isEditMode={editMode[FLIGHT_PREFERENCE]}
                    setEditMode={(state) => onEdit(FLIGHT_PREFERENCE, state)}
                    airlines={airlines}
                    userID={goBackName ? userID : null}
                    preferencesTypes={preferencesTypes}
                    addChangesCallback={addChangesCallback}
                  />
                </Body.InfoBlock>
              )}
              {isPrefsSetupAllowed && (
                <Body.InfoBlock>
                  <Alerts
                    data={emailPreferences}
                    isEditMode={editMode[EMAIL_PREFERENCE]}
                    setEditMode={(state) => onEdit(EMAIL_PREFERENCE, state)}
                    userID={goBackName ? userID : null}
                    addChangesCallback={addChangesCallback}
                  />
                </Body.InfoBlock>
              )}
              {isPrefsSetupAllowed && (
                <Body.InfoBlock>
                  <Loyalty
                    data={loyaltyPrograms}
                    isEditMode={editMode[LOYALTY_PROGRAMS]}
                    setEditMode={(state) => onEdit(LOYALTY_PROGRAMS, state)}
                    userID={goBackName ? userID : null}
                    addChangesCallback={addChangesCallback}
                  />
                </Body.InfoBlock>
              )}
            </>
          )}
        </Wrapper.Body>
      </Spin>
      <RouteLeavingGuard
        shouldBlockNavigation={wasChanges}
        renderDialog={(props) => (
          <CancelModal isVisible={props.isVisible} onCancel={props.onCancel} onOk={props.onOk} />
        )}
      />
    </Wrapper>
  );
};

TravelInfoPage.propTypes = {
  history: PropTypes.object,
  userID: PropTypes.string,
  goBackName: PropTypes.string,
  authUser: PropTypes.object,
};

export default TravelInfoPage;
