import { z } from '@realiz3r/worka-runtime';
export declare const route: z.ZodEnum<{
    context: "context";
    dispatch: "dispatch";
    skip: "skip";
}>;
export declare const receipt: z.ZodObject<{
    itemId: z.ZodString;
    noteId: z.ZodString;
}, z.core.$strip>;
export declare const message: z.ZodObject<{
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
}, z.core.$strip>;
export declare const mockScenario: z.ZodEnum<{
    healthy: "healthy";
    "invalid-secret": "invalid-secret";
    "no-long-connection": "no-long-connection";
    permission: "permission";
}>;
export declare const diagnostic: z.ZodObject<{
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
export declare const snapshot: z.ZodObject<{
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
}, z.core.$strip>;
export declare const empty: {
    items: never[];
    groups: never[];
    selected: never[];
    more: boolean;
    status: {
        running: boolean;
        websocket: string;
    };
};
export declare const note: import("@realiz3r/worka-runtime").NoteModel<{
    readonly snapshots: {
        readonly schema: z.ZodObject<{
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
        }, z.core.$strip>;
        readonly scope: "cache";
    };
}, undefined, {}, undefined, {}>;
