export type IComdataConfig = {
  comdataCredentials: {
    password: string;
    userId: string;
  };
  masterCardCredentials: {
    password: string;
    userId: string;
  };
  masterCardUrl: string;
  maxRows: number;
  pollingInterval: number;
  restPort: number;
  transactionTopicARN: string;
  virtualCardWSDLUrl: string;
  wsdlUrl: string;
  params?: Record<string, any>;
};
