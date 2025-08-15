import { NotificationApiUrls } from "../restApiUrls";
import { getUsersBatch } from "./user";

export const getUser = async (params, ctx) => {
  const users = await getUsersBatch(params, ctx);
  return params.map(({ source: { userID } }) => {
    const findUser = (userID, users) => users.find((u) => u.ID === userID) || null;
    return findUser(userID, users);
  });
};

export const updateAlertsReadStatus = (params, ctx) => {
  const { ids, isRead } = params.arguments;

  return Promise.all(ids.map((id) => updateReadStatus({ id, isRead }, ctx)))
    .then((res) => {
      return res;
    })
    .catch((err) => {
      console.error("updateAlertsReadStatus error:", err);
      throw err;
    });
};

const updateReadStatus = (params, ctx) => {
  const { id, isRead } = params;
  return ctx.axios.put(NotificationApiUrls.updateReadStatus(id), { isRead }).then(() => ({
    ID: id,
    isRead,
  }));
};

export default {
  getUser,
  updateAlertsReadStatus,
};
