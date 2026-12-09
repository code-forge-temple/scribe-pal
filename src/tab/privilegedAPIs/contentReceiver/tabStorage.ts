/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {windowPostEncryptedMessage} from "../../utils/encryption";
import {getTabStorage, setTabStorage} from "../../utils/storageHelper";
import {PRIVILEGED_API} from "../constants";
import {PrivilegedRequestHandlers} from "../types";

const {GET_TAB_STORAGE, SET_TAB_STORAGE} = PRIVILEGED_API;

export const tabStorageHandlers: PrivilegedRequestHandlers<typeof GET_TAB_STORAGE | typeof SET_TAB_STORAGE> = {
    [GET_TAB_STORAGE]: ({payload: {tabId}}) => {
        void getTabStorage(tabId).then((response) => {
            windowPostEncryptedMessage({response, type: `${GET_TAB_STORAGE}.response`}, "response");
        });
    },
    [SET_TAB_STORAGE]: ({payload: {tabId, tabContents}}) => {
        void setTabStorage(tabId, tabContents).then(() => {
            window.postMessage({type: `${SET_TAB_STORAGE}.response`}, "*");
        });
    },
};
