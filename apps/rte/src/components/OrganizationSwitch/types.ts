export type IUserOrg = {
  orgID: string;
  orgName: string;
  userID: string;
};

export type IUserOrganizationsContext = {
  currentOrg: {
    ID: string;
    name: string;
  };
  refetchUserOrganizations: () => void;
  userOrganizations: IUserOrg[];
};

export type IMenuItemStyled = {
  isactive?: boolean;
  notfound?: boolean;
};

export type ISwitchOrg = {
  switchOrg: {
    access_token: string;

    expires_in: number;

    refresh_token: string;

    token_type: string;
  };
};

export type INavMenuItem = {
  path: string;
  children?: INavMenuItem[];
};
