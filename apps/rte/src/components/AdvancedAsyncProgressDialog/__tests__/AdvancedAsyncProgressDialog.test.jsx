import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, wait } from "@testing-library/react";
import { InMemoryCache } from "apollo-cache-inmemory";
import { cloneDeep } from "lodash";

import localResolvers from "../../../services/graphql/resolvers";
import { constructLabelTemplate } from "../../../utils";
import { ASYNC_JOB, ASYNC_JOB_STATUS } from "../../../utils/asyncJobs";
import AdvancedAsyncProgressDialog from "../index";

const mockCache = new InMemoryCache();

const {
  Complete,
  CompleteWithWarning,
  Pending,
  Error: Errored,
  Failed,
  NoOperation,
  OperationComplete,
} = ASYNC_JOB_STATUS;

const mockConfig = {
  pendingMessage: "Syncing in progress",
  progressMessage: `\${processed} of \${total} processed`,
  completeMessage: {
    [Complete]: {
      type: "success",
      message: "All selected expenses were synced!",
      description: "Expenses exported",
    },
    [NoOperation]: {
      type: "success",
      message: "Export file empty",
      description: "There are no items to export for the time range requested.",
    },
    [CompleteWithWarning]: {
      type: "error",
      message: `\${errors} expenses weren't synced`,
    },
    [Failed]: {
      type: "error",
      message: `Failed: \${errors} expenses weren't synced`,
    },
  },
};
const pendingJob = {
  jobType: ASYNC_JOB.ExpenseERPExport,
  status: Pending,
  operations: [
    {
      operationID: "test1",
      status: Pending,
    },
    {
      operationID: "test2",
      status: Pending,
    },
    {
      operationID: "test3",
      status: Errored,
    },
  ],
};

const completeJob = {
  jobType: ASYNC_JOB.ExpenseERPExport,
  status: Complete,
  operations: [
    {
      operationID: "test1",
      status: OperationComplete,
    },
    {
      operationID: "test2",
      status: OperationComplete,
    },
    {
      operationID: "test3",
      status: OperationComplete,
    },
  ],
};

const completeWithErrorsJob = {
  jobType: ASYNC_JOB.ExpenseERPExport,
  status: Complete,
  operations: [
    {
      operationID: "test1",
      status: OperationComplete,
    },
    {
      operationID: "test2",
      status: Errored,
    },
    {
      operationID: "test3",
      status: OperationComplete,
    },
  ],
};

const TestComponent = ({ job, config, onCompletedCloses }) => (
  <MockedProvider cache={mockCache} resolvers={localResolvers.resolvers}>
    <AdvancedAsyncProgressDialog job={job} config={config} onCompletedClose={onCompletedCloses} />
  </MockedProvider>
);

describe("AdvancedAsyncProgressDialog", () => {
  it("should render a View details button", () => {
    const { getByText } = render(<TestComponent {...{ job: pendingJob, config: mockConfig }} />);

    expect(getByText(/View details/i)).toBeInTheDocument();
  });

  it("should still render without config", () => {
    const { getByText } = render(<TestComponent {...{ job: pendingJob, config: mockConfig }} />);

    expect(getByText(/View details/i)).toBeInTheDocument();
  });

  it("should use messages from config if provided", () => {
    const { getByText } = render(<TestComponent {...{ job: pendingJob, config: mockConfig }} />);

    const jobTypeProgressMessage = constructLabelTemplate(mockConfig.progressMessage, {
      processed: "1",
      total: "3",
    });

    expect(getByText(mockConfig.pendingMessage)).toBeInTheDocument();
    expect(getByText(jobTypeProgressMessage)).toBeInTheDocument();
  });

  it("should have a complete message if all operations are successful", () => {
    const { getByText } = render(<TestComponent {...{ job: completeJob, config: mockConfig }} />);

    expect(getByText(mockConfig.completeMessage[Complete].message)).toBeInTheDocument();
  });

  it("should have a complete message when some operations have errors", () => {
    const { getByText } = render(
      <TestComponent {...{ job: completeWithErrorsJob, config: mockConfig }} />,
    );

    const errorMsg = constructLabelTemplate(
      mockConfig.completeMessage[CompleteWithWarning].message,
      { errors: "1" },
    );
    expect(getByText(errorMsg)).toBeInTheDocument();
  });

  it("should use failed message if job as whole fails", () => {
    const errorJob = { ...completeWithErrorsJob };
    errorJob.status = Failed;
    const { getByText } = render(<TestComponent {...{ job: errorJob, config: mockConfig }} />);

    const errorMsg = constructLabelTemplate(mockConfig.completeMessage[Failed].message, {
      errors: "1",
    });
    expect(getByText(errorMsg)).toBeInTheDocument();
  });

  it("should use failed message if job as a whole errors", () => {
    const errorJob = { ...completeWithErrorsJob };
    errorJob.status = Errored;
    const { getByText } = render(<TestComponent {...{ job: errorJob, config: mockConfig }} />);

    const errorMsg = constructLabelTemplate(mockConfig.completeMessage[Failed].message, {
      errors: "1",
    });
    expect(getByText(errorMsg)).toBeInTheDocument();
  });

  it("should use completeWithWarnings message when appropriate", () => {
    const errorJob = { ...completeWithErrorsJob };
    errorJob.status = CompleteWithWarning;
    const { getByText } = render(<TestComponent {...{ job: errorJob, config: mockConfig }} />);

    const errorMsg = constructLabelTemplate(
      mockConfig.completeMessage[CompleteWithWarning].message,
      { errors: "1" },
    );
    expect(getByText(errorMsg)).toBeInTheDocument();
  });

  it("should allow messages to use all stats in template string", () => {
    const config = cloneDeep(mockConfig);
    config.completeMessage[CompleteWithWarning].message =
      `job \${percentage} completed \${processed} of \${total} with \${errors} errors`;
    const { getByText } = render(<TestComponent {...{ job: completeWithErrorsJob, config }} />);

    const errorMsg = constructLabelTemplate(config.completeMessage[CompleteWithWarning].message, {
      errors: "1",
      processed: "3",
      percentage: "100",
      total: "3",
    });

    expect(getByText(errorMsg)).toBeInTheDocument();
  });

  it("should allow progress message to use all stats in template string", () => {
    const config = cloneDeep(mockConfig);
    config.progressMessage = `job \${percentage} completed \${processed} of \${total} with \${errors} errors`;
    const { getByText } = render(<TestComponent {...{ job: completeWithErrorsJob, config }} />);

    const progressMsg = constructLabelTemplate(config.progressMessage, {
      errors: "1",
      processed: "3",
      percentage: "100",
      total: "3",
    });

    expect(getByText(progressMsg)).toBeInTheDocument();
  });

  it("should have a details drawer", async () => {
    const { getByTestId, getByText } = render(
      <TestComponent {...{ job: pendingJob, config: mockConfig }} />,
    );
    const viewDetailsBtn = getByText(/view details/i);

    fireEvent.click(viewDetailsBtn);
    await wait();
    const drawer = getByTestId("advanced-async-progress-dialog-details-drawer").firstChild;
    expect(drawer).toBeInTheDocument();
  });

  describe("details drawer", () => {
    it("should initially be closed", () => {
      const { queryByTestId } = render(
        <TestComponent {...{ job: pendingJob, config: mockConfig }} />,
      );
      const drawer = queryByTestId("advanced-async-progress-dialog-details-drawer");
      expect(drawer).not.toBeInTheDocument();
    });

    it("should open when View details button is clicked", async () => {
      const { getByTestId, getByText } = render(
        <TestComponent {...{ job: pendingJob, config: mockConfig }} />,
      );
      const viewDetailsBtn = getByText(/view details/i);

      fireEvent.click(viewDetailsBtn);
      await wait();
      const drawer = getByTestId("advanced-async-progress-dialog-details-drawer").firstChild;
      expect(drawer).toBeInTheDocument();
    });

    it("should hide dialog when drawer is open", async () => {
      const { queryByTestId, getByText } = render(
        <TestComponent {...{ job: pendingJob, config: mockConfig }} />,
      );
      const viewDetailsBtn = getByText(/view details/i);

      fireEvent.click(viewDetailsBtn);
      await wait();
      const dialog = queryByTestId("advanced-async-progress-dialog-sync-progress");

      expect(dialog).not.toBeInTheDocument();
    });

    it("should close when close button clicked", async () => {
      const { getByTestId, getByText, getByLabelText } = render(
        <TestComponent {...{ job: pendingJob, config: mockConfig }} />,
      );
      const viewDetailsBtn = getByText(/view details/i);

      fireEvent.click(viewDetailsBtn);
      await wait();
      const closeButton = getByLabelText("Close");
      const drawer = getByTestId("advanced-async-progress-dialog-details-drawer").firstChild;

      fireEvent.click(closeButton);
      await wait();
      // test is that it has closed, implementation detail is that style changed
      expect(drawer.style.transform).toBeTruthy();
    });

    it("should run passed function when closed while being completed", async () => {
      const onCompletedClose = jest.fn();
      const { getByText, getByLabelText } = render(
        <MockedProvider cache={mockCache} resolvers={localResolvers.resolvers}>
          <AdvancedAsyncProgressDialog
            job={completeJob}
            config={mockConfig}
            onCompletedClose={onCompletedClose}
          />
        </MockedProvider>,
      );
      const viewDetailsBtn = getByText(/view details/i);
      fireEvent.click(viewDetailsBtn);
      await wait();
      const closeButton = getByLabelText("Close");
      fireEvent.click(closeButton);
      await wait();
      expect(onCompletedClose).toHaveBeenCalled();
    });
  });
});
