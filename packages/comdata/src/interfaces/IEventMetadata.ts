export type IEventMetadata = {
  change: string;
  changeTime: string;
  changeType: string;
  /** Parameter added to requests generated manually by Center */
  isRestored?: boolean;
};
