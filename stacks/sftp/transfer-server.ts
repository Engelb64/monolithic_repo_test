import { aws_ec2 as ec2, aws_iam as iam, aws_transfer as transfer } from "aws-cdk-lib";
import type { StackContext } from "sst/constructs";

export const TransferServer = ({ stack }: StackContext) => {
  const vpc = ec2.Vpc.fromLookup(stack, "defaultVpc", { isDefault: true });
  // Create the required IAM role which allows the SFTP server
  // to log to CloudWatch.
  const cloudWatchLoggingRole = new iam.Role(stack, "CloudWatchLoggingRole", {
    assumedBy: new iam.ServicePrincipal("transfer.amazonaws.com"),
    description: "IAM role used by AWS Transfer for logging",
    inlinePolicies: {
      loggingRole: new iam.PolicyDocument({
        statements: [
          new iam.PolicyStatement({
            actions: [
              "logs:CreateLogGroup",
              "logs:CreateLogStream",
              "logs:DescribeLogStreams",
              "logs:PutLogEvents",
            ],
            resources: [`arn:aws:logs:${stack.region}:${stack.account}:log-group:/aws/transfer/*`],
            effect: iam.Effect.ALLOW,
          }),
        ],
      }),
    },
  });

  const sg = new ec2.SecurityGroup(stack, "SftpServerSG", {
    vpc,
    allowAllOutbound: false,
    securityGroupName: `SFTPServerSG-${stack.stage}`,
    description: "Security group for SFTP server",
  });

  const server = new transfer.CfnServer(stack, "SFTPServer", {
    endpointDetails: {
      vpcId: vpc.vpcId,
      securityGroupIds: [sg.securityGroupId],
    },
    protocolDetails: {
      passiveIp: "AUTO",
      setStatOption: "DEFAULT",
      tlsSessionResumptionMode: "DISABLED",
    },
    identityProviderType: "SERVICE_MANAGED",
    endpointType: "VPC",
    loggingRole: cloudWatchLoggingRole.roleArn,
    protocols: ["SFTP"],
    domain: "S3",
    // tags: {
    // "transfer:customHostname": sftpHostname,
    // "transfer:route53HostedZoneId": `/hostedzone/${sftpHostedZone}`,
    // },
  });

  return {
    server,
  };
};
