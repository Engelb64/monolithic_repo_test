import { CoreV1Api, KubeConfig } from "@kubernetes/client-node";

const getK8sApi = (context: string): CoreV1Api => {
  const kc = new KubeConfig();
  kc.loadFromDefault();
  kc.setCurrentContext(context);
  return kc.makeApiClient(CoreV1Api);
};

const getImageVersion = async (k8sApi: CoreV1Api, namespace: string, service: string) => {
  const res = await k8sApi.listNamespacedPod({ namespace });
  const item = res.items.find(
    (i) => i?.status?.phase === "Running" && i?.metadata?.name?.startsWith(service),
  );
  if (!item?.spec || item.spec.containers.length === 0) return 0;
  const [container] = item.spec.containers;
  if (!container?.image) return 0;
  return container.image.slice(container.image.indexOf(":") + 1, container.image.length);
};

export const fetchK8sVersions = async (service: string) => {
  const devStageK8sApi = getK8sApi(
    "arn:aws:eks:us-west-2:563373298995:cluster/cid-dev-facing-2022",
  );
  const stageImageVersion = await getImageVersion(devStageK8sApi, "cloud-stage", service);
  const prodK8sApi = getK8sApi("arn:aws:eks:us-west-2:563373298995:cluster/cid-eks");
  const prodImageVersion = await getImageVersion(prodK8sApi, "cloud-prod", service);

  return {
    stage: stageImageVersion,
    prod: prodImageVersion,
  };
};

export const test = () => {
  const kc = new KubeConfig();
  kc.loadFromDefault();
  return {
    contexts: kc.contexts,
    currentContext: kc.currentContext,
  };
};
