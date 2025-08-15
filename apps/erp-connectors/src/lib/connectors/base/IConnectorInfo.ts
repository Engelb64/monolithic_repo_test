import type { BUILTIN_SOURCE_TYPE } from "./BUILTIN_SOURCE_TYPE";
import type { ERP_TYPE_CODE } from "./ERP_TYPE_CODE";
import type {
  IAllExportSettings,
  IBaseExportSettings,
  IExportSettings,
  IInstanceExportSettings,
} from "./IImportExportSettings";
import type { IExternalField, ISourceType } from "./ISourceType";

export type IAuthDefault = {
  // If true, remove from form so the user doesn' see it
  // else if false, let user enter a value and override the default.
  hideFromUser: boolean;
  // auth form field
  key: string;
  // default value
  value: string;
};

export type IConnectorConfig = {
  ERPAppID?: string;
  appID?: string;
  centerAppID?: string;
  clientID?: string;
  // Specific to QBO for now
  companyID?: string;
  exportWorkflowUUID?: string;
};

export type IConnectorInfo = {
  ID: string;
  advancedSettings: {
    exportReadyToPost: boolean;
    exportReviewed: boolean;
    exportSubmitted: boolean;
    exportUnsubmitted: boolean;
  };
  apiBaseURI: string;
  authDefaults: IAuthDefault[];
  //"erp", "crm", "directory", ...
  class: string;
  clientSecret: string;
  exportSettings: IAllExportSettings<IExportSettings>;
  imageURI: string;
  importSettings: {
    costCenters: {
      possibleSources: string[];
      source: string;
    };
    dimensionTypes?: {
      name: string;
      parameter: string;
      type: string;
    }[];
    dimensions?: {
      name: string;
      type: BUILTIN_SOURCE_TYPE;
      categorization?: string;
      parameter?: string;
      sourceField?: IExternalField;
    }[];
  };
  name: string;
  setupWizardURI: string;
  sourceTypes: ISourceType[];
  status: string;
  type: ERP_TYPE_CODE;
  ERPAppTemplateID?: number;
  accessTokenURI?: string;
  areCredentialsValid?: boolean;
  authForm?: Record<string, string>[];
  authorizationURI?: string;
  centerAppTemplateID?: number;
  clientID?: string;
  config?: IConnectorConfig;
  configured?: boolean;
  connected?: boolean;
  connectorsURI?: string;
  dimensionWorkflowTemplateIDs?: number[];
  exportWorkflowTemplateID?: number;
  redirectURI?: string;
  scopes?: any;
  webhookBaseURI?: string;
  workflowID?: number;
};

export type IConnectorBaseConfig = {
  ID: string;
  apiBaseURI: string;
  authDefaults: IAuthDefault[];
  //"erp", "crm", "directory", ...
  class: string;
  clientSecret: string;
  exportSettings: IAllExportSettings<IBaseExportSettings>;
  imageURI: string;
  importSettings: {
    costCenters: {
      possibleSources: string[];
    };
  };
  name: string;
  setupWizardURI: string;
  status: string;
  type: string;
  accessTokenURI?: string;
  advancedSettings?: {
    exportReadyToPost: boolean;
    exportReviewed: boolean;
    exportSubmitted: boolean;
    exportUnsubmitted: boolean;
  };
  authorizationURI?: string;
  clientID?: string;
  redirectURI?: string;
  scopes?: any;
};

export type IConnectorInstanceConfig = {
  ID: string;
  configured: boolean;
  connected: boolean;
  connectorID: string;
  orgID: string;
  sourceTypes: ISourceType[];
  type: string;
  areCredentialsValid?: boolean;
  config?: IConnectorConfig & {
    exportSettings: IAllExportSettings<IInstanceExportSettings>;
    importSettings: {
      costCenters: {
        source: string;
      };
    };
    advancedSettings?: {
      exportReadyToPost: boolean;
      exportReviewed: boolean;
      exportSubmitted: boolean;
      exportUnsubmitted: boolean;
    };
  };
};
