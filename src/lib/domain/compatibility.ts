import type { ArchitectureNode, Connector } from "./schema";

export const connectionCategoryTargets: Record<ArchitectureNode["category"], ArchitectureNode["category"][]> = {
  client: ["client", "networking", "compute", "messaging", "security"],
  networking: ["compute", "messaging", "security", "networking"],
  compute: ["compute", "data", "messaging", "ai", "security", "devops"],
  data: ["compute", "ai", "devops", "data"],
  messaging: ["compute", "messaging", "devops"],
  ai: ["ai", "data", "compute", "devops"],
  security: ["client", "networking", "compute", "data", "ai", "security", "devops"],
  devops: ["compute", "data", "messaging", "ai", "devops"],
};

function supportsTypedDelivery(source: ArchitectureNode, target: ArchitectureNode, type?: Connector["type"]) {
  const from = source.category;
  const to = target.category;
  if (["observability", "metrics-collector", "trace-collector", "log-aggregator"].includes(target.semanticType)
      && ["async-message","event-stream","http-rest","grpc"].includes(type ?? "")) return true;
  // Proxy calls, push delivery, change streams and key management have
  // different directions from a typical request to an application service.
  if (from === "compute" && to === "networking" && ["grpc","async-message","event-stream","pub-sub","websocket","tool-call"].includes(type ?? "")) return true;
  if (["networking","messaging","compute"].includes(from) && to === "client" &&
      ["http-rest","grpc","async-message","event-stream","pub-sub","object-transfer"].includes(type ?? "")) return true;
  if (from === "data" && to === "security" && ["secrets-manager","key-management","policy-engine","identity-provider"].includes(target.semanticType)) return true;
  if (((from === "data" && to === "messaging") || (from === "messaging" && to === "data")) &&
      ["pub-sub","event-stream","async-message"].includes(type ?? "")) return true;
  switch (type) {
    case "http-rest":
      return (from === "compute" && (to === "client" || to === "networking"))
        || (from === "networking" && ["retrieval-service", "repository"].includes(target.semanticType))
        || (target.semanticType === "external-client" && ["messaging", "data", "devops"].includes(from))
        || (to === "networking" && (source.semanticType === "repository" || source.semanticType === "cache" || source.semanticType === "local-data-store"));
    case "websocket":
      return (to === "client" && ["compute", "networking", "messaging"].includes(from))
        || (source.semanticType === "frontend-app" && target.semanticType === "websocket-gateway");
    case "event-stream":
      return (from === "messaging" && to === "data") || (from === "data" && to === "networking");
    case "control-plane":
      return (from === "compute" && (to === "networking" || to === "client")) || (from === "ai" && target.semanticType === "policy-engine");
    case "database-read-write":
      return to === "data" && (from === "messaging" || source.semanticType === "api-gateway");
    case "cache":
      return from === "networking" && to === "data" && ["cache", "key-value-store"].includes(target.semanticType);
    case "object-transfer":
      return from === "networking" && ["object-storage", "artifact-registry"].includes(target.semanticType);
    case "pub-sub":
      return from === "compute" && target.semanticType === "websocket-gateway";
    case "async-message":
      return source.semanticType === "api-gateway" && target.semanticType === "ci-cd-pipeline";
    default:
      return false;
  }
}

export function validateConnection(source: ArchitectureNode, target: ArchitectureNode, type?: Connector["type"]) {
  if (source.id === target.id) return { valid: false, reason: "Choose a different target." };
  const isDatabaseChangeCapture = source.category === "data" && target.semanticType === "cdc-capture";
  const isObjectTransfer = target.semanticType === "object-storage" && (source.category === "client" || source.semanticType === "cdn");
  const isLocalStorage = source.category === "client" && target.semanticType === "local-data-store";
  const isAgentGateway = source.category === "ai" && target.semanticType === "api-gateway";
  if (!isDatabaseChangeCapture && !isObjectTransfer && !isLocalStorage && !isAgentGateway && !connectionCategoryTargets[source.category].includes(target.category) && !supportsTypedDelivery(source, target, type)) {
    return { valid: false, reason: `${source.category} components do not normally connect directly to ${target.category}.` };
  }
  return { valid: true, reason: "Compatible semantic connection." };
}

export function validateConnectorReferences(connector: Connector, nodes: ArchitectureNode[]) {
  const source = nodes.find((node) => node.id === connector.source);
  const target = nodes.find((node) => node.id === connector.target);
  if (!source || !target) return { valid: false, reason: "Connector references a missing component." };
  return validateConnection(source, target, connector.type);
}
