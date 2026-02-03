import { Duration } from "aws-cdk-lib";
import { HeadersFrameOption, ResponseHeadersPolicy } from "aws-cdk-lib/aws-cloudfront";
import type { StackContext } from "sst/constructs";

const TWO_YEARS_IN_S = 63072000;

export const baseResponseHeaders = ({ stack }: StackContext) =>
  new ResponseHeadersPolicy(stack, "ResponseHeadersPolicy", {
    securityHeadersBehavior: {
      frameOptions: {
        frameOption: HeadersFrameOption.DENY,
        override: true,
      },
      strictTransportSecurity: {
        accessControlMaxAge: Duration.seconds(TWO_YEARS_IN_S),
        includeSubdomains: true,
        override: true,
      },
    },
  });
