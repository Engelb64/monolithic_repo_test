import styled from "styled-components";

import { Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import {
  COST_CENTERS,
  EXPENSE_FIELDS_EDIT,
  EXPENSE_FIELDS_MAPPING_CONFIGURATION,
  EXPENSE_TYPES,
  USERS,
} from "../../utils/routes";

const SpinStyled = styled(Spin)`
  width: 1rem;
  height: 1rem;

  span {
    font-size: 0.65rem !important;
    margin-bottom: 0.375rem !important;

    i {
      width: 0.3125rem !important;
      height: 0.3125rem !important;
    }
  }
`;

const TemplateLinkStyled = styled.a`
  color: ${Colors.link_blue};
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

const getImportListItemsText = (fieldName, isDownloadingFile) => ({
  title: `Import ${fieldName} list`,
  subTitle: (_, func) => (
    <>
      You can download the list items file{" "}
      {isDownloadingFile ? <SpinStyled size="small" spinning /> : null}
      <TemplateLinkStyled
        download
        style={{
          color: Colors.link_blue,
        }}
        onClick={func}
        disabled={isDownloadingFile}
      >
        here
      </TemplateLinkStyled>
      . To add new list items, enter them as a new rows in the bottom of the CSV file. When you are
      done, upload the file to import.
    </>
  ),
  importBtn: `Import List Items`,
  deactivateCheckbox: "Deactivate list items not included in the file",
  deactivateVisibilityRulesCheckbox: "Delete visibility rules not included in the file",
  fileName: `${fieldName.split(" ").join("_")}_items.csv`,
  downloadErrBtn: `Download error file`,
  errorStatus:
    "No errors were found with uploaded file. Click import to finalize and create new list items.",
  errorDownloading: {
    message: "Download filed items file",
    description: "Error while downloading file.",
  },
  errorImporting: {
    message: `Import ${fieldName} list`,
    description: (href) => (
      <>
        Errors were found during the import process. You can download the errors file{" "}
        <a
          download
          style={{
            color: Colors.link_blue,
          }}
          href={href}
        >
          here
        </a>
        . After you correct the errors, you can re-import the corrected file.
      </>
    ),
  },
  exportSubTitle: () => (
    <>Download a CSV file with a list of all the existing items in this list field.</>
  ),
  exportTitle: "Download list",
});

const getImportMappingRulesText = (fieldName) => ({
  title: `Import ${fieldName} mapping rules`,
  subTitle: () => (
    <>
      You can download the mapping rules file from the link below. To add new mapping rules, enter
      them as a new rows in the CSV file. When you are done, upload the file to import.
    </>
  ),
  downloadBtn: `Download ${fieldName} mapping rules`,
  downloadErrBtn: `Download error file`,
  importBtn: `Import Mapping Rules`,
  deactivateCheckbox: "Deactivate mapping rules not in the file",
  fileName: `${fieldName.split(" ").join("_")}_mapping_rules.csv`,
  errorStatus:
    "No errors were found with uploaded file. Click import to finalize and create new mapping rules.",
  errorDownloading: {
    message: "Download mapping rules failed",
    description: (href) => (
      <>
        Errors were found during the validation process. You can download the error file{" "}
        <a
          download
          style={{
            color: Colors.link_blue,
          }}
          href={href}
        >
          here
        </a>
        . After you correct the errors, you can re-import the corrected file.
      </>
    ),
  },
});

// Users and cost-centers text refactoring
const getImportUsersText = (fieldName, isDownloadingFile) => ({
  title: `Import ${fieldName}`,
  subTitle: (_, func) => (
    <>
      You can download the users file{" "}
      {isDownloadingFile ? <SpinStyled size="small" spinning /> : null}
      <TemplateLinkStyled
        download
        style={{
          color: Colors.link_blue,
        }}
        onClick={func}
        disabled={isDownloadingFile}
      >
        here
      </TemplateLinkStyled>
      . To add new users, enter them as new rows in the CSV file. When you are done, upload the file
      to import it.
    </>
  ),
  downloadBtn: null,
  downloadErrBtn: `Download error file`,
  importBtn: `Import Users`,
  deactivateCheckbox: "Deactivate users not in the file",
  fileName: `${fieldName.replace(" ", "_")}_file.csv`,
  errorStatus:
    "No errors were found with uploaded file. Click import to finalize and create new users.",
  errorDownloading: {
    message: "Download the users file",
    description: (href) => (
      <>
        Errors were found during the validation process. You can download the error file{" "}
        <a
          download
          style={{
            color: Colors.link_blue,
          }}
          href={href}
        >
          here
        </a>
        . After you correct the errors, you can re-import the corrected file.
      </>
    ),
  },
});

const getImportCostCentersText = (fieldName, isDownloadingFile) => ({
  title: `Import ${fieldName}`,
  subTitle: (_, func) => (
    <>
      You can download the cost centers file{" "}
      {isDownloadingFile ? <SpinStyled size="small" spinning /> : null}
      <TemplateLinkStyled
        download
        style={{
          color: Colors.link_blue,
        }}
        onClick={func}
        disabled={isDownloadingFile}
      >
        here
      </TemplateLinkStyled>
      . To add new cost centers, enter them as a new rows in the bottom of the CSV file. When you
      are done, upload the file to import.
    </>
  ),
  downloadBtn: null,
  downloadErrBtn: `Download error file`,
  importBtn: `Import Cost Centers`,
  deactivateCheckbox: "Deactivate cost centers not in the file",
  fileName: "Cost_centers.csv",
  errorStatus:
    "No errors were found with uploaded file. Click import to finalize and create new cost centers.",
  errorDownloading: {
    message: "Download cost centers file",
    description: (href) => (
      <>
        Errors were found during the validation process. You can download the error file{" "}
        <a
          download
          style={{
            color: Colors.link_blue,
          }}
          href={href}
        >
          here
        </a>
        . After you correct the errors, you can re-import the corrected file.
      </>
    ),
  },
  errorImporting: {
    message: "Import cost centers",
    description: (href) => (
      <>
        Errors were found during the import process. You can download the errors file{" "}
        <a
          download
          style={{
            color: Colors.link_blue,
          }}
          href={href}
        >
          here
        </a>
        . After you correct the errors, you can re-import the corrected file.
      </>
    ),
  },
});

const getImportExpenseTypesText = (isDownloadingFile) => ({
  title: "Import Expense Types",
  subTitle: (_, func) => (
    <>
      You can download the expense types file{" "}
      {isDownloadingFile ? <SpinStyled size="small" spinning /> : null}
      <TemplateLinkStyled
        download
        style={{
          color: Colors.link_blue,
        }}
        onClick={func}
        disabled={isDownloadingFile}
      >
        here
      </TemplateLinkStyled>
      . To add new expense types, enter them as new rows in the CSV file. When you are done, upload
      the file to import it.
    </>
  ),
  importBtn: `Import Expense Types`,
  downloadBtn: null,
  deactivateCheckbox: "Deactivate items not in the file",
  downloadErrBtn: `Download error file`,
  errorStatus:
    "No errors were found with uploaded file. Click import to finalize and create new expense types.",
  errorDownloading: {
    message: "Download filed items file",
    description: "Error while downloading file.",
  },
  errorImporting: {
    message: "Import expense types",
    description: (href) => (
      <>
        Errors were found during the import process. You can download the errors file{" "}
        <a
          download
          style={{
            color: Colors.link_blue,
          }}
          href={href}
        >
          here
        </a>
        . After you correct the errors, you can re-import the corrected file.
      </>
    ),
  },
  fileName: "Expense_Types.csv",
});

export const getFlowText = (fieldName, matchPath, isDownloadingFile) => {
  if (fieldName) {
    switch (matchPath) {
      case EXPENSE_FIELDS_EDIT:
        return getImportListItemsText(fieldName, isDownloadingFile);
      case EXPENSE_TYPES:
        return getImportExpenseTypesText(isDownloadingFile);
      case EXPENSE_FIELDS_MAPPING_CONFIGURATION:
        return getImportMappingRulesText(fieldName);
      case COST_CENTERS:
        return getImportCostCentersText(fieldName, isDownloadingFile);
      case USERS:
        return getImportUsersText(fieldName, isDownloadingFile);
      default:
        return {
          subTitle: () => null,
        };
    }
  }
  return {};
};
