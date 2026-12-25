/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import http from "node:http";
import {AddressInfo} from "node:net";

export interface OllamaMessage {
    role: string;
    content: string;
    images?: string[];
}

export interface OllamaChatBody {
    model: string;
    messages: OllamaMessage[];
}

export interface CommandFileBody {
    name: string;
    mimeType?: string;
    base64?: string;
    fileId?: string;
}

export interface CommandBody {
    value: {text: string; files: CommandFileBody[]};
}

/** `wordMs`: writes it word by word, this long apart. */
export type OllamaReply = string | {content: string; thinking?: string; pauseMs?: number; wordMs?: number};

export type ListingAnswer = "commands" | "plain500" | "html" | "plain404" | "unauthorized";

export interface WorkflowCommand {
    command: string;
    description: string;
}

const DEFAULT_PAGE = "<!doctype html><title>Test</title><body><h1>Test page</h1></body>";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockBackend {
    url = "";
    page = DEFAULT_PAGE;
    models = ["mock:latest"];
    /** Models that see no images, among `models`: they refuse a conversation with one, as in Ollama. */
    blindModels: string[] = [];
    modelSystemPrompts: Record<string, string> = {};
    tagsFail = false;
    readonly replies: OllamaReply[] = [];
    nextReplyDelayMs = 0;
    commands: WorkflowCommand[] = [{command: "research", description: "Researches a topic."}];
    listing: ListingAnswer = "commands";
    listingDelayMs = 0;
    jobResult: unknown = "Done.";
    slowJobChecks = 0;
    readonly chatBodies: OllamaChatBody[] = [];
    stoppedReplies = 0;
    readonly commandBodies: CommandBody[] = [];

    private readonly server = http.createServer((request, response) => {
        let body = "";

        request.setEncoding("utf8");
        request.on("data", (chunk: string) => body += chunk);
        request.on("end", () => {
            this.handle(request.method ?? "GET", new URL(request.url ?? "/", "http://localhost").pathname, body, response).catch((error: unknown) => {
                if (!response.headersSent) response.writeHead(500, {"Content-Type": "text/plain"});

                response.end(String(error));
            });
        });
    });

    get lastChat (): OllamaChatBody {
        const body = this.chatBodies.at(-1);

        if (!body) throw new Error("Ollama got no chat request yet");

        return body;
    }

    async start () {
        await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));

        this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    }

    close () {
        this.server.closeAllConnections();

        return new Promise<void>((resolve) => this.server.close(() => resolve()));
    }

    private async handle (method: string, path: string, body: string, response: http.ServerResponse) {
        const send = (status: number, type: string, text: string) => {
            response.writeHead(status, {"Content-Type": type, "Retry-After": "1"});
            response.end(text);
        };
        const json = (status: number, value: unknown) => send(status, "application/json", JSON.stringify(value));

        if (path === "/page.html" || path === "/page2.html") return send(200, "text/html", this.page);

        if (path === "/api/tags") {
            return this.tagsFail ? send(500, "text/plain", "down") : json(200, {models: this.models.map((name) => ({name, model: name}))});
        }

        if (path === "/api/show") return json(200, this.describeModel(body));

        if (path === "/api/delete") {
            // The ollama library sends the model as `name`, the API's older field.
            const {model, name} = JSON.parse(body || "{}") as {model?: string; name?: string};

            this.models = this.models.filter((listed) => listed !== (model ?? name));

            return json(200, {status: "success"});
        }

        if (path === "/api/chat") return this.chat(JSON.parse(body) as OllamaChatBody, response, json);

        if (path === "/workflows" || path === "/workflows/") {
            await wait(this.listingDelayMs);

            switch (this.listing) {
                case "plain500": return send(500, "text/plain", "Internal Server Error");
                case "html": return send(200, "text/html", "<!doctype html><title>Some site</title>");
                case "plain404": return send(404, "text/plain", "404 page not found");
                case "unauthorized": return json(401, {error: {code: "unauthorized", message: "Missing or unknown token."}});
                default: return json(200, {commands: this.commands});
            }
        }

        if (path === "/workflows/jobs/j1") {
            if (method === "DELETE") return json(200, {});

            if (this.slowJobChecks > 0) {
                this.slowJobChecks--;

                return json(202, {status: "running"});
            }

            return json(200, {result: this.jobResult});
        }

        const command = /^\/workflows\/([\w-]+)$/.exec(path)?.[1];

        if (method === "POST" && this.commands.some((listed) => listed.command === command)) {
            this.commandBodies.push(JSON.parse(body) as CommandBody);

            return json(202, {job: "j1", status: "running"});
        }

        send(404, "text/plain", "404 page not found");
    }

    private describeModel (body: string) {
        const {model = ""} = JSON.parse(body || "{}") as {model?: string};

        return {
            model_info: {"general.architecture": "llama", "llama.context_length": 8192},
            capabilities: ["completion", ...(this.blindModels.includes(model) ? [] : ["vision"])],
            system: this.modelSystemPrompts[model] ?? "",
        };
    }

    private async chat (body: OllamaChatBody, response: http.ServerResponse, json: (status: number, value: unknown) => void) {
        this.chatBodies.push(body);

        if (this.blindModels.includes(body.model) && body.messages.some(({images}) => images?.length)) {
            return json(400, {error: "Multimodal data provided, but model does not support multimodal requests."});
        }

        response.on("close", () => { if (!response.writableEnded) this.stoppedReplies++; });

        const delay = this.nextReplyDelayMs;

        this.nextReplyDelayMs = 0;
        await wait(delay);

        return this.streamReply(response, this.replies.shift() ?? "ok");
    }

    private async streamReply (response: http.ServerResponse, reply: OllamaReply) {
        const {content, thinking, pauseMs = 0, wordMs} = typeof reply === "string" ? {content: reply} : reply;
        const line = (message: Record<string, string>, done = false, extra = {}) => {
            response.write(`${JSON.stringify({message: {role: "assistant", content: "", ...message}, done, ...extra})}\n`);
        };

        response.writeHead(200, {"Content-Type": "application/x-ndjson"});

        if (thinking) line({thinking});

        await wait(pauseMs);

        if (response.destroyed) return;

        const half = Math.ceil(content.length / 2);
        const parts = wordMs ? content.split(/(?<= )/) : [content.slice(0, half), content.slice(half)];

        for (const part of parts) {
            line({content: part});

            if (wordMs) await wait(wordMs);
        }

        line({}, true, {prompt_eval_count: 50, eval_count: 9});
        response.end();
    }
}
