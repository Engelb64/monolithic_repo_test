# CORS Proxy Server

Our REST requests are proxied through a load balancer and servers running a fork
of [cors-anywhere](https://github.com/touchstone-id/cors-anywhere). These used
to live in the old staging AWS account at `cors.centercard.com` but have since
been recreated on the production account under `cors.app-center.com`. This
document describes what we know about these, along with how to recreate them if
necessary.

> [!TIP]
> Don't forget to follow the [AWS SSO instructions](./aws-sso.md).

## Connecting

> [!IMPORTANT]
> Because Amex firewalls block ssh access, we use
> [AWS Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html)
> to connect directly to instances.
>
> You will need both aws-cli (which you should already have installed) and
> the Session Manager plugin. Install that with homebrew _after running
> `Make Me Admin` in Self Service_:
>
> ```sh
> brew install --cask session-manager-plugin
> ```

Use the following query to get a list of the running instances:

```sh
AWS_PROFILE=core aws ec2 describe-instances --output=table \
    --filters Name=tag-key,Values=Name Name=instance-state-name,Values=running 'Name=tag:Name,Values=*cors*' \
    --query 'Reservations[*].Instances[*].{Instance:InstanceId,Name:Tags[?Key==`Name`]|[0].Value}'
```

Once you have identified the instance id to connect to, run the following command to connect:

```sh
AWS_PROFILE=core aws ssm start-session --target $DESIRED_INSTANCE_ID
```

This will connect you as the `ssm-user` account, which has `sudo` access.
Your next step is to become the `ec2-user` account, which runs the proxy server:

```sh
sudo -u ec2-user -i
```

## Setting up a new instance

We will hopefully never have to set up the ELB or new proxy instances again.
However, this is how to set up a new instance of the CORS proxy server host
without using one of the `YYYY-MM-DD-cors-proxy` AMIs.

<details><summary>Expand for details about the ELB.</summary>

### Load balancer, etc

> [!IMPORTANT]
> These are now [maintained via pulumi](../pulumi/shared/src/cors.ts).

You will need two security groups:

- [Security Group: `cors-proxy-elb-prod`](https://us-west-2.console.aws.amazon.com/ec2/home?region=us-west-2#SecurityGroup:groupId=sg-0e0a5ce1aa65b8d55)
  - VPC: `vpc-013f287c877ac86fd (prod-eks-cluster/VPC)`
  - description: `Public access to CORS proxy ELB`
  - inbound traffic: port `443` from `Anywhere-IPv4`
  - outbound traffic: all IPv4 traffic
- [Security Group: `cors-proxy-prod`](https://us-west-2.console.aws.amazon.com/ec2/home?region=us-west-2#SecurityGroup:groupId=sg-0a29b742295f9bce8)
  - VPC: `vpc-013f287c877ac86fd (prod-eks-cluster/VPC)`
  - description: `Used for CORS proxy servers`
  - inbound traffic: port `8080` from `cors-proxy-elb-prod`
  - outbound traffic: all IPv4 traffic

A [Target Group: `cors-proxy`](https://us-west-2.console.aws.amazon.com/ec2/home?region=us-west-2#TargetGroup:targetGroupArn=arn:aws:elasticloadbalancing:us-west-2:563373298995:targetgroup/cors-proxy/d98ab2c33442fddf):

- target type: `Instances`
- protocol: `HTTP`
- port: `8080`
- VPC: `vpc-013f287c877ac86fd (prod-eks-cluster/VPC)`
- protocol version: `HTTP1`
- health check:
  - `HTTP: /` (on "target port")
  - healthy threshold: 3
  - success codes: `200`

The [`cors-proxy`](https://us-west-2.console.aws.amazon.com/ec2/home?region=us-west-2#LoadBalancer:loadBalancerArn=arn:aws:elasticloadbalancing:us-west-2:563373298995:loadbalancer/app/cors-proxy/da7c996450a965ae) ELB is an Application Load Balancer with the following settings:

- Application Load Balancer
- Internet-facing: IPv4
- VPC: `vpc-013f287c877ac86fd (prod-eks-cluster/VPC)`
- Availability Zones:
  - `subnet-03a2af2defcc1a134 / eksctl-doge-cluster/SubnetPublicUSWEST2A`
  - `subnet-025795a46cf76c0b6 / eksctl-doge-cluster/SubnetPublicUSWEST2B`
- [Security Group: `cors-proxy-elb-prod`](https://us-west-2.console.aws.amazon.com/ec2/home?region=us-west-2#SecurityGroup:groupId=sg-0e0a5ce1aa65b8d55)
- [SSL certificate: `cors.app-center.com`](https://us-west-2.console.aws.amazon.com/acm/home?region=us-west-2#/certificates/c896ae55-2180-41cc-bfed-4b66e501e8c3)
- AWS Web Application Firewall (WAF): [`Fraud_Test`](https://us-east-1.console.aws.amazon.com/wafv2/homev2/web-acl/Fraud_Test/0f04ea0a-a3e3-48e3-ba08-21dbe01956d8/overview?region=us-west-2)

</details>

### Instance creation

> [!IMPORTANT]
> These are now [maintained via pulumi](../pulumi/shared/src/cors.ts).
>
> The instructions below are left in place because they contain additional
> OS-level configuration we can't orchestrate with Pulumi. However, all of
> this setup has been done and is available within the AMI now used to
> spin up new instances.

Spin up a new instance from the latest Amazon Linux AMI and assign it the following:

- Basic settings:
  - Give it a name matching: `cors-proxy-*`
  - It must have an external IP
  - Instance type: t3.small (or similar)
  - At least 24G SSD storage
  - Key pair: `cors-proxy-prod`
- VPC:
  - `vpc-013f287c877ac86fd (prod-eks-cluster/VPC)`
- Subnet:
  - One of the following (corresponding to the subnets configured in the `cors-proxy` ELB),
    ensuring we have one instance in each:
  - `subnet-03a2af2defcc1a134 / eksctl-doge-cluster/SubnetPublicUSWEST2A`
  - `subnet-025795a46cf76c0b6 / eksctl-doge-cluster/SubnetPublicUSWEST2B`
- Network Settings:
  - [Security group: `cors-proxy-prod`](https://us-west-2.console.aws.amazon.com/ec2/home?region=us-west-2#SecurityGroup:securityGroupId=sg-068c757e3d1a872ba)
- Advanced:
  - [IAM Instance Profile: `cors-proxy-role`](https://us-east-1.console.aws.amazon.com/iam/home?region=us-west-2#/roles/details/cors-proxy-role?section=permissions)
  - Metadata version: `V2 only`

Once the instance boots, you should be able to log into the instance via the
following command in order to continue with its setup:

```sh
AWS_PROFILE=core aws ssm start-session --target $NEW_INSTANCE_ID
```

Don't forget to become the `ec2-user` every time you connect via ssm:

```sh
sudo -i -u ec2-user
```

Next, it will be a good idea to update packages to the latest versions since
the image was created.

```sh
sudo dnf update
```

If this prompts you to a full new release, please do so and then reboot. E.g.

```sh
sudo dnf upgrade --releasever=2023.8.20250804
```

### `.bash_profile`

If you wish, you can install this helpful bash profile from the OG instances:

```bash
# .bash_profile

# Get the aliases and functions
if [ -f ~/.bashrc ]; then
	. ~/.bashrc
fi

# User specific environment and startup programs

alias ll='ls -laFh'

echo '###########################################################################################'
echo 'uptime'
uptime

echo '###########################################################################################'
echo 'ps aux | grep node'
ps aux | grep node

echo '###########################################################################################'
echo 'DISK USAGE - df -h'
df -h

echo '###########################################################################################'
echo 'MEMORY - free -h'
free -h

echo '###########################################################################################'
echo
```

### Transfer `cors-anywhere` files

The `cors-anywhere` repository is private, so you can't clone it directly to the server. Because
Amex also blocks ssh, we will need to use SSM to proxy the scp call. You will need the
`cors-proxy-prod.pem` ssh key.

First, clone the [cors-anywhere](https://github.com/touchstone-id/cors-anywhere) repository to
your local machine, delete the `.git` directory, and then compress it to e.g. `cors-anywhere.zip`.

```sh
INSTANCE_ID="i-NEW-PROXY-INSTANCE-ID"
scp -i ~/.ssh/cors-proxy-prod.pem \
  -o ProxyCommand="sh -c 'aws ssm start-session --target $INSTANCE_ID --document-name AWS-StartSSHSession --parameters portNumber=22 --region us-west-2 --profile core'" \
  cors-anywhere.zip "ec2-user@$INSTANCE_ID":
```

Lastly, unzip the file so it's available at `/home/ec2-user/cors-anywhere/`.

### configure cors-anywhere server

Install node, npm, and the `forever` runner script:

```sh
sudo dnf install -y nodejs22 nodejs-npm
sudo npm install -g forever
```

Following the instructions above, you should now have the code copied into `/home/ec2-user/cors-anywhere`.
Run the following as `ec2-user` in order to install the dependency packages:

```sh
cd ~/cors-anywhere
npm i
```

Create the following file at `/etc/logrotate.d/forever-cors-anywhere` (just use vim and copy/paste):

```
/home/ec2-user/.forever/*.log {
    weekly
    missingok
    notifempty
    rotate 10
}
```

Create the following file at `/etc/rc.local` (just use vim and copy/paste):

```bash
#!/bin/bash
#
# This script will be executed *after* all the other init scripts.
# You can put your own initialization stuff in here if you don't
# want to do the full Sys V style init stuff.

touch /var/lock/subsys/local

export CORSANYWHERE_HOST="0.0.0.0"
export CORSANYWHERE_PORT="8080"

# Reminder: these are hostnames and should not include a trailing slash!

export CORSANYWHERE_DEST_WHITELIST="regex:https://.*\\.centercard\\.com, https://cid-prod-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f.s3.us-west-2.amazonaws.com, https://cid-stage-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f.s3.us-west-2.amazonaws.com, https://cid-prod-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e.s3.us-west-2.amazonaws.com, https://cid-stage-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e.s3.us-west-2.amazonaws.com, https://cid-prod-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5.s3.us-west-2.amazonaws.com, https://cid-stage-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5.s3.us-west-2.amazonaws.com, https://cid-prod-map-screenshots-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e.s3.us-west-2.amazonaws.com, https://cid-stage-map-screenshots-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e.s3.us-west-2.amazonaws.com, https://addressvalidation.googleapis.com"

export CORSANYWHERE_WHITELIST="regex:https://.*\\.app-center\\.com, regex:https://.*\\.center\\.sh, http://localhost:3000"

runuser \
  -l ec2-user \
  --whitelist-environment=CORSANYWHERE_HOST,CORSANYWHERE_PORT,CORSANYWHERE_DEST_WHITELIST,CORSANYWHERE_WHITELIST \
  -c "cd /home/ec2-user/cors-anywhere && forever start -l forever.log -o out.log -e err.log -a server.js" &
```

Create the following file at `/etc/systemd/system/rc-local.service`:

```ini
[Unit]
Description=/etc/rc.local Compatibility
ConditionPathExists=/etc/rc.local

[Service]
Type=forking
ExecStart=/etc/rc.local start
TimeoutSec=0
StandardOutput=tty
RemainAfterExit=yes
SysVStartPriority=99

[Install]
WantedBy=multi-user.target
```

Now run the following commands to set it to automatically start at boot:

```sh
sudo chmod 744 /etc/rc.local
sudo ln -s /etc/rc.local /etc/rc.d/rc.local
sudo systemctl enable rc-local
sudo systemctl start rc-local
```

### Crowdstrike

From your Mac, connect to `smb://wgpisoepoap01.ads.aexp.com/EndPointInstalls/Linux/Server/CrowdStrike/Amazon`
and copy `falcon-sensor.amzn2023.x86_64.rpm` somewhere accessible (e.g. your `Downloads` folder).

As with the cors-anywhere files you just uploaded, copying crowdstrike package to the instance requires scp
with SSM as a proxy:

```sh
INSTANCE_ID="i-NEW-PROXY-INSTANCE-ID"
scp -i ~/.ssh/cors-proxy-prod.pem \
  -o ProxyCommand="sh -c 'aws ssm start-session --target $INSTANCE_ID --document-name AWS-StartSSHSession --parameters portNumber=22 --region us-west-2 --profile core'" \
  falcon-sensor.amzn2023.x86_64.rpm "ec2-user@$INSTANCE_ID":
```

Install the package and configure crowdstrike with our CID, then make sure it's running:

```sh
sudo yum install falcon-sensor-amzn2.x86_64.rpm

sudo /opt/CrowdStrike/falconctl -f -s --cid=E393974FF6344DB4B23DFF1F3B005CF0-E5

sudo systemctl restart falcon-sensor
ps -e | grep falcon-sensor
```

Next, make sure the instance is tagged properly:

```sh
# Remove any existing tags (just in case)
sudo /opt/CrowdStrike/falconctl -d -f --tags
# Add the tag for "center production linux"
sudo /opt/CrowdStrike/falconctl -s --tags=CENTER-E3-LIN
# Verify the tag exists
sudo /opt/CrowdStrike/falconctl -g --tags
```

For good measure, you might want to run `sudo reboot` to make sure falcon starts
reporting the new tags.

> [!TIP]
> Congrats! You can verify Crowdstrike is receiving data by searching for
> the hostname at https://sireportal.aexp.com/CSHostSearch/

### Prisma

Prisma installation requires coordination with the Infrastructure Vulnerability Management team.

### Add to the ELB

Once the instance is confirmed to be working, it needs to be added to the load balancer:

- [Target Group: `cors-proxy`](https://us-west-2.console.aws.amazon.com/ec2/home?region=us-west-2#TargetGroup:targetGroupArn=arn:aws:elasticloadbalancing:us-west-2:563373298995:targetgroup/cors-proxy/6d5cad9e85048c2b)
