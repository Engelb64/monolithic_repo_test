import assert from "assert";
import crypto from "crypto";

import type { IHTTPRequest } from "./IHTTPRequest";

export class NetSuiteSOAPRequests {
  // @ts-expect-error TS2322
  account: string = null;
  // @ts-expect-error TS2322
  consumerKey: string = null;
  // @ts-expect-error TS2322
  consumerSecret: string = null;
  // @ts-expect-error TS2322
  soapURL: string = null;
  // @ts-expect-error TS2322
  token: string = null;
  // @ts-expect-error TS2322
  tokenSecret: string = null;
  // @ts-expect-error TS2322
  urlEncodedAccount: string = null;

  constructor(
    account: string,
    consumerKey: string,
    consumerSecret: string,
    token: string,
    tokenSecret: string,
  ) {
    assert(account, "Missing account.");
    assert(consumerKey, "Missing consumerKey.");
    assert(consumerSecret, "Missing consumerSecret.");
    assert(token, "Missing token.");
    assert(tokenSecret, "Missing tokenSecret.");

    this.account = account;
    this.urlEncodedAccount = this.account.replace("_", "-").toLowerCase();

    this.consumerKey = consumerKey;
    this.consumerSecret = consumerSecret;

    this.soapURL = `https://${this.urlEncodedAccount}.suitetalk.api.netsuite.com/services/NetSuitePort_2024_2`;

    this.token = token;
    this.tokenSecret = tokenSecret;
  }

  createSOAPEnvelope(body: string) {
    const timestamp = Date.now().toString().slice(0, 10);
    const nonce = crypto.randomBytes(16).toString("base64");
    const baseString = `${this.account}&${this.consumerKey}&${this.token}&${nonce}&${timestamp}`;
    const key = `${this.consumerSecret}&${this.tokenSecret}`;
    const signature = crypto.createHmac("sha256", key).update(baseString).digest("base64");

    let xml = "";
    xml += '<env:Envelope xmlns:xsd="http://www.w3.org/2001/XMLSchema"';
    xml += '    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
    xml += '    xmlns:platformMsgs="urn:messages_2024_2.platform.webservices.netsuite.com"';
    xml += '    xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"';
    xml += '    xmlns:platformCore="urn:core_2024_2.platform.webservices.netsuite.com">';
    xml += "    <env:Header>";
    xml += "        <platformMsgs:tokenPassport>";
    xml += `            <platformCore:account>${this.account}</platformCore:account>`;
    xml += `            <platformCore:consumerKey>${this.consumerKey}</platformCore:consumerKey>`;
    xml += `            <platformCore:token>${this.token}</platformCore:token>`;
    xml += `            <platformCore:nonce>${nonce}</platformCore:nonce>`;
    xml += `            <platformCore:timestamp>${timestamp}</platformCore:timestamp>`;
    xml += `            <signature algorithm="HMAC-SHA256">${signature}</signature>`;
    xml += "        </platformMsgs:tokenPassport>";
    xml += "    </env:Header>";
    xml += "    <env:Body>";
    xml += "    " + body;
    xml += "    </env:Body>";
    xml += "</env:Envelope>";

    return xml;
  }

  getCustomForms(formType: string): IHTTPRequest {
    const soapAction = "getSelectValue";

    return {
      method: "POST",
      url: this.soapURL,
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        SOAPAction: soapAction,
      },
      body: this.createSOAPEnvelope(`
				<platformMsgs:getSelectValue>
					<platformMsgs:pageIndex>1</platformMsgs:pageIndex>
					<platformMsgs:fieldDescription>
						<platformCore:field>customForm</platformCore:field>
						<platformCore:recordType>${formType}</platformCore:recordType>
					</platformMsgs:fieldDescription>
				</platformMsgs:getSelectValue>`),
    };
  }

  getVendorBillByExternalID(externalID: string): IHTTPRequest {
    const soapAction = "get";

    return {
      method: "POST",
      url: this.soapURL,
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        SOAPAction: soapAction,
      },
      body: this.createSOAPEnvelope(`<platformMsgs:${soapAction}>
				<platformMsgs:baseRef externalId="${externalID}" type="vendorBill" xsi:type="platformCore:RecordRef"/>
				</platformMsgs:${soapAction}>`),
    };
  }

  getVendorBillByVendorAndExternalID(): IHTTPRequest {
    const soapAction = "search";

    return {
      method: "POST",
      url: this.soapURL,
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        SOAPAction: soapAction,
      },
      body: this.createSOAPEnvelope(`<platformMsgs:${soapAction}>
				<platformMsgs:search>
					<searchRecord xsi:type="ContactSearch">
   						<customerJoin xsi:type="CustomerSearchBasic">
      						<email operator="contains" xsi:type="platformCore:SearchStringField">
      							<platformCore:searchValue>shutterfly.com</platformCore:searchValue>
      						</email>
   						</customerJoin>
					</searchRecord>
				</platformMsgs:${soapAction}>`),
    };
  }
}
