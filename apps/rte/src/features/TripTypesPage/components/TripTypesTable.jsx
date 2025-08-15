import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useMediaQuery } from "react-responsive";
import { Prompt } from "react-router-dom";

import { Button, Dropdown, Form, Menu, Notifier, Spin, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import EllipsisImage from "../../../assets/imgs/ellipsis.svg?react";
import { MQBreakPoints } from "../../../common/core-refactor/MQBreakPoints";
import { useUpdateTripType } from "../../../common/useTripTypes";
import ComponentError from "../../../components/ComponentError";
import {
  EDIT_TRIP_TYPE,
  EDIT_TRIP_TYPE_CANCEL,
  EDIT_TRIP_TYPE_CATEGORY,
  EDIT_TRIP_TYPE_SAVE,
  TRIP_TYPE_TABLE,
  VALIDATION_CATEGORY,
  VALIDATION_NAME,
  VALIDATION_NAME_DIFF,
} from "../constants";
import EditTripTypeForm from "./EditTripTypeForm";
import {
  ActionBtn,
  ButtonStyled,
  MenuStyled,
  ModalStyled,
  StatusCellStyled,
} from "./styledComponents";

const { TABLET_LANDSCAPE } = MQBreakPoints;

const TripTypesTable = (props) => {
  const {
    form,
    data,
    error,
    loading,
    history,
    fieldID,
    onActivate,
    searchWord,
    onDeactivate,
    categoriesList,
  } = props;

  const isDesktopOrLaptop = useMediaQuery({
    query: TABLET_LANDSCAPE.query,
  });

  const [tripTypes, setTripTypes] = useState([]);
  const [editTypeForm, setShowEditFormID] = useState(null);
  const [isShowEditDialog, setShowEditDialog] = useState(false);
  const [relocateDialogPath, setRelocateDialogPath] = useState(null);

  const { mutationRequest: editTripType, loading: editLoading } = useUpdateTripType(fieldID);
  const closeForm = () => setShowEditFormID(null);

  useEffect(() => {
    if (!searchWord) {
      setTripTypes(data);
      return;
    }

    const word = searchWord.toLowerCase();
    const searchResult = data.filter((e) => e.name.toLowerCase().includes(word));
    setTripTypes(searchResult);
  }, [data, searchWord]);

  const onCancelEdit = () => setShowEditFormID(null);

  const onSave = () => {
    setShowEditDialog(true);
  };

  const onSubmit = () => {
    form.validateFields(async (err, values) => {
      if (err) {
        console.warn(err);
        return;
      }

      try {
        await editTripType(
          {
            ...editTypeForm,
            ...values,
          },
          editTypeForm?.ID,
        );

        Notifier.notification({
          type: "success",
          message: "Changes saved",
          description: "Trip type have been edited.",
        });
        setShowEditDialog(false);
        closeForm();
      } catch (e) {
        console.warn(e);
        Notifier.notification({
          type: "error",
          message: "Changes save",
          description: "Trip type have not been edited.",
        });
      }
    });
  };

  const getEditActions = () => (
    <ActionBtn>
      <ButtonStyled
        id={EDIT_TRIP_TYPE_CANCEL}
        data-testid={EDIT_TRIP_TYPE_CANCEL}
        key={EDIT_TRIP_TYPE_CANCEL}
        type="quaternary"
        size="large"
        onClick={onCancelEdit}
      >
        Cancel
      </ButtonStyled>
      <Button
        id={EDIT_TRIP_TYPE_SAVE}
        data-testid={EDIT_TRIP_TYPE_SAVE}
        key={EDIT_TRIP_TYPE_SAVE}
        type="primary"
        size="large"
        onClick={onSave}
      >
        Save
      </Button>
    </ActionBtn>
  );

  const getModal = ({
    onOk,
    title,
    okText,
    visible,
    onCancel,
    bodyText,
    cancelText,
    loadingModal,
  }) => (
    <ModalStyled
      visible={!!visible}
      title={title}
      okText={okText}
      onOk={onOk}
      okButtonProps={{
        type: "quaternary",
        "data-testid": "ok-modal",
        style: {
          color: Colors.white,
          backgroundColor: Colors.midnight,
        },
        loading: loadingModal,
      }}
      onCancel={onCancel}
      cancelText={cancelText}
      cancelButtonProps={{
        type: "quaternary",
        "data-testid": "cancel-modal",
        style: {
          color: Colors.danger_red,
          backgroundColor: Colors.lunar_gray,
        },
      }}
    >
      {bodyText}
    </ModalStyled>
  );

  if (error) return <ComponentError size="large" />;

  const columns = () => {
    const renderActions = (rec) => {
      const { ID, name, isDeleted } = rec;

      const getActionItems = () => {
        const menuItems = [];

        menuItems.push({
          actionLabel: "Edit",
          onClick: () => setShowEditFormID(rec),
        });

        if (isDeleted) {
          menuItems.push({
            actionLabel: "Activate",
            onClick: () => onActivate(rec),
            style: { color: Colors.success_green },
          });
        } else {
          menuItems.push({
            actionLabel: "Deactivate",
            onClick: () => onDeactivate(rec),
            style: { color: Colors.danger_red },
          });
        }

        return menuItems.map((m) => {
          const id = `${m.actionLabel}-${ID}`;
          return (
            <Menu.Item
              data-testid={id}
              key={id}
              id={id}
              disabled={m.disabled}
              onClick={m.onClick}
              style={m.style}
            >
              {m.render ? m.render() : m.actionLabel}
            </Menu.Item>
          );
        });
      };

      const actionsMenu = <MenuStyled>{getActionItems()}</MenuStyled>;

      return (
        <Dropdown
          id={`actions-${ID}`}
          overlay={actionsMenu}
          trigger={["click"]}
          placement="bottomRight"
          getPopupContainer={() => document.getElementById(TRIP_TYPE_TABLE)}
        >
          <ActionBtn data-testid={`actions-${name}`}>
            <EllipsisImage role="img" aria-label={`Actions menu for trip type ${name}`} />
          </ActionBtn>
        </Dropdown>
      );
    };

    const cols = [
      {
        title: "NAME",
        dataIndex: "name",
        key: "name",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        render: (_, rec) => {
          const handleInputValidation = (rule, value, callback) => {
            if (
              value &&
              data
                .filter((type) => type.name !== rec.name)
                .map((type) => type.name.toLowerCase())
                .includes(value.trim().toLowerCase())
            ) {
              callback(VALIDATION_NAME_DIFF);
            }
            callback();
          };

          return editTypeForm?.ID === rec.ID ? (
            <EditTripTypeForm
              form={form}
              id="name"
              closeForm={closeForm}
              tripType={rec}
              rules={[
                {
                  required: true,
                  message: VALIDATION_NAME,
                },
                {
                  validator: handleInputValidation,
                },
              ]}
              element={{
                "data-testid": EDIT_TRIP_TYPE,
                placeholder: "Edit trip type",
              }}
            />
          ) : (
            <StatusCellStyled isDeleted={rec.isDeleted}>{rec.name}</StatusCellStyled>
          );
        },
      },
      {
        title: "CATEGORY",
        dataIndex: "category",
        key: "category",
        width: "27%",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        render: (_, rec) =>
          editTypeForm?.ID === rec.ID ? (
            <EditTripTypeForm
              form={form}
              isDataSelector
              id="category"
              closeForm={closeForm}
              tripType={rec}
              rules={[
                {
                  required: true,
                  message: VALIDATION_CATEGORY,
                },
              ]}
              element={{
                "data-testid": EDIT_TRIP_TYPE_CATEGORY,
                placeholder: "Edit a category",
                children: categoriesList,
              }}
            />
          ) : (
            <StatusCellStyled isDeleted={rec.isDeleted}>
              {categoriesList.find((c) => c.ID === rec.category)?.name}
            </StatusCellStyled>
          ),
      },
      {
        title: "STATUS",
        dataIndex: "isDeleted",
        key: "status",
        width: "12%",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        render: (_, rec) => (
          <StatusCellStyled isDeleted={rec.isDeleted} isStatus>
            {rec.isDeleted ? "Inactive" : "Active"}
          </StatusCellStyled>
        ),
      },
      {
        key: "actions",
        width: "14%",
        render: (val, rec) => (editTypeForm?.ID === rec.ID ? getEditActions() : renderActions(rec)),
      },
    ];

    return cols.filter(({ hideOnSmall = false }) => !(isDesktopOrLaptop && hideOnSmall));
  };

  const handleNavigation = (location) => {
    setRelocateDialogPath(location.pathname);
    return false;
  };

  const onRelocate = () => {
    history.push(relocateDialogPath);
  };

  return (
    <Spin spinning={loading} bordered>
      <Prompt when={!relocateDialogPath && !!editTypeForm} message={handleNavigation} />
      <Table
        id={TRIP_TYPE_TABLE}
        data-testid={TRIP_TYPE_TABLE}
        dataSource={tripTypes}
        columns={columns()}
        rowKey="ID"
        emptyStateParams={{ description: "No Trip Types created yet" }}
      />
      {getModal({
        onOk: onSubmit,
        title: "Are you sure you want to edit trip type?",
        okText: "Save changes",
        visible: isShowEditDialog,
        onCancel: () => setShowEditDialog(false),
        bodyText:
          "Editing an existing trip type will change all trips that have that trip type retroactively and going forward!",
        cancelText: "Cancel",
        loadingModal: editLoading,
      })}
      {getModal({
        onOk: () => setRelocateDialogPath(null),
        title: "Unsaved changes",
        okText: "Continue editing",
        visible: !!relocateDialogPath,
        onCancel: onRelocate,
        bodyText:
          "You have unsaved changes made to this page which will be lost if you navigate away. Would you like to continue editing?",
        cancelText: "Discard changes",
      })}
    </Spin>
  );
};

TripTypesTable.propTypes = {
  data: PropTypes.array.isRequired,
  form: PropTypes.object,
  error: PropTypes.object,
  loading: PropTypes.bool,
  fieldID: PropTypes.string,
  history: PropTypes.object,
  onActivate: PropTypes.func,
  searchWord: PropTypes.string,
  onDeactivate: PropTypes.func,
  categoriesList: PropTypes.array.isRequired,
};

export default Form.create({})(TripTypesTable);
