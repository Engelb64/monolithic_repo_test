/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly REACT_APP_BUILD_API: string;
  readonly REACT_APP_CONSOLE_LOG_ENABLED: string;
  readonly REACT_APP_LOG_API_ENABLED: string;
  readonly REACT_APP_QBO_CLIENT_ID: string;
  readonly REACT_APP_CZ_APIKEY: string;
  readonly REACT_APP_CZ_SCRIPT_URL: string;
  readonly REACT_APP_DEVELOPER_API: string;
  readonly REACT_APP_PUSHER_APP_KEY: string;
  readonly REACT_APP_PUSHER_CLUSTER: string;
  readonly REACT_APP_LOGROCKET_KEY: string;
  readonly REACT_APP_GRQL_API: string;
  readonly REACT_APP_GRQL_API_KEY: string;
  readonly REACT_APP_VERSION: string;
  readonly REACT_APP_DD_APP_ID: string;
  readonly REACT_APP_DD_CLIENT_TOKEN: string;
  readonly REACT_APP_DD_HOST: string;
  readonly REACT_APP_FEATURE_FLAG_CLIENT_ID: string;
  readonly REACT_APP_FRONTEGG_BASE_URL: string;
  readonly REACT_APP_FRONTEGG_CLIENT_ID: string;
  readonly REACT_APP_METRICS_API_KEY: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
