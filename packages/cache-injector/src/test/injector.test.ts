import _ from "lodash";
import { beforeEach, describe, expect, it } from "vitest";

import { injectValues } from "../injector";
import type { IInjection, ItemMap } from "../types";
import allUsers from "./objects/all-users.json";
import baseExpense from "./objects/expense-no-default-approver.json";

const trimmedUserList = allUsers.reduce((users: ItemMap, user: any) => {
  const { ID, firstName, lastName } = user;
  users[ID] = { ID, firstName, lastName };

  return users;
}, {});

describe("Injector", () => {
  let expense: any;
  const userNameMap: ItemMap = { users: _.keyBy(trimmedUserList, "ID") };

  beforeEach(async () => {
    expense = _.cloneDeep(baseExpense);
  });

  it("should inject username into defaultApprover", () => {
    const injectDefaultApprover: IInjection[] = [
      {
        path: "currentApprover.user",
        service: "users",
        IDName: "ID",
        injectName: "name",
        injectValue: "lastName",
      },
    ];

    expect(expense.currentApprover.user.name).to.equal("undefined undefined");

    injectValues(expense, userNameMap, injectDefaultApprover);

    expect(expense.currentApprover.user.name).to.equal("Spender Six");
  });

  it("should inject username into multiple approvers", () => {
    const injectApprovers: IInjection[] = [
      {
        path: "approvers[*]",
        service: "users",
        IDName: "userID",
        injectName: "userFullName",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`,
        reqProps: ["firstName", "lastName"],
      },
    ];

    expect(expense.approvers[0].userFullName).to.not.exist;
    expect(expense.approvers[1].userFullName).to.equal("wrong");

    injectValues(expense, userNameMap, injectApprovers);

    expect(expense.approvers[0].userFullName).to.equal("Android Spender Two");
    expect(expense.approvers[1].userFullName).to.equal("Android Spender Six");
  });

  it("should accept multiple properties and inject them if they exist", () => {
    const injectMultiple: IInjection[] = [
      {
        path: "",
        service: "users",
        IDName: "userID",
        injectName: "userFullName",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "currentApprover.user",
        IDName: "ID",
        service: "users",
        injectName: "name",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "defaultApprover",
        IDName: "ID",
        service: "users",
        injectName: "name",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "approvers[*]",
        IDName: "userID",
        service: "users",
        injectName: "userFullName",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "splits[*].approvers[*]",
        IDName: "userID",
        service: "users",
        injectName: "userFullName",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`,
        reqProps: ["firstName", "lastName"],
      },
    ];

    expect(expense.userFullName).to.not.exist;
    expect(expense.approvers[0].userFullName).to.not.exist;
    expect(expense.approvers[1].userFullName).to.equal("wrong");
    expect(expense.currentApprover.user.name).to.equal("undefined undefined");
    expect(expense.defaultApprover).to.not.exist;
    expect(expense.splits[0].approvers[0].userFullName).to.not.exist;
    expect(expense.splits[0].approvers[1].userFullName).to.not.exist;
    expect(expense.splits[1].approvers[0].userFullName).to.not.exist;

    injectValues(expense, userNameMap, injectMultiple);

    expect(expense.userFullName).to.equal("Number One");
    expect(expense.approvers[0].userFullName).to.equal("Android Spender Two");
    expect(expense.approvers[1].userFullName).to.equal("Android Spender Six");
    expect(expense.currentApprover.user.name).to.equal("Android Spender Six");
    expect(expense.splits[0].approvers[0].userFullName).to.equal("Android Spender Two");
    expect(expense.splits[0].approvers[1].userFullName).to.equal("Android Spender Ten Foo");
    expect(expense.splits[1].approvers[0].userFullName).to.equal("Android Spender Ten Foo");
    expect(expense.defaultApprover).to.not.exist;
  });
});
