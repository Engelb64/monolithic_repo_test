export type IGroupEvent = {
  ID: string;
  creatorUserID: string;
  name: string;
  orgID: string;
  // This reflects whether the group event shared with all the users in the org
  public: boolean;

  type: string;
  // These refer to the booking record itself and do not reflect
  // times on the content of the booking.
  createdDateTime?: string;

  endDateTime?: string;
  sharedWithUsers?: string[];

  startDateTime?: string;
  updatedDateTime?: string;
};
