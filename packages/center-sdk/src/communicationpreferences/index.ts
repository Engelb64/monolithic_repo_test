export type IUserCommunicationEmailPreferences = {
  allowDeclineAlerts?: boolean;
  alternateEmail?: string;
  optOut?: boolean;
};

export type IUserCommunicationPreferences = {
  emails: IUserCommunicationEmailPreferences;
  isDeleted: boolean;
  orgID: string;
  pushNotifications: {
    optOut?: boolean;
  };
  userID: string;
};
