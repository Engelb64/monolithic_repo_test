import { PolicyApiUrls } from "../restApiUrls";

export const generateDefaultApproverRule = (spenderID, approverID) => ({
  type: "expenses.approval.setApprover.default",
  evaluation: {
    actions: [
      {
        approver: { ID: approverID },
        operator: "setApproverToSpecificUser",
      },
    ],
    conditions: [
      {
        operator: "eq",
        property: "userID",
        value: spenderID,
      },
    ],
    if: "all",
  },
  description: `Set default approver for user ${spenderID}`,
});

const updateDefaultApproverBatch = async (params, ctx) => {
  const { input } = params.arguments;
  const errs = [];

  const getPostPromise = (items) => {
    if (!items.length) {
      return Promise.resolve(null);
    }
    const rules = items.map((item) => item.rule);
    return ctx.axios
      .post(PolicyApiUrls.rulesBulk(), rules)
      .then(({ data }) => {
        console.log("Create default approver policy rules success");
        return data;
      })
      .catch((err) => {
        console.log("Error updating default approver rules:", err);
        errs.push(err);
      });
  };

  const getPutPromise = (rules) => {
    if (rules.length === 0) {
      return Promise.resolve(null);
    }

    return ctx.axios
      .put(PolicyApiUrls.rules(), rules)
      .then(({ data }) => {
        console.log("Update default approver policy rules success");
        return data;
      })
      .catch((err) => {
        console.log("Error updating default approver rules:", err);
        errs.push(err);
      });
  };

  const setPolicyRules = () => {
    const rules = input.reduce(
      ({ put, post }, { userID: spenderID, approverID, approverName, ruleID }) => {
        const defaultApproverRule = generateDefaultApproverRule(spenderID, approverID);
        if (ruleID) {
          put.push({ ID: ruleID, rule: defaultApproverRule });
        } else {
          post.push({
            spenderID,
            approverID,
            approverName,
            rule: defaultApproverRule,
          });
        }

        return { put, post };
      },
      { put: [], post: [] },
    );

    console.log(
      `Updating ${rules.put.length} and adding ${rules.post.length} default approver rules: `,
    );

    const requests = [getPutPromise(rules.put), getPostPromise(rules.post)];
    return Promise.allSettled(requests);
  };

  const [putResults, postResults] = await setPolicyRules();
  const updatedApprovers = putResults.value ? putResults.value : [];
  const createdApprovers = postResults.value ? postResults.value : [];

  if (errs.length) {
    const [error] = errs;
    throw error;
  } else {
    const approversPut = updatedApprovers.map((putResult) => {
      if (!putResult.success) return null;

      const approver = input.find((item) => item.ruleID === putResult.ID);

      return {
        ID: approver.approverID,
        name: approver.approverName,
        ruleID: approver.ruleID,
      };
    });

    const approversPost = createdApprovers.map((postResult) => {
      if (!postResult.success) return null;

      const spenderProps = postResult.evaluation.conditions.find(
        (item) => item.property === "userID",
      );

      if (!spenderProps) return null;

      const approver = input.find((item) => item.userID === spenderProps.value);

      if (!approver) return null;

      const { approverID, approverName, userID } = approver;
      const { ruleID } = postResult;

      return {
        name: approverName,
        ID: approverID,
        ruleID,
        spenderID: userID,
      };
    });

    return [...approversPut, ...approversPost];
  }
};

export default { updateDefaultApproverBatch };
