/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {decrypt} from "../../utils/encryption";
import {PrivilegedRequest, PrivilegedRequestHandlers, PrivilegedRequestType} from "../types";
import {runtimeHandlers} from "./runtime";
import {storageHandlers} from "./storage";
import {tabStorageHandlers} from "./tabStorage";

const handlers: PrivilegedRequestHandlers = {...storageHandlers, ...tabStorageHandlers, ...runtimeHandlers};

// Own keys only: `in` would take "toString" for a request type.
const isHandled = (type: unknown): type is PrivilegedRequestType => typeof type === "string" && Object.hasOwn(handlers, type);

const handle = (request: PrivilegedRequest) => (handlers[request.type] as (request: PrivilegedRequest) => void)(request);

const processPrivilegedApiRequests = (event: MessageEvent<unknown>) => {
    if (event.source !== window || !event.data || typeof event.data !== "object" || !("type" in event.data)) return;

    // As posted: a payload, where there is one, is still encrypted.
    const request = event.data as {type: unknown; payload?: string};

    if (!isHandled(request.type)) return;

    const {payload: encryptedPayload} = request;

    if (!encryptedPayload) {
        handle(request as PrivilegedRequest);

        return;
    }

    void decrypt(encryptedPayload).then((payload) => handle({...request, payload} as PrivilegedRequest));
};

window.addEventListener("message", processPrivilegedApiRequests);
