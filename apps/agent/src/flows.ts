import { FlowResponse, type Flow, type UpdateFlowBody } from '@tacker/shared';
import { InternalHeaders, type InternalIdentity } from '@tacker/service-kit';

export async function readOwnedFlow(
  flowsUrl: string,
  flowId: string,
  identity: InternalIdentity,
): Promise<Flow | null> {
  const response = await fetch(new URL(`/flows/${encodeURIComponent(flowId)}`, flowsUrl), {
    headers: {
      [InternalHeaders.userId]: identity.userId,
      [InternalHeaders.sessionId]: identity.sessionId,
    },
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`flows ответил ${response.status}`);
  }
  return FlowResponse.parse(await response.json()).flow;
}

export async function updateOwnedFlow(
  flowsUrl: string,
  flowId: string,
  identity: InternalIdentity,
  body: UpdateFlowBody,
): Promise<Flow> {
  const response = await fetch(new URL(`/flows/${encodeURIComponent(flowId)}`, flowsUrl), {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      [InternalHeaders.userId]: identity.userId,
      [InternalHeaders.sessionId]: identity.sessionId,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`flows ответил ${response.status}`);
  }
  return FlowResponse.parse(await response.json()).flow;
}
