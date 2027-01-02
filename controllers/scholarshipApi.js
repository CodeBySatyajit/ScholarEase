const Scholarship = require("../models/scholarship.js");
const {
    paginateQuery,
    parsePagination,
} = require("../utils/pagination.js");
const {
    scholarshipCardProjection,
    scholarshipDetailsProjection,
} = require("../utils/scholarshipProjections.js");

const filterKeys = [
    "keyword",
    "classLevel",
    "gender",
    "state",
    "category",
    "courseCategory",
    "type",
];
const scholarshipSortFields = ["updatedAt", "Deadline", "Amount", "title"];

function filterValue(filters, key) {
    const value = filters[key];
    return typeof value === "string" ? value.trim() : "";
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchCondition(keyword) {
    const normalized = keyword.normalize("NFKC").replace(/\s+/g, " ").trim();
    const terms = normalized.match(/[\p{L}\p{N}-]+/gu) || [];
    if (!terms.length) {
        throw Object.assign(
            new Error("Keyword must contain at least one letter or number."),
            { status: 400 },
        );
    }

    const scholarshipTypes = new Map([
        ["government", "government"],
        ["goverment", "government"],
        ["govt", "government"],
        ["private", "private"],
        ["other", "other"],
    ]);
    const typeTerms = terms
        .map((term) => scholarshipTypes.get(term.toLowerCase()))
        .filter(Boolean);
    const textTerms = terms.filter(
        (term) => !scholarshipTypes.has(term.toLowerCase()),
    );
    const searchableFields = [
        "title",
        "Eligibility",
        "About",
        "Benefits",
        "Region",
        "Documents",
        "Gender",
        "Category",
        "CourseCategory",
        "State",
        "Education",
        "Note",
    ];
    const conditions = typeTerms.map((type) => ({ type }));
    conditions.push(...textTerms.map((term) => {
        const pattern = new RegExp(escapeRegex(term), "i");
        return {
            $or: searchableFields.map((field) => ({ [field]: pattern })),
        };
    }));

    if (/^[a-f\d]{24}$/i.test(normalized)) {
        conditions.push({
            $expr: {
                $eq: [
                    { $toString: "$_id" },
                    normalized.toLowerCase(),
                ],
            },
        });
    } else if (/^[a-f\d]+$/i.test(normalized) && normalized.length >= 6) {
        conditions.push({
            $expr: {
                $regexMatch: {
                    input: { $toString: "$_id" },
                    regex: `^${escapeRegex(normalized.toLowerCase())}`,
                    options: "i",
                },
            },
        });
    }

    return conditions.length === 1 ? conditions[0] : { $and: conditions };
}

function buildScholarshipQuery(filters) {
    const query = {};
    const exactFilters = [
        ["classLevel", "Education", (value) => value.toLowerCase()],
        ["gender", "Gender", (value) => value.toLowerCase()],
        ["state", "State", (value) => value.toLowerCase()],
        ["category", "Category", (value) => {
            const category = [
                "General", "Open", "EWS", "OBC", "OBC-NCL", "OBC-CL", "SEBC",
                "SC", "ST", "VJNT", "NT-A", "NT-B", "NT-C", "NT-D", "SBC",
                "Minority", "Other", "All",
            ].find((candidate) => candidate.toLowerCase() === value.toLowerCase());
            return category || value;
        }],
        ["courseCategory", "CourseCategory", (value) => value.toLowerCase()],
        ["type", "type", (value) => value.toLowerCase()],
    ];

    for (const [filterKey, field, normalize] of exactFilters) {
        const value = filterValue(filters, filterKey);
        if (value) {
            query[field] = normalize(value);
        }
    }

    const keyword = filterValue(filters, "keyword");
    if (keyword) {
        query.$and = [
            ...(query.$and || []),
            buildSearchCondition(keyword),
        ];
    }

    return query;
}

module.exports.listScholarships = async (req, res) => {
    const hasInvalidFilter = filterKeys.some((key) => {
        const value = req.query[key];
        return value !== undefined && (typeof value !== "string" || value.length > 200);
    });

    if (hasInvalidFilter) {
        return res.status(400).json({
            error: "Scholarship filters must be single values of 200 characters or fewer.",
        });
    }

    try {
        const options = parsePagination(req.query, {
            allowedSortFields: scholarshipSortFields,
            defaultSortBy: "updatedAt",
        });
        const result = await paginateQuery({
            model: Scholarship,
            filter: buildScholarshipQuery(req.query),
            projection: scholarshipCardProjection,
            options,
        });

        res.json({
            success: true,
            scholarships: result.data,
            pagination: result.pagination,
        });
    } catch (error) {
        if (error.status === 400) {
            return res.status(400).json({ error: error.message });
        }
        console.error("Failed to retrieve scholarships from the public API", error);
        res.status(500).json({ error: "Unable to retrieve scholarships right now." });
    }
};

module.exports.getScholarship = async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
        return res.status(400).json({ error: "Scholarship ID is invalid." });
    }

    try {
        const scholarship = await Scholarship.findById(req.params.id)
            .select(scholarshipDetailsProjection)
            .lean();
        if (!scholarship) {
            return res.status(404).json({ error: "Scholarship was not found." });
        }
        res.json({ scholarship });
    } catch (error) {
        console.error("Failed to retrieve scholarship details from the public API", error);
        res.status(500).json({ error: "Unable to retrieve scholarship details right now." });
    }
};

module.exports.buildScholarshipQuery = buildScholarshipQuery;
