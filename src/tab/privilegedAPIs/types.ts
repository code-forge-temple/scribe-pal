import {TabData} from "../utils/storageHelper";
import {MessageData} from "../utils/types";
import {PRIVILEGED_API} from "./constants";

export type BrowserStorageLocalGet = {
    type: typeof PRIVILEGED_API.BROWSER_STORAGE_LOCAL_GET;
    payload: {
        key: string | string[];
    };
}

export type BrowserStorageLocalGetResponse = {
    type: `${typeof PRIVILEGED_API.BROWSER_STORAGE_LOCAL_GET}.response`;
    key: string | string[];
    response: string;
}

export const isBrowserStorageLocalGetResponse = (data: unknown): data is BrowserStorageLocalGetResponse => {
    return !!data && typeof data === 'object' && 'type' in data && data.type === `${PRIVILEGED_API.BROWSER_STORAGE_LOCAL_GET}.response`;
}

export type BrowserStorageLocalSet = {
    type: typeof PRIVILEGED_API.BROWSER_STORAGE_LOCAL_SET;
    payload: Record<string, unknown>;
}

export type BrowserStorageLocalSetResponse = {
    type: `${typeof PRIVILEGED_API.BROWSER_STORAGE_LOCAL_SET}.response`;
}

export const isBrowserStorageLocalSetResponse = (data: unknown): data is BrowserStorageLocalSetResponse => {
    return !!data && typeof data === 'object' && 'type' in data && data.type === `${PRIVILEGED_API.BROWSER_STORAGE_LOCAL_SET}.response`;
}

export type GetTabStorage = {
    type: typeof PRIVILEGED_API.GET_TAB_STORAGE;
    payload: {
        tabId: number;
    };
}

export type GetTabStorageResponse = {
    type: `${typeof PRIVILEGED_API.GET_TAB_STORAGE}.response`;
    response: string;
}

export const isGetTabStorageResponse = (data: unknown): data is GetTabStorageResponse => {
    return !!data && typeof data === 'object' && 'type' in data && data.type === `${PRIVILEGED_API.GET_TAB_STORAGE}.response`;
}

export type SetTabStorage = {
    type: typeof PRIVILEGED_API.SET_TAB_STORAGE;
    payload: {
        tabId: number;
        tabContents: TabData | undefined;
    };
}

export type SetTabStorageResponse = {
    type: `${typeof PRIVILEGED_API.SET_TAB_STORAGE}.response`;
}

export const isSetTabStorageResponse = (data: unknown): data is SetTabStorageResponse => {
    return !!data && typeof data === 'object' && 'type' in data && data.type === `${PRIVILEGED_API.SET_TAB_STORAGE}.response`;
}

export type BrowserStorageOnChanged = {
    type: typeof PRIVILEGED_API.BROWSER_STORAGE_ON_CHANGED;
    payload: {
        key: string | string[];
    };
    subscriptionId: string;
}

export type BrowserStorageOnChangedResponse = {
    type: `${typeof PRIVILEGED_API.BROWSER_STORAGE_ON_CHANGED}.response`;
    subscriptionId: string;
    response: string;
}

export const isBrowserStorageOnChangedResponse = (data: unknown): data is BrowserStorageOnChangedResponse => {
    return !!data && typeof data === 'object' && 'type' in data && data.type === `${PRIVILEGED_API.BROWSER_STORAGE_ON_CHANGED}.response`;
}

export type BrowserStorageOnChangedUnsubscribe = {
    type: typeof PRIVILEGED_API.BROWSER_STORAGE_ON_CHANGED_UNSUBSCRIBE;
    subscriptionId: string;
}

export type BrowserRuntimeSendMessage = {
    type: typeof PRIVILEGED_API.BROWSER_RUNTIME_SEND_MESSAGE;
    payload: unknown;
    requestId: string;
}

export type BrowserRuntimeSendMessageResponse = {
    type: `${typeof PRIVILEGED_API.BROWSER_RUNTIME_SEND_MESSAGE}.response`;
    requestId: string;
    response: string;
}

export const isBrowserRuntimeSendMessageResponse = (data: unknown): data is BrowserRuntimeSendMessageResponse => {
    return !!data && typeof data === 'object' && 'type' in data && data.type === `${PRIVILEGED_API.BROWSER_RUNTIME_SEND_MESSAGE}.response`;
}

export type BrowserRuntimeConnect<T extends keyof MessageData> = {
    type: typeof PRIVILEGED_API.BROWSER_RUNTIME_CONNECT;
    payload: MessageData[T];
    name: T;
    portId: string;
}

export type BrowserRuntimeConnectResponse = {
    type: `${typeof PRIVILEGED_API.BROWSER_RUNTIME_CONNECT}.response`;
    portId: string;
    response: string;
}

export const isBrowserRuntimeConnectResponse = (data: unknown): data is BrowserRuntimeConnectResponse => {
    return !!data && typeof data === 'object' && 'type' in data && data.type === `${PRIVILEGED_API.BROWSER_RUNTIME_CONNECT}.response`;
}

export type BrowserRuntimeConnectResponseDisconnect = {
    type: `${typeof PRIVILEGED_API.BROWSER_RUNTIME_CONNECT}.response.disconnect`;
}

export const isBrowserRuntimeConnectResponseDisconnect = (data: unknown): data is BrowserRuntimeConnectResponseDisconnect => {
    return !!data && typeof data === 'object' && 'type' in data && data.type === `${PRIVILEGED_API.BROWSER_RUNTIME_CONNECT}.response.disconnect`;
}

export type EventData<T extends keyof MessageData> =
    BrowserStorageLocalGet |
    BrowserStorageLocalSet |
    BrowserStorageOnChanged |
    BrowserStorageOnChangedUnsubscribe |
    GetTabStorage |
    SetTabStorage |
    BrowserRuntimeSendMessage |
    BrowserRuntimeConnect<T>;

export type PrivilegedRequest = EventData<keyof MessageData>;

export type PrivilegedRequestType = PrivilegedRequest["type"];

// The content receiver's handlers by request type, each given its own request's type.
export type PrivilegedRequestHandlers<K extends PrivilegedRequestType = PrivilegedRequestType> = {
    [T in K]: (request: Extract<PrivilegedRequest, {type: T}>) => void;
};

export type EventDataResponse =
    BrowserStorageLocalGetResponse |
    BrowserStorageLocalSetResponse |
    BrowserStorageOnChangedResponse |
    GetTabStorageResponse |
    SetTabStorageResponse |
    BrowserRuntimeSendMessageResponse |
    BrowserRuntimeConnectResponse |
    BrowserRuntimeConnectResponseDisconnect;