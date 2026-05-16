// services/generateBaseURL/getBaseUrl.js

// Build base URL from the incoming request up to "/api/"
// Uses X-Forwarded-* when behind a proxy. Falls back to PUBLIC_BASE_URL.
function getBaseUrlFromRequest(req) {
    const rawProto = (req.headers["x-forwarded-proto"] || req.protocol || "http").toString();
    const proto = rawProto.split(",")[0].trim();

    const forwardedHost = req.headers["x-forwarded-host"];
    const host = forwardedHost || req.get("host");
    if (!host) {
        return process.env.PUBLIC_BASE_URL || "";
    }

    const originalUrl = req.originalUrl || "";
    const fullUrl = `${proto}://${host}${originalUrl}`;
    const apiIndex = fullUrl.indexOf("/api/");

    if (apiIndex >= 0) {
        return fullUrl.slice(0, apiIndex);
    }

    return `${proto}://${host}`;
}

module.exports = {
    getBaseUrlFromRequest,
};
