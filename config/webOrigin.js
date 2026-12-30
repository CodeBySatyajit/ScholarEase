function getWebOrigin() {
    const origin = process.env.WEB_ORIGIN ||
        (process.env.NODE_ENV !== "production" ? "http://localhost:3001" : "");

    return origin.replace(/\/+$/, "");
}

module.exports = getWebOrigin;
