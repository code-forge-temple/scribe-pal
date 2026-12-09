/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {MESSAGE_TYPES} from "../../../common/constants";
import {AgenticSignalService} from "../../services/agenticSignalService";
import {CommandJobResponse} from "../../services/agenticSignalService/types";
import {commandBodyWithFiles} from "../../services/attachedFileStore";
import {CommandMessageData, isJobMessageData, isStartCommandMessageData} from "../../utils/types";
import {answerLater, answerNow, commandFailed, MessageHandler} from "../answer";

const agenticSignal = () => AgenticSignalService.getInstance();

const badRequest = (error: string): CommandJobResponse => ({success: false, code: "bad_request", error});

// The files go as their bytes, read in here: a file deleted since it was attached is named instead.
const startCommand = async ({command, body}: CommandMessageData[typeof MESSAGE_TYPES.START_COMMAND]): Promise<CommandJobResponse> => {
    try {
        const withFiles = await commandBodyWithFiles(body);

        if ("missing" in withFiles) {
            return {success: false, code: "file_missing", error: `${withFiles.missing} is no longer stored. Attach it again, then re-send.`};
        }

        return await agenticSignal().startCommand(command, withFiles);
    } catch (error) {
        return {success: false, code: "file_unreadable", error: error instanceof Error ? error.message : String(error)};
    }
};

export const agenticSignalHandlers: Record<string, MessageHandler> = {
    [MESSAGE_TYPES.FETCH_COMMANDS]: (_request, _sender, respond) => answerLater(respond, agenticSignal().fetchCommands(), commandFailed),
    [MESSAGE_TYPES.START_COMMAND]: (request, _sender, respond) => (isStartCommandMessageData(request)
        ? answerLater(respond, startCommand(request), commandFailed)
        : answerNow(respond, badRequest("No command or body provided"))),
    [MESSAGE_TYPES.CHECK_COMMAND]: (request, _sender, respond) => (isJobMessageData(request)
        ? answerLater(respond, agenticSignal().checkCommand(request.job), commandFailed)
        : answerNow(respond, badRequest("No job provided"))),
    [MESSAGE_TYPES.CANCEL_COMMAND]: (request, _sender, respond) => (isJobMessageData(request)
        ? answerLater(respond, agenticSignal().cancelCommand(request.job), commandFailed)
        : answerNow(respond, badRequest("No job provided"))),
};
