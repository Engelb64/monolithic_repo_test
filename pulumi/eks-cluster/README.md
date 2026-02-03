# EKS Clusters

This README contains additional info that can't be captured directly in the code.

## Amex Proxy IPs

If you are experiencing timeouts using `kubectl` you probably need to update the
[`AMEX_PROXY_IPS`](../../packages/pulumi/src/shared/index.ts) variable to include
a new IP address. There are instructions in the variable's docstring.

## Kubeconfig

There are two pnpm scripts to help you switch between the stage and prod clusters
when you need to interact directly with `kubectl`:

- `pnpm run kubeconfig-prod`
- `pnpm run kubeconfig-stage`

## Crowdstrike

Crowdstrike setup requires credentials provided by the Security Incident Response Engineering
team (most recently, Mary.Lippert1@aexp.com). These are stored in Doppler:

- `CROWDSTRIKE_FALCON_CLIENT_ID`
- `CROWDSTRIKE_FALCON_SECRET`

These credentials are used by Crowdstrike's `falcon-container-sensor-pull.sh` script to
generate a token that EKS will use to install the correct image. The following pnpm
script will automate this and print out results for you to install in the correct location:

```sh
pnpm run gather-falcon-info
```
