import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait, waitFor, within } from "@testing-library/react";
import { createMemoryHistory } from "history";
import moment from "moment-timezone";
import { Router } from "react-router-dom";

import { Notifier } from "@core/ui-legacy";

import SftpPage from "..";
import { cache as mockCache } from "../../../App";
import { UPDATE_SFTP_KEY } from "../../../services/graphql/mutations";
import {
  CONFIGURE_SFTP_ORG,
  GET_SFTP_FILES,
  GET_SFTP_KEYS,
} from "../../../services/graphql/queries";
import localResolvers from "../../../services/graphql/resolvers";

const getSuccessMock = [
  {
    request: {
      query: GET_SFTP_FILES,
    },
    result: {
      data: {
        sftpFiles: {
          items: [],
          pagination: {
            next: null,
            offset: null,
            pages: 0,
            previousOffset: null,
            totalItems: 0,
            __typename: "Pagination",
          },
          __typename: "SftpFiles",
        },
      },
    },
  },
  {
    request: {
      query: GET_SFTP_FILES,
      variables: {
        limit: 50,
        order: "descend",
        sortby: "date",
      },
    },
    result: {
      data: {
        sftpFiles: {
          items: [],
          pagination: {
            next: null,
            offset: null,
            pages: 0,
            previousOffset: null,
            totalItems: 0,
            __typename: "Pagination",
          },
          __typename: "SftpFiles",
        },
      },
    },
  },
  {
    request: {
      query: GET_SFTP_KEYS,
    },
    result: {
      data: {
        sftpKeys: {
          userName: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
          serverUrl: "stage-sftp.app-center.com",
          sshPublicKeyIds: [],
          __typename: "SftpKeys",
        },
      },
    },
  },
  {
    request: {
      query: CONFIGURE_SFTP_ORG,
    },
    result: {
      data: {
        configureSftp: {
          message: "success",
          __typename: "SftpMessage",
        },
      },
    },
  },
  {
    request: {
      query: UPDATE_SFTP_KEY,
      variables: { sshPublicKey: "ssh-rsa test key" },
    },
    result: {
      data: {
        updateSftpKey: {
          sshPublicKey: "ssh-rsa test key",
          __typename: "SshPublicKey",
        },
      },
    },
  },
  {
    request: {
      query: GET_SFTP_KEYS,
    },
    result: {
      data: {
        sftpKeys: {
          userName: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
          serverUrl: "stage-sftp.app-center.com",
          sshPublicKeyIds: ["ssh-rsa test key"],
          __typename: "SftpKeys",
        },
      },
    },
  },
];

const getSuccessSftpDataWithKeyMock = [
  {
    request: {
      query: GET_SFTP_FILES,
      variables: {
        limit: 50,
        order: "descend",
        sortby: "date",
      },
    },
    result: {
      data: {
        sftpFiles: {
          items: [],
          pagination: {
            next: null,
            offset: null,
            pages: 0,
            previousOffset: null,
            totalItems: 0,
            __typename: "Pagination",
          },
          __typename: "SftpFiles",
        },
      },
    },
  },
  {
    request: {
      query: GET_SFTP_KEYS,
    },
    result: {
      data: {
        sftpKeys: {
          userName: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
          serverUrl: "stage-sftp.app-center.com",
          sshPublicKeyIds: ["key-3806004e2b3b4c818"],
          __typename: "SftpKeys",
        },
      },
    },
  },
];

const getSuccessSftpDataWithListItemsMock = [
  {
    request: {
      query: GET_SFTP_FILES,
      variables: {
        limit: 50,
        order: "descend",
        sortby: "date",
      },
    },
    result: {
      data: {
        sftpFiles: {
          items: [
            {
              ID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
              date: "2022-02-08T00:41:37.000Z",
              fileName: "0e1dd14a-2e3c-4d9d-a192-69390b5b19ad-2022-02-07T22:54:59.541Z.csv",
              type: "Custom",
              status: "Success",
              originalFilePath:
                "1dde52a2-2c26-49a0-bf81-09d6aa541f12/processed/0e1dd14a-2e3c-4d9d-a192-69390b5b19ad-2022-02-07T22:54:59.541Z.csv",
              errorFilePath: null,
              hasError: false,
              __typename: "SftpItems",
              importLogicType: "Append",
            },
            {
              ID: "1dde52a2-2c26-49a0-bf81-09d6aa541f13",
              date: "2022-02-09T19:16:59.000Z",
              fileName: "users-2022-02-05T00:14:32.221Z.csv",
              type: "Users",
              status: "Errors found",
              originalFilePath:
                "1dde52a2-2c26-49a0-bf81-09d6aa541f13/processed/users-2022-02-05T00:14:32.221Z.csv",
              errorFilePath:
                "1dde52a2-2c26-49a0-bf81-09d6aa541f13/failed/users-2022-02-05T00:14:32.221Z.error.csv",
              hasError: true,
              __typename: "SftpItems",
              importLogicType: "Append",
            },
            {
              ID: "1dde52a2-2c26-49a0-bf81-09d6aa541f14",
              date: "2022-02-09T20:26:21.000Z",
              fileName: "unknown-2022-02-09T20:26:14.777Z.csv",
              type: "Unknown",
              status: "Unknown type",
              originalFilePath:
                "1dde52a2-2c26-49a0-bf81-09d6aa541f14/failed/unknown-2022-02-09T20:26:14.777Z.csv",
              errorFilePath: null,
              hasError: false,
              __typename: "SftpItems",
              importLogicType: "Deactivate & Append",
            },
          ],
          pagination: {
            next: null,
            offset: null,
            pages: 1,
            previousOffset: null,
            totalItems: 3,
            __typename: "Pagination",
          },
          __typename: "SftpFiles",
        },
        deleteSftpFiles: {
          message: "Files deleted successfully",
          __typename: "SftpMessage",
        },
      },
    },
  },
  {
    request: {
      query: GET_SFTP_KEYS,
    },
    result: {
      data: {
        sftpKeys: {
          userName: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
          serverUrl: "stage-sftp.app-center.com",
          sshPublicKeyIds: ["key-3806004e2b3b4c818"],
          __typename: "SftpKeys",
        },
      },
    },
  },
];

const getFailureSftpDataMock = [
  {
    request: {
      query: GET_SFTP_KEYS,
    },
    result: {
      data: { sftpKeys: null },
    },
  },
];

const getSuccessConfigureSftpMock = [
  {
    request: {
      query: CONFIGURE_SFTP_ORG,
    },
    result: {
      data: {
        configureSftp: {
          message: "success",
          __typename: "SftpMessage",
        },
      },
    },
  },
  {
    request: {
      query: GET_SFTP_KEYS,
    },
    result: {
      data: {
        sftpKeys: {
          userName: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
          serverUrl: "stage-sftp.app-center.com",
          sshPublicKeyIds: ["key-3806004e2b3b4c818"],
          __typename: "SftpKeys",
        },
      },
    },
  },
];

const getDate = (date) => moment(date).format("MMM DD, YYYY hh:mm");

const TestComponent = ({ mocks, history, ...rest }) => (
  <Router history={history}>
    <MockedProvider
      cache={mockCache}
      mocks={mocks}
      resolvers={localResolvers.resolvers}
      addTypename
    >
      <SftpPage {...rest} />
    </MockedProvider>
    <Notifier />
  </Router>
);

describe("sftp page component", () => {
  beforeEach(async () => {
    await mockCache.reset();
  });

  it("should redirect to configure sftp page", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText, getByTestId } = render(
      <TestComponent
        history={history}
        mocks={[...getFailureSftpDataMock, ...getSuccessConfigureSftpMock]}
      />,
    );

    expect(await findByText("SFTP")).toBeInTheDocument();
    expect(
      await findByText("Configure Center to send and receive data files using SFTP"),
    ).toBeInTheDocument();
    expect(getByTestId("setup-sftp-btn")).toBeInTheDocument();
    expect(getByTestId("sftp-connect-image")).toBeInTheDocument();
  });

  it("should show connection modal and configured sftp", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText, getByTestId } = render(
      <TestComponent
        history={history}
        mocks={[...getFailureSftpDataMock, ...getSuccessConfigureSftpMock]}
      />,
    );
    await wait();

    const setupBtn = getByTestId("setup-sftp-btn");
    expect(setupBtn).toBeInTheDocument();
    fireEvent.click(setupBtn);

    const connectionModal = await findByText("Center is configuring SFTP for your organization...");
    expect(connectionModal).not.toBeInTheDocument();

    const notifier = await findByText(/success/i);
    expect(notifier).toBeInTheDocument();
  });

  it("should show header", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText } = render(<TestComponent history={history} mocks={getSuccessMock} />);
    await wait();

    expect(await findByText("SFTP")).toBeInTheDocument();
    expect(
      await findByText("In order to setup a SFTP transfer", { exact: false }),
    ).toBeInTheDocument();
    expect(await findByText("download the file naming guidelines")).toBeInTheDocument();
    expect(
      await findByText(
        "to reference the required file name format and unique identifiers. Sample files can be found in your SFTP location: /templates",
        { exact: false },
      ),
    ).toBeInTheDocument();
  });

  it("should show base sftp data", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText } = render(<TestComponent history={history} mocks={getSuccessMock} />);
    await wait();

    const showSftpInfo = await findByText("SFTP Configuration Info");
    fireEvent.click(showSftpInfo);

    expect(await findByText("SFTP server URL")).toBeInTheDocument();
    expect(await findByText("stage-sftp.app-center.com")).toBeInTheDocument();

    expect(await findByText("SFTP user name")).toBeInTheDocument();
    expect(await findByText("1dde52a2-2c26-49a0-bf81-09d6aa541f12")).toBeInTheDocument();

    expect(await findByText("SFTP public key IDs")).toBeInTheDocument();
  });

  it("should show message", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { getByTestId } = render(<TestComponent history={history} mocks={getSuccessMock} />);
    await wait();

    const addKeyBtn = getByTestId("add-sftp-key-btn");
    expect(addKeyBtn).toBeInTheDocument();

    expect(getByTestId("sftp-table")).toBeInTheDocument();
  });

  it("should show and hide modal add key on skip button click", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText, getByTestId } = render(
      <TestComponent history={history} mocks={getSuccessMock} />,
    );
    await wait();

    const addKeyBtn = getByTestId("add-sftp-key-btn");
    expect(addKeyBtn).toBeInTheDocument();
    fireEvent.click(addKeyBtn);

    const addKeySkipModal = await findByText(
      "Enter your public authentication key to initiate connection. Your administrator of the server where SFTP transfers occur should have access to this key.",
    );
    expect(
      await findByText("Only RSA keys with 2048 and 4096 bit encryption are accepted."),
    ).toBeInTheDocument();
    expect(await findByText("Currently DSA and ECDSA keys are not accepted.")).toBeInTheDocument();
    expect(addKeySkipModal).toBeInTheDocument();

    const skipBtn = within(addKeySkipModal.parentNode.parentNode).getByTestId(
      "sftp-modal-skip-btn",
    );
    expect(skipBtn).toBeInTheDocument();
    fireEvent.click(skipBtn);
    expect(addKeySkipModal).not.toBeInTheDocument();
  });

  it("should invalid sftp key must not be added", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText, getByTestId } = render(
      <TestComponent history={history} mocks={getSuccessMock} />,
    );
    await wait();

    const addKeyBtn = getByTestId("add-sftp-key-btn");
    expect(addKeyBtn).toBeInTheDocument();
    fireEvent.click(addKeyBtn);

    const addInvalidKeyModal = await findByText(
      "Enter your public authentication key to initiate connection. Your administrator of the server where SFTP transfers occur should have access to this key.",
    );
    expect(addInvalidKeyModal).toBeInTheDocument();
    const nextBtn = within(addInvalidKeyModal.parentNode.parentNode).getByTestId(
      "sftp-modal-next-btn",
    );
    expect(nextBtn).toBeInTheDocument();

    const newSshRsaKey = "qwerty";
    const newSftpKeyField = within(addInvalidKeyModal.parentNode.parentNode).getByTestId(
      "new-sftp-key-input",
    );
    expect(newSftpKeyField).toBeInTheDocument();
    fireEvent.focus(newSftpKeyField);
    fireEvent.change(newSftpKeyField, {
      target: { value: newSshRsaKey },
    });
    fireEvent.blur(newSftpKeyField);
    expect(newSftpKeyField.value).toBe(newSshRsaKey);

    fireEvent.click(nextBtn);
    expect(addInvalidKeyModal).toBeInTheDocument();

    const notifier = await findByText(/error/i);
    expect(notifier).toBeInTheDocument();
    expect(addInvalidKeyModal).not.toBeInTheDocument();
  });

  it("should valid sftp key must be added", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText, getByTestId } = render(
      <TestComponent history={history} mocks={getSuccessMock} />,
    );
    await wait();

    const addKeyBtn = getByTestId("add-sftp-key-btn");
    expect(addKeyBtn).toBeInTheDocument();
    fireEvent.click(addKeyBtn);

    const addValidKeyModal = await findByText(
      "Enter your public authentication key to initiate connection. Your administrator of the server where SFTP transfers occur should have access to this key.",
    );
    expect(addValidKeyModal).toBeInTheDocument();
    const nextBtn = within(addValidKeyModal.parentNode.parentNode).getByTestId(
      "sftp-modal-next-btn",
    );
    expect(nextBtn).toBeInTheDocument();

    const newSshRsaKey = "ssh-rsa test key";
    const newSftpKeyField = within(addValidKeyModal.parentNode.parentNode).getByTestId(
      "new-sftp-key-input",
    );
    expect(newSftpKeyField).toBeInTheDocument();
    fireEvent.focus(newSftpKeyField);
    fireEvent.change(newSftpKeyField, {
      target: { value: newSshRsaKey },
    });
    fireEvent.blur(newSftpKeyField);
    expect(newSftpKeyField.value).toBe(newSshRsaKey);

    fireEvent.click(nextBtn);
    expect(addValidKeyModal).toBeInTheDocument();

    const notifier = await findByText(/success/i);
    expect(notifier).toBeInTheDocument();
    expect(addValidKeyModal).not.toBeInTheDocument();
  });

  it("should show another message in table", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText } = render(
      <TestComponent history={history} mocks={getSuccessSftpDataWithKeyMock} />,
    );
    await wait();

    const showSftpInfo = await findByText("SFTP Configuration Info");
    fireEvent.click(showSftpInfo);

    expect(await findByText("key-3806004e2b3b4c818")).toBeInTheDocument();
    expect(
      await findByText("SFTP is configured and ready to receive your first file transfer"),
    ).toBeInTheDocument();
  });

  it("should delete selected ketId", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText, getByTestId } = render(
      <TestComponent history={history} mocks={getSuccessSftpDataWithKeyMock} />,
    );
    await wait();

    const showSftpInfo = await findByText("SFTP Configuration Info");
    fireEvent.click(showSftpInfo);

    const deleteKeyBtn = getByTestId("key-3806004e2b3b4c818");
    expect(deleteKeyBtn).toBeInTheDocument();
    fireEvent.click(deleteKeyBtn);

    const deleteKeyModal = await findByText(
      "This key will no longer be used to authenticate access to this SFTP site. However this key can be re-added at any time.",
    );
    expect(deleteKeyModal).toBeInTheDocument();
    const nextBtn = within(deleteKeyModal.parentNode.parentNode).getByTestId("sftp-modal-next-btn");
    expect(nextBtn).toBeInTheDocument();

    fireEvent.click(nextBtn);
    expect(deleteKeyModal).toBeInTheDocument();

    const notifier = await findByText(/success/i);
    expect(notifier).toBeInTheDocument();
    expect(deleteKeyModal).not.toBeInTheDocument();
  });

  it("should show table with items", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText, findByTestId, queryAllByText } = render(
      <TestComponent history={history} mocks={getSuccessSftpDataWithListItemsMock} />,
    );

    // Check file kept message
    expect(await findByText("Files will be kept for 90 days")).toBeInTheDocument();

    // Check table headers
    expect(await findByText("Date Received")).toBeInTheDocument();
    expect(await findByText("File Name")).toBeInTheDocument();
    expect(await findByText("Type")).toBeInTheDocument();
    expect(await findByText("Import Logic")).toBeInTheDocument();
    expect(await findByText("File Status")).toBeInTheDocument();

    // Check file date
    expect(await findByText(getDate("2022-02-08T00:41:37.000Z"))).toBeInTheDocument();
    expect(await findByText(getDate("2022-02-09T19:16:59.000Z"))).toBeInTheDocument();
    expect(await findByText(getDate("2022-02-09T20:26:21.000Z"))).toBeInTheDocument();

    // Check file name
    expect(
      await findByText("0e1dd14a-2e3c-4d9d-a192-69390b5b19ad-2022-02-07T22:54:59.541Z"),
    ).toBeInTheDocument();
    expect(await findByText("users-2022-02-05T00:14:32.221Z")).toBeInTheDocument();
    expect(await findByText("unknown-2022-02-09T20:26:14.777Z")).toBeInTheDocument();

    // Check file type
    expect(await findByText("Custom")).toBeInTheDocument();
    expect(await findByText("Users")).toBeInTheDocument();
    expect(await findByText("Unknown")).toBeInTheDocument();

    // Check file status
    expect(queryAllByText("Success")).toHaveLength(2);
    expect(await findByText("Errors found")).toBeInTheDocument();
    expect(await findByText("Unknown type")).toBeInTheDocument();

    const { ID } = getSuccessSftpDataWithListItemsMock[0].result.data.sftpFiles.items[1];
    // Check buttons
    const actionsButton = await findByTestId(`sftp-actions-${ID}`);
    fireEvent.click(actionsButton);

    expect(await findByText("Download file")).toBeInTheDocument();
    expect(await findByText("Download error file")).toBeInTheDocument();
    expect(await findByText("Delete")).toBeInTheDocument();
  });

  it("check unknown type modal", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText } = render(
      <TestComponent history={history} mocks={getSuccessSftpDataWithListItemsMock} />,
    );

    const unknownTypeButton = await findByText("Unknown type");
    fireEvent.click(unknownTypeButton);

    const unknownTypeModal = await findByText("Unknown file type");
    expect(unknownTypeModal).toBeInTheDocument();
    expect(
      await findByText("To troubleshoot an unknown file type try these steps:"),
    ).toBeInTheDocument();
    expect(await findByText("Download the file")).toBeInTheDocument();
    expect(await findByText("Determine the file type")).toBeInTheDocument();
    expect(
      await findByText("Navigate to the app page where the data can be manually uploaded."),
    ).toBeInTheDocument();

    const closeModalButton = within(unknownTypeModal.parentNode.parentNode).getByTestId(
      "unknown-type-modal-close-btn",
    );

    expect(closeModalButton).toBeInTheDocument();
    fireEvent.click(closeModalButton);
    expect(unknownTypeModal).not.toBeInTheDocument();
  });

  it("check delete file modal", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const { findByText, findByTestId } = render(
      <TestComponent history={history} mocks={getSuccessSftpDataWithListItemsMock} />,
    );
    await wait();

    const { ID } = getSuccessSftpDataWithListItemsMock[0].result.data.sftpFiles.items[0];

    const actionsButton = await findByTestId(`sftp-actions-${ID}`);
    fireEvent.click(actionsButton);

    expect(await findByText("Download file")).toBeInTheDocument();
    expect(await findByText("Delete")).toBeInTheDocument();

    fireEvent.click(actionsButton);

    const deleteFileButton = await findByText("Delete");
    expect(deleteFileButton).toBeInTheDocument();

    fireEvent.click(deleteFileButton);

    const deleteFileModal = await findByText("Are you sure that you want to delete this file?");
    expect(deleteFileModal).toBeInTheDocument();
    expect(
      await findByText(
        "Deleting this file will remove the error file as well. However the file can be resubmitted for processing at any time.",
      ),
    ).toBeInTheDocument();

    const closeModalButton = within(deleteFileModal.parentNode.parentNode).getByTestId(
      "sftp-delete-file-modal-cancel-btn",
    );
    expect(closeModalButton).toBeInTheDocument();

    fireEvent.click(closeModalButton);
    await waitFor(async () => {
      expect(deleteFileModal).not.toBeInTheDocument();
    });
  });

  it("check confirm delete file", async () => {
    const history = createMemoryHistory();
    jest.spyOn(history, "push");

    const DELETE_MODAL_TEXT = "Are you sure that you want to delete this file?";

    const { findByText, findByTestId, queryByText, getAllByText } = render(
      <TestComponent history={history} mocks={getSuccessSftpDataWithListItemsMock} />,
    );
    await waitFor(async () => {
      const { ID } = getSuccessSftpDataWithListItemsMock[0].result.data.sftpFiles.items[0];
      // Check buttons
      const actionsButton = await findByTestId(`sftp-actions-${ID}`);
      fireEvent.click(actionsButton);

      const deleteFileButton = await findByText("Delete");
      expect(deleteFileButton).toBeInTheDocument();
      fireEvent.click(deleteFileButton);

      const deleteFileModal = await findByText(DELETE_MODAL_TEXT);
      expect(deleteFileModal).toBeInTheDocument();
      expect(
        await findByText(
          "Deleting this file will remove the error file as well. However the file can be resubmitted for processing at any time.",
        ),
      ).toBeInTheDocument();

      const confirmModalButton = within(deleteFileModal.parentNode.parentNode).getByTestId(
        "sftp-delete-file-modal-confirm-btn",
      );
      expect(confirmModalButton).toBeInTheDocument();
      fireEvent.click(confirmModalButton);
    });
    await waitFor(() => {
      expect(queryByText(DELETE_MODAL_TEXT)).not.toBeInTheDocument();
    });
    await waitFor(() => {
      const notifier = getAllByText(/success/i);
      expect(notifier).toHaveLength(2);
    });
  });
});
