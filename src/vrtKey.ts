import { debug } from "@actions/core";
import * as http from "@actions/http-client";
import { BearerCredentialHandler } from "@actions/http-client/lib/auth";

type Success = {
    success: true;
    data: string;
};
type AccessError = {
    success: false;
    error: string;
    /** True when the server responded 404, i.e. no key is stored yet. */
    notFound: boolean;
};
type AccessResult = Success | AccessError;

export default {
    get,
    put,
};

async function get(
    endpoint: string,
    owner: string,
    repository: string,
    branch: string,
): Promise<AccessResult> {
    const url = `${endpoint}/${owner}/${repository}/${branch}`;
    debug(`Fetching ${url}`);
    try {
        const client = new http.HttpClient(
            `vrt-key-action/${owner}/${repository}/${branch}`,
        );
        const response = await client.get(url);
        if (
            !response.message.statusCode ||
            response.message.statusCode < 200 ||
            response.message.statusCode >= 300
        ) {
            const status = response.message.statusCode;
            const body = await response.readBody();
            return {
                success: false,
                error:
                    getErrorMessage(tryParseJson(body)) ??
                    `${status} ${response.message.statusMessage}`,
                notFound: status === 404,
            };
        }

        const data = await response.readBody();
        return {
            success: true,
            data,
        };
    } catch (_error) {
        return {
            success: false,
            error: "Unknown error",
            notFound: false,
        };
    }
}

async function put(
    endpoint: string,
    owner: string,
    repository: string,
    branch: string,
    token: string,
    data: string,
): Promise<AccessResult> {
    const client = new http.HttpClient(
        `vrt-key-action/${owner}/${repository}/${branch}`,
        [new BearerCredentialHandler(token)],
    );
    try {
        const response = await client.put(
            `${endpoint}/${owner}/${repository}/${branch}`,
            data,
        );
        const result = tryParseJson(await response.readBody());
        if (
            !response.message.statusCode ||
            response.message.statusCode < 200 ||
            response.message.statusCode >= 300
        ) {
            return {
                success: false,
                error:
                    getErrorMessage(result) ??
                    `${response.message.statusCode} ${response.message.statusMessage}`,
                notFound: false,
            };
        }
        return {
            success: true,
            data,
        };
    } catch (_error) {
        return {
            success: false,
            error: "Unknown error",
            notFound: false,
        };
    }
}

function tryParseJson(body: string): unknown {
    try {
        return JSON.parse(body);
    } catch {
        return undefined;
    }
}

function getErrorMessage(result: unknown): string | undefined {
    if (!result) {
        return undefined;
    }
    if (typeof result !== "object") {
        return undefined;
    }
    if (!("error" in result)) {
        return undefined;
    }
    if (typeof result.error !== "string") {
        return undefined;
    }
    return result.error;
}
