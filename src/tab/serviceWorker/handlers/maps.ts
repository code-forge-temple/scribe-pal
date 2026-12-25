/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../../common/browser";
import {MESSAGE_TYPES} from "../../../common/constants";
import {answerLater, MessageHandler} from "../answer";

const readLandOutline = async () => ({success: true, outline: await (await fetch(browser.runtime.getURL("land.json"))).json() as unknown});

export const mapHandlers: Record<string, MessageHandler> = {
    [MESSAGE_TYPES.READ_LAND_OUTLINE]: (_request, _sender, respond) => answerLater(respond, readLandOutline()),
};
