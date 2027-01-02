const bcrypt = require("bcrypt");
const Joi = require("joi");
const mongoose = require("mongoose");
const Admin = require("../models/Admin.js");
const Review = require("../models/review.js");
const Scholarship = require("../models/scholarship.js");
const User = require("../models/User.js");
const UserInfo = require("../models/UserInfo.js");
const signupSchema = require("../schema.js");
const {
    createPaginationMetadata,
    paginateCursorQuery,
    paginateQuery,
    parseCursorPagination,
    parsePagination,
} = require("../utils/pagination.js");
const {
    adminScholarshipProjection,
    scholarshipCardProjection,
    savedScholarshipProjection,
} = require("../utils/scholarshipProjections.js");

const optionalScholarshipFields = new Set([
    "Gender",
    "Category",
    "CourseCategory",
    "State",
    "Education",
    "Note",
]);

const scholarshipFields = [
    "title",
    "type",
    "Amount",
    "About",
    "Eligibility",
    "Deadline",
    "Benefits",
    "Region",
    "Documents",
    "ApplyLink",
    "Gender",
    "Category",
    "CourseCategory",
    "State",
    "Education",
    "Note",
];

const profileSchema = Joi.object({
    FirstName: Joi.string().trim().min(1).max(100).required(),
    LastName: Joi.string().trim().min(1).max(100).required(),
    Mobile: Joi.number().integer().min(1000000000).max(9999999999).required(),
    dateOfBirth: Joi.alternatives().try(Joi.date().max("now"), Joi.valid("")).allow(null),
    gender: Joi.string().valid("", "Male", "Female", "Other").allow("").default(""),
    educationLevel: Joi.string()
        .valid("", "High School", "Undergraduate", "Graduate", "Postgraduate", "PhD")
        .allow("")
        .default(""),
    state: Joi.string().max(100).allow("").default(""),
    city: Joi.string().max(100).allow("").default(""),
    education: Joi.object({
        class: Joi.string().max(30).allow("").default(""),
        stream: Joi.string().max(150).allow("").default(""),
        board: Joi.string().max(150).allow("").default(""),
        institution: Joi.string().max(200).allow("").default(""),
        passingYear: Joi.string().max(4).allow("").default(""),
        percentage: Joi.string().max(30).allow("").default(""),
        academicStatus: Joi.string().valid("", "Studying", "Passed").allow("").default(""),
        category: Joi.string().max(30).allow("").default(""),
        incomeRange: Joi.string().max(50).allow("").default(""),
    }).default({}),
    enableAIRecommendation: Joi.boolean().default(false),
}).unknown(false);

const reviewSchema = Joi.object({
    scholarship: Joi.string().trim().min(1).max(150).required(),
    amount: Joi.number().min(0).required(),
    about: Joi.string().trim().min(1).max(200).required(),
    description: Joi.string().trim().min(1).max(5000).required(),
    name: Joi.string().trim().min(1).max(100).required(),
}).unknown(false);

function apiEndpoint(handler) {
    return async (req, res) => {
        try {
            await handler(req, res);
        } catch (error) {
            const status =
                error.status ||
                (error.name === "ValidationError" ? 400 : error.code === 11000 ? 409 : 500);
            if (status >= 500) {
                console.error("API request failed:", error.name || "UnknownError");
            }
            const message = status >= 500
                ? "The request could not be completed."
                : error.code === 11000
                    ? "A record with the same unique value already exists."
                    : error.name === "ValidationError"
                        ? "Provided data is invalid."
                        : error.message;
            res.status(status).json({ error: message });
        }
    };
}

function validate(schema, body) {
    const { error, value } = schema.validate(body, { abortEarly: false });
    if (error) {
        const validationError = new Error(
            error.details.map((detail) => detail.message).join(", "),
        );
        validationError.status = 400;
        throw validationError;
    }
    return value;
}

function publicUser(user) {
    return {
        id: user._id.toString(),
        FirstName: user.FirstName,
        LastName: user.LastName,
        Email: user.Email,
        Mobile: user.Mobile ?? null,
        profilePicture: user.profilePicture ?? null,
        authMethod: user.authMethod,
    };
}

function publicAdmin(admin) {
    return {
        id: admin._id.toString(),
        username: admin.username,
        email: admin.email,
    };
}

function sessionUser(user) {
    return {
        id: String(user.id),
        FirstName: user.FirstName,
        LastName: user.LastName,
        Email: user.Email,
        Mobile: user.Mobile ?? null,
        profilePicture: user.profilePicture ?? null,
    };
}

function regenerateSession(req, sessionKey, value) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((error) => {
            if (error) {
                reject(error);
                return;
            }
            req.session[sessionKey] = value;
            req.session.save((saveError) => saveError ? reject(saveError) : resolve());
        });
    });
}

function destroySession(req, res) {
    return new Promise((resolve, reject) => {
        req.session.destroy((error) => {
            if (error) {
                reject(error);
                return;
            }
            res.clearCookie("sid", { path: "/" });
            res.json({ success: true });
            resolve();
        });
    });
}

function notFound(message) {
    const error = new Error(message);
    error.status = 404;
    return error;
}

function badRequest(message) {
    const error = new Error(message);
    error.status = 400;
    return error;
}

function validId(id) {
    return typeof id === "string" && /^[\da-f]{24}$/i.test(id);
}

module.exports.getSession = apiEndpoint(async (req, res) => {
    res.json({
        user: req.session.user ? sessionUser(req.session.user) : null,
        admin: req.session.admin
            ? {
                id: String(req.session.admin.id),
                username: req.session.admin.username,
                email: req.session.admin.email,
            }
            : null,
    });
});

module.exports.signup = apiEndpoint(async (req, res) => {
    if (req.session.user || req.session.admin) {
        return res.status(409).json({ error: "Log out before creating another account." });
    }

    const input = validate(signupSchema, req.body);
    input.Email = input.Email.trim().toLowerCase();
    const existingUser = await User.findOne({
        $or: [{ email: input.Email }, { Mobile: input.Mobile }],
    });
    if (existingUser) {
        return res.status(409).json({ error: "Email or mobile number already exists." });
    }

    const user = await User.create(input);
    await UserInfo.create({ userID: user._id });
    const sessionUser = publicUser(user);
    await regenerateSession(req, "user", sessionUser);
    res.status(201).json({ user: sessionUser });
});

module.exports.login = apiEndpoint(async (req, res) => {
    if (req.session.admin) {
        return res.status(409).json({ error: "Log out of the admin account first." });
    }
    const { Email, Password } = req.body ?? {};
    if (typeof Email !== "string" || typeof Password !== "string") {
        return res.status(400).json({ error: "Email and password are required." });
    }

    const user = await User.findOne({ email: Email.trim().toLowerCase() });
    if (!user || user.authMethod === "google" || !user.Password ||
        !(await bcrypt.compare(Password, user.Password))) {
        return res.status(401).json({ error: "Invalid email or password." });
    }

    const sessionUser = publicUser(user);
    await regenerateSession(req, "user", sessionUser);
    res.json({ user: sessionUser });
});

module.exports.logout = apiEndpoint(async (req, res) => {
    await destroySession(req, res);
});

module.exports.adminLogin = apiEndpoint(async (req, res) => {
    if (req.session.user) {
        return res.status(409).json({ error: "Log out of the student account first." });
    }
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string") {
        return res.status(400).json({ error: "Username and password are required." });
    }

    const admin = await Admin.findOne({ username: username.trim() });
    if (!admin || !(await admin.comparePassword(password))) {
        return res.status(401).json({ error: "Invalid username or password." });
    }

    const sessionAdmin = publicAdmin(admin);
    await regenerateSession(req, "admin", sessionAdmin);
    res.json({ admin: sessionAdmin });
});

module.exports.adminLogout = apiEndpoint(async (req, res) => {
    await destroySession(req, res);
});

module.exports.getStudentProfile = apiEndpoint(async (req, res) => {
    const userId = req.session.user.id;
    const [user, userInfo] = await Promise.all([
        User.findById(userId).select("-Password -googleId -__v").lean(),
        UserInfo.findOneAndUpdate(
            { userID: userId },
            { $setOnInsert: { userID: userId } },
            { new: true, upsert: true },
        ).select("-savedScholarships").lean(),
    ]);
    if (!user) {
        return res.status(404).json({ error: "Student account was not found." });
    }
    res.json({ user: publicUser(user), userInfo });
});

module.exports.updateStudentProfile = apiEndpoint(async (req, res) => {
    const input = validate(profileSchema, req.body);
    const user = await User.findById(req.session.user.id);
    if (!user) {
        return res.status(404).json({ error: "Student account was not found." });
    }

    user.FirstName = input.FirstName;
    user.LastName = input.LastName;
    user.Mobile = input.Mobile;
    await user.save();

    const userInfo = await UserInfo.findOneAndUpdate(
        { userID: user._id },
        {
            $set: {
                dateOfBirth: input.dateOfBirth || null,
                gender: input.gender,
                educationLevel: input.educationLevel,
                state: input.state,
                city: input.city,
                education: input.education,
                enableAIRecommendation: input.enableAIRecommendation,
            },
            $setOnInsert: { userID: user._id },
        },
        { new: true, upsert: true, runValidators: true },
    ).select("-savedScholarships").lean();

    const sessionUser = publicUser(user);
    req.session.user = sessionUser;
    res.json({ user: sessionUser, userInfo });
});

module.exports.getStudentDashboard = apiEndpoint(async (req, res) => {
    const userId = req.session.user.id;
    const [user, userInfo] = await Promise.all([
        User.findById(userId).select("-Password -googleId -__v").lean(),
        UserInfo.findOneAndUpdate(
            { userID: userId },
            { $setOnInsert: { userID: userId } },
            { new: true, upsert: true },
        ).select("-savedScholarships").lean(),
    ]);
    if (!user) {
        return res.status(404).json({ error: "Student account was not found." });
    }
    const completion =
        40 +
        (userInfo.dateOfBirth ? 10 : 0) +
        (userInfo.gender ? 10 : 0) +
        (userInfo.educationLevel ? 20 : 0) +
        (userInfo.state ? 10 : 0) +
        (userInfo.city ? 10 : 0);

    const [savedCountResult] = await UserInfo.aggregate([
        { $match: { _id: userInfo._id } },
        {
            $project: {
                savedScholarshipCount: {
                    $size: { $ifNull: ["$savedScholarships", []] },
                },
            },
        },
    ]);

    res.json({
        user: publicUser(user),
        userInfo,
        profileCompletion: completion,
        savedScholarshipCount: savedCountResult?.savedScholarshipCount ?? 0,
    });
});

module.exports.getSavedScholarships = apiEndpoint(async (req, res) => {
    const options = parsePagination(req.query, {
        allowedSortFields: ["savedOrder"],
        defaultSortBy: "savedOrder",
        defaultSortOrder: "asc",
    });
    const [savedPage] = await UserInfo.aggregate([
        { $match: { userID: new mongoose.Types.ObjectId(req.session.user.id) } },
        {
            $project: {
                savedIds: { $ifNull: ["$savedScholarships", []] },
            },
        },
        {
            $set: {
                totalRecords: { $size: "$savedIds" },
            },
        },
        {
            $set: {
                currentPage: {
                    $cond: [
                        { $gt: ["$totalRecords", 0] },
                        {
                            $min: [
                                options.page,
                                { $ceil: { $divide: ["$totalRecords", options.pageSize] } },
                            ],
                        },
                        1,
                    ],
                },
            },
        },
        {
            $project: {
                totalRecords: 1,
                currentPage: 1,
                savedIds: {
                    $slice: [
                        "$savedIds",
                        {
                            $multiply: [
                                { $subtract: ["$currentPage", 1] },
                                options.pageSize,
                            ],
                        },
                        options.pageSize,
                    ],
                },
            },
        },
    ]);

    const totalRecords = savedPage?.totalRecords ?? 0;
    const pagination = createPaginationMetadata(
        savedPage?.currentPage ?? 1,
        options.pageSize,
        totalRecords,
    );
    const savedIds = savedPage?.savedIds ?? [];
    const scholarships = savedIds.length
        ? await Scholarship.find({ _id: { $in: savedIds } })
            .select(savedScholarshipProjection)
            .lean()
        : [];
    const scholarshipsById = new Map(
        scholarships.map((scholarship) => [scholarship._id.toString(), scholarship]),
    );

    res.json({
        success: true,
        scholarships: savedIds
            .map((id) => scholarshipsById.get(id.toString()))
            .filter(Boolean),
        pagination,
    });
});

module.exports.toggleSavedScholarship = apiEndpoint(async (req, res) => {
    const { scholarshipId } = req.params;
    if (!validId(scholarshipId)) {
        throw badRequest("Scholarship ID is invalid.");
    }
    const exists = await Scholarship.exists({ _id: scholarshipId });
    if (!exists) {
        throw notFound("Scholarship was not found.");
    }

    const userId = req.session.user.id;
    const isSaved = await UserInfo.exists({
        userID: userId,
        savedScholarships: scholarshipId,
    });
    const update = isSaved
        ? { $pull: { savedScholarships: scholarshipId } }
        : { $addToSet: { savedScholarships: scholarshipId } };
    const userInfo = await UserInfo.findOneAndUpdate(
        { userID: userId },
        { ...update, $setOnInsert: { userID: userId } },
        { new: true, upsert: true },
    ).select("-savedScholarships").lean();
    res.json({ saved: !isSaved });
});

module.exports.updateApplicationCount = apiEndpoint(async (req, res) => {
    const rawAmount = req.body?.applicationsSubmitted;
    if (
        rawAmount === undefined ||
        rawAmount === null ||
        (typeof rawAmount !== "number" && typeof rawAmount !== "string") ||
        (typeof rawAmount === "string" && !rawAmount.trim())
    ) {
        throw badRequest("Enter a non-negative whole number of applications.");
    }
    const amount = Number(rawAmount);
    if (!Number.isSafeInteger(amount) || amount < 0) {
        throw badRequest("Enter a non-negative whole number of applications.");
    }
    const userInfo = await UserInfo.findOneAndUpdate(
        { userID: req.session.user.id },
        { $set: { applicationsSubmitted: amount }, $setOnInsert: { userID: req.session.user.id } },
        { new: true, upsert: true, runValidators: true },
    );
    res.json({ applicationsSubmitted: userInfo.applicationsSubmitted });
});

module.exports.listReviews = apiEndpoint(async (req, res) => {
    const cursorMode = req.query.cursorMode === "1";
    const options = cursorMode
        ? parseCursorPagination(req.query)
        : parsePagination(req.query, {
            allowedSortFields: ["_id"],
            defaultSortBy: "_id",
        });
    const result = cursorMode
        ? await paginateCursorQuery({
            model: Review,
            filter: {},
            options,
        })
        : await paginateQuery({
            model: Review,
            filter: {},
            options,
        });
    res.json({
        success: true,
        reviews: result.data,
        pagination: result.pagination,
    });
});

module.exports.getHomeHighlights = apiEndpoint(async (_req, res) => {
    const [scholarships, reviews] = await Promise.all([
        Scholarship.find({})
            .select(scholarshipCardProjection)
            .sort({ updatedAt: -1, _id: -1 })
            .limit(4)
            .lean(),
        Review.find({}).sort({ _id: -1 }).limit(4).lean(),
    ]);
    res.json({ scholarships, reviews });
});

module.exports.getEducationNews = apiEndpoint(async (_req, res) => {
    if (!process.env.NEWS_API_KEY) {
        return res.status(503).json({ error: "Education news is not configured." });
    }

    const newsUrl = new URL("https://gnews.io/api/v4/search");
    newsUrl.search = new URLSearchParams({
        q: "scholarship education",
        lang: "en",
        max: "6",
        apikey: process.env.NEWS_API_KEY,
    }).toString();

    const response = await fetch(newsUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
        return res.status(502).json({ error: "Education news is temporarily unavailable." });
    }

    const payload = await response.json();
    if (!Array.isArray(payload.articles)) {
        return res.status(502).json({ error: "Education news returned an invalid response." });
    }

    const articles = payload.articles.flatMap((article) => {
        if (
            typeof article.title !== "string" ||
            typeof article.url !== "string" ||
            typeof article.publishedAt !== "string"
        ) {
            return [];
        }
        try {
            const url = new URL(article.url);
            if (!["http:", "https:"].includes(url.protocol)) return [];
            let image;
            if (typeof article.image === "string") {
                try {
                    const imageUrl = new URL(article.image);
                    if (["http:", "https:"].includes(imageUrl.protocol)) {
                        image = imageUrl.toString();
                    }
                } catch {
                    image = undefined;
                }
            }
            return [{
                title: article.title,
                description: typeof article.description === "string" ? article.description : "",
                url: url.toString(),
                image,
                source: typeof article.source?.name === "string" ? article.source.name : "News source",
                publishedAt: article.publishedAt,
            }];
        } catch {
            return [];
        }
    });
    res.json({ articles });
});

module.exports.createReview = apiEndpoint(async (req, res) => {
    const input = validate(reviewSchema, req.body);
    const review = await Review.create({
        scholarship: input.scholarship,
        Amount: input.amount,
        About: input.about,
        Discription: input.description,
        Name: input.name,
        Author: req.session.user.id,
    });
    res.status(201).json({ review });
});

module.exports.getRecommendedScholarships = apiEndpoint(async (req, res) => {
    const userInfo = await UserInfo.findOne({ userID: req.session.user.id })
        .select("-savedScholarships")
        .lean();
    if (!userInfo) {
        return res.status(409).json({ error: "Complete your profile to get recommendations." });
    }
    if (!userInfo.enableAIRecommendation) {
        return res.status(409).json({ error: "Enable recommendations in your profile first." });
    }

    const conditions = [];
    if (userInfo.education?.class) {
        conditions.push({
            Education: {
                $in: [userInfo.education.class.toLowerCase(), "all", null],
            },
        });
    }
    if (userInfo.education?.category) {
        conditions.push({
            Category: { $in: [userInfo.education.category, "All", null] },
        });
    }
    if (userInfo.state) {
        conditions.push({
            State: { $in: [userInfo.state.toLowerCase(), "all", null] },
        });
    }
    if (userInfo.gender) {
        conditions.push({
            Gender: { $in: [userInfo.gender.toLowerCase(), "both", null] },
        });
    }

    const query = conditions.length ? { $and: conditions } : {};
    const options = parsePagination(req.query, {
        allowedSortFields: ["Deadline", "updatedAt", "Amount"],
        defaultSortBy: "Deadline",
        defaultSortOrder: "asc",
        secondarySort: { updatedAt: -1 },
    });
    const result = await paginateQuery({
        model: Scholarship,
        filter: query,
        projection: savedScholarshipProjection,
        options,
    });
    res.json({
        success: true,
        scholarships: result.data,
        pagination: result.pagination,
    });
});

module.exports.listAdminScholarships = apiEndpoint(async (req, res) => {
    const options = parsePagination(req.query, {
        allowedSortFields: ["updatedAt", "Deadline", "Amount", "title"],
        defaultSortBy: "updatedAt",
    });
    const result = await paginateQuery({
        model: Scholarship,
        filter: {},
        projection: adminScholarshipProjection,
        options,
    });
    res.json({
        success: true,
        scholarships: result.data,
        pagination: result.pagination,
    });
});

function scholarshipInput(body, partial = false) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw badRequest("Scholarship data must be an object.");
    }
    const data = {};
    for (const field of scholarshipFields) {
        if (Object.hasOwn(body, field)) {
            data[field] = optionalScholarshipFields.has(field) && body[field] === ""
                ? undefined
                : body[field];
        } else if (!partial && !optionalScholarshipFields.has(field)) {
            throw badRequest(`${field} is required.`);
        }
    }
    if (data.ApplyLink !== undefined) {
        let url;
        try {
            url = new URL(data.ApplyLink);
        } catch {
            throw badRequest("Application link must be a valid HTTP or HTTPS URL.");
        }
        if (!["http:", "https:"].includes(url.protocol)) {
            throw badRequest("Application link must be a valid HTTP or HTTPS URL.");
        }
    }
    return data;
}

module.exports.getAdminScholarship = apiEndpoint(async (req, res) => {
    if (!validId(req.params.id)) {
        throw badRequest("Scholarship ID is invalid.");
    }
    const scholarship = await Scholarship.findById(req.params.id).lean();
    if (!scholarship) {
        throw notFound("Scholarship was not found.");
    }
    res.json({ scholarship });
});

module.exports.createAdminScholarship = apiEndpoint(async (req, res) => {
    const data = scholarshipInput(req.body);
    const scholarship = await Scholarship.create(data);
    res.status(201).json({ scholarship });
});

module.exports.updateAdminScholarship = apiEndpoint(async (req, res) => {
    if (!validId(req.params.id)) {
        throw badRequest("Scholarship ID is invalid.");
    }
    const scholarship = await Scholarship.findById(req.params.id);
    if (!scholarship) {
        throw notFound("Scholarship was not found.");
    }
    Object.assign(scholarship, scholarshipInput(req.body, true));
    await scholarship.save();
    res.json({ scholarship });
});

module.exports.deleteAdminScholarship = apiEndpoint(async (req, res) => {
    if (!validId(req.params.id)) {
        throw badRequest("Scholarship ID is invalid.");
    }
    const scholarship = await Scholarship.findByIdAndDelete(req.params.id);
    if (!scholarship) {
        throw notFound("Scholarship was not found.");
    }
    res.json({ success: true });
});
