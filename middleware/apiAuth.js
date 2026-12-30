const getWebOrigin = require("../config/webOrigin.js");

module.exports.requireUser = (req, res, next) => {
    if (!req.session.user) {
        return res.status(401).json({ error: "Please sign in to continue." });
    }
    next();
};

module.exports.requireAdmin = (req, res, next) => {
    if (!req.session.admin) {
        return res.status(401).json({ error: "Please sign in as an administrator." });
    }
    next();
};

module.exports.requireWebOrigin = (req, res, next) => {
    const origin = req.get("origin");
    const expectedOrigin = getWebOrigin();

    if (!origin || !expectedOrigin || origin !== expectedOrigin) {
        return res.status(403).json({ error: "Request origin is not allowed." });
    }
    next();
};
