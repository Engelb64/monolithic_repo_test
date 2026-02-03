import _ from "lodash";

import {
  Organizations,
  type IUserCommunicationPreferences,
  type NotificationRecipient,
} from "@core/center-sdk";
import {
  ApiResponse,
  EmailStatus,
  RoleCode,
  Utils,
  type IApiResponse,
  type IContext,
  type IUser,
} from "@core/common";

import { reminderTypes, services } from "../consts";
import {
  constructTemplate,
  getBaseUrl,
  getCommPrefs,
  getRecipientsList,
  getUsers,
  initializeEmailTransporter,
  isAllowedToReceiveEmail,
  queryConstructor,
  sendWithRetry,
} from "./helpers";
import {
  getUsersWithDelinquentExpenses,
  getUsersWithExpensesPendingApproval,
  getUsersWithUnsubmittedExpenses,
} from "./remindersLogic";
import type { UserCounts } from "./remindersLogic/delinquent";

const getEmailsConfig = (ctx: IContext) => {
  ctx.logger.verbose(`Getting Emails config for environment ${ctx.env}`);

  return ctx.queryConfig("emails-config.json");
};

const getEmailsTemplates = async (ctx: IContext) => {
  ctx.logger.verbose(`Getting Emails template snippets for environment ${ctx.env}`);

  return (await ctx.params!.s3UtilsV2!.readJSONFile(
    ctx.config.buckets!.config!,
    "emails-template-snippets.json",
  )) as Record<string, any>;
};

export type IRemindersParams = {
  customMessage: string;
  reminderType: string;
  replyTo: NotificationRecipient[];
  service: string;
  searchBarFilter?: string;
};

export async function sendReminderEmails(
  orgID: string,
  params: IRemindersParams,
  ctx: IContext,
): Promise<IApiResponse> {
  try {
    const { service, reminderType, customMessage, searchBarFilter, replyTo } = params;

    if (service !== services.EXPENSES) {
      throw ApiResponse.invalidParameter(`service: ${service}`);
    }

    const [config, templateSnippets] = await Promise.all([
      getEmailsConfig(ctx),
      getEmailsTemplates(ctx),
    ]);
    const {
      reminderLabels,
      reminderLabelsSingular,
      reminderSubjects,
      reminderSubjectsSingular,
      textEmailTemplate,
      textBodyTemplate,
      textSignature,
      htmlEmailTemplate,
      contentSnippet,
      boldSnippet,
      buttonSnippet,
      signatureSnippet,
      reminderTextTemplates,
    } = templateSnippets;
    const { centerAdminEmail, reminderLinkPaths } = config;
    const baseURL = getBaseUrl(ctx.env);

    ctx.logger.verbose(`Sending a reminder for ${reminderType} from ${service}`);

    let aggregateUserCounts: UserCounts;
    const { DELINQUENT, PENDING_APPROVAL, UNSUBMITTED } = reminderTypes;
    switch (reminderType) {
      case DELINQUENT:
        aggregateUserCounts = await getUsersWithDelinquentExpenses(orgID, ctx, searchBarFilter);
        break;
      case PENDING_APPROVAL:
        aggregateUserCounts = await getUsersWithExpensesPendingApproval(
          orgID,
          ctx,
          searchBarFilter,
        );
        break;
      case UNSUBMITTED:
        aggregateUserCounts = await getUsersWithUnsubmittedExpenses(orgID, ctx, searchBarFilter);
        break;
      default:
        throw ApiResponse.invalidParameter(`reminderType: ${reminderType}`);
    }

    // Reminders helper methods
    const augmentWithUserData = (
      userMap: UserCounts,
      orgUsers: Record<string, IUser>,
    ): Record<string, IUser & { count: number }> => {
      ctx.logger.verbose("Augmenting users…");
      const users: Record<string, IUser & { count: number }> = {};
      for (const [userID, user] of Object.entries(userMap)) {
        const userData = orgUsers[userID];
        if (!userData) {
          ctx.logger.warn(`Cannot find active user by ID: ${userID}`, { orgID, userID });
          continue;
        }
        if (userData.emailStatus === EmailStatus.undeliverable) {
          ctx.logger.verbose(
            `Not sending email to ${userData.emailAddress} because the email is ${userData.emailStatus}`,
            {
              orgID,
              emailStatus: userData.emailStatus,
              emailAddress: userData.emailAddress,
            },
          );
          continue;
        }
        users[userID] = {
          ...userData,
          ...user,
        };
      }
      return users;
    };

    const augmentWithCommPrefsData = (
      users: Record<string, IUser & { count: number }>,
      commPrefs: Record<string, IUserCommunicationPreferences>,
    ) => {
      ctx.logger.verbose("Augmenting with comm prefs…");
      const usersWithCommPrefs: Record<
        string,
        IUser & { count: number; htmlEmail?: string; subject?: string; textEmail?: string }
      > = { ...users };
      for (const [userID, prefs] of Object.entries(commPrefs)) {
        if (!usersWithCommPrefs[userID]) {
          continue;
        }
        const {
          emails: { optOut, alternateEmail },
        } = prefs;
        if (optOut && !alternateEmail) {
          delete usersWithCommPrefs[userID];
        } else if (alternateEmail) {
          usersWithCommPrefs[userID]!.emailAddress = alternateEmail;
        }
      }
      return usersWithCommPrefs;
    };

    const generatePathForReminderLink = (type: string) => {
      ctx.logger.verbose(`path for the reminder link with ${reminderType}`);
      const virtualMultiCardToggle = "web.ui.virtualMultiCard";
      return ctx.user.hasToggle(virtualMultiCardToggle)
        ? reminderLinkPaths[`${type}_spend`] || ""
        : reminderLinkPaths[type] || "";
    };

    const generateQueryStringForLink = () => {
      ctx.logger.verbose(`path for the reminder link with ${reminderType}`);
      const multyEntityToggle = "multiEntity";
      return ctx.user.hasToggle(multyEntityToggle) ? queryConstructor({ orgid: orgID }) : "";
    };

    const constructReminderEmailTemplate = (receipient, senderName, organizationName) => {
      ctx.logger.verbose("Constructing email template for", { receipient });
      const { firstName, count } = receipient;
      const {
        orgName,
        intro,
        actionText,
        actionLink,
        customMessage: message,
      } = reminderTextTemplates;
      const introText = constructTemplate(intro, { receipient: firstName });
      const orgNameText = constructTemplate(orgName, { orgName: organizationName });
      const countText =
        count > 1
          ? `${count} ${reminderLabels[reminderType]}`
          : `${count} ${reminderLabelsSingular[reminderType]}`;
      let messageText = "";
      if (customMessage) {
        messageText = constructTemplate(message, { customMessage, senderName });
      }
      const link = constructTemplate(actionLink, {
        baseURL,
        path: generatePathForReminderLink(reminderType),
        search: generateQueryStringForLink(),
      });
      // HTML snippets
      const orgNameSnippet = constructTemplate(contentSnippet, {
        text: constructTemplate(boldSnippet, {
          text: orgNameText,
        }),
      });
      const introSnippet = constructTemplate(contentSnippet, {
        text: introText,
      });
      const countSnippet = constructTemplate(contentSnippet, {
        text: constructTemplate(reminderTextTemplates[reminderType], {
          count: constructTemplate(boldSnippet, { text: countText }),
        }),
      });
      let messageSnippet = "";
      if (messageText) {
        messageSnippet = constructTemplate(contentSnippet, {
          text: messageText,
        });
      }
      const linkSnippet = constructTemplate(buttonSnippet, {
        text: actionText,
        link,
      });
      //
      const textBody = constructTemplate(textBodyTemplate, {
        orgName: orgNameText,
        actionText,
        link,
        intro: introText,
        customMessage: messageText,
        signature: textSignature,
        content: constructTemplate(reminderTextTemplates[reminderType], {
          count: countText,
        }),
      });
      const htmlBody = `
					${orgNameSnippet}
					${introSnippet}
					${countSnippet}
					${messageSnippet}
					${linkSnippet}
					${signatureSnippet}
				`;
      const textEmail = constructTemplate(textEmailTemplate, { body: textBody });
      const htmlEmail = constructTemplate(htmlEmailTemplate, { body: htmlBody });
      const subject =
        count > 1
          ? constructTemplate(reminderSubjects[reminderType], { count: String(count) })
          : reminderSubjectsSingular[reminderType];
      return { htmlEmail, textEmail, subject };
    };

    const getEmailContact = ({ firstName = "", lastName = "", emailAddress = "" }) => ({
      name: `${firstName} ${lastName}`,
      address: emailAddress,
    });

    const sendReminders = async () => {
      const orgUsers = await getUsers(ctx, { orgid: orgID, archived: false, omitprops: true });
      const commPrefs = await getCommPrefs(ctx, { orgid: orgID });
      const org = await Organizations.getOrganization(orgID, ctx);
      const callerID = ctx.user.ID;
      // CR is not from same org
      let sender: NotificationRecipient | undefined = ctx.user.hasRole(RoleCode.CR)
        ? ctx.user
        : orgUsers[callerID];
      const isUserSynthetic =
        _.isEmpty(sender) ||
        (ctx.user.ID === "synthetic-user-id" && ctx.user.hasRole(RoleCode.CR)) ||
        (!sender.emailAddress && ctx.user.hasRole(RoleCode.CR)) ||
        (sender.orgID === "synthetic" && ctx.user.hasRole(RoleCode.CR));

      if (isUserSynthetic || !sender) {
        sender = {
          ID: "",
          emailAddress: centerAdminEmail as string,
          firstName: "Center",
          lastName: "Support",
          loginID: "",
          orgID: "",
        };
      }

      const enrichedUsers = augmentWithCommPrefsData(
        augmentWithUserData(aggregateUserCounts, orgUsers),
        commPrefs,
      );

      for (const [userID, user] of Object.entries(enrichedUsers)) {
        const { htmlEmail, textEmail, subject } = constructReminderEmailTemplate(
          user,
          sender.firstName,
          org.name,
        );
        enrichedUsers[userID]!.htmlEmail = htmlEmail;
        enrichedUsers[userID]!.textEmail = textEmail;
        enrichedUsers[userID]!.subject = subject;
      }

      if (ctx.dryRun) {
        ctx.logger.verbose("Test reminder bailing out early without sending spam");
        return;
      }

      // CV3-7710: send these in sequence to avoid getting throttled by aws SES service (14/s limit)
      const transporter = await initializeEmailTransporter(ctx);
      const toSendCount = Object.keys(enrichedUsers).length;
      let sentCount = 0;
      for (const [userID, user] of Object.entries(enrichedUsers)) {
        const email = {
          headers: {
            "x-cid-recipient-user": userID,
            "x-cid-sender-user": callerID,
          },
          to: [getEmailContact(user)],
          from: getEmailContact({ ...sender, emailAddress: centerAdminEmail }),
          replyTo: getRecipientsList([sender, ...replyTo]),
          subject: user.subject,
          html: user.htmlEmail,
          text: user.textEmail,
        };

        const isEmailAllowed = await isAllowedToReceiveEmail(ctx, user);

        if (isEmailAllowed) {
          const success = await sendWithRetry(ctx, transporter, user.emailAddress, email, 3);
          if (success) {
            sentCount++;
          }

          // self-throttle because nodemailer does not do much work before returning (logs show that our calls are 1-10 ms apart)
          await Utils.wait(10);
        } else {
          ctx.logger.verbose(
            `Skipping email to ${user.loginDecommissioned ? "decommissioned user" : ""} ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
          );
        }
      }

      if (sentCount != toSendCount) {
        ctx.logger.error(`Reminder failed to send ${toSendCount - sentCount} emails`);
      }
    };

    await sendReminders();

    return ApiResponse.accepted();
  } catch (err) {
    ctx.logger.error("Failed to send reminder email", { error: err });
    throw err;
  }
}
