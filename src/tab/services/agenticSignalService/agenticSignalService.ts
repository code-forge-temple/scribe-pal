/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../../common/browser";
import {CommandBody} from "../../utils/types";
import {AGENTIC_SIGNAL_TOKEN_STORAGE_KEY, AGENTIC_SIGNAL_URL_STORAGE_KEY, TOKEN_NOT_RECOGNIZED} from "../../utils/agenticSignal";
import {AgenticSignalCommand, CancelCommandResponse, CommandErrorResponse, CommandJobResponse, FetchCommandsResponse} from "./types";


// Well under the 30 s after which Chrome stops a service worker waiting on a fetch.
const REQUEST_TIMEOUT_MS = 15000;
// The `/` menu waits on it; with Agentic Signal open it takes milliseconds.
const LIST_TIMEOUT_MS = 5000;
const DEFAULT_RETRY_AFTER_S = 2;

type Endpoint = {
    base: string;
    token: string;
}

type Answer = {
    base: string;
    response: Response;
    body: unknown;
}

const failure = (code: string, error: string, extra: {node?: string; status?: number} = {}): CommandErrorResponse => ({
    success: false,
    code,
    error,
    ...extra
});

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const parseJson = (text: string): unknown => {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
};

const notAgenticSignal = ({base, response}: Answer): CommandErrorResponse => failure(
    "not_agentic_signal",
    `${base} answered, but not as Agentic Signal's workflow API: check the port (8001) and the address.`,
    {status: response.status}
);

export class AgenticSignalService {
    static #instance: AgenticSignalService | null = null;

    constructor () {
        if (AgenticSignalService.#instance) {
            return AgenticSignalService.#instance;
        }

        AgenticSignalService.#instance = this;
    }

    static getInstance (): AgenticSignalService {
        if (!AgenticSignalService.#instance) {
            AgenticSignalService.#instance = new AgenticSignalService();
        }

        return AgenticSignalService.#instance;
    }

    // Read on every call: the popup can change them at any time.
    getEndpoint = async (): Promise<Endpoint | CommandErrorResponse> => {
        const stored: Record<string, unknown> = await browser.storage.local.get([AGENTIC_SIGNAL_URL_STORAGE_KEY, AGENTIC_SIGNAL_TOKEN_STORAGE_KEY]);
        const base = stored[AGENTIC_SIGNAL_URL_STORAGE_KEY] as string | undefined;
        const token = stored[AGENTIC_SIGNAL_TOKEN_STORAGE_KEY] as string | undefined;

        if (!base) {
            return failure("not_configured", "Agentic Signal isn't set up: add its URL and token in ScribePal's popup.");
        }

        if (!token) {
            return failure("unauthorized", `Agentic Signal needs a token. ${TOKEN_NOT_RECOGNIZED}`);
        }

        return {base, token};
    };

    request = async (path: string, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Answer | CommandErrorResponse> => {
        const endpoint = await this.getEndpoint();

        if ("success" in endpoint) return endpoint;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(new URL(path, endpoint.base), {
                ...init,
                headers: {...init.headers, Authorization: `Bearer ${endpoint.token}`},
                signal: controller.signal
            });

            // The limit is on the answer starting: a large result can take longer to arrive.
            clearTimeout(timer);

            // Not response.json(): a body that isn't JSON means a wrong address, not an unreachable one.
            return {base: endpoint.base, response, body: parseJson(await response.text())};
        } catch (error) {
            console.error("Error calling Agentic Signal:", error);

            return controller.signal.aborted
                ? failure("timeout", `Agentic Signal at ${endpoint.base} didn't answer within ${timeoutMs / 1000} s. Is it running?`)
                : failure("unreachable", `Can't reach Agentic Signal at ${endpoint.base}. Is it running?`);
        } finally {
            clearTimeout(timer);
        }
    };

    readError = (answer: Answer): CommandErrorResponse => {
        const {response, body} = answer;
        const error = isRecord(body) ? body.error : undefined;

        if (!isRecord(error) || typeof error.code !== "string" || typeof error.message !== "string") {
            // Agentic Signal's own crash answers a bare 500 too, so that isn't taken for a wrong address.
            return response.status >= 500
                ? failure(`http_${response.status}`, `Agentic Signal answered HTTP ${response.status}.`, {status: response.status})
                : notAgenticSignal(answer);
        }

        return failure(
            error.code,
            response.status === 401 ? `Agentic Signal doesn't recognize the token. ${TOKEN_NOT_RECOGNIZED}` : error.message,
            {status: response.status, ...(typeof error.node === "string" ? {node: error.node} : {})}
        );
    };

    readJob = (answer: Answer | CommandErrorResponse, job?: string): CommandJobResponse => {
        if ("success" in answer) return answer;

        const {response, body} = answer;

        if (!response.ok) return this.readError(answer);

        if (!isRecord(body)) return notAgenticSignal(answer);

        if (response.status === 202) {
            const id = typeof body.job === "string" ? body.job : job;

            if (body.status !== "running" || !id) return notAgenticSignal(answer);

            const retryAfter = Number(response.headers.get("Retry-After"));

            return {
                success: true,
                status: "running",
                job: id,
                retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : DEFAULT_RETRY_AFTER_S
            };
        }

        return response.status === 200 && "result" in body
            ? {success: true, status: "done", result: body.result}
            : notAgenticSignal(answer);
    };

    fetchCommands = async (): Promise<FetchCommandsResponse> => {
        const answer = await this.request("", {}, LIST_TIMEOUT_MS);

        if ("success" in answer) return answer;

        if (!answer.response.ok) return this.readError(answer);

        const {body} = answer;

        if (!isRecord(body) || !Array.isArray(body.commands)) return notAgenticSignal(answer);

        const commands: AgenticSignalCommand[] = (body.commands as unknown[])
            .filter((item): item is Record<string, unknown> & {command: string} => isRecord(item) && typeof item.command === "string")
            .map((item) => ({command: item.command, description: typeof item.description === "string" ? item.description : ""}));

        return {success: true, commands};
    };

    // As a job: a whole run can take minutes, far longer than Chrome lets a service worker wait on one fetch.
    startCommand = async (command: string, body: CommandBody): Promise<CommandJobResponse> => {
        const answer = await this.request(encodeURIComponent(command), {
            method: "POST",
            headers: {"Content-Type": "application/json", "Prefer": "respond-async"},
            body: JSON.stringify(body)
        });

        return this.readJob(answer);
    };

    checkCommand = async (job: string): Promise<CommandJobResponse> => {
        return this.readJob(await this.request(`jobs/${encodeURIComponent(job)}`), job);
    };

    cancelCommand = async (job: string): Promise<CancelCommandResponse> => {
        const answer = await this.request(`jobs/${encodeURIComponent(job)}`, {method: "DELETE"});

        if ("success" in answer) return answer;

        if (!answer.response.ok) return this.readError(answer);

        return {success: true};
    };
}
