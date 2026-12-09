/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../../common/browser";
import {windowPostEncryptedMessage} from "../../utils/encryption";
import {runtimeConnect} from "../../utils/utils";
import {PRIVILEGED_API} from "../constants";
import {PrivilegedRequestHandlers} from "../types";

const {BROWSER_RUNTIME_SEND_MESSAGE, BROWSER_RUNTIME_CONNECT} = PRIVILEGED_API;

export const runtimeHandlers: PrivilegedRequestHandlers<typeof BROWSER_RUNTIME_SEND_MESSAGE | typeof BROWSER_RUNTIME_CONNECT> = {
    [BROWSER_RUNTIME_SEND_MESSAGE]: ({payload, requestId}) => {
        browser.runtime.sendMessage(payload, (response: unknown) => {
            windowPostEncryptedMessage({response, type: `${BROWSER_RUNTIME_SEND_MESSAGE}.response`, requestId}, "response");
        });
    },
    [BROWSER_RUNTIME_CONNECT]: ({name, payload, portId}) => {
        runtimeConnect({
            name,
            data: payload,
            onMessage: (response) => {
                windowPostEncryptedMessage({response, type: `${BROWSER_RUNTIME_CONNECT}.response`, portId}, "response");
            },
            onDisconnect: () => {
                setTimeout((portIdRef: string) => {
                    window.postMessage({type: `${BROWSER_RUNTIME_CONNECT}.response.disconnect`, portId: portIdRef}, "*");
                }, 100, portId);
            },
        });
    },
};
