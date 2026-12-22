/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../common/browser";
import {getTabStorage, setTabStorage, TabData} from "../utils/storageHelper";
import {ErrorResponse, MessageData, RuntimeConnectParams, StorageChanges} from "../utils/types";
import {runtimeConnect} from "../utils/utils";

// The chat box is a script the extension injects, so it calls the browser itself, in Firefox (Manifest V2) too.
// Messages through the page's window would be the page's to read, replay and forge.

export const polyfillStorageLocalGet = async (key: string | string[]): Promise<Record<string, unknown>> => browser.storage.local.get(key);

export const polyfillStorageLocalSet = async (payload: Record<string, any>): Promise<void> => browser.storage.local.set(payload);

// Subscribe to `storage.local` changes for `key`; returns an unsubscribe function.
export const polyfillStorageOnChanged = (key: string | string[], listener: (changes: StorageChanges) => void): (() => void) => {
    const keys = Array.isArray(key) ? key : [key];
    const wrapped = (changes: StorageChanges, areaName: string) => {
        if (areaName !== "local") return;

        const subscribed = Object.fromEntries(Object.entries(changes).filter(([changedKey]) => keys.includes(changedKey)));

        if (Object.keys(subscribed).length > 0) listener(subscribed);
    };

    browser.storage.onChanged.addListener(wrapped);

    return () => browser.storage.onChanged.removeListener(wrapped);
};

export const polyfillGetTabStorage = (tabId: number): Promise<TabData> => getTabStorage(tabId);

export const polyfillSetTabStorage = (tabId: number, tabContents: TabData | undefined): Promise<void> => setTabStorage(tabId, tabContents);

// The answer is whatever the service worker sent back for this message: R names the type the caller expects.
export const polyfillRuntimeSendMessage = async <R = unknown>(payload: unknown): Promise<R> => browser.runtime.sendMessage<unknown, R>(payload);

type ScriptInjection<Result> = {target: {tabId: number}} & (
    | {files: string[]; func?: never; args?: never}
    | {func: (...args: any[]) => Result; args: any[]; files?: never}
);

// tabs.executeScript gives each frame's value itself; callers read scripting.executeScript's {frameId, result}.
const asInjectionResults = <Result>(values: unknown[] | undefined): chrome.scripting.InjectionResult<chrome.scripting.Awaited<Result>>[] =>
    (values ?? []).map((result, frameId) => ({documentId: "", frameId, result: result as chrome.scripting.Awaited<Result>}));

export async function polyfillScriptingExecuteScript<Result> (
    options: ScriptInjection<Result>
): Promise<chrome.scripting.InjectionResult<chrome.scripting.Awaited<Result>>[]> {
    if (browser.scripting && browser.scripting.executeScript) {
        return await browser.scripting.executeScript(options);
    } else if (browser.tabs && browser.tabs.executeScript) {
        const {tabId} = options.target;

        if (options.func) {
            const args = options.args || [];
            const code = `(${options.func})(${args.map(arg => JSON.stringify(arg)).join(",")});`;

            return asInjectionResults<Result>(await browser.tabs.executeScript(tabId, {code}));
        } else if (options.files && options.files.length > 0) {
            let lastResult: unknown[] = [];

            for (const file of options.files) {
                lastResult = await browser.tabs.executeScript(tabId, {file});
            }

            return asInjectionResults<Result>(lastResult);
        } else {
            throw new Error("Either 'func' or 'files' must be provided to execute script");
        }
    } else {
        throw new Error("No supported API to execute script");
    }
}

export const polyfillCaptureVisibleTab = async (windowId: number): Promise<{success: true; dataUrl: string} | ErrorResponse> => {
    try {
        const dataUrl = await browser.tabs.captureVisibleTab(windowId, {format: "png"});

        return {success: true, dataUrl};
    } catch (error) {
        return {success: false, error: error instanceof Error ? error.message : String(error)};
    }
};

export const polyfillRuntimeConnect = <D extends keyof MessageData>(params: RuntimeConnectParams<D>) => runtimeConnect(params);
