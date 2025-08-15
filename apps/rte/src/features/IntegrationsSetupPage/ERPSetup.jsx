import { useCallback, useContext, useState } from "react";
import { Tooltip } from "antd";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";

import { useFlag } from "@core/feature-flags/clients";
import { Button, List, Notifier, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import AddCustomListModal from "../../components/AddCustomListModal";
import ComponentError from "../../components/ComponentError";
import MapFieldModal, { populateNameField } from "../../components/MapFieldModal";
import { GET_ERP_SOURCE_TYPES, UPDATE_ERP_SOURCE_TYPE } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { allowCustomLists, isMappableSourceType, REQUIRED_IMPORTS } from "../../utils/erp";
import ERPDisconnect from "./ERPDisconnect";
import {
  ActionsWrapperStyled,
  ErrorIconStyled,
  HeadingStyle,
  ListItemMetaStyled,
  ListItemRow,
  ListItemStyled,
  ListItemSyncStatus,
  ManualTriggerWrapper,
  RequiredIconStyled,
  SectionStyled,
  SuccessIconStyled,
  SwitchStyled,
  SwitchWrapper,
  SyncPendingIconStyled,
} from "./style";

const baseImportables = new Set(["expensetypes", "costcenters"]);
const ERPSetup = ({
  connector,
  onConfigureClick,
  isAddCustomList,
  setIsAddCustomList,
  isCheckingCredentials,
}) => {
  const { data, error, loading, refetch } = useQuery(GET_ERP_SOURCE_TYPES, {
    fetchPolicy: "network-only",
    skip: !connector.connected,
  });

  const [mapField, setMapField] = useState(null);

  const { organization: { ID: orgID } = {} } = useContext(AuthUserContext);
  const canManuallyTriggerSync = useFlag("allow-manually-trigger-erp-sync");

  const [updateSourceType] = useMutation(UPDATE_ERP_SOURCE_TYPE);

  const { erpSourceTypes } = data || {};
  const handManualTriggerSync = useCallback(async () => {
    const dimensions = erpSourceTypes?.filter(({ sourceType }) => sourceType !== "name") ?? [];
    const promises = dimensions.map(({ sourceType }) =>
      API.manuallySyncDimension({ orgID, dimension: sourceType }),
    );
    try {
      await Promise.all(promises);
      Notifier.notification({
        type: "success",
        message: "Sync successfully started",
        description: "Dimensions Sync Successfully began",
      });
    } catch (e) {
      window.console.error(e);

      Notifier.notification({
        type: "error",
        message: "Sync did not fully begin",
        description: "Check console for logged errors",
      });
    }
  }, [erpSourceTypes, orgID]);

  const handleMappingField = async () => {
    await refetch();
    setMapField(null);
  };

  const handleAddCustomList = async () => {
    await refetch();
    setIsAddCustomList(false);
  };

  const handleAutoSyncSwitch = async (item, value) => {
    const { sourceType } = item;
    const input = value ? { syncEnabled: value, forceSync: value } : { syncEnabled: value };
    const variables = {
      sourceType,
      input,
    };
    await updateSourceType({ variables });
    await refetch();
  };

  const handleSyncNow = async (sourceType) => {
    const variables = {
      sourceType,
      input: { forceSync: true },
    };
    await updateSourceType({ variables });
    await refetch();
  };

  const renderRequiredStatusIndicator = (label = "Export settings") => (
    <span>
      <RequiredIconStyled />
      {label} must be configured before you can sync to {connector?.shortName}.
    </span>
  );

  const renderActions = (item) => {
    const { sourceType, forceSync, type } = item || {};
    const actions = [];

    if (baseImportables.has(sourceType)) {
      return (
        <Button
          id={`${sourceType}-configure-btn`}
          data-testid={`${sourceType}-configure-btn`}
          disabled={isCheckingCredentials}
          onClick={() => onConfigureClick(sourceType, "import")}
          type="quaternary"
        >
          Configure
        </Button>
      );
    }

    if (allowCustomLists(connector.type) && isMappableSourceType(item)) {
      actions.push(
        <Button
          id={`${sourceType}-mapping-btn`}
          key={`${sourceType}-mapping-btn`}
          data-testid={`${sourceType}-mapping-btn`}
          onClick={() => {
            setMapField(item);
          }}
          type="quaternary"
        >
          Map Field
        </Button>,
      );
    }

    if (type !== "name") {
      actions.push(
        <Button
          id={`${sourceType}-sync-now-btn`}
          key={`${sourceType}-sync-now-btn`}
          data-testid={`${sourceType}-sync-now-btn`}
          onClick={() => {
            handleSyncNow(sourceType);
          }}
          disabled={forceSync}
          type="quaternary"
        >
          Sync Now
        </Button>,
      );
    }

    return actions.length ? <ActionsWrapperStyled>{actions}</ActionsWrapperStyled> : null;
  };

  const renderAutoSyncSwitch = (item) => {
    const { sourceType, type, syncEnabled } = item || {};
    if (baseImportables.has(sourceType) || type === "name") {
      return null;
    }
    const isChecked = typeof syncEnabled === "boolean" ? syncEnabled : true;
    return (
      <SwitchWrapper
        left={<p style={{ margin: 0 }}>Auto-sync</p>}
        leftStyle={{
          color: Colors.midnight,
        }}
        right={
          <SwitchStyled
            id={`${sourceType}-auto-sync-switch`}
            defaultChecked={isChecked}
            onChange={async (value) => {
              await handleAutoSyncSwitch(item, value);
            }}
          />
        }
      />
    );
  };

  const renderSyncStatus = (item) => {
    const {
      dateTime,
      syncDateTime,
      label,
      synced,
      sourceType,
      error: syncError,
      syncEnabled,
      syncEnabledOn,
      forceSync,
    } = item || {};
    if (baseImportables.has(sourceType) && !dateTime && !synced && REQUIRED_IMPORTS[sourceType]) {
      return (
        <OverlineLabel
          label={renderRequiredStatusIndicator(label)}
          styleLabel={{
            color: Colors.danger_red,
            fontSize: "0.875rem",
            fontWeight: "400",
          }}
        />
      );
    }

    const syncEnabledOnDate = new Date(syncEnabledOn).getTime();
    const syncDateTimeDate = new Date(syncDateTime).getTime();
    if (syncEnabled && syncEnabledOnDate > syncDateTimeDate) {
      return (
        <ListItemSyncStatus>
          <SyncPendingIconStyled />
          This has been scheduled to resume auto-syncing
        </ListItemSyncStatus>
      );
    }

    if (forceSync) {
      return (
        <ListItemSyncStatus>
          <SyncPendingIconStyled />
          Sync in progress. This may take a few minutes
        </ListItemSyncStatus>
      );
    }

    const formattedSyncDatetime =
      syncDateTime && moment(syncDateTime).format("h:mm A on MMMM DD, YYYY");

    const syncPrefix = syncEnabled === false ? "Synced" : "Auto-synced";

    const syncedLabel = (
      <ListItemSyncStatus>
        <SuccessIconStyled />
        {baseImportables.has(sourceType) ? "Last configured" : syncPrefix} {formattedSyncDatetime}
      </ListItemSyncStatus>
    );

    const errorLabel = (
      <ListItemSyncStatus>
        <Tooltip title={syncError} overlayStyle={{ maxWidth: "18.75rem" }}>
          <ErrorIconStyled />A sync error has occurred {formattedSyncDatetime}
        </Tooltip>
      </ListItemSyncStatus>
    );

    const notSyncedYet = !dateTime && !synced;

    if (syncError) return errorLabel;

    if (notSyncedYet) return null;

    return syncedLabel;
  };

  const getItemDescription = (item) => {
    const { mappingName, sourceType, description } = item || {};
    if (allowCustomLists(connector.type) && sourceType === "name") {
      return description;
    }
    return mappingName ? `Mapped to the transaction line field '${item.mappingName}'` : null;
  };

  if (!connector) return null;
  if (erpSourceTypes && connector.type === "netsuite") {
    populateNameField(erpSourceTypes);
  }
  return (
    <>
      {canManuallyTriggerSync && (
        <ManualTriggerWrapper>
          <Button
            disabled={!erpSourceTypes?.length}
            type="secondary"
            size="large"
            onClick={handManualTriggerSync}
          >
            Manually Trigger Sync
          </Button>
        </ManualTriggerWrapper>
      )}
      <SectionStyled>
        <HeadingStyle as="h4">Import</HeadingStyle>
        {(error && <ComponentError size="large" />) || (
          <List
            loading={loading}
            itemLayout="horizontal"
            dataSource={erpSourceTypes || []}
            renderItem={(item) => {
              const description = getItemDescription(item);
              return (
                <ListItemStyled>
                  <ListItemRow alignTop={!!description}>
                    <ListItemMetaStyled title={item.label} description={description} />
                    {renderActions(item)}
                  </ListItemRow>
                  <ListItemRow>
                    {renderSyncStatus(item)}
                    {renderAutoSyncSwitch(item)}
                  </ListItemRow>
                </ListItemStyled>
              );
            }}
          />
        )}
      </SectionStyled>
      <SectionStyled>
        <ERPDisconnect connector={connector} />
      </SectionStyled>
      {isAddCustomList && (
        <AddCustomListModal
          onCancel={() => setIsAddCustomList(false)}
          onComplete={handleAddCustomList}
          erpSourceTypes={erpSourceTypes}
          connector={connector}
        />
      )}
      {mapField && (
        <MapFieldModal
          sourceTypes={erpSourceTypes}
          field={mapField}
          onCancel={() => setMapField(null)}
          onComplete={handleMappingField}
        />
      )}
    </>
  );
};

ERPSetup.propTypes = {
  connector: PropTypes.object.isRequired,
  onConfigureClick: PropTypes.func,
  isAddCustomList: PropTypes.bool,
  isCheckingCredentials: PropTypes.bool,
  setIsAddCustomList: PropTypes.func,
};

export default ERPSetup;
