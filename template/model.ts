import {defineNote, z} from '@realiz3r/worka-runtime';

export const route = z.enum(['dispatch','context','skip']);
export const receipt = z.object({itemId:z.string(),noteId:z.string()});
export const message = z.object({
  id:z.string(), chat:z.string(), sender:z.string(), time:z.number(), text:z.string(), route,
  kind:z.enum(['direct','mention','group','comment']), caseKey:z.string(), demo:z.literal(true).optional(),
  todo:receipt.optional(), draft:z.string().optional(),
});
export const mockScenario = z.enum(['healthy','permission','invalid-secret','no-long-connection']);
export const diagnostic = z.object({
  running:z.boolean(), websocket:z.string(), authenticated:z.boolean().optional(),
  groupRead:z.boolean().optional(), messageSeen:z.boolean().optional(), groupSeen:z.boolean().optional(),
  historyRead:z.boolean().optional(), detail:z.string().optional(),
  mockScenario:mockScenario.optional(),
  checks:z.object({groups:z.boolean(),history:z.boolean(),messages:z.boolean()}).optional(),
  failure:z.object({code:z.number().optional(),scopes:z.array(z.string()),detail:z.string()}).optional(),
});
export const snapshot = z.object({
  items:z.array(message), groups:z.array(z.object({id:z.string(),name:z.string()})),
  selected:z.array(z.string()), more:z.boolean(), demoMode:z.boolean().optional(), status:diagnostic,
});
export const empty = {items:[], groups:[], selected:[], more:false, status:{running:false,websocket:'offline'}};
export const note = defineNote({collections:{snapshots:{schema:snapshot,scope:'cache'}}});
