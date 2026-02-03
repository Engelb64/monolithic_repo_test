import { memo, useState } from "react";
import { isEmpty, isEqual, isNil } from "lodash";
import { useLazyQuery, useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Button, Collapse, Notifier, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import SftpConnectSVGImage from "../../assets/imgs/sftp-connect.svg?react";
import PageTitle from "../../components/PageTitle";
import {
  DELETE_SFTP_FILES,
  DELETE_SFTP_KEY,
  UPDATE_SFTP_KEY,
} from "../../services/graphql/mutations";
import {
  CONFIGURE_SFTP_ORG,
  GET_SFTP_FILES,
  GET_SFTP_KEYS,
  POST_SFTP_TEMPLATE,
  SFTP_PAGE_LIMIT,
} from "../../services/graphql/queries";
import { fileDownloadFromURL } from "../../utils";
import { arePropsEqual } from "../../utils/arePropsEqual";
import AddKeyModal from "./components/AddKeyModal";
import ConnectionModal from "./components/ConnectionModal";
import CopyableText from "./components/CopyableText";
import DeleteKeyModal from "./components/DeleteKeyModal";
import FilesTable from "./components/FilesTable";
import KeyIdsList from "./components/KeyIdsList";

const { Panel } = Collapse;

const Wrapper = styled.div`
  padding-left: 0;
`;

const HeadWrapper = styled.div`
  display: flex;
  justify-content: space-between;
`;

const TitleWrapper = styled.div`
  max-width: 33rem;
`;

const CollapseStyled = styled(Collapse)`
  margin-bottom: 1.5rem;

  .ant-collapse-item {
    border-bottom: none !important;
  }

  .ant-collapse-content > .ant-collapse-content-box {
    padding: 0 !important;
  }

  .ant-collapse-header {
    display: inline-block;
    padding-left: 1rem !important;
    color: ${Colors.link_blue} !important;
    text-decoration: underline;
    font-size: 1rem;
    font-weight: 400;
    line-height: 1.25rem;
    padding-top: 0 !important;
    padding-bottom: 0 !important;

    i {
      margin-left: -1rem !important;
    }
  }
`;

const ImageWrapper = styled.div`
  margin: 2.5rem 0;
`;

const TemplateLinkStyled = styled.a`
  color: ${Colors.link_blue};
  margin: 0 0.313rem;
  text-decoration: underline;

  :hover {
    text-decoration: underline;
  }

  :focus {
    text-decoration: underline;
    outline: 2px solid ${Colors.link_blue};
    outline-offset: 2px;
  }
`;

const LoadingDiv = styled.div`
  position: absolute;
  top: 45%;
  left: 45%;
`;

const SftpPage = () => {
  const [isConnectionModalOpen, setIsConnectionModalOpen] = useState(false);
  const [isAddKeyModalOpen, setIsAddKeyModalOpen] = useState(false);
  const [deleteKey, setDeleteKey] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const sortKey = "sftp-sorter";
  const defaultSorter = { columnKey: "date", order: "descend" };
  const storageSort = sessionStorage.getItem(sortKey);
  const [sorter, setSorter] = useState(
    storageSort && !isEmpty(storageSort) ? JSON.parse(storageSort) : defaultSorter,
  );
  const [customLoader, setCustomLoader] = useState(false);

  const {
    data: dataFiles = {},
    loading: fileLoader,
    fetchMore,
    refetch: refetchFiles,
  } = useQuery(GET_SFTP_FILES, {
    variables: {
      limit: SFTP_PAGE_LIMIT,
      sortby: sorter.columnKey,
      order: sorter.order,
    },
    fetchPolicy: "network-only",
  });

  const {
    data: dataKeys = {},
    loading: loadingFiles,
    refetch: refetchKeys,
  } = useQuery(GET_SFTP_KEYS, {
    fetchPolicy: "network-only",
  });

  const { sftpFiles } = dataFiles;
  const { sftpKeys } = dataKeys;

  const [deleteSftpFilesRequest, { loading: isDeletingFiles }] = useMutation(DELETE_SFTP_FILES, {
    onCompleted: () => {
      const obj = {
        limit: SFTP_PAGE_LIMIT,
        sortby: sorter?.columnKey || sorter.columnKey,
        order: sorter?.order || sorter.order,
      };
      if (sftpFiles?.pagination?.previousOffset) obj.offset = sftpFiles?.pagination?.previousOffset;
      refetchFiles(obj);
    },
  });

  const [updateSftpKey, { loading: isKeyLoading }] = useMutation(UPDATE_SFTP_KEY, {
    onCompleted: () => {
      refetchKeys();
    },
  });

  const getMoreItems = async (...args) => {
    setCustomLoader(true);
    await fetchMore(...args);
    setCustomLoader(false);
  };

  const [deleteSftpKey, { loading: isKeyDeleteLoading }] = useMutation(DELETE_SFTP_KEY, {
    onCompleted: () => {
      refetchKeys();
    },
  });

  const [configureSftp] = useLazyQuery(CONFIGURE_SFTP_ORG, {
    fetchPolicy: "network-only",
    onCompleted: () => {
      Notifier.notification({
        type: "success",
        message: "Success",
        description: `SFTP configured`,
      });

      refetchKeys();
      setIsConnectionModalOpen(false);
      setIsAddKeyModalOpen(true);
    },
    onError: () => {
      Notifier.notification({
        type: "error",
        message: "Error",
        description: `SFTP not configured.`,
      });

      setIsConnectionModalOpen(false);
    },
  });

  const [generateTemplateSftpRequest, { loading: isLinkLoading, called: generateCalled }] =
    useLazyQuery(POST_SFTP_TEMPLATE, {
      fetchPolicy: "network-only",
      onCompleted: ({ generateTemplateSftp }) =>
        generateTemplateSftp.url && fileDownloadFromURL(generateTemplateSftp.url),
      onError: () => {
        Notifier.notification({
          type: "error",
          message: "Error",
          description: `SFTP template not generated.`,
        });
      },
    });

  const sortChange = async (pagination, filter, sortOrder) => {
    if (
      !isEmpty(sortOrder) &&
      (!isEqual(sorter.columnKey, sortOrder.columnKey) || !isEqual(sorter.order, sortOrder.order))
    ) {
      setPageNumber(1);
      setSorter(sortOrder);
      sessionStorage.setItem(sortKey, JSON.stringify(sortOrder));
    }
  };

  const onSetupButtonClick = async () => {
    setIsConnectionModalOpen(true);
    configureSftp();
  };

  const onDownloadLinkClick = async () => {
    generateTemplateSftpRequest();
  };

  const onAddKeyButtonClick = () => {
    setIsAddKeyModalOpen(true);
  };

  const onCancelAddKeyModal = () => {
    setIsAddKeyModalOpen(false);
    if (!dataKeys) {
      refetchKeys();
    }
  };

  const onDeleteKeyButtonClick = (key) => {
    setDeleteKey(key);
  };

  const onOkDeleteKeyModal = () => {
    if (deleteKey) {
      deleteSftpKey({
        variables: { sshPublicKeyId: deleteKey },
      })
        .then(() => {
          Notifier.notification({
            type: "success",
            message: "Key Deleted",
            description: `An SFTP public key ID has been deleted.`,
          });
        })
        .catch(() => {
          Notifier.notification({
            type: "error",
            message: "Error",
            description: `An SFTP public key ID has not been deleted.`,
          });
          if (!dataKeys) {
            refetchKeys();
          }
        })
        .finally(() => {
          setDeleteKey(null);
        });
    }
  };

  const onCancelDeleteKeyModal = () => {
    setDeleteKey(null);

    if (!dataKeys) {
      refetchKeys();
    }
  };

  const onOkAddKeyModal = (key) => {
    updateSftpKey({
      variables: { sshPublicKey: key },
    })
      .then(() => {
        Notifier.notification({
          type: "success",
          message: "New Key Added",
          description: `An SFTP public key ID has been added.`,
        });
      })
      .catch(() => {
        Notifier.notification({
          type: "error",
          message: "Error",
          description: `An SFTP public key ID has not been added.`,
        });
        if (!dataKeys) {
          refetchKeys();
        }
      })
      .finally(() => {
        setIsAddKeyModalOpen(false);
      });
  };

  const renderLoading = () => (
    <Wrapper>
      <TitleWrapper>
        <PageTitle headingAs="h1">SFTP</PageTitle>
      </TitleWrapper>
      <LoadingDiv>
        <Spin size="large" spinning />
      </LoadingDiv>
    </Wrapper>
  );

  const renderSetup = () => (
    <Wrapper>
      <TitleWrapper>
        <PageTitle
          data-testid="sftp-setup-title"
          headingAs="h1"
          subTitle="Configure Center to send and receive data files using SFTP"
        >
          SFTP
        </PageTitle>
      </TitleWrapper>
      <ImageWrapper>
        <SftpConnectSVGImage data-testid="sftp-connect-image" />
      </ImageWrapper>
      <Button
        id="setup-sftp-btn"
        data-testid="setup-sftp-btn"
        type="primary"
        size="large"
        onClick={onSetupButtonClick}
      >
        Setup SFTP
      </Button>
    </Wrapper>
  );

  const renderLink = () => (
    <>
      In order to setup a SFTP transfer
      {isLinkLoading && generateCalled && (
        <LoadingDiv>
          <Spin size="large" spinning />
        </LoadingDiv>
      )}
      <TemplateLinkStyled onClick={onDownloadLinkClick} download disabled={isLinkLoading}>
        {isLinkLoading ? "loading file naming guidelines" : "download the file naming guidelines"}
      </TemplateLinkStyled>
      to reference the required file name format and unique identifiers. Sample files can be found
      in your SFTP location: /templates
    </>
  );
  const [isOpen, setIsOpen] = useState(false);

  const togglePanel = () => {
    setIsOpen((prev) => !prev);
  };

  const renderHeader = (label) => {
    const isExpanded = isOpen;

    return (
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        onClick={(e) => {
          e.stopPropagation(); // avoid double-toggling via AntD’s default handler
          togglePanel();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            togglePanel();
          }
        }}
      >
        {label}
      </div>
    );
  };
  const renderData = () => (
    <Wrapper>
      <HeadWrapper>
        <TitleWrapper>
          <PageTitle data-testid="sftp-data-title" headingAs="h1" subTitle={renderLink()}>
            SFTP
          </PageTitle>
        </TitleWrapper>
        <Button
          id="add-sftp-key-btn"
          data-testid="add-sftp-key-btn"
          type="primary"
          icon="plus"
          size="large"
          onClick={onAddKeyButtonClick}
        >
          Add SFTP key
        </Button>
      </HeadWrapper>

      <CollapseStyled
        bordered={false}
        expandIconPosition="left"
        activeKey={isOpen ? ["only-panel"] : []}
      >
        <Panel header={renderHeader("SFTP Configuration Info")} key="only-panel">
          <CopyableText title="SFTP server URL" text={sftpKeys?.serverUrl} />
          <CopyableText title="SFTP user name" text={sftpKeys?.userName} />
          <KeyIdsList
            title="SFTP public key IDs"
            keys={sftpKeys?.sshPublicKeyIds}
            isTruncate
            onDeleteKey={onDeleteKeyButtonClick}
          />
        </Panel>
      </CollapseStyled>
      <FilesTable
        dataSource={sftpFiles?.items || []}
        paginationParams={{
          pagination: {
            ...sftpFiles?.pagination,
            current: pageNumber,
          },
          fetchMore: getMoreItems,
          limit: SFTP_PAGE_LIMIT,
          onPageChanged: ({ currentPageNumber }) => {
            setPageNumber(currentPageNumber);
          },
        }}
        sortChange={sortChange}
        sorter={sorter}
        loading={fileLoader || customLoader}
        deleteSftpFilesRequest={deleteSftpFilesRequest}
        setLoader={setCustomLoader}
        isDeletingFiles={isDeletingFiles}
      />
    </Wrapper>
  );

  const getContent = () => {
    switch (true) {
      case loadingFiles:
        return renderLoading();
      case isNil(sftpKeys) && !loadingFiles:
        return renderSetup();
      default:
        return renderData();
    }
  };

  return (
    <>
      {getContent()}
      {isConnectionModalOpen && <ConnectionModal />}
      {isAddKeyModalOpen && (
        <AddKeyModal onOk={onOkAddKeyModal} onCancel={onCancelAddKeyModal} loading={isKeyLoading} />
      )}
      {deleteKey && (
        <DeleteKeyModal
          onOk={onOkDeleteKeyModal}
          onCancel={onCancelDeleteKeyModal}
          loading={isKeyDeleteLoading}
        />
      )}
    </>
  );
};

export default memo(SftpPage, arePropsEqual);
