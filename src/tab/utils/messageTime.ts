/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const formatUtcOffset = (minutesEast: number): string => {
    if (minutesEast === 0) return "GMT";

    const minutes = Math.abs(minutesEast);
    const rest = minutes % 60;

    return `GMT${minutesEast > 0 ? "+" : "-"}${Math.floor(minutes / 60)}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`;
};

export const messageTimeStamp = (sentAt: number): string => {
    const date = new Date(sentAt);
    const time = [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");

    return `[${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${time} ${formatUtcOffset(-date.getTimezoneOffset())}]`;
};

const DAY = `(?:${WEEKDAYS.join("|")})`;
const LEADING_STAMP = new RegExp(`^\\s*\\[${DAY} \\d{1,2} (?:${MONTHS.join("|")}) \\d{4}, \\d{2}:\\d{2} GMT(?:[+-]\\d{1,2}(?::\\d{2})?)?\\]\\s*`);
const UNFINISHED_STAMP = new RegExp(`^\\s*\\[(?:[SMTWF][a-z]?|${DAY}(?: (?:\\d[\\w ,:+-]{0,25})?)?)?$`);

/** A reply without the stamp that small models copy to its start, though they're told not to; nor the start of one while it's being written. */
export const withoutStamp = (reply: string, isFinished: boolean): string => (!isFinished && UNFINISHED_STAMP.test(reply) ? "" : reply.replace(LEADING_STAMP, ""));

// Without it models don't know today's date, and some comment on the stamp; "trust it" because some (gpt-oss) went
// by their own sense of the date instead.
// eslint-disable-next-line max-len
export const MESSAGE_TIME_NOTE = "Each user message starts with when it was sent, in the user's time zone, for example [Sun 1 Nov 2026, 14:03 GMT-5]. The stamp on the latest message is the current date and time: trust it over anything you remember. Use it for dates and times such as today, tomorrow, this weekend or this year, and for how long ago something was said. Don't repeat it in your replies.";
