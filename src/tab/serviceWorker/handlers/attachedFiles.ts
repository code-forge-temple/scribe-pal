/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {MESSAGE_TYPES} from "../../../common/constants";
import {deleteAttachedFiles, readAttachedFileResponse, storeAttachedFile} from "../../services/attachedFileStore";
import {isDeleteAttachedFilesMessageData, isReadAttachedFileMessageData, isStoreAttachedFileMessageData} from "../../utils/types";
import {answerLater, answerNow, MessageHandler} from "../answer";

export const attachedFileHandlers: Record<string, MessageHandler> = {
    [MESSAGE_TYPES.STORE_ATTACHED_FILE]: (request, _sender, respond) => (isStoreAttachedFileMessageData(request)
        ? answerLater(respond, storeAttachedFile(request.base64))
        : answerNow(respond, {success: false, error: "No file provided"})),
    [MESSAGE_TYPES.READ_ATTACHED_FILE]: (request, _sender, respond) => (isReadAttachedFileMessageData(request)
        ? answerLater(respond, readAttachedFileResponse(request.id))
        : answerNow(respond, {success: false, error: "No file id provided"})),
    [MESSAGE_TYPES.DELETE_ATTACHED_FILES]: (request, _sender, respond) => (isDeleteAttachedFilesMessageData(request)
        ? answerLater(respond, deleteAttachedFiles(request.ids).then(() => ({success: true})))
        : answerNow(respond, {success: false, error: "No file ids provided"})),
};
