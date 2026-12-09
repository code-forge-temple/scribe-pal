/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../../common/browser";
import {windowPostEncryptedMessage} from "../../utils/encryption";
import {StorageChanges} from "../../utils/types";
import {PRIVILEGED_API} from "../constants";
import {PrivilegedRequestHandlers} from "../types";

type StorageChangeListener = (changes: StorageChanges, areaName: string) => void;

const {BROWSER_STORAGE_LOCAL_GET, BROWSER_STORAGE_LOCAL_SET, BROWSER_STORAGE_ON_CHANGED, BROWSER_STORAGE_ON_CHANGED_UNSUBSCRIBE} = PRIVILEGED_API;

const storageChangeSubscriptions = new Map<string, StorageChangeListener>();

const changesOf = (changes: StorageChanges, keys: string[]) => Object.fromEntries(
    Object.entries(changes).filter(([changedKey]) => keys.includes(changedKey))
);

export const storageHandlers: PrivilegedRequestHandlers<
    typeof BROWSER_STORAGE_LOCAL_GET | typeof BROWSER_STORAGE_LOCAL_SET | typeof BROWSER_STORAGE_ON_CHANGED | typeof BROWSER_STORAGE_ON_CHANGED_UNSUBSCRIBE
> = {
    [BROWSER_STORAGE_LOCAL_GET]: ({payload: {key}}) => {
        browser.storage.local.get(key, (response: Record<string, unknown>) => {
            windowPostEncryptedMessage({response, type: `${BROWSER_STORAGE_LOCAL_GET}.response`, key}, "response");
        });
    },
    [BROWSER_STORAGE_LOCAL_SET]: ({payload}) => {
        browser.storage.local.set(payload, () => {
            window.postMessage({type: `${BROWSER_STORAGE_LOCAL_SET}.response`}, "*");
        });
    },
    [BROWSER_STORAGE_ON_CHANGED]: ({payload: {key}, subscriptionId}) => {
        const keys = Array.isArray(key) ? key : [key];
        const listener: StorageChangeListener = (changes, areaName) => {
            if (areaName !== "local") return;

            const response = changesOf(changes, keys);

            if (Object.keys(response).length === 0) return;

            windowPostEncryptedMessage({response, type: `${BROWSER_STORAGE_ON_CHANGED}.response`, subscriptionId}, "response");
        };

        storageChangeSubscriptions.set(subscriptionId, listener);
        browser.storage.onChanged.addListener(listener);
    },
    [BROWSER_STORAGE_ON_CHANGED_UNSUBSCRIBE]: ({subscriptionId}) => {
        const listener = storageChangeSubscriptions.get(subscriptionId);

        if (!listener) return;

        browser.storage.onChanged.removeListener(listener);
        storageChangeSubscriptions.delete(subscriptionId);
    },
};
