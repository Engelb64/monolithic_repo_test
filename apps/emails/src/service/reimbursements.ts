import { NotificationType } from "@core/center-sdk";
import { ApiResponse, type IContext } from "@core/common";

import { type IReimbursementParams, type List } from "../types/api/ReimbursementEmail";
import { replaceFields } from "./EmailToUser";
import { getBaseUrl, queryConstructor } from "./helpers";

const generateList = (json: List) => {
  let html = `<ul style="list-style-type: ${json.style};">`;
  json.lists.forEach((list) => {
    html += `<li>${list.text}`;
    if (list.lists) {
      html += generateList(list);
    }
    html += "</li>";
  });
  html += "</ul>";
  return html;
};

export const createReimbursementTemplate = (
  params: IReimbursementParams,
  html: string,
  settings: JSON,
  ctx: IContext,
  // eslint-disable-next-line max-params
): { htmlEmail: string; notifySupport: string; subject: string; textEmail: string } => {
  //validate event type based on notification type
  const isEventTypeValid = Object.keys(settings[params.notificationType]).includes(
    params.eventType,
  );
  if (!isEventTypeValid) {
    throw ApiResponse.invalidParameter("eventType");
  }

  const { subject, content, links, notifySupport } =
    settings[params.notificationType][params.eventType];

  //considering object type of content
  const mainContent = content.map((eachContent) => {
    if (
      typeof eachContent === "object" &&
      Object.prototype.hasOwnProperty.call(eachContent, "lists")
    ) {
      return generateList(eachContent);
    }
    return eachContent;
  });

  const requiredFields: string[] = [
    ...new Set(mainContent.map((eachContent) => eachContent.match(/(?<=\{{).*?(?=}})/g))),
  ]
    .join(",")
    .split(",");
  //validate required fields of template based on event type.
  const isParamsValid = requiredFields.every((field) =>
    field ? Object.prototype.hasOwnProperty.call(params, field) : true,
  );
  if (!isParamsValid) {
    throw ApiResponse.parameterRequired(
      [
        ...new Set(
          requiredFields.filter((field) => !Object.prototype.hasOwnProperty.call(params, field)),
        ),
      ]
        .map((field) => `'${field}'`)
        .join(","),
    );
  }
  const contents = mainContent.map((eachContent) => replaceFields(eachContent, params));
  let text = contents.map((eachContent) => eachContent.replace(/(?:\r\n|\r|\n)/g, "<br>")).join("");
  const name =
    params.notificationType === NotificationType.FM
      ? params.customerName
      : params.spenderCustomerName;
  for (const key in links) {
    text = text.replace(key, `<a class="link" href="${links[key]}">${key}</a>`);
  }
  const queryString = queryConstructor({ orgid: params.orgID });

  const htmlEmail = replaceFields(html, {
    name,
    content: text,
    appLink: `${getBaseUrl(ctx.env)}/login${queryString}`,
  });
  const intro = replaceFields(settings["intro"], { name });
  const textEmail = `${intro}\n\n${contents.join("\n\n")}\n\n${settings["textSignature"]}\n\n`;

  return {
    htmlEmail,
    textEmail,
    subject,
    notifySupport,
  };
};
