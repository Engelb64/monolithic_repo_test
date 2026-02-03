import { memo, useState } from "react";
import { kebabCase } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useLazyQuery } from "react-apollo";
import styled from "styled-components";

import { Dropdown, Icon, Menu, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import Table from "../../../components/Table";
import { GET_SFTP_FILE } from "../../../services/graphql/queries";
import { fileDownloadFromURL } from "../../../utils";
import { arePropsEqual } from "../../../utils/arePropsEqual";
import DeleteFileModal from "./DeleteFileModal";
import UnknownTypeModal from "./UnknownTypeModal";

const ITEMS_PER_PAGE = 50;

const getFileNameWithoutExtension = (fileName) => fileName?.slice(0, fileName.lastIndexOf("."));

const FileInfoStyled = styled.div`
  display: flex;
  align-items: center;
  margin-left: 0;
  margin-bottom: 0;

  span {
    color: ${Colors.midnight};
  }
`;

const FileInfoIconStyled = styled(Icon)`
  color: ${Colors.monumental};
  margin-right: 0.563rem;
  font-size: 0.875rem;
`;

const UnknownTypeStyled = styled.div`
  display: flex;
  align-items: center;

  button {
    border: 0;
    outline: 0;
    padding: 0;
    background: none;
    cursor: pointer;
  }

  span {
    color: ${Colors.link_blue};
    text-decoration: underline;
  }
`;

const WarningIconStyled = styled(Icon)`
  color: ${Colors.danger_red};
  margin-right: 0.5rem;
  margin-left: -1.5rem;
`;

const TableStyled = styled(Table)`
  .ant-empty-image {
    display: none;
  }

  @media screen and (width <= 61rem) {
    overflow-x: scroll;
  }

  .ant-table-tbody > tr > td:nth-child(2) {
    max-width: 12.5rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    word-wrap: break-word;
    word-break: break-all;
  }

  .ant-table-thead > tr > th:nth-child(1),
  .ant-table-tbody > tr > td:nth-child(1) {
    padding-left: 0 !important;
  }
`;

const TableInfoWrapperStyled = styled.span`
  display: flex;
  flex-direction: column;
  margin-top: 1.7rem;
`;

const TableInfoMessageStyled = styled.span`
  color: ${Colors.monumental};
  font-weight: 600;
  font-size: 1.125rem;
  line-height: 1.5rem;
  margin-top: 1.7rem;
`;

const DateStyled = styled.span`
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.5rem;
  font-style: normal;
  color: ${Colors.monumental};
`;

const FileNameStyled = styled.span`
  font-size: 1rem;
  font-weight: 500;
  line-height: 1.5rem;
`;

const ValidTypeStyled = styled.span`
  color: ${Colors.monumental};
`;

const InvalidTypeStyled = styled.span`
  color: ${Colors.danger_red};
  padding-right: 0.5rem;
`;

const ErrorsStatusStyled = styled.div`
  display: flex;
  align-items: center;

  span {
    color: ${Colors.link_blue};
  }
`;

const SuccessStatusStyled = styled.span`
  color: ${Colors.success_green};
`;

const ActionWrapperStyled = styled.div`
  display: flex;
  justify-content: flex-end;
  align-items: stretch;

  .ant-btn:not(:last-child) {
    margin-right: 0.5rem !important;
  }

  .ant-btn-lg {
    height: 2rem;
  }
`;

const StyledMenuItem = styled(Menu.Item)`
  padding: 8px 16px;
  font-weight: 350;
  font-size: 16px;
  line-height: 24px;

  :hover {
    background: #fff;
    color: ${Colors.danger_red} !important;
  }
`;

const ActionIconStyled = styled(Icon)`
  font-size: 1.125rem;
  vertical-align: 0 !important;
  width: 2.5rem;
  height: 2.5rem;
  line-height: 2.5rem !important;
  border-radius: 50%;
  margin-left: 1rem;
`;

const ActionButtonStyled = styled.button`
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

const FilesTable = ({
  dataSource,
  paginationParams,
  sortChange,
  sorter,
  loading: customLoader,
  deleteSftpFilesRequest,
  setLoader,
  isDeletingFiles,
}) => {
  const [isUnknownTypeModalOpen, setIsUnknownTypeModalOpen] = useState(false);
  const [originalFilePath, setOriginalFilePath] = useState("");
  const [errorFilePath, setErrorFilePath] = useState("");

  const [downloadSftpFileRequest] = useLazyQuery(GET_SFTP_FILE, {
    fetchPolicy: "network-only",
    onCompleted: ({ getSftpFile }) => {
      if (getSftpFile.url) {
        fileDownloadFromURL(getSftpFile.url);
      }
      setLoader(false);
    },
    onError: () => {
      Notifier.notification({
        type: "error",
        message: "Error",
        description: `Failed to download file.`,
      });
      setLoader(false);
    },
  });

  const onDownloadSftpFile = async (filepath) => {
    setLoader(true);
    downloadSftpFileRequest({
      variables: { filepath },
    });
  };

  const onDeleteFiles = (rec) => {
    setOriginalFilePath(rec.originalFilePath);
    setErrorFilePath(rec.errorFilePath);
  };

  const onConfirmDeleteFiles = async () => {
    setLoader(true);
    try {
      await deleteSftpFilesRequest({
        variables: { originalFilePath, errorFilePath },
      });
      Notifier.notification({
        type: "success",
        message: "Success",
        description: `Files have been successfully deleted.`,
      });
    } catch {
      Notifier.notification({
        type: "error",
        message: "Error",
        description: `Failed to delete files.`,
      });
    } finally {
      setOriginalFilePath("");
      setErrorFilePath("");
      setLoader(false);
    }
  };

  const onCancelDeleteFiles = () => {
    setOriginalFilePath("");
    setErrorFilePath("");
  };

  const renderEmptyState = () => (
    <TableInfoWrapperStyled>
      <TableInfoMessageStyled>
        SFTP is configured and ready to receive your first file transfer
      </TableInfoMessageStyled>
    </TableInfoWrapperStyled>
  );

  const renderFilesKeptWarning = (items) =>
    !!items?.length && (
      <FileInfoStyled
        style={{
          marginBottom: dataSource?.length > ITEMS_PER_PAGE ? "-3rem" : "0",
        }}
      >
        <FileInfoIconStyled type="exclamation-circle" theme="filled" />
        <span data-testid="file-kept-message">Files will be kept for 90 days</span>
      </FileInfoStyled>
    );

  const renderDateColumn = (rec) => (
    <DateStyled>{moment(rec.date).format("MMM DD, YYYY hh:mm")}</DateStyled>
  );

  const renderFileNameColumn = (rec) => (
    <FileNameStyled ellipsis>{getFileNameWithoutExtension(rec.fileName)}</FileNameStyled>
  );

  const renderTypeColumn = (rec) => {
    if (rec.type === "Unknown") {
      return <InvalidTypeStyled>{rec.type}</InvalidTypeStyled>;
    }
    return <ValidTypeStyled>{rec.type}</ValidTypeStyled>;
  };

  const renderImportLogicType = (rec) => <ValidTypeStyled>{rec.importLogicType}</ValidTypeStyled>;

  const renderFileStatusColumn = (rec) => {
    switch (rec.status) {
      case "Unknown type":
        return (
          <UnknownTypeStyled onClick={null}>
            <WarningIconStyled type="exclamation-circle" theme="filled" />
            <button type="button" onClick={() => setIsUnknownTypeModalOpen(true)}>
              <span>{rec.status}</span>
            </button>
          </UnknownTypeStyled>
        );
      case "Errors found":
        return (
          <ErrorsStatusStyled onClick={null}>
            <WarningIconStyled type="exclamation-circle" theme="filled" />
            <span>{rec.status}</span>
          </ErrorsStatusStyled>
        );

      case "Active Import Error":
        return (
          <ErrorsStatusStyled onClick={null}>
            <WarningIconStyled type="exclamation-circle" theme="filled" />
            <span>Another import was in progress for your organization.</span>
          </ErrorsStatusStyled>
        );
      case "Success":
        return <SuccessStatusStyled>{rec.status}</SuccessStatusStyled>;
      default:
        return <span>{rec.status}</span>;
    }
  };

  const renderActionsColumn = (rec) => {
    const getActionItems = () => {
      const menuItems = [];

      menuItems.push({
        actionLabel: "Download file",
        onClick: () => onDownloadSftpFile(rec.originalFilePath),
      });

      if (rec.hasError) {
        menuItems.push({
          actionLabel: "Download error file",
          onClick: () => onDownloadSftpFile(rec.errorFilePath),
        });
      }

      menuItems.push({
        actionLabel: "Delete",
        onClick: () => onDeleteFiles(rec),
      });

      return menuItems.map((menuItem) => {
        const id = `${kebabCase(menuItem.actionLabel)}`;
        return (
          <StyledMenuItem key={id} id={id} disabled={menuItem.disabled} onClick={menuItem.onClick}>
            {menuItem.actionLabel}
          </StyledMenuItem>
        );
      });
    };
    const actionsMenu = <Menu>{getActionItems()}</Menu>;
    return (
      <ActionWrapperStyled>
        <Dropdown
          id={`sftp-actions-${rec.ID}`}
          overlay={actionsMenu}
          trigger={["click"]}
          placement="bottomRight"
        >
          <ActionButtonStyled
            type="button"
            data-testid={`sftp-actions-${rec.ID}`}
            aria-label="More options"
            aria-haspopup="menu"
          >
            <ActionIconStyled type="ellipsis" role="img" aria-hidden="true" />
          </ActionButtonStyled>
        </Dropdown>
      </ActionWrapperStyled>
    );
  };

  const columnData = [
    {
      title: "Date Received",
      dataIndex: "date",
      sortDirections: ["ascend", "descend", "ascend"],
      width: "10%",
      sorter: () => {},
      sortOrder: sorter?.columnKey === "date" && sorter.order,
      onHeaderCell: () => ({
        tabIndex: 0,
        role: "button",
        "aria-label":
          sorter?.columnKey === "date" && sorter.order
            ? `Sorted by Date Received ${sorter.order === "ascend" ? "ascending" : "descending"}. Press Enter or Space to change sort order.`
            : "Sort by Date Received",
        "aria-sort": (() => {
          if (sorter?.columnKey === "date" && sorter.order === "ascend") return "ascending";
          if (sorter?.columnKey === "date" && sorter.order === "descend") return "descending";
          return "none";
        })(),
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.currentTarget.click();
          }
        },
      }),
      render: (_, rec) => renderDateColumn(rec),
    },
    {
      title: "File Name",
      dataIndex: "fileName",
      sortDirections: ["ascend", "descend", "ascend"],
      sorter: () => {},
      sortOrder: sorter?.columnKey === "fileName" && sorter.order,
      onHeaderCell: () => ({
        tabIndex: 0,
        role: "button",
        "aria-label":
          sorter?.columnKey === "fileName" && sorter.order
            ? `Sorted by File Name ${sorter.order === "ascend" ? "ascending" : "descending"}. Press Enter or Space to change sort order.`
            : "Sort by File Name",
        "aria-sort": (() => {
          if (sorter?.columnKey === "fileName" && sorter.order === "ascend") return "ascending";
          if (sorter?.columnKey === "fileName" && sorter.order === "descend") return "descending";
          return "none";
        })(),
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.currentTarget.click();
          }
        },
      }),
      render: (_, rec) => renderFileNameColumn(rec),
    },
    {
      title: "Type",
      dataIndex: "type",
      sortDirections: ["ascend", "descend", "ascend"],
      sorter: () => {},
      sortOrder: sorter?.columnKey === "type" && sorter.order,
      onHeaderCell: () => ({
        tabIndex: 0,
        role: "button",
        "aria-label":
          sorter?.columnKey === "type" && sorter.order
            ? `Sorted by Type ${sorter.order === "ascend" ? "ascending" : "descending"}. Press Enter or Space to change sort order.`
            : "Sort by Type",
        "aria-sort": (() => {
          if (sorter?.columnKey === "type" && sorter.order === "ascend") return "ascending";
          if (sorter?.columnKey === "type" && sorter.order === "descend") return "descending";
          return "none";
        })(),
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.currentTarget.click();
          }
        },
      }),
      render: (_, rec) => renderTypeColumn(rec),
    },
    {
      title: "Import Logic",
      dataIndex: "importLogicType",
      sortDirections: ["ascend", "descend", "ascend"],
      sorter: () => {},
      sortOrder: sorter?.columnKey === "importLogicType" && sorter.order,
      onHeaderCell: () => ({
        tabIndex: 0,
        role: "button",
        "aria-label":
          sorter?.columnKey === "importLogicType" && sorter.order
            ? `Sorted by Import Logic ${sorter.order === "ascend" ? "ascending" : "descending"}. Press Enter or Space to change sort order.`
            : "Sort by Import Logic",
        "aria-sort": (() => {
          if (sorter?.columnKey === "importLogicType" && sorter.order === "ascend")
            return "ascending";
          if (sorter?.columnKey === "importLogicType" && sorter.order === "descend")
            return "descending";
          return "none";
        })(),
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.currentTarget.click();
          }
        },
      }),
      render: (_, rec) => renderImportLogicType(rec),
    },
    {
      title: "File Status",
      dataIndex: "status",
      sortDirections: ["ascend", "descend", "ascend"],
      sorter: () => {},
      sortOrder: sorter?.columnKey === "status" && sorter.order,
      onHeaderCell: () => ({
        tabIndex: 0,
        role: "button",
        "aria-label":
          sorter?.columnKey === "status" && sorter.order
            ? `Sorted by File Status ${sorter.order === "ascend" ? "ascending" : "descending"}. Press Enter or Space to change sort order.`
            : "Sort by File Status",
        "aria-sort": (() => {
          if (sorter?.columnKey === "status" && sorter.order === "ascend") return "ascending";
          if (sorter?.columnKey === "status" && sorter.order === "descend") return "descending";
          return "none";
        })(),
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.currentTarget.click();
          }
        },
      }),
      render: (_, rec) => renderFileStatusColumn(rec),
    },
    {
      width: "60px",
      render: (_, rec) => renderActionsColumn(rec),
    },
  ];

  return (
    <>
      {renderFilesKeptWarning(dataSource)}

      <TableStyled
        id="sftp-table"
        data-testid="sftp-table"
        rowKey="ID"
        onChange={sortChange}
        dataSource={dataSource?.length ? dataSource : null}
        columns={columnData}
        paginationParams={paginationParams}
        emptyStateParams={{
          description: renderEmptyState(),
        }}
        loading={customLoader}
      />
      {isUnknownTypeModalOpen && (
        <UnknownTypeModal onClose={() => setIsUnknownTypeModalOpen(false)} />
      )}
      {!!originalFilePath && (
        <DeleteFileModal
          onOk={onConfirmDeleteFiles}
          onCancel={onCancelDeleteFiles}
          loading={isDeletingFiles}
        />
      )}
    </>
  );
};

FilesTable.propTypes = {
  dataSource: PropTypes.arrayOf(
    PropTypes.shape({
      date: PropTypes.string,
      fileName: PropTypes.string,
      type: PropTypes.string,
      status: PropTypes.string,
      originalFilePath: PropTypes.string,
      errorFilePath: PropTypes.string,
      hasError: PropTypes.bool,
    }),
  ),
  paginationParams: PropTypes.object,
  sortChange: PropTypes.func,
  sorter: PropTypes.object,
  loading: PropTypes.bool,
  deleteSftpFilesRequest: PropTypes.func,
  setLoader: PropTypes.func,
  isDeletingFiles: PropTypes.bool,
};

export default memo(FilesTable, arePropsEqual);
