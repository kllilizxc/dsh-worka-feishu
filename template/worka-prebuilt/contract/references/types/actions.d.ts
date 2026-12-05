import { z } from '@realiz3r/worka-runtime';
export { note } from './model';
export declare const inbox: import("@realiz3r/worka-runtime").NoteOperation<undefined, z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        chat: z.ZodString;
        sender: z.ZodString;
        time: z.ZodNumber;
        text: z.ZodString;
        route: z.ZodEnum<{
            context: "context";
            dispatch: "dispatch";
            skip: "skip";
        }>;
        kind: z.ZodEnum<{
            comment: "comment";
            direct: "direct";
            group: "group";
            mention: "mention";
        }>;
        caseKey: z.ZodString;
        demo: z.ZodOptional<z.ZodLiteral<true>>;
        todo: z.ZodOptional<z.ZodObject<{
            itemId: z.ZodString;
            noteId: z.ZodString;
        }, z.core.$strip>>;
        draft: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    groups: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strip>>;
    selected: z.ZodArray<z.ZodString>;
    more: z.ZodBoolean;
    demoMode: z.ZodOptional<z.ZodBoolean>;
    status: z.ZodObject<{
        running: z.ZodBoolean;
        websocket: z.ZodString;
        authenticated: z.ZodOptional<z.ZodBoolean>;
        groupRead: z.ZodOptional<z.ZodBoolean>;
        messageSeen: z.ZodOptional<z.ZodBoolean>;
        groupSeen: z.ZodOptional<z.ZodBoolean>;
        historyRead: z.ZodOptional<z.ZodBoolean>;
        detail: z.ZodOptional<z.ZodString>;
        mockScenario: z.ZodOptional<z.ZodEnum<{
            healthy: "healthy";
            "invalid-secret": "invalid-secret";
            "no-long-connection": "no-long-connection";
            permission: "permission";
        }>>;
        checks: z.ZodOptional<z.ZodObject<{
            groups: z.ZodBoolean;
            history: z.ZodBoolean;
            messages: z.ZodBoolean;
        }, z.core.$strip>>;
        failure: z.ZodOptional<z.ZodObject<{
            code: z.ZodOptional<z.ZodNumber>;
            scopes: z.ZodArray<z.ZodString>;
            detail: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>;
}, z.core.$strip>, "query">;
export declare const cache: import("@realiz3r/worka-runtime").NoteOperation<z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        chat: z.ZodString;
        sender: z.ZodString;
        time: z.ZodNumber;
        text: z.ZodString;
        route: z.ZodEnum<{
            context: "context";
            dispatch: "dispatch";
            skip: "skip";
        }>;
        kind: z.ZodEnum<{
            comment: "comment";
            direct: "direct";
            group: "group";
            mention: "mention";
        }>;
        caseKey: z.ZodString;
        demo: z.ZodOptional<z.ZodLiteral<true>>;
        todo: z.ZodOptional<z.ZodObject<{
            itemId: z.ZodString;
            noteId: z.ZodString;
        }, z.core.$strip>>;
        draft: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    groups: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strip>>;
    selected: z.ZodArray<z.ZodString>;
    more: z.ZodBoolean;
    demoMode: z.ZodOptional<z.ZodBoolean>;
    status: z.ZodObject<{
        running: z.ZodBoolean;
        websocket: z.ZodString;
        authenticated: z.ZodOptional<z.ZodBoolean>;
        groupRead: z.ZodOptional<z.ZodBoolean>;
        messageSeen: z.ZodOptional<z.ZodBoolean>;
        groupSeen: z.ZodOptional<z.ZodBoolean>;
        historyRead: z.ZodOptional<z.ZodBoolean>;
        detail: z.ZodOptional<z.ZodString>;
        mockScenario: z.ZodOptional<z.ZodEnum<{
            healthy: "healthy";
            "invalid-secret": "invalid-secret";
            "no-long-connection": "no-long-connection";
            permission: "permission";
        }>>;
        checks: z.ZodOptional<z.ZodObject<{
            groups: z.ZodBoolean;
            history: z.ZodBoolean;
            messages: z.ZodBoolean;
        }, z.core.$strip>>;
        failure: z.ZodOptional<z.ZodObject<{
            code: z.ZodOptional<z.ZodNumber>;
            scopes: z.ZodArray<z.ZodString>;
            detail: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>;
}, z.core.$strip>, undefined, "mutation">;
export declare const operate: import("@realiz3r/worka-runtime").NoteOperation<z.ZodDiscriminatedUnion<[z.ZodObject<{
    method: z.ZodEnum<{
        exitDemo: "exitDemo";
        pause: "pause";
        seedDemo: "seedDemo";
        snapshot: "snapshot";
    }>;
}, z.core.$strip>, z.ZodObject<{
    method: z.ZodEnum<{
        diagnose: "diagnose";
        start: "start";
    }>;
    scenario: z.ZodOptional<z.ZodEnum<{
        healthy: "healthy";
        "invalid-secret": "invalid-secret";
        "no-long-connection": "no-long-connection";
        permission: "permission";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    method: z.ZodLiteral<"groups">;
    more: z.ZodBoolean;
    scenario: z.ZodOptional<z.ZodEnum<{
        healthy: "healthy";
        "invalid-secret": "invalid-secret";
        "no-long-connection": "no-long-connection";
        permission: "permission";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    method: z.ZodLiteral<"select">;
    ids: z.ZodArray<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    method: z.ZodLiteral<"route">;
    id: z.ZodString;
    route: z.ZodEnum<{
        context: "context";
        dispatch: "dispatch";
        skip: "skip";
    }>;
}, z.core.$strip>, z.ZodObject<{
    method: z.ZodLiteral<"draft">;
    id: z.ZodString;
    text: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    method: z.ZodLiteral<"append">;
    id: z.ZodString;
}, z.core.$strip>], "method">, z.ZodObject<{
    status: z.ZodObject<{
        running: z.ZodBoolean;
        websocket: z.ZodString;
        authenticated: z.ZodOptional<z.ZodBoolean>;
        groupRead: z.ZodOptional<z.ZodBoolean>;
        messageSeen: z.ZodOptional<z.ZodBoolean>;
        groupSeen: z.ZodOptional<z.ZodBoolean>;
        historyRead: z.ZodOptional<z.ZodBoolean>;
        detail: z.ZodOptional<z.ZodString>;
        mockScenario: z.ZodOptional<z.ZodEnum<{
            healthy: "healthy";
            "invalid-secret": "invalid-secret";
            "no-long-connection": "no-long-connection";
            permission: "permission";
        }>>;
        checks: z.ZodOptional<z.ZodObject<{
            groups: z.ZodBoolean;
            history: z.ZodBoolean;
            messages: z.ZodBoolean;
        }, z.core.$strip>>;
        failure: z.ZodOptional<z.ZodObject<{
            code: z.ZodOptional<z.ZodNumber>;
            scopes: z.ZodArray<z.ZodString>;
            detail: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>;
    todo: z.ZodOptional<z.ZodObject<{
        itemId: z.ZodString;
        noteId: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>, "action">;
