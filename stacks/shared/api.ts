import { DomainName, EndpointType } from "aws-cdk-lib/aws-apigateway";
import { Certificate, CertificateValidation } from "aws-cdk-lib/aws-certificatemanager";
import {
  AaaaRecord,
  ARecord,
  HostedZone,
  RecordTarget,
  type IHostedZone,
} from "aws-cdk-lib/aws-route53";
import { ApiGatewayDomain } from "aws-cdk-lib/aws-route53-targets";
import type { StackContext } from "sst/constructs";

import { getAPIDomainName, isProd } from "../packages/environments";

export const APIGWV1BaseStack = ({ stack }: StackContext) => {
  const domainName = getAPIDomainName(stack);
  const hostedZoneDomain = parseRoute53Domain(domainName);

  let hostedZone: IHostedZone | undefined;
  if (!isProd(stack)) {
    hostedZone = HostedZone.fromLookup(stack, "HostedZone", {
      domainName: hostedZoneDomain,
    });
  }
  const certificate = new Certificate(stack, "Certificate", {
    domainName,
    validation: CertificateValidation.fromDns(hostedZone),
  });

  const apiDomain = new DomainName(stack, "ApiGWDomain", {
    certificate,
    domainName,
    endpointType: EndpointType.REGIONAL,
  });

  if (!isProd(stack) && hostedZone) {
    const recordProps = {
      recordName: domainName,
      zone: hostedZone,
      target: RecordTarget.fromAlias(new ApiGatewayDomain(apiDomain)),
    };
    new ARecord(stack, "AliasRecord", recordProps);
    new AaaaRecord(stack, "AliasRecordAAAA", recordProps);
  }

  // const authorizerLambda = LambdaMacro({
  //     stack,
  //     service: "auth",
  //     name: "Authorizer",
  //     config: {
  //         handler: defaultHandlerPath("app", "authorizer"),
  //         environment: {
  //             DYNAMODB_TABLE_NAME: table.tableName,
  //         },
  //         permissions: [table],
  //     },
  // });

  return {
    apiDomain,
    certificate,
    hostedZone,
    // authorizerLambda,
  };
};

const parseRoute53Domain = (domainName: string) => {
  const parts = domainName.split(".");
  // If the domain contains subdomain, ie. api.example.com,
  // strip the subdomain and use the root domain, ie. example.com.
  // Otherwise, use the domain as is.
  return parts.length <= 2 ? domainName : parts.slice(1).join(".");
};
