# credit-webhook-inbound-services

## two service variants share the same binary

- `card-credit-queue-consumer` - consumes card-status change messages forwards these via SNS
- `transaction-credit-queue-consumer` - consumes transaction events and forwards these via SNS

## each service variant consumes from a different input queue and generates different SNS events

| aspect    | card consumer                | transaction consumer            |
| --------- | ---------------------------- | ------------------------------- |
| queue     | cid-stage-processor-**card** | cid-stage-processor-**xaction** |
| sns event | card-change-_env_            | card-transaction-_env_          |

| aspect    | dev        | stage        | prod        |
| --------- | ---------- | ------------ | ----------- |
| namespace | credit-dev | credit-stage | credit-prod |

## BUILD

Currently build must be performed locally (Jenkins job broken)

1. retrieve temporary aws ecr credentials for docker login (see below)
2. select `arn:aws:eks:us-west-2:563373298995:cluster/prod-eks-cluster` in kubectl (currently assumes you have this named `prod` in `~/.kube/config` file). Use one of these:
   - `kubectl config use-context arn:aws:eks:us-west-2:563373298995:cluster/prod-eks-cluster`
   - `kubectl config use-context prod`
3. build + deploy the package: `npm run all:<type>-service:<env>`

If you want to deploy a previously built package to the other <type> or to another environment:

1. deploy the package: `npm run deploy:<type>-service:<env>`

**type** is one of `card/transaction`

**env** is one of `dev/stage/prod`

## KUBERNETES

#### kubernetes **deployment** naming:

- card-credit-queue-consumer
- transaction-credit-queue-consumer

#### kubernetes **secrets** naming:

secrets are exposed as environment variables needed by AWS

- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`

## TODO:

- update prod to use this deployment naming
- automate retrieval of temporary credentials for uploading to aws ecr\*
- generate secrets programatically\*
- better handle varied cluster naming so we don't depend on the name of the cluster:
  ```
  - context:
    cluster: arn:aws:eks:us-west-2:563373298995:cluster/prod-eks-cluster
    namespace: credit-stage
    user: arn:aws:eks:us-west-2:563373298995:cluster/prod-eks-cluster
  name: prod
  ```

### retrieving temporary aws ecr credentials for docker login:

1. aws ecr get-login-password --region us-west-2 > logincreds.txt
2. docker login -u AWS https://563373298995.dkr.ecr.us-west-2.amazonaws.com --password-stdin < logincreds.txt

### creating secrets in a kubernetes namespace:

```
kubectl create secret generic stage-card-credit-queue-consumer-service
--from-literal=AWS_ACCESS_KEY_ID=<key-id>
--from-literal=AWS_SECRET_ACCESS_KEY=<secret-key-value>
```
